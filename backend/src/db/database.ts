import { mkdirSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import Database from "better-sqlite3";
import type { EvaluationInput, EvaluationRun, JudgeResult } from "../domain/evaluation.js";
import type { CreateGoldenCase, GoldenCase } from "../domain/golden-case.js";
import type {
  CreateRegression,
  RegressionComparison,
  RegressionRun,
  RegressionStatus,
} from "../domain/regression.js";
import { randomUUID } from "node:crypto";

type EvaluationRow = {
  id: string;
  created_at: string;
  status: EvaluationRun["status"];
  provider: EvaluationRun["provider"];
  model: string;
  golden_case_id: string | null;
  model_version: string | null;
  prompt: string;
  candidate_response: string;
  reference_answer: string | null;
  result_json: string | null;
  overall_score: number | null;
  confidence: number | null;
  latency_ms: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cost_usd: number | null;
  failure_reason: string | null;
};

export class EvaluationDatabase {
  private readonly database: Database.Database;

  constructor(databasePath: string) {
    const absolutePath = isAbsolute(databasePath) ? databasePath : resolve(process.cwd(), databasePath);
    mkdirSync(dirname(absolutePath), { recursive: true });
    this.database = new Database(absolutePath);
    this.database.pragma("journal_mode = WAL");
    this.database.pragma("foreign_keys = ON");
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS golden_cases (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        prompt TEXT NOT NULL,
        reference_answer TEXT NOT NULL,
        tags_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS evaluation_runs (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        golden_case_id TEXT,
        model_version TEXT,
        prompt TEXT NOT NULL,
        candidate_response TEXT NOT NULL,
        reference_answer TEXT,
        result_json TEXT,
        overall_score REAL,
        confidence REAL,
        latency_ms INTEGER,
        input_tokens INTEGER,
        output_tokens INTEGER,
        cost_usd REAL,
        failure_reason TEXT
      );
      CREATE INDEX IF NOT EXISTS evaluation_runs_created_at_idx
        ON evaluation_runs(created_at DESC);
    `);

    const runColumns = this.database.pragma("table_info(evaluation_runs)") as Array<{ name: string }>;
    if (!runColumns.some((column) => column.name === "golden_case_id")) {
      this.database.exec("ALTER TABLE evaluation_runs ADD COLUMN golden_case_id TEXT");
    }
    if (!runColumns.some((column) => column.name === "model_version")) {
      this.database.exec("ALTER TABLE evaluation_runs ADD COLUMN model_version TEXT");
    }
    this.database.exec(`
      CREATE INDEX IF NOT EXISTS evaluation_runs_golden_version_idx
        ON evaluation_runs(golden_case_id, model_version, created_at DESC);
      CREATE TABLE IF NOT EXISTS regression_runs (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        baseline_version TEXT NOT NULL,
        candidate_version TEXT NOT NULL,
        score_drop_threshold REAL NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('passed', 'regressed', 'incomplete')),
        compared_cases INTEGER NOT NULL,
        uncovered_cases INTEGER NOT NULL,
        regression_count INTEGER NOT NULL,
        baseline_average REAL,
        candidate_average REAL,
        average_delta REAL
      );
      CREATE TABLE IF NOT EXISTS regression_comparisons (
        regression_id TEXT NOT NULL REFERENCES regression_runs(id) ON DELETE CASCADE,
        golden_case_id TEXT NOT NULL,
        case_name TEXT NOT NULL,
        baseline_evaluation_id TEXT NOT NULL,
        candidate_evaluation_id TEXT NOT NULL,
        baseline_score REAL NOT NULL,
        candidate_score REAL NOT NULL,
        score_delta REAL NOT NULL,
        regressed INTEGER NOT NULL,
        PRIMARY KEY (regression_id, golden_case_id)
      );
    `);
  }

  createGoldenCase(id: string, input: CreateGoldenCase): GoldenCase {
    const createdAt = new Date().toISOString();
    this.database.prepare(`
      INSERT INTO golden_cases (id, name, prompt, reference_answer, tags_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, input.name, input.prompt, input.referenceAnswer, JSON.stringify(input.tags), createdAt);
    return { id, createdAt, ...input };
  }

  listGoldenCases(limit: number, offset: number): GoldenCase[] {
    const rows = this.database.prepare(`
      SELECT * FROM golden_cases ORDER BY created_at DESC LIMIT ? OFFSET ?
    `).all(limit, offset) as Array<{
      id: string; name: string; prompt: string; reference_answer: string; tags_json: string; created_at: string;
    }>;
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      prompt: row.prompt,
      referenceAnswer: row.reference_answer,
      tags: JSON.parse(row.tags_json) as string[],
      createdAt: row.created_at,
    }));
  }

  getGoldenCase(id: string): GoldenCase | undefined {
    const row = this.database.prepare("SELECT * FROM golden_cases WHERE id = ?").get(id) as
      | { id: string; name: string; prompt: string; reference_answer: string; tags_json: string; created_at: string }
      | undefined;
    if (!row) return undefined;
    return {
      id: row.id,
      name: row.name,
      prompt: row.prompt,
      referenceAnswer: row.reference_answer,
      tags: JSON.parse(row.tags_json) as string[],
      createdAt: row.created_at,
    };
  }

  createRun(
    id: string,
    model: string,
    input: EvaluationInput,
    metadata: { goldenCaseId?: string; modelVersion?: string } = {},
  ): void {
    this.database.prepare(`
      INSERT INTO evaluation_runs (
        id, created_at, status, provider, model, golden_case_id, model_version,
        prompt, candidate_response, reference_answer
      ) VALUES (?, ?, 'running', 'deepseek', ?, ?, ?, ?, ?, ?)
    `).run(
      id, new Date().toISOString(), model, metadata.goldenCaseId ?? null, metadata.modelVersion ?? null,
      input.prompt, input.candidateResponse, input.referenceAnswer ?? null,
    );
  }

  completeRun(
    id: string,
    result: JudgeResult,
    metrics: { latencyMs: number; inputTokens: number | null; outputTokens: number | null; costUsd: number | null },
  ): void {
    const dimensions = Object.values(result.dimensions);
    const overallScore = dimensions.reduce((sum, value) => sum + value.score, 0) / dimensions.length;
    const confidence = dimensions.reduce((sum, value) => sum + value.confidence, 0) / dimensions.length;

    this.database.prepare(`
      UPDATE evaluation_runs
      SET status = 'succeeded', result_json = ?, overall_score = ?, confidence = ?,
          latency_ms = ?, input_tokens = ?, output_tokens = ?, cost_usd = ?, failure_reason = NULL
      WHERE id = ?
    `).run(
      JSON.stringify(result), overallScore, confidence, metrics.latencyMs,
      metrics.inputTokens, metrics.outputTokens, metrics.costUsd, id,
    );
  }

  failRun(id: string, reason: string, latencyMs: number): void {
    this.database.prepare(`
      UPDATE evaluation_runs
      SET status = 'failed', failure_reason = ?, latency_ms = ?
      WHERE id = ?
    `).run(reason, latencyMs, id);
  }

  listRuns(limit: number, offset: number): EvaluationRun[] {
    const rows = this.database
      .prepare("SELECT * FROM evaluation_runs ORDER BY created_at DESC LIMIT ? OFFSET ?")
      .all(limit, offset) as EvaluationRow[];
    return rows.map(toEvaluationRun);
  }

  getRun(id: string): EvaluationRun | undefined {
    const row = this.database.prepare("SELECT * FROM evaluation_runs WHERE id = ?").get(id) as EvaluationRow | undefined;
    return row ? toEvaluationRun(row) : undefined;
  }

  createRegression(input: CreateRegression): RegressionRun {
    const cases = this.listGoldenCases(10_000, 0);
    const baseline = this.latestRunsForVersion(input.baselineVersion);
    const candidate = this.latestRunsForVersion(input.candidateVersion);
    const caseNames = new Map(cases.map((goldenCase) => [goldenCase.id, goldenCase.name]));
    const comparableIds = [...baseline.keys()].filter((caseId) => candidate.has(caseId));
    const comparisons: RegressionComparison[] = comparableIds.map((goldenCaseId) => {
      const baselineRun = baseline.get(goldenCaseId)!;
      const candidateRun = candidate.get(goldenCaseId)!;
      const scoreDelta = (candidateRun.overall_score ?? 0) - (baselineRun.overall_score ?? 0);
      return {
        goldenCaseId,
        caseName: caseNames.get(goldenCaseId) ?? goldenCaseId,
        baselineEvaluationId: baselineRun.id,
        candidateEvaluationId: candidateRun.id,
        baselineScore: baselineRun.overall_score ?? 0,
        candidateScore: candidateRun.overall_score ?? 0,
        scoreDelta,
        regressed: input.scoreDropThreshold === 0
          ? scoreDelta < 0
          : scoreDelta <= -input.scoreDropThreshold,
      };
    });
    const baselineAverage = average(comparisons.map((item) => item.baselineScore));
    const candidateAverage = average(comparisons.map((item) => item.candidateScore));
    const regressionCount = comparisons.filter((item) => item.regressed).length;
    const status: RegressionStatus = comparisons.length === 0
      ? "incomplete"
      : regressionCount > 0
        ? "regressed"
        : "passed";
    const id = randomUUID();
    const createdAt = new Date().toISOString();
    const result: RegressionRun = {
      id,
      createdAt,
      baselineVersion: input.baselineVersion,
      candidateVersion: input.candidateVersion,
      scoreDropThreshold: input.scoreDropThreshold,
      status,
      comparedCases: comparisons.length,
      uncoveredCases: Math.max(0, cases.length - comparisons.length),
      regressionCount,
      baselineAverage,
      candidateAverage,
      averageDelta: baselineAverage === null || candidateAverage === null ? null : candidateAverage - baselineAverage,
      comparisons,
    };

    const save = this.database.transaction(() => {
      this.database.prepare(`
        INSERT INTO regression_runs (
          id, created_at, baseline_version, candidate_version, score_drop_threshold,
          status, compared_cases, uncovered_cases, regression_count,
          baseline_average, candidate_average, average_delta
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        result.id, result.createdAt, result.baselineVersion, result.candidateVersion,
        result.scoreDropThreshold, result.status, result.comparedCases, result.uncoveredCases,
        result.regressionCount, result.baselineAverage, result.candidateAverage, result.averageDelta,
      );
      const insertComparison = this.database.prepare(`
        INSERT INTO regression_comparisons (
          regression_id, golden_case_id, case_name, baseline_evaluation_id,
          candidate_evaluation_id, baseline_score, candidate_score, score_delta, regressed
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const comparison of comparisons) {
        insertComparison.run(
          result.id, comparison.goldenCaseId, comparison.caseName,
          comparison.baselineEvaluationId, comparison.candidateEvaluationId,
          comparison.baselineScore, comparison.candidateScore, comparison.scoreDelta,
          comparison.regressed ? 1 : 0,
        );
      }
    });
    save();
    return result;
  }

  listRegressions(limit: number, offset: number): RegressionRun[] {
    return (this.database.prepare(`
      SELECT * FROM regression_runs ORDER BY created_at DESC LIMIT ? OFFSET ?
    `).all(limit, offset) as RegressionRow[]).map(toRegressionRun);
  }

  getRegression(id: string): RegressionRun | undefined {
    const row = this.database.prepare("SELECT * FROM regression_runs WHERE id = ?").get(id) as RegressionRow | undefined;
    if (!row) return undefined;
    const comparisons = this.database.prepare(`
      SELECT * FROM regression_comparisons WHERE regression_id = ? ORDER BY case_name
    `).all(id) as Array<{
      golden_case_id: string; case_name: string; baseline_evaluation_id: string;
      candidate_evaluation_id: string; baseline_score: number; candidate_score: number;
      score_delta: number; regressed: number;
    }>;
    return {
      ...toRegressionRun(row),
      comparisons: comparisons.map((comparison) => ({
        goldenCaseId: comparison.golden_case_id,
        caseName: comparison.case_name,
        baselineEvaluationId: comparison.baseline_evaluation_id,
        candidateEvaluationId: comparison.candidate_evaluation_id,
        baselineScore: comparison.baseline_score,
        candidateScore: comparison.candidate_score,
        scoreDelta: comparison.score_delta,
        regressed: comparison.regressed === 1,
      })),
    };
  }

  private latestRunsForVersion(version: string): Map<string, EvaluationRow> {
    const rows = this.database.prepare(`
      SELECT * FROM evaluation_runs
      WHERE status = 'succeeded' AND model_version = ? AND golden_case_id IS NOT NULL
      ORDER BY created_at DESC, rowid DESC
    `).all(version) as EvaluationRow[];
    const latest = new Map<string, EvaluationRow>();
    for (const row of rows) {
      if (row.golden_case_id && !latest.has(row.golden_case_id)) latest.set(row.golden_case_id, row);
    }
    return latest;
  }

  close(): void {
    this.database.close();
  }
}

type RegressionRow = {
  id: string; created_at: string; baseline_version: string; candidate_version: string;
  score_drop_threshold: number; status: RegressionStatus; compared_cases: number;
  uncovered_cases: number; regression_count: number; baseline_average: number | null;
  candidate_average: number | null; average_delta: number | null;
};

function toRegressionRun(row: RegressionRow): RegressionRun {
  return {
    id: row.id,
    createdAt: row.created_at,
    baselineVersion: row.baseline_version,
    candidateVersion: row.candidate_version,
    scoreDropThreshold: row.score_drop_threshold,
    status: row.status,
    comparedCases: row.compared_cases,
    uncoveredCases: row.uncovered_cases,
    regressionCount: row.regression_count,
    baselineAverage: row.baseline_average,
    candidateAverage: row.candidate_average,
    averageDelta: row.average_delta,
  };
}

function average(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function toEvaluationRun(row: EvaluationRow): EvaluationRun {
  return {
    id: row.id,
    createdAt: row.created_at,
    status: row.status,
    provider: row.provider,
    model: row.model,
      goldenCaseId: row.golden_case_id,
      modelVersion: row.model_version,
    input: {
      prompt: row.prompt,
      candidateResponse: row.candidate_response,
      ...(row.reference_answer === null ? {} : { referenceAnswer: row.reference_answer }),
    },
    result: row.result_json === null ? null : JSON.parse(row.result_json) as JudgeResult,
    overallScore: row.overall_score,
    confidence: row.confidence,
    latencyMs: row.latency_ms,
    inputTokens: row.input_tokens,
    outputTokens: row.output_tokens,
    costUsd: row.cost_usd,
    failureReason: row.failure_reason,
  };
}
