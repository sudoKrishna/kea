import type { Express } from "express";
import { z } from "zod";
import { config } from "../config.js";
import {
  benchmarkProviders,
  type BenchmarkProvider,
} from "../domain/benchmark.js";
import {
  fly,
  makeCourse,
  world,
  type FlightPolicy,
  type FlightTrial,
} from "../flight/simulator.js";
import { parseFlightReviews, parseFlightStrategy } from "../flight/policy.js";
import { trainCourse, type FlightAttempt } from "../flight/training.js";
import type { createJudges } from "../judges/providers.js";

const practicePolicy: FlightPolicy = {
  lookAhead: 75,
  aimOffset: 3,
  velocityLead: 0.11,
  deadband: 18,
  cooldown: 14,
};

function unavailableReason(error: unknown, signal: AbortSignal) {
  if (
    signal.aborted ||
    (error instanceof Error && error.name === "APIConnectionTimeoutError")
  ) {
    return "The provider did not respond before the timeout.";
  }
  if (error instanceof SyntaxError)
    return "The provider returned an unreadable strategy.";
  if (
    error instanceof Error &&
    error.message.endsWith(" returned an empty response.")
  )
    return "The provider returned an empty strategy response.";
  if (error instanceof z.ZodError) {
    const fields = [
      ...new Set(
        error.issues
          .map((issue) => issue.path[0])
          .filter((field) => typeof field === "string"),
      ),
    ];
    return fields.length
      ? `The model returned invalid flight settings (${fields.join(", ")}).`
      : "The model did not return a valid flight strategy.";
  }
  const status =
    error && typeof error === "object" && "status" in error
      ? error.status
      : undefined;
  if (status === 401 || status === 403)
    return "The provider rejected the configured credentials or model access.";
  if (status === 402 || status === 429)
    return "The provider reported a quota or rate limit.";
  if (status === 404)
    return "The configured model was not available at this provider.";
  return "The provider could not complete the strategy request.";
}

const runSchema = z.object({
  seed: z.number().int().min(1).max(2_000_000_000),
});
const deadline = (signal: AbortSignal, ms: number) =>
  AbortSignal.any([signal, AbortSignal.timeout(ms)]);

type Bird = {
  provider: BenchmarkProvider;
  model: string;
} & (
  | {
      status: "available";
      policy: FlightPolicy;
      strategy: string;
      trials: FlightTrial[];
      attempts: FlightAttempt[][];
    }
  | { status: "unavailable"; reason: string }
);

export function registerFlightRoutes(
  app: Express,
  judges: ReturnType<typeof createJudges>,
) {
  let running = false;
  app.post("/api/v1/flight/run", async (request, response) => {
    const origin = request.get("origin");
    if (origin && origin !== config.webOrigin) {
      response
        .status(403)
        .json({ error: "This origin cannot start a flight trial." });
      return;
    }
    const parsed = runSchema.safeParse(request.body);
    if (!parsed.success) {
      response
        .status(400)
        .json({ error: "Provide a valid integer course seed." });
      return;
    }
    if (running) {
      response.status(429).json({
        error: "A flight trial is already running. Try again when it finishes.",
      });
      return;
    }
    const controller = new AbortController();
    const cancel = () => controller.abort();
    response.once("close", cancel);
    running = true;
    try {
      const seed = parsed.data.seed;
      const courses = Array.from({ length: 3 }, (_, index) =>
        makeCourse(seed + index * 7919),
      );
      const birds = await Promise.all(
        benchmarkProviders.map(async (provider): Promise<Bird> => {
          const candidate = judges[provider];
          const identity = { provider, model: candidate.model };
          if (!candidate.configured)
            return {
              ...identity,
              status: "unavailable",
              reason: "Missing API key.",
            };
          const signal = deadline(controller.signal, 32_000);
          try {
            const messages = [
              {
                role: "system" as const,
                content:
                  "Design a controller for a 2D bird flight game. Respond with one JSON object containing numeric lookAhead, aimOffset, velocityLead, deadband, integer cooldown, and strategy (one short sentence). Maximize gates cleared, then survival time.",
              },
              {
                role: "user" as const,
                content: JSON.stringify({
                  world,
                  course:
                    "Gates are 218 px apart. Gaps narrow each gate. Centers shift at most 61 px at a time. Screen y increases downward.",
                  rule: "Aim at the upcoming gap center when within lookAhead pixels, otherwise at screen center. Flap when y + max(0, verticalVelocity)*velocityLead exceeds target + aimOffset + deadband and cooldown ticks have elapsed. A flap sets vertical velocity to flapVelocity.",
                  bounds: {
                    lookAhead: [35, 240],
                    aimOffset: [-38, 38],
                    velocityLead: [0, 0.32],
                    deadband: [0, 40],
                    cooldown: [5, 30],
                  },
                }),
              },
            ];
            const { payload } = await candidate.completeJson(
              messages,
              signal,
              2048,
              provider === "deepseek" ? { disableThinking: true } : undefined,
            );
            const { strategy, policy } = parseFlightStrategy(payload);
            const trained = courses.map((course) =>
              trainCourse(course, policy),
            );
            return {
              ...identity,
              status: "available",
              strategy,
              policy,
              trials: trained.map(({ best }) => best),
              attempts: trained.map(({ attempts }) => attempts),
            };
          } catch (error) {
            return {
              ...identity,
              status: "unavailable",
              reason: unavailableReason(error, signal),
            };
          }
        }),
      );

      const available = birds.filter((bird) => bird.status === "available");
      const reviews = await Promise.all(
        benchmarkProviders.flatMap((provider) => {
          const judge = judges[provider];
          const targets = available.filter(
            (bird) => bird.provider !== provider,
          );
          if (!judge.configured || !targets.length || controller.signal.aborted)
            return [];
          return [
            (async () => {
              try {
                const telemetry = targets.map(
                  ({ policy, trials, attempts }, index) => ({
                    id: String(index + 1),
                    initialPolicy: policy,
                    learning: attempts.map((course) =>
                      course.map(({ trial, adjustment }) => ({
                        cleared: trial.cleared,
                        cause: trial.cause,
                        adjustment,
                      })),
                    ),
                    trials: trials.map(({ cleared, ticks, cause, flaps }) => ({
                      cleared,
                      seconds: (ticks / world.tickRate).toFixed(2),
                      cause,
                      flaps,
                    })),
                  }),
                );
                const { payload } = await judge.completeJson(
                  [
                    {
                      role: "system",
                      content:
                        'Review the anonymous flight strategies and their local retry adjustments using only the supplied telemetry. Point out which corrections helped if supported by the results. Explain a likely strength or weakness in one concise sentence per strategy. Avoid claiming causation you cannot verify. Return JSON only as {"reviews":[{"id":"1","explanation":"…"}]}. Simulation results determine the ranking.',
                    },
                    { role: "user", content: JSON.stringify({ telemetry }) },
                  ],
                  deadline(controller.signal, 20_000),
                  2048,
                );
                const parsedReviews = parseFlightReviews(payload);
                return targets.flatMap((bird, index) => {
                  const notes = parsedReviews.filter(
                    (review) => review.id === String(index + 1),
                  );
                  return notes.length === 1
                    ? [
                        {
                          provider,
                          model: judge.model,
                          bird: bird.provider,
                          explanation: notes[0]!.explanation,
                        },
                      ]
                    : [];
                });
              } catch {
                return [];
              }
            })(),
          ];
        }),
      );

      if (!controller.signal.aborted)
        response.json({
          world,
          seed,
          courses,
          birds,
          reviews: reviews.flat(),
          ...(!available.length && {
            practice: fly(courses[0]!, practicePolicy),
          }),
        });
    } catch {
      if (!controller.signal.aborted)
        response
          .status(502)
          .json({ error: "Could not complete the flight benchmark." });
    } finally {
      running = false;
      response.off("close", cancel);
    }
  });
}
