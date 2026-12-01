BEGIN;

CREATE TABLE "golden_cases" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "prompt" TEXT NOT NULL,
  "reference_answer" TEXT NOT NULL,
  "tags_json" TEXT NOT NULL DEFAULT '[]',
  "created_at" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "evaluation_runs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "golden_case_id" TEXT,
  "model_version" TEXT,
  "prompt" TEXT NOT NULL,
  "candidate_response" TEXT NOT NULL,
  "reference_answer" TEXT,
  "result_json" TEXT,
  "overall_score" DOUBLE PRECISION,
  "confidence" DOUBLE PRECISION,
  "latency_ms" INTEGER,
  "input_tokens" INTEGER,
  "output_tokens" INTEGER,
  "cost_usd" DOUBLE PRECISION,
  "failure_reason" TEXT
);

CREATE INDEX "evaluation_runs_created_at_idx" ON "evaluation_runs"("created_at" DESC);
CREATE INDEX "evaluation_runs_golden_version_idx" ON "evaluation_runs"("golden_case_id", "model_version", "created_at" DESC);

CREATE TABLE "regression_runs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "created_at" TIMESTAMP(3) NOT NULL,
  "baseline_version" TEXT NOT NULL,
  "candidate_version" TEXT NOT NULL,
  "score_drop_threshold" DOUBLE PRECISION NOT NULL,
  "status" TEXT NOT NULL,
  "compared_cases" INTEGER NOT NULL,
  "uncovered_cases" INTEGER NOT NULL,
  "regression_count" INTEGER NOT NULL,
  "baseline_average" DOUBLE PRECISION,
  "candidate_average" DOUBLE PRECISION,
  "average_delta" DOUBLE PRECISION
);

CREATE TABLE "regression_comparisons" (
  "regression_id" TEXT NOT NULL,
  "golden_case_id" TEXT NOT NULL,
  "case_name" TEXT NOT NULL,
  "baseline_evaluation_id" TEXT NOT NULL,
  "candidate_evaluation_id" TEXT NOT NULL,
  "baseline_score" DOUBLE PRECISION NOT NULL,
  "candidate_score" DOUBLE PRECISION NOT NULL,
  "score_delta" DOUBLE PRECISION NOT NULL,
  "regressed" BOOLEAN NOT NULL,
  CONSTRAINT "regression_comparisons_pkey" PRIMARY KEY ("regression_id", "golden_case_id"),
  CONSTRAINT "regression_comparisons_regression_id_fkey" FOREIGN KEY ("regression_id") REFERENCES "regression_runs" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

COMMIT;
