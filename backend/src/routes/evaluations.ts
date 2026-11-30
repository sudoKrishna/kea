import { randomUUID } from "node:crypto";
import type { Express, Request, Response } from "express";
import { z } from "zod";
import { config } from "../config.js";
import {
  completeEvaluationRun,
  createEvaluationRun,
  failEvaluationRun,
  getEvaluationById,
  getGoldenCaseById,
  listEvaluations,
} from "../db/database.js";
import { evaluationInputSchema } from "../domain/evaluation.js";
import type { EvaluationInput } from "../domain/evaluation.js";
import { JudgeNotConfiguredError, type Judge } from "../judges/judge.js";

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

const evaluationRequestSchema = z
  .object({
    prompt: z.string().trim().min(1).max(12_000).optional(),
    candidateResponse: z.string().trim().min(1).max(50_000),
    referenceAnswer: z.string().trim().max(50_000).optional(),
    goldenCaseId: z.string().uuid().optional(),
    modelVersion: z.string().trim().min(1).max(120).optional(),
  })
  .superRefine((value, context) => {
    if (!value.goldenCaseId && !value.prompt) {
      context.addIssue({
        code: "custom",
        path: ["prompt"],
        message: "prompt is required unless goldenCaseId is provided",
      });
    }
    if (value.goldenCaseId && !value.modelVersion) {
      context.addIssue({
        code: "custom",
        path: ["modelVersion"],
        message: "modelVersion is required for golden case evaluations",
      });
    }
  });

export function registerEvaluationRoutes(app: Express, judge: Judge): void {
  app.post(
    "/api/v1/evaluations",
    async (request: Request, response: Response): Promise<void> => {
      const requestInput = evaluationRequestSchema.safeParse(request.body);
      if (!requestInput.success) {
        response
          .status(400)
          .json({
            error: "Invalid evaluation input",
            details: z.treeifyError(requestInput.error),
          });
        return;
      }

      const body = requestInput.data;
      const goldenCase = body.goldenCaseId
        ? await getGoldenCaseById(body.goldenCaseId)
        : undefined;
      if (body.goldenCaseId && !goldenCase) {
        response.status(404).json({ error: "Golden case not found" });
        return;
      }
      if (goldenCase && body.prompt && body.prompt !== goldenCase.prompt) {
        response
          .status(400)
          .json({ error: "prompt must match the selected golden case" });
        return;
      }
      if (
        goldenCase &&
        body.referenceAnswer &&
        body.referenceAnswer !== goldenCase.referenceAnswer
      ) {
        response
          .status(400)
          .json({
            error: "referenceAnswer must match the selected golden case",
          });
        return;
      }

      const prompt = goldenCase?.prompt ?? body.prompt;
      if (!prompt) {
        response.status(400).json({ error: "prompt is required" });
        return;
      }
      const input: EvaluationInput = evaluationInputSchema.parse({
        prompt,
        candidateResponse: body.candidateResponse,
        referenceAnswer: goldenCase?.referenceAnswer ?? body.referenceAnswer,
        goldenCaseId: body.goldenCaseId,
        modelVersion: body.modelVersion,
      });

      const id = randomUUID();
      const startedAt = performance.now();
      await createEvaluationRun(id, judge.model, input, {
        goldenCaseId: body.goldenCaseId,
        modelVersion: body.modelVersion,
      });

      try {
        const judged = await judge.evaluate(input);
        const latencyMs = Math.round(performance.now() - startedAt);
        const inputPrice = config.deepSeekInputUsdPerMillion;
        const outputPrice = config.deepSeekOutputUsdPerMillion;
        const costUsd =
          judged.inputTokens !== null &&
          judged.outputTokens !== null &&
          inputPrice !== undefined &&
          outputPrice !== undefined
            ? (judged.inputTokens * inputPrice +
                judged.outputTokens * outputPrice) /
              1_000_000
            : null;

        await completeEvaluationRun(id, judged.result, {
          latencyMs,
          inputTokens: judged.inputTokens,
          outputTokens: judged.outputTokens,
          costUsd,
        });
        response.status(201).json(await getEvaluationById(id));
      } catch (error) {
        const latencyMs = Math.round(performance.now() - startedAt);
        const reason =
          error instanceof Error ? error.message : "Unknown judge error";
        await failEvaluationRun(id, reason, latencyMs);
        console.error("Evaluation run failed", { evaluationId: id, reason });
        response
          .status(error instanceof JudgeNotConfiguredError ? 503 : 502)
          .json({
            error: "Evaluation could not be completed",
            evaluationId: id,
          });
      }
    },
  );

  app.get(
    "/api/v1/evaluations",
    async (request: Request, response: Response): Promise<void> => {
      const query = listQuerySchema.safeParse(request.query);
      if (!query.success) {
        response
          .status(400)
          .json({
            error: "Invalid pagination",
            details: z.treeifyError(query.error),
          });
        return;
      }
      response.json({
        items: await listEvaluations(query.data.limit, query.data.offset),
      });
    },
  );

  app.get(
    "/api/v1/evaluations/:id",
    async (
      request: Request<{ id: string }>,
      response: Response,
    ): Promise<void> => {
      const evaluation = await getEvaluationById(request.params.id);
      if (!evaluation) {
        response.status(404).json({ error: "Evaluation not found" });
        return;
      }
      response.json(evaluation);
    },
  );
}
