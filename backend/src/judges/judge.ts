import type { EvaluationInput, JudgeResult } from "../domain/evaluation.js";

export type JudgeMetrics = {
  result: JudgeResult;
  inputTokens: number | null;
  outputTokens: number | null;
};

export interface Judge {
  readonly provider: string;
  readonly model: string;
  evaluate(input: EvaluationInput): Promise<JudgeMetrics>;
}

export class JudgeNotConfiguredError extends Error {
  constructor() {
    super("Configure DEEPSEEK_API_KEY before submitting an evaluation.");
    this.name = "JudgeNotConfiguredError";
  }
}
