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

      return {
        goldenCaseId,
        caseName: caseNames.get(goldenCaseId) ?? goldenCaseId,
        baselineEvaluationId: baseline.id,
        candidateEvaluationId: candidate.id,
        baselineScore,
        candidateScore,
        scoreDelta,
        regressed:
          input.scoreDropThreshold === 0
            ? scoreDelta < 0
            : scoreDelta <= -input.scoreDropThreshold,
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
  const status: RegressionStatus =
    comparisons.length === 0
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
    comparisons,
  };

  await prisma.regressionRun.create({
    data: {
      id: result.id,
      createdAt,
      baselineVersion: result.baselineVersion,
      candidateVersion: result.candidateVersion,
      scoreDropThreshold: result.scoreDropThreshold,
      status: result.status,
      comparedCases: result.comparedCases,
      uncoveredCases: result.uncoveredCases,
      regressionCount: result.regressionCount,
      baselineAverage: result.baselineAverage,
      candidateAverage: result.candidateAverage,
      averageDelta: result.averageDelta,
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
  status: string;
  comparedCases: number;
  uncoveredCases: number;
  regressionCount: number;
  baselineAverage: number | null;
  candidateAverage: number | null;
  averageDelta: number | null;
}): RegressionRun {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    baselineVersion: row.baselineVersion,
    candidateVersion: row.candidateVersion,
    scoreDropThreshold: row.scoreDropThreshold,
    status: row.status as RegressionStatus,
    comparedCases: row.comparedCases,
    uncoveredCases: row.uncoveredCases,
    regressionCount: row.regressionCount,
    baselineAverage: row.baselineAverage,
    candidateAverage: row.candidateAverage,
    averageDelta: row.averageDelta,
  };
}

function average(values: number[]): number | null {
  return values.length === 0
    ? null
    : values.reduce((total, value) => total + value, 0) / values.length;
}
