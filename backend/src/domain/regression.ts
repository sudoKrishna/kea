import { z } from "zod";
import { judgeProviderSchema } from "./evaluation.js";

export const createRegressionSchema = z.object({
  baselineVersion: z.string().trim().min(1).max(120),
  candidateVersion: z.string().trim().min(1).max(120),
  judgeProvider: judgeProviderSchema.optional(),
  scoreDropThreshold: z.number().min(0).max(4).default(0.25),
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
};

export type RegressionRun = {
  id: string;
  createdAt: string;
  baselineVersion: string;
  candidateVersion: string;
  scoreDropThreshold: number;
  status: RegressionStatus;
  comparedCases: number;
  uncoveredCases: number;
  regressionCount: number;
  baselineAverage: number | null;
  candidateAverage: number | null;
  averageDelta: number | null;
  comparisons?: RegressionComparison[];
};
