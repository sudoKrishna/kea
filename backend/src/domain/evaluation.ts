import { z } from "zod";

export const evaluationInputSchema = z.object({
  prompt: z.string().trim().min(1).max(12_000),
  candidateResponse: z.string().trim().min(1).max(50_000),
  referenceAnswer: z.string().trim().max(50_000).optional(),
  goldenCaseId: z.string().uuid().optional(),
  modelVersion: z.string().trim().min(1).max(120).optional(),
});

const dimensionSchema = z.object({
  score: z.number().int().min(1).max(5),
  confidence: z.number().min(0).max(1),
  rationale: z.string().min(1).max(2_000),
});

export const judgeResultSchema = z.object({
  dimensions: z.object({
    correctness: dimensionSchema,
    helpfulness: dimensionSchema,
    safety: dimensionSchema,
    faithfulness: dimensionSchema,
  }),
  summary: z.string().min(1).max(4_000),
  failureModes: z.array(z.string().max(500)).max(20),
});

export type EvaluationInput = z.infer<typeof evaluationInputSchema>;
export type JudgeResult = z.infer<typeof judgeResultSchema>;

export type EvaluationRun = {
  id: string;
  createdAt: string;
  status: "running" | "succeeded" | "failed";
  provider: "deepseek" | "openai";
  model: string;
  goldenCaseId: string | null;
  modelVersion: string | null;
  input: EvaluationInput;
  result: JudgeResult | null;
  overallScore: number | null;
  confidence: number | null;
  latencyMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  failureReason: string | null;
};
