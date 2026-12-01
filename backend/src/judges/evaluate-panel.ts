import type { EvaluationInput, JudgeAttempt, JudgeProvider, JudgeResult } from "../domain/evaluation.js";
import { isJudgeNotConfiguredError, type Judge, type JudgeMetrics } from "./judge.js";

export function estimateJudgeCost(judge: Judge, metrics: Pick<JudgeMetrics, "inputTokens" | "outputTokens">): number | null {
  const { inputUsdPerMillion, outputUsdPerMillion } = judge;
  const { inputTokens, outputTokens } = metrics;
  if (inputTokens === null || outputTokens === null ||
      inputUsdPerMillion === undefined || outputUsdPerMillion === undefined) return null;
  return (inputTokens * inputUsdPerMillion + outputTokens * outputUsdPerMillion) / 1_000_000;
}

export async function evaluatePanel(
  judges: Judge[],
  input: EvaluationInput,
  weights: Partial<Record<JudgeProvider, number>>,
) {
  const attempts = await Promise.all(judges.map(async (judge): Promise<JudgeAttempt> => {
    const { provider, model } = judge;
    const weight = weights[provider] ?? 1;
    const startedAt = performance.now();
    try {
      const metrics = await judge.evaluate(input, AbortSignal.timeout(45_000));
      return {
        provider, model, weight, status: "succeeded",
        ...metrics,
        latencyMs: Math.round(performance.now() - startedAt),
        costUsd: estimateJudgeCost(judge, metrics),
      };
    } catch (error) {
      const configured = !isJudgeNotConfiguredError(error);
      return {
        provider, model, weight, status: "failed",
        latencyMs: Math.round(performance.now() - startedAt),
        configured,
        reason: configured ? "Judge request or response validation failed." : "API key is missing.",
      };
    }
  }));

  const successes = attempts.filter(attempt => attempt.status === "succeeded");
  if (!successes.length) return { attempts, evaluation: null };

  const totalWeight = successes.reduce((sum, attempt) => sum + attempt.weight, 0);
  function combineDimension(key: keyof JudgeResult["dimensions"]) {
    const votes = successes.map(attempt => ({
      weight: attempt.weight / totalWeight,
      vote: attempt.result.dimensions[key],
    }));
    return {
      score: votes.reduce((sum, { weight, vote }) => sum + weight * vote.score, 0),
      confidence: votes.reduce((sum, { weight, vote }) => sum + weight * vote.confidence, 0),
      rationale: "See individual judge rationales.",
    };
  }

  function totalMetric(key: "inputTokens" | "outputTokens" | "costUsd"): number | null {
    if (successes.length !== attempts.length || successes.some(attempt => attempt[key] === null)) return null;
    return successes.reduce((sum, attempt) => sum + (attempt[key] ?? 0), 0);
  }

  const result: JudgeResult = {
    dimensions: {
      correctness: combineDimension("correctness"),
      helpfulness: combineDimension("helpfulness"),
      safety: combineDimension("safety"),
      faithfulness: combineDimension("faithfulness"),
    },
    summary: `${successes.length} of ${attempts.length} judges scored this response.`,
    failureModes: [...new Set(successes.flatMap(attempt => attempt.result.failureModes))].slice(0, 20),
  };
  return {
    attempts,
    evaluation: {
      result,
      inputTokens: totalMetric("inputTokens"),
      outputTokens: totalMetric("outputTokens"),
      costUsd: totalMetric("costUsd"),
    },
  };
}
