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
import { evaluationInputSchema, judgeProviderSchema } from "../domain/evaluation.js";
import type { EvaluationInput, JudgeProvider } from "../domain/evaluation.js";
import { estimateJudgeCost, evaluatePanel } from "../judges/evaluate-panel.js";
import { isJudgeNotConfiguredError, type Judge } from "../judges/judge.js";
import { runDeterministicEvaluators } from "../evaluators/deterministic.js";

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
    judgeMode: z.literal("panel").optional(),
    judgeWeights: z.partialRecord(judgeProviderSchema, z.number().min(0.001).max(1000)).optional(),
    judgeProvider: judgeProviderSchema.optional(),
    modelVersion: z.string().trim().min(1).max(120).optional(),
    candidateLatencyMs: z.number().int().min(0).max(3_600_000).optional(),
    candidateCostUsd: z.number().min(0).max(1_000_000).optional(),
  })
  .superRefine((value, context) => {
    if (value.judgeMode ? value.judgeProvider : value.judgeWeights) {
      context.addIssue({
        code: "custom",
        path: ["judgeMode"],
        message: "Choose a single judge or panel mode. Weights apply only to panel mode.",
      });
    }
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

export function registerEvaluationRoutes(app: Express, judges: Record<JudgeProvider, Judge>): void {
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
      const judge = judges[body.judgeProvider ?? config.judgeProvider];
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
        candidateLatencyMs: body.candidateLatencyMs,
        candidateCostUsd: body.candidateCostUsd,
      });

      const id = randomUUID();
      const startedAt = performance.now();
      const panelJudges = Object.values(judges);
      const judgeIdentity = body.judgeMode === "panel"
        ? { provider: "panel" as const, model: panelJudges.map(item => item.model).join(" · ") }
        : judge;
      await createEvaluationRun(id, judgeIdentity, input, {
        goldenCaseId: body.goldenCaseId,
        modelVersion: body.modelVersion,
        candidateLatencyMs: body.candidateLatencyMs,
        candidateCostUsd: body.candidateCostUsd,
      });

      try {
        if (body.judgeMode === "panel") {
          const { attempts, evaluation } = await evaluatePanel(panelJudges, input, body.judgeWeights ?? {});
          const latencyMs = Math.round(performance.now() - startedAt);
          if (!evaluation) {
            await failEvaluationRun(id, "All panel judges failed.", latencyMs, attempts);
            response.status(attempts.every(attempt => attempt.status === "failed" && !attempt.configured) ? 503 : 502)
              .json({ error: "All panel judges failed.", evaluationId: id });
            return;
          }
          const deterministicChecks = await runDeterministicEvaluators(input);
          await completeEvaluationRun(id, evaluation.result, { ...evaluation, latencyMs }, attempts, deterministicChecks);
          response.status(201).json(await getEvaluationById(id));
          return;
        }

        const judged = await judge.evaluate(input);
        const latencyMs = Math.round(performance.now() - startedAt);
        const costUsd = estimateJudgeCost(judge, judged);

        const deterministicChecks = await runDeterministicEvaluators(input);
        await completeEvaluationRun(id, judged.result, {
          latencyMs,
          inputTokens: judged.inputTokens,
          outputTokens: judged.outputTokens,
          costUsd,
        }, undefined, deterministicChecks);
        response.status(201).json(await getEvaluationById(id));
      } catch (error) {
        const latencyMs = Math.round(performance.now() - startedAt);
        const reason =
          error instanceof Error ? error.message : "Unknown judge error";
        await failEvaluationRun(id, reason, latencyMs);
        console.error("Evaluation run failed", { evaluationId: id, reason });
        response
          .status(isJudgeNotConfiguredError(error) ? 503 : 502)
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
