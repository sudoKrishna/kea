import { randomUUID } from "node:crypto";
import type { Express, Request, Response } from "express";
import { z } from "zod";
import { config } from "../config.js";
import { EvaluationDatabase } from "../db/database.js";
import { evaluationInputSchema } from "../domain/evaluation.js";
import { JudgeNotConfiguredError, type Judge } from "../judges/judge.js";

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

export function registerEvaluationRoutes(app: Express, database: EvaluationDatabase, judge: Judge): void {
  app.post("/api/v1/evaluations", async (request: Request, response: Response): Promise<void> => {
    const input = evaluationInputSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json({ error: "Invalid evaluation input", details: z.treeifyError(input.error) });
      return;
    }

    const id = randomUUID();
    const startedAt = performance.now();
    database.createRun(id, judge.model, input.data);

    try {
      const judged = await judge.evaluate(input.data);
      const latencyMs = Math.round(performance.now() - startedAt);
      const inputPrice = config.deepSeekInputUsdPerMillion;
      const outputPrice = config.deepSeekOutputUsdPerMillion;
      const costUsd =
        judged.inputTokens !== null && judged.outputTokens !== null &&
        inputPrice !== undefined && outputPrice !== undefined
          ? (judged.inputTokens * inputPrice + judged.outputTokens * outputPrice) / 1_000_000
          : null;

      database.completeRun(id, judged.result, {
        latencyMs,
        inputTokens: judged.inputTokens,
        outputTokens: judged.outputTokens,
        costUsd,
      });
      response.status(201).json(database.getRun(id));
    } catch (error) {
      const latencyMs = Math.round(performance.now() - startedAt);
      const reason = error instanceof Error ? error.message : "Unknown judge error";
      database.failRun(id, reason, latencyMs);
      console.error("Evaluation run failed", { evaluationId: id, reason });
      response.status(error instanceof JudgeNotConfiguredError ? 503 : 502).json({
        error: "Evaluation could not be completed",
        evaluationId: id,
      });
    }
  });

  app.get("/api/v1/evaluations", (request: Request, response: Response): void => {
    const query = listQuerySchema.safeParse(request.query);
    if (!query.success) {
      response.status(400).json({ error: "Invalid pagination", details: z.treeifyError(query.error) });
      return;
    }
    response.json({ items: database.listRuns(query.data.limit, query.data.offset) });
  });

  app.get("/api/v1/evaluations/:id", (request: Request<{ id: string }>, response: Response): void => {
    const evaluation = database.getRun(request.params.id);
    if (!evaluation) {
      response.status(404).json({ error: "Evaluation not found" });
      return;
    }
    response.json(evaluation);
  });
}
