import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import type { EvaluationInput, EvaluationRun, JudgeResult } from "../domain/evaluation.js";
import type { CreateGoldenCase, GoldenCase } from "../domain/golden-case.js";
import type {
  CreateRegression,
  RegressionComparison,
  RegressionRun,
  RegressionStatus,
} from "../domain/regression.js";

export class EvaluationDatabase {
  private readonly database: PrismaClient;

  constructor(databasePath?: string) {
    // DATABASE_URL is also used by Prisma migrations. The optional path keeps the
    // previous constructor signature while the Prisma datasource owns the connection.
    if (!process.env.DATABASE_URL) {
      const absolutePath = resolve(process.cwd(), databasePath ?? "./data/kea.sqlite");
      process.env.DATABASE_URL = "file:" + absolutePath;
    }
    this.database = new PrismaClient();
  }

  async createGoldenCase(id: string, input: CreateGoldenCase): Promise<GoldenCase> {
    const row = await this.database.goldenCase.create({
      data: { id, ...input, tagsJson: JSON.stringify(input.tags), createdAt: new Date() },
    });
    return toGoldenCase(row);
  }

  async listGoldenCases(limit: number, offset: number): Promise<GoldenCase[]> {
    const rows = await this.database.goldenCase.findMany({
      orderBy: { createdAt: "desc" }, take: limit, skip: offset,
    });
    return rows.map(toGoldenCase);
  }

  async getGoldenCase(id: string): Promise<GoldenCase | undefined> {
    const row = await this.database.goldenCase.findUnique({ where: { id } });
    return row ? toGoldenCase(row) : undefined;
  }

  async createRun(
    id: string,
    model: string,
    input: EvaluationInput,
    metadata: { goldenCaseId?: string; modelVersion?: string } = {},
  ): Promise<void> {
    await this.database.evaluationRun.create({
      data: {
        id, createdAt: new Date(), status: "running", provider: "deepseek", model,
        goldenCaseId: metadata.goldenCaseId ?? null,
        modelVersion: metadata.modelVersion ?? null,
        prompt: input.prompt, candidateResponse: input.candidateResponse,
        referenceAnswer: input.referenceAnswer ?? null,
      },
    });
  }

  async completeRun(
    id: string,
    result: JudgeResult,
    metrics: { latencyMs: number; inputTokens: number | null; outputTokens: number | null; costUsd: number | null },
  ): Promise<void> {
    const dimensions = Object.values(result.dimensions);
    await this.database.evaluationRun.update({
      where: { id },
      data: {
        status: "succeeded", resultJson: JSON.stringify(result),
        overallScore: dimensions.reduce((sum, value) => sum + value.score, 0) / dimensions.length,
        confidence: dimensions.reduce((sum, value) => sum + value.confidence, 0) / dimensions.length,
        latencyMs: metrics.latencyMs, inputTokens: metrics.inputTokens,
        outputTokens: metrics.outputTokens, costUsd: metrics.costUsd, failureReason: null,
      },
    });
  }

  async failRun(id: string, reason: string, latencyMs: number): Promise<void> {
    await this.database.evaluationRun.update({
      where: { id }, data: { status: "failed", failureReason: reason, latencyMs },
    });
  }

  async listRuns(limit: number, offset: number): Promise<EvaluationRun[]> {
    const rows = await this.database.evaluationRun.findMany({
      orderBy: { createdAt: "desc" }, take: limit, skip: offset,
    });
    return rows.map(toEvaluationRun);
  }

  async getRun(id: string): Promise<EvaluationRun | undefined> {
    const row = await this.database.evaluationRun.findUnique({ where: { id } });
    return row ? toEvaluationRun(row) : undefined;
  }

  async createRegression(input: CreateRegression): Promise<RegressionRun> {
    const cases = await this.listGoldenCases(10_000, 0);
    const [baseline, candidate] = await Promise.all([
      this.latestRunsForVersion(input.baselineVersion),
      this.latestRunsForVersion(input.candidateVersion),
    ]);
    const caseNames = new Map(cases.map((item) => [item.id, item.name]));
    const comparableIds = [...baseline.keys()].filter((id) => candidate.has(id));
    const comparisons: RegressionComparison[] = comparableIds.map((goldenCaseId) => {
      const baselineRun = baseline.get(goldenCaseId)!;
      const candidateRun = candidate.get(goldenCaseId)!;
      const baselineScore = baselineRun.overallScore ?? 0;
      const candidateScore = candidateRun.overallScore ?? 0;
      const scoreDelta = candidateScore - baselineScore;
      return {
        goldenCaseId, caseName: caseNames.get(goldenCaseId) ?? goldenCaseId,
        baselineEvaluationId: baselineRun.id, candidateEvaluationId: candidateRun.id,
        baselineScore, candidateScore, scoreDelta,
        regressed: input.scoreDropThreshold === 0
          ? scoreDelta < 0
          : scoreDelta <= -input.scoreDropThreshold,
      };
    });
    const baselineAverage = average(comparisons.map((item) => item.baselineScore));
    const candidateAverage = average(comparisons.map((item) => item.candidateScore));
    const regressionCount = comparisons.filter((item) => item.regressed).length;
    const status: RegressionStatus = comparisons.length === 0
      ? "incomplete" : regressionCount > 0 ? "regressed" : "passed";
    const result: RegressionRun = {
      id: randomUUID(), createdAt: new Date().toISOString(),
      baselineVersion: input.baselineVersion, candidateVersion: input.candidateVersion,
      scoreDropThreshold: input.scoreDropThreshold, status,
      comparedCases: comparisons.length,
      uncoveredCases: Math.max(0, cases.length - comparisons.length),
      regressionCount, baselineAverage, candidateAverage,
      averageDelta: baselineAverage === null || candidateAverage === null
        ? null : candidateAverage - baselineAverage,
      comparisons,
    };

    await this.database.regressionRun.create({
      data: {
        id: result.id, createdAt: new Date(result.createdAt),
        baselineVersion: result.baselineVersion, candidateVersion: result.candidateVersion,
        scoreDropThreshold: result.scoreDropThreshold, status: result.status,
        comparedCases: result.comparedCases, uncoveredCases: result.uncoveredCases,
        regressionCount: result.regressionCount, baselineAverage: result.baselineAverage,
        candidateAverage: result.candidateAverage, averageDelta: result.averageDelta,
        comparisons: {
          create: comparisons.map((item) => ({
            goldenCaseId: item.goldenCaseId, caseName: item.caseName,
            baselineEvaluationId: item.baselineEvaluationId,
            candidateEvaluationId: item.candidateEvaluationId,
            baselineScore: item.baselineScore, candidateScore: item.candidateScore,
            scoreDelta: item.scoreDelta, regressed: item.regressed,
          })),
        },
      },
    });
    return result;
  }

  async listRegressions(limit: number, offset: number): Promise<RegressionRun[]> {
    const rows = await this.database.regressionRun.findMany({
      orderBy: { createdAt: "desc" }, take: limit, skip: offset,
    });
    return rows.map(toRegressionRun);
  }

  async getRegression(id: string): Promise<RegressionRun | undefined> {
    const row = await this.database.regressionRun.findUnique({
      where: { id }, include: { comparisons: { orderBy: { caseName: "asc" } } },
    });
    if (!row) return undefined;
    return {
      ...toRegressionRun(row),
      comparisons: row.comparisons.map((item) => ({
        goldenCaseId: item.goldenCaseId, caseName: item.caseName,
        baselineEvaluationId: item.baselineEvaluationId,
        candidateEvaluationId: item.candidateEvaluationId,
        baselineScore: item.baselineScore, candidateScore: item.candidateScore,
        scoreDelta: item.scoreDelta, regressed: item.regressed,
      })),
    };
  }

  private async latestRunsForVersion(version: string) {
    const rows = await this.database.evaluationRun.findMany({
      where: { status: "succeeded", modelVersion: version, goldenCaseId: { not: null } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const latest = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      if (row.goldenCaseId && !latest.has(row.goldenCaseId)) latest.set(row.goldenCaseId, row);
    }
    return latest;
  }

  async close(): Promise<void> {
    await this.database.$disconnect();
  }
}

function toGoldenCase(row: { id: string; name: string; prompt: string; referenceAnswer: string; tagsJson: string; createdAt: Date }): GoldenCase {
  return {
    id: row.id, name: row.name, prompt: row.prompt,
    referenceAnswer: row.referenceAnswer,
    tags: JSON.parse(row.tagsJson) as string[],
    createdAt: row.createdAt.toISOString(),
  };
}

function toRegressionRun(row: {
  id: string; createdAt: Date; baselineVersion: string; candidateVersion: string;
  scoreDropThreshold: number; status: string; comparedCases: number; uncoveredCases: number;
  regressionCount: number; baselineAverage: number | null; candidateAverage: number | null;
  averageDelta: number | null;
}): RegressionRun {
  return {
    id: row.id, createdAt: row.createdAt.toISOString(),
    baselineVersion: row.baselineVersion, candidateVersion: row.candidateVersion,
    scoreDropThreshold: row.scoreDropThreshold, status: row.status as RegressionStatus,
    comparedCases: row.comparedCases, uncoveredCases: row.uncoveredCases,
    regressionCount: row.regressionCount, baselineAverage: row.baselineAverage,
    candidateAverage: row.candidateAverage, averageDelta: row.averageDelta,
  };
}

function average(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function toEvaluationRun(row: {
  id: string; createdAt: Date; status: string; provider: string; model: string;
  goldenCaseId: string | null; modelVersion: string | null; prompt: string;
  candidateResponse: string; referenceAnswer: string | null; resultJson: string | null;
  overallScore: number | null; confidence: number | null; latencyMs: number | null;
  inputTokens: number | null; outputTokens: number | null; costUsd: number | null;
  failureReason: string | null;
}): EvaluationRun {
  return {
    id: row.id, createdAt: row.createdAt.toISOString(),
    status: row.status as EvaluationRun["status"],
    provider: row.provider as EvaluationRun["provider"], model: row.model,
    goldenCaseId: row.goldenCaseId, modelVersion: row.modelVersion,
    input: {
      prompt: row.prompt, candidateResponse: row.candidateResponse,
      ...(row.referenceAnswer === null ? {} : { referenceAnswer: row.referenceAnswer }),
      ...(row.goldenCaseId === null ? {} : { goldenCaseId: row.goldenCaseId }),
      ...(row.modelVersion === null ? {} : { modelVersion: row.modelVersion }),
    },
    result: row.resultJson === null ? null : JSON.parse(row.resultJson) as JudgeResult,
    overallScore: row.overallScore, confidence: row.confidence, latencyMs: row.latencyMs,
    inputTokens: row.inputTokens, outputTokens: row.outputTokens,
    costUsd: row.costUsd, failureReason: row.failureReason,
  };
}
