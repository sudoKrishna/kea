import type { Express } from "express";
import { z } from "zod";
import { runBenchmark } from "../benchmark/run.js";
import { config } from "../config.js";
import { benchmarkProviders } from "../domain/benchmark.js";
import type { createJudges } from "../judges/providers.js";

const historyTurn = z.object({
  prompt: z.string().trim().min(1).max(4_000),
  answers: z.partialRecord(z.enum(benchmarkProviders), z.string().max(4_000)),
});
const requestSchema = z.object({
  prompt: z.string().trim().min(1).max(4_000),
  history: z.array(historyTurn).max(6).default([]),
});

export function registerBenchmarkRoutes(
  app: Express,
  judges: ReturnType<typeof createJudges>,
) {
  const models = benchmarkProviders.map((provider) => judges[provider]);
  const active = new Set<string>();

  app.get("/api/v1/benchmark/models", (_request, response) => {
    response.json({
      models: models.map(({ provider, model, configured }) => ({
        provider,
        model,
        configured,
      })),
    });
  });

  app.post("/api/v1/benchmark/turns", async (request, response) => {
    if (request.get("origin") && request.get("origin") !== config.webOrigin) {
      response
        .status(403)
        .json({ error: "This origin cannot start a benchmark." });
      return;
    }
    const parsed = requestSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error:
          "Enter a question of 1–4,000 characters with at most six prior turns.",
      });
      return;
    }
    if (!models.some((model) => model.configured)) {
      response.status(503).json({
        error: "No benchmark models have API credentials configured.",
      });
      return;
    }
    const client = request.ip ?? "local";
    if (active.has(client) || active.size >= 3) {
      response.status(429).json({
        error: "A benchmark is already running. Try again when it finishes.",
      });
      return;
    }
    const controller = new AbortController();
    const cancel = () => controller.abort();
    active.add(client);
    response.on("close", cancel);
    try {
      const turn = await runBenchmark(
        models,
        parsed.data.prompt,
        parsed.data.history,
        controller.signal,
      );
      if (!controller.signal.aborted) response.json(turn);
    } catch {
      if (!controller.signal.aborted)
        response
          .status(502)
          .json({ error: "Could not complete the benchmark." });
    } finally {
      active.delete(client);
      response.off("close", cancel);
    }
  });
}
