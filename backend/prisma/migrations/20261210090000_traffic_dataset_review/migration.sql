BEGIN;

CREATE TABLE "traffic_events" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "fingerprint" TEXT NOT NULL UNIQUE,
  "source" TEXT NOT NULL,
  "model_version" TEXT,
  "prompt" TEXT NOT NULL,
  "response" TEXT NOT NULL,
  "tags_json" TEXT NOT NULL DEFAULT '[]',
  "metadata_json" TEXT NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL
);

CREATE INDEX "traffic_events_created_at_idx" ON "traffic_events"("created_at" DESC);

CREATE TABLE "dataset_candidates" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "traffic_event_id" TEXT NOT NULL UNIQUE,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "reviewer_note" TEXT,
  "reviewed_answer" TEXT,
  "golden_case_id" TEXT UNIQUE,
  "created_at" TIMESTAMP(3) NOT NULL,
  "reviewed_at" TIMESTAMP(3),
  CONSTRAINT "dataset_candidates_traffic_event_id_fkey" FOREIGN KEY ("traffic_event_id") REFERENCES "traffic_events" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "dataset_candidates_golden_case_id_fkey" FOREIGN KEY ("golden_case_id") REFERENCES "golden_cases" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "dataset_candidates_status_created_at_idx" ON "dataset_candidates"("status", "created_at" DESC);

COMMIT;
