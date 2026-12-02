import type { Express } from "express";
import { z } from "zod";
import { judgeProviderSchema } from "../domain/evaluation.js";
import { isJudgeNotConfiguredError } from "../judges/judge.js";
import type { createJudges } from "../judges/providers.js";

const metricsSchema = z.object({
  score: z.number().min(-100).max(100),
  distance: z.number().min(0).max(50),
  duration: z.number().min(0).max(5),
  speed: z.number().min(0).max(10),
  tilt: z.number().min(0).max(180),
  contacts: z.number().min(0).max(1),
  fallen: z.boolean(),
  obstaclesCleared: z.number().int().min(0).max(3),
  obstacleHits: z.number().int().min(0).max(3),
});
const requestSchema = z.object({
  provider: judgeProviderSchema,
  mode: z.enum(["walk", "run"]),
  obstaclesEnabled: z.boolean(),
  generation: z.number().int().min(1).max(30),
  sample: metricsSchema,
  best: metricsSchema,
  policy: z.object({
    balance: z.number().min(1).max(42),
    stride: z.number().min(0.08).max(0.5),
    cadence: z.number().min(0.85).max(3.8),
    drive: z.number().min(0.8).max(9),
    jump: z.number().min(0.12).max(0.58),
  }),
  failures: z.number().int().min(0).max(8),
});
const reviewSchema = z.object({
  observation: z.string().trim().min(1).max(320),
  recommendation: z.string().trim().min(1).max(240),
  focus: z.enum(["balance", "stride", "cadence", "drive", "jump"]),
});

export function registerLocomotionRoutes(app: Express, judges: ReturnType<typeof createJudges>) {
  app.post("/api/v1/locomotion/review", async (request, response) => {
    const parsed = requestSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "Invalid locomotion telemetry." });
      return;
    }
    const { provider, ...telemetry } = parsed.data;
    const judge = judges[provider];
    try {
      const { payload } = await judge.completeJson([
        {
          role: "system",
          content: [
            `Review telemetry from a simplified humanoid locomotion simulator with gravity, foot support, and balance control. Hurdles are ${telemetry.obstaclesEnabled ? "enabled; three hurdles require low, timed jumps" : "disabled; this trial uses an open track"}.`,
            "A generation contains eight trials. A trial lasts at most five seconds. Compare sample and best telemetry. Tilt is peak degrees and contacts is the fraction of time with foot support.",
            "You received numerical telemetry only. Describe a plausible reason for the fall or stability and ground it in those numbers. Do not claim to have watched a video.",
            telemetry.obstaclesEnabled
              ? "Hurdle clearance is rewarded and a collision causes a fall. The jump policy controls a low jump arc. Focus on jump when telemetry shows missed hurdles; otherwise choose balance, stride, cadence, or drive from the gait metrics."
              : "Hurdles are disabled, so do not focus on jump. Choose balance, stride, cadence, or drive from the gait metrics.",
            "Return one JSON object: observation (max 320 chars), recommendation (max 240 chars), focus (one of balance, stride, cadence, drive, jump).",
            "Focus identifies the controller parameter whose mutation range should increase. The simulator ranks candidates separately.",
          ].join(" "),
        },
        { role: "user", content: JSON.stringify(telemetry) },
      ], AbortSignal.timeout(20_000));
      response.json({ ...reviewSchema.parse(payload), provider, model: judge.model, generation: telemetry.generation });
    } catch (error) {
      const missingKey = isJudgeNotConfiguredError(error);
      response.status(missingKey ? 503 : 502).json({
        error: missingKey ? "The selected judge has no API key configured." : "The judge did not return a valid review.",
      });
    }
  });
}
