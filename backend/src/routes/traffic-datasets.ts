import { randomUUID, timingSafeEqual } from "node:crypto";
import type { Express, Request, Response } from "express";
import { z } from "zod";
import { config } from "../config.js";
import {
  ingestTrafficEvents,
  listDatasetCandidates,
  reviewDatasetCandidate,
} from "../db/database.js";
import { reviewCandidateSchema, trafficBatchSchema } from "../domain/traffic-event.js";

const candidateQuerySchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "all"]).default("pending"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

function keyMatches(provided: string | undefined, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const actual = Buffer.from(provided);
  const secret = Buffer.from(expected);
  return actual.length === secret.length && timingSafeEqual(actual, secret);
}

export function registerTrafficDatasetRoutes(app: Express): void {
  app.post("/api/v1/traffic/events", async (request: Request, response: Response): Promise<void> => {
    if (!config.trafficIngestApiKey) {
      response.status(503).json({ error: "Traffic ingestion is disabled; configure TRAFFIC_INGEST_API_KEY" });
      return;
    }
    if (!keyMatches(request.header("x-kea-ingest-key"), config.trafficIngestApiKey)) {
      response.status(401).json({ error: "Invalid ingestion key" });
      return;
    }
    const input = trafficBatchSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json({ error: "Invalid traffic batch", details: z.treeifyError(input.error) });
      return;
    }
    const result = await ingestTrafficEvents(input.data.events);
    response.status(202).json({ batchId: randomUUID(), ...result, queuedForReview: result.accepted.length });
  });

  app.get("/api/v1/dataset-candidates", async (request: Request, response: Response): Promise<void> => {
    if (!config.datasetReviewApiKey) {
      response.status(503).json({ error: "Human review is disabled; configure DATASET_REVIEW_API_KEY" });
      return;
    }
    if (!keyMatches(request.header("x-kea-review-key"), config.datasetReviewApiKey)) {
      response.status(401).json({ error: "Invalid review key" });
      return;
    }
    const query = candidateQuerySchema.safeParse(request.query);
    if (!query.success) {
      response.status(400).json({ error: "Invalid candidate query", details: z.treeifyError(query.error) });
      return;
    }
    response.json({ items: await listDatasetCandidates(query.data.status, query.data.limit, query.data.offset) });
  });

  app.post("/api/v1/dataset-candidates/:id/review", async (request: Request, response: Response): Promise<void> => {
    if (!config.datasetReviewApiKey) {
      response.status(503).json({ error: "Human review is disabled; configure DATASET_REVIEW_API_KEY" });
      return;
    }
    if (!keyMatches(request.header("x-kea-review-key"), config.datasetReviewApiKey)) {
      response.status(401).json({ error: "Invalid review key" });
      return;
    }
    const input = reviewCandidateSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json({ error: "Invalid review", details: z.treeifyError(input.error) });
      return;
    }
    const result = await reviewDatasetCandidate(request.params.id, input.data);
    if (!result) {
      response.status(404).json({ error: "Dataset candidate not found" });
      return;
    }
    if (result.conflict) {
      response.status(409).json({ error: "Dataset candidate has already been reviewed" });
      return;
    }
    response.json(result);
  });
}
