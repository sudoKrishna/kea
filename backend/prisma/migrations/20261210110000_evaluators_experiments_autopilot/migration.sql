BEGIN;

CREATE TABLE "evaluators" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "rules_json" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMP(3) NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "evaluators_enabled_updated_at_idx" ON "evaluators"("enabled", "updated_at" DESC);
CREATE INDEX "traffic_events_source_created_at_idx" ON "traffic_events"("source", "created_at" DESC);
CREATE INDEX "dataset_candidates_created_at_idx" ON "dataset_candidates"("created_at");
ALTER TABLE "evaluators" ADD COLUMN "source_proposal_id" TEXT UNIQUE;
CREATE TABLE "evaluator_proposals" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "golden_case_id" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "rules_json" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "created_at" TIMESTAMP(3) NOT NULL,
  "reviewed_at" TIMESTAMP(3),
  CONSTRAINT "evaluator_proposals_golden_case_id_fkey" FOREIGN KEY ("golden_case_id") REFERENCES "golden_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "evaluator_proposals_status_created_at_idx" ON "evaluator_proposals"("status", "created_at" DESC);

CREATE TABLE "human_reviews" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "evaluation_run_id" TEXT NOT NULL,
  "reviewer_id" TEXT NOT NULL,
  "overall_score" DOUBLE PRECISION NOT NULL,
  "dimension_scores_json" TEXT NOT NULL,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "human_reviews_evaluation_run_id_fkey" FOREIGN KEY ("evaluation_run_id") REFERENCES "evaluation_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "human_reviews_evaluation_run_id_reviewer_id_key" ON "human_reviews"("evaluation_run_id", "reviewer_id");
CREATE INDEX "human_reviews_created_at_idx" ON "human_reviews"("created_at" DESC);

ALTER TABLE "regression_runs"
  ADD COLUMN "max_cost_increase_percent" DOUBLE PRECISION,
  ADD COLUMN "max_latency_increase_percent" DOUBLE PRECISION,
  ADD COLUMN "baseline_avg_latency_ms" INTEGER,
  ADD COLUMN "candidate_avg_latency_ms" INTEGER,
  ADD COLUMN "baseline_avg_cost_usd" DOUBLE PRECISION,
  ADD COLUMN "candidate_avg_cost_usd" DOUBLE PRECISION;
ALTER TABLE "regression_comparisons"
  ADD COLUMN "quality_regressed" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "cost_regressed" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "latency_regressed" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "baseline_latency_ms" INTEGER,
  ADD COLUMN "candidate_latency_ms" INTEGER,
  ADD COLUMN "baseline_cost_usd" DOUBLE PRECISION,
  ADD COLUMN "candidate_cost_usd" DOUBLE PRECISION;

ALTER TABLE "evaluation_runs"
  ADD COLUMN "candidate_latency_ms" INTEGER,
  ADD COLUMN "candidate_cost_usd" DOUBLE PRECISION;

CREATE TABLE "autopilot_policies" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "source" TEXT NOT NULL UNIQUE,
  "enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "sample_rate" DOUBLE PRECISION NOT NULL DEFAULT 1,
  "retention_days" INTEGER NOT NULL DEFAULT 90,
  "daily_candidate_limit" INTEGER NOT NULL DEFAULT 500,
  "redact_pii" BOOLEAN NOT NULL DEFAULT TRUE,
  "updated_at" TIMESTAMP(3) NOT NULL
);

COMMIT;
