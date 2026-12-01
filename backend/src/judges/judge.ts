import type { EvaluationInput, JudgeProvider, JudgeResult } from "../domain/evaluation.js";

export type JudgeMetrics = {
  result: JudgeResult;
  inputTokens: number | null;
  outputTokens: number | null;
};

export interface Judge {
  readonly provider: JudgeProvider;
  readonly model: string;
  readonly inputUsdPerMillion?: number;
  readonly outputUsdPerMillion?: number;
  evaluate(input: EvaluationInput, signal?: AbortSignal): Promise<JudgeMetrics>;
}

const judgeNotConfiguredErrorName = "JudgeNotConfiguredError";

export function createJudgeNotConfiguredError(apiKeyName: string): Error {
  const error = new Error(`Configure ${apiKeyName} before submitting an evaluation.`);
  error.name = judgeNotConfiguredErrorName;
  return error;
}

export function isJudgeNotConfiguredError(error: unknown): boolean {
  return error instanceof Error && error.name === judgeNotConfiguredErrorName;
}
