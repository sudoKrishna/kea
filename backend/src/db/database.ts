import { mkdirSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import Database from "better-sqlite3";
import type { EvaluationInput, EvaluationRun, JudgeResult } from "../domain/evaluation.js";

type EvaluationRow = {
  id: string;
  created_at: string;
  status: EvaluationRun["status"];
  provider: EvaluationRun["provider"];
  model: string;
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
      CREATE TABLE IF NOT EXISTS evaluation_runs (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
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
  }

  createRun(id: string, model: string, input: EvaluationInput): void {
    this.database.prepare(`
      INSERT INTO evaluation_runs (
        id, created_at, status, provider, model, prompt, candidate_response, reference_answer
      ) VALUES (?, ?, 'running', 'deepseek', ?, ?, ?, ?)
    `).run(id, new Date().toISOString(), model, input.prompt, input.candidateResponse, input.referenceAnswer ?? null);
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

  close(): void {
    this.database.close();
  }
}

function toEvaluationRun(row: EvaluationRow): EvaluationRun {
  return {
    id: row.id,
    createdAt: row.created_at,
    status: row.status,
    provider: row.provider,
    model: row.model,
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
