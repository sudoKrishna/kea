import { randomUUID } from "node:crypto";
import type {
  CreateRegression,
  RegressionComparison,
  RegressionRun,
  RegressionStatus,
} from "../domain/regression.js";
import type { Judge } from "../judges/judge.js";
import { listGoldenCases } from "./golden-cases.js";
import { prisma } from "./client.js";

export async function createRegressionRun(
  input: CreateRegression,
  judge: Pick<Judge, "provider" | "model">,
): Promise<RegressionRun> {
  const goldenCases = await listGoldenCases(10_000, 0);
  const [baselineRuns, candidateRuns] = await Promise.all([
    getLatestRunsByVersion(input.baselineVersion, judge),
    getLatestRunsByVersion(input.candidateVersion, judge),
  ]);
  const caseNames = new Map(goldenCases.map((item) => [item.id, item.name]));
  const sharedCaseIds = [...baselineRuns.keys()].filter((id) =>
    candidateRuns.has(id),
  );

  const comparisons: RegressionComparison[] = sharedCaseIds.map(
    (goldenCaseId) => {
      const baseline = baselineRuns.get(goldenCaseId)!;
      const candidate = candidateRuns.get(goldenCaseId)!;
      const baselineScore = baseline.overallScore ?? 0;
      const candidateScore = candidate.overallScore ?? 0;
      const scoreDelta = candidateScore - baselineScore;
      const qualityRegressed = input.scoreDropThreshold === 0
        ? scoreDelta < 0
        : scoreDelta <= -input.scoreDropThreshold;
      const costRegressed = input.maxCostIncreasePercent !== undefined && exceedsIncrease(baseline.candidateCostUsd, candidate.candidateCostUsd, input.maxCostIncreasePercent);
      const latencyRegressed = input.maxLatencyIncreasePercent !== undefined && exceedsIncrease(baseline.candidateLatencyMs, candidate.candidateLatencyMs, input.maxLatencyIncreasePercent);

      return {
        goldenCaseId,
        caseName: caseNames.get(goldenCaseId) ?? goldenCaseId,
        baselineEvaluationId: baseline.id,
        candidateEvaluationId: candidate.id,
        baselineScore,
        candidateScore,
        scoreDelta,
        regressed: qualityRegressed || costRegressed || latencyRegressed,
        qualityRegressed,
        costRegressed,
        latencyRegressed,
        baselineLatencyMs: baseline.candidateLatencyMs,
        candidateLatencyMs: candidate.candidateLatencyMs,
        baselineCostUsd: baseline.candidateCostUsd,
        candidateCostUsd: candidate.candidateCostUsd,
      };
    },
  );

  const baselineAverage = average(
    comparisons.map((item) => item.baselineScore),
  );
  const candidateAverage = average(
    comparisons.map((item) => item.candidateScore),
  );
  const regressionCount = comparisons.filter((item) => item.regressed).length;
  const latencyPairs = comparisons.filter((item) => item.baselineLatencyMs !== null && item.candidateLatencyMs !== null);
  const costPairs = comparisons.filter((item) => item.baselineCostUsd !== null && item.candidateCostUsd !== null);
  const baselineAvgLatencyMs = average(latencyPairs.map((item) => item.baselineLatencyMs!));
  const candidateAvgLatencyMs = average(latencyPairs.map((item) => item.candidateLatencyMs!));
  const baselineAvgCostUsd = average(costPairs.map((item) => item.baselineCostUsd!));
  const candidateAvgCostUsd = average(costPairs.map((item) => item.candidateCostUsd!));
  const metricsIncomplete = (input.maxLatencyIncreasePercent !== undefined && latencyPairs.length < comparisons.length)
    || (input.maxCostIncreasePercent !== undefined && costPairs.length < comparisons.length);
  const status: RegressionStatus =
    comparisons.length === 0 || metricsIncomplete
      ? "incomplete"
      : regressionCount > 0
        ? "regressed"
        : "passed";
  const createdAt = new Date();
  const result: RegressionRun = {
    id: randomUUID(),
    createdAt: createdAt.toISOString(),
    baselineVersion: input.baselineVersion,
    candidateVersion: input.candidateVersion,
    scoreDropThreshold: input.scoreDropThreshold,
    maxCostIncreasePercent: input.maxCostIncreasePercent ?? null,
    maxLatencyIncreasePercent: input.maxLatencyIncreasePercent ?? null,
    status,
    comparedCases: comparisons.length,
    uncoveredCases: Math.max(0, goldenCases.length - comparisons.length),
    regressionCount,
    baselineAverage,
    candidateAverage,
    averageDelta:
      baselineAverage === null || candidateAverage === null
        ? null
        : candidateAverage - baselineAverage,
    baselineAvgLatencyMs,
    candidateAvgLatencyMs,
    baselineAvgCostUsd,
    candidateAvgCostUsd,
    comparisons,
  };

  await prisma.regressionRun.create({
    data: {
      id: result.id,
      createdAt,
      baselineVersion: result.baselineVersion,
      candidateVersion: result.candidateVersion,
      scoreDropThreshold: result.scoreDropThreshold,
      maxCostIncreasePercent: result.maxCostIncreasePercent,
      maxLatencyIncreasePercent: result.maxLatencyIncreasePercent,
      status: result.status,
      comparedCases: result.comparedCases,
      uncoveredCases: result.uncoveredCases,
      regressionCount: result.regressionCount,
      baselineAverage: result.baselineAverage,
      candidateAverage: result.candidateAverage,
      averageDelta: result.averageDelta,
      baselineAvgLatencyMs: result.baselineAvgLatencyMs,
      candidateAvgLatencyMs: result.candidateAvgLatencyMs,
      baselineAvgCostUsd: result.baselineAvgCostUsd,
      candidateAvgCostUsd: result.candidateAvgCostUsd,
      comparisons: {
        create: comparisons.map((item) => ({
          goldenCaseId: item.goldenCaseId,
          caseName: item.caseName,
          baselineEvaluationId: item.baselineEvaluationId,
          candidateEvaluationId: item.candidateEvaluationId,
          baselineScore: item.baselineScore,
          candidateScore: item.candidateScore,
          scoreDelta: item.scoreDelta,
          regressed: item.regressed,
          qualityRegressed: item.qualityRegressed,
          costRegressed: item.costRegressed,
          latencyRegressed: item.latencyRegressed,
          baselineLatencyMs: item.baselineLatencyMs,
          candidateLatencyMs: item.candidateLatencyMs,
          baselineCostUsd: item.baselineCostUsd,
          candidateCostUsd: item.candidateCostUsd,
        })),
      },
    },
  });

  return result;
}

export async function listRegressionRuns(
  limit: number,
  offset: number,
): Promise<RegressionRun[]> {
  const rows = await prisma.regressionRun.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    skip: offset,
  });

  return rows.map(toRegressionRun);
}

export async function getRegressionRunById(
  id: string,
): Promise<RegressionRun | undefined> {
  const row = await prisma.regressionRun.findUnique({
    where: { id },
    include: { comparisons: { orderBy: { caseName: "asc" } } },
  });
  if (!row) return undefined;

  return {
    ...toRegressionRun(row),
    comparisons: row.comparisons.map((item) => ({
      goldenCaseId: item.goldenCaseId,
      caseName: item.caseName,
      baselineEvaluationId: item.baselineEvaluationId,
      candidateEvaluationId: item.candidateEvaluationId,
      baselineScore: item.baselineScore,
      candidateScore: item.candidateScore,
      scoreDelta: item.scoreDelta,
      regressed: item.regressed,
      qualityRegressed: item.qualityRegressed,
      costRegressed: item.costRegressed,
      latencyRegressed: item.latencyRegressed,
      baselineLatencyMs: item.baselineLatencyMs,
      candidateLatencyMs: item.candidateLatencyMs,
      baselineCostUsd: item.baselineCostUsd,
      candidateCostUsd: item.candidateCostUsd,
    })),
  };
}

async function getLatestRunsByVersion(
  version: string,
  judge: Pick<Judge, "provider" | "model">,
) {
  const runs = await prisma.evaluationRun.findMany({
    where: {
      status: "succeeded",
      modelVersion: version,
      provider: judge.provider,
      model: judge.model,
      goldenCaseId: { not: null },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const latestByCase = new Map<string, (typeof runs)[number]>();

  for (const run of runs) {
    if (run.goldenCaseId && !latestByCase.has(run.goldenCaseId)) {
      latestByCase.set(run.goldenCaseId, run);
    }
  }

  return latestByCase;
}

function toRegressionRun(row: {
  id: string;
  createdAt: Date;
  baselineVersion: string;
  candidateVersion: string;
  scoreDropThreshold: number;
  maxCostIncreasePercent: number | null;
  maxLatencyIncreasePercent: number | null;
  status: string;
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
}): RegressionRun {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    baselineVersion: row.baselineVersion,
    candidateVersion: row.candidateVersion,
    scoreDropThreshold: row.scoreDropThreshold,
    maxCostIncreasePercent: row.maxCostIncreasePercent,
    maxLatencyIncreasePercent: row.maxLatencyIncreasePercent,
    status: row.status as RegressionStatus,
    comparedCases: row.comparedCases,
    uncoveredCases: row.uncoveredCases,
    regressionCount: row.regressionCount,
    baselineAverage: row.baselineAverage,
    candidateAverage: row.candidateAverage,
    averageDelta: row.averageDelta,
    baselineAvgLatencyMs: row.baselineAvgLatencyMs,
    candidateAvgLatencyMs: row.candidateAvgLatencyMs,
    baselineAvgCostUsd: row.baselineAvgCostUsd,
    candidateAvgCostUsd: row.candidateAvgCostUsd,
  };
}

function average(values: number[]): number | null {
  return values.length === 0
    ? null
    : values.reduce((total, value) => total + value, 0) / values.length;
}

function exceedsIncrease(baseline: number | null, candidate: number | null, thresholdPercent: number): boolean {
  if (baseline === null || candidate === null) return false;
  if (baseline <= 0) return candidate > baseline;
  return ((candidate - baseline) / baseline) * 100 > thresholdPercent;
}
