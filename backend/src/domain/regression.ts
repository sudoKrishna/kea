import { z } from "zod";
import { judgeProviderSchema } from "./evaluation.js";

export const createRegressionSchema = z.object({
  baselineVersion: z.string().trim().min(1).max(120),
  candidateVersion: z.string().trim().min(1).max(120),
  judgeProvider: judgeProviderSchema.optional(),
  scoreDropThreshold: z.number().min(0).max(4).default(0.25),
  maxCostIncreasePercent: z.number().min(0).max(10_000).optional(),
  maxLatencyIncreasePercent: z.number().min(0).max(10_000).optional(),
});

export type CreateRegression = z.infer<typeof createRegressionSchema>;

export type RegressionStatus = "passed" | "regressed" | "incomplete";

export type RegressionComparison = {
  goldenCaseId: string;
  caseName: string;
  baselineEvaluationId: string;
  candidateEvaluationId: string;
  baselineScore: number;
  candidateScore: number;
  scoreDelta: number;
  regressed: boolean;
  qualityRegressed: boolean;
  costRegressed: boolean;
  latencyRegressed: boolean;
  baselineLatencyMs: number | null;
  candidateLatencyMs: number | null;
  baselineCostUsd: number | null;
  candidateCostUsd: number | null;
};

export type RegressionRun = {
  id: string;
  createdAt: string;
  baselineVersion: string;
  candidateVersion: string;
  scoreDropThreshold: number;
  maxCostIncreasePercent: number | null;
  maxLatencyIncreasePercent: number | null;
  status: RegressionStatus;
  comparedCases: number;
  uncoveredCases: number;
  regressionCount: number;
  baselineAverage: number | null;
  candidateAverage: number | null;
  averageDelta: number | null;
  baselineAvgLatencyMs: number | null;
  candidateAvgLatencyMs: number | null;
  baselineAvgCostUsd: number | null;
  candidateAvgCostUsd: number | null;
  comparisons?: RegressionComparison[];
};
