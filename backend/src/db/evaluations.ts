import type {
  EvaluationInput,
  EvaluationRun,
  JudgeResult,
  JudgeAttempt,
} from "../domain/evaluation.js";
import type { DeterministicCheck } from "../domain/evaluator.js";
import { prisma } from "./client.js";

type StoredEnvelope = { aggregate?: JudgeResult | null; attempts?: JudgeAttempt[]; deterministicChecks?: DeterministicCheck[] };

type EvaluationMetrics = {
  latencyMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
};

export async function createEvaluationRun(
  id: string,
  judge: Pick<EvaluationRun, "provider" | "model">,
  input: EvaluationInput,
  metadata: { goldenCaseId?: string; modelVersion?: string; candidateLatencyMs?: number; candidateCostUsd?: number } = {},
): Promise<void> {
  await prisma.evaluationRun.create({
    data: {
      id,
      createdAt: new Date(),
      status: "running",
      provider: judge.provider,
      model: judge.model,
      goldenCaseId: metadata.goldenCaseId ?? null,
      modelVersion: metadata.modelVersion ?? null,
      candidateLatencyMs: metadata.candidateLatencyMs ?? null,
      candidateCostUsd: metadata.candidateCostUsd ?? null,
      prompt: input.prompt,
      candidateResponse: input.candidateResponse,
      referenceAnswer: input.referenceAnswer ?? null,
    },
  });
}

export async function completeEvaluationRun(
  id: string,
  result: JudgeResult,
  metrics: EvaluationMetrics,
  attempts?: JudgeAttempt[],
  deterministicChecks: DeterministicCheck[] = [],
): Promise<void> {
  const dimensions = Object.values(result.dimensions);

  await prisma.evaluationRun.update({
    where: { id },
    data: {
      status: "succeeded",
      resultJson: JSON.stringify(attempts || deterministicChecks.length
        ? { aggregate: result, attempts: attempts ?? [], deterministicChecks }
        : result),
      overallScore:
        dimensions.reduce((total, item) => total + item.score, 0) /
        dimensions.length,
      confidence:
        dimensions.reduce((total, item) => total + item.confidence, 0) /
        dimensions.length,
      latencyMs: metrics.latencyMs,
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens,
      costUsd: metrics.costUsd,
      failureReason: null,
    },
  });
}

export async function failEvaluationRun(
  id: string,
  reason: string,
  latencyMs: number,
  attempts?: JudgeAttempt[],
): Promise<void> {
  await prisma.evaluationRun.update({
    where: { id },
    data: {
      status: "failed",
      failureReason: reason,
      latencyMs,
      resultJson: attempts ? JSON.stringify({ aggregate: null, attempts }) : null,
    },
  });
}

export async function listEvaluations(
  limit: number,
  offset: number,
): Promise<EvaluationRun[]> {
  const rows = await prisma.evaluationRun.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    skip: offset,
  });

  return rows.map(toEvaluationRun);
}

export async function getEvaluationById(
  id: string,
): Promise<EvaluationRun | undefined> {
  const row = await prisma.evaluationRun.findUnique({ where: { id } });
  return row ? toEvaluationRun(row) : undefined;
}

function toEvaluationRun(row: {
  id: string;
  createdAt: Date;
  status: string;
  provider: string;
  model: string;
  goldenCaseId: string | null;
  modelVersion: string | null;
  prompt: string;
  candidateResponse: string;
  referenceAnswer: string | null;
  resultJson: string | null;
  overallScore: number | null;
  confidence: number | null;
  latencyMs: number | null;
  candidateLatencyMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  candidateCostUsd: number | null;
  failureReason: string | null;
}): EvaluationRun {
  const stored = row.resultJson === null ? null : JSON.parse(row.resultJson) as JudgeResult | StoredEnvelope;
  const envelope = stored !== null && "aggregate" in stored ? stored : null;
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    status: row.status as EvaluationRun["status"],
    provider: row.provider as EvaluationRun["provider"],
    model: row.model,
    goldenCaseId: row.goldenCaseId,
    modelVersion: row.modelVersion,
    input: {
      prompt: row.prompt,
      candidateResponse: row.candidateResponse,
      ...(row.referenceAnswer === null
        ? {}
        : { referenceAnswer: row.referenceAnswer }),
    },
    result: envelope ? envelope.aggregate ?? null : stored as JudgeResult | null,
    judgeAttempts: envelope?.attempts ?? [],
    deterministicChecks: envelope?.deterministicChecks ?? [],
    overallScore: row.overallScore,
    confidence: row.confidence,
    latencyMs: row.latencyMs,
    candidateLatencyMs: row.candidateLatencyMs,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    costUsd: row.costUsd,
    candidateCostUsd: row.candidateCostUsd,
    failureReason: row.failureReason,
  };
}
