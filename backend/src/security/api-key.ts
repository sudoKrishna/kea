import { workspaceAccess } from "./workspace-access.js";
import type { Request, Response } from "express";
import { config } from "../config.js";
import { checkApiKey, type ApiKeyKind } from "../db/database.js";

export async function requireApiKey(
  request: Request,
  response: Response,
  kind: ApiKeyKind,
): Promise<boolean> {
  const access = workspaceAccess();
  if (access) {
    if (kind === "ingest" ? access.role === "ingest" : access.role === "admin" || access.role === "reviewer" || (access.role === "viewer" && request.method === "GET")) return true;
    response.status(403).json({ error: "This workspace role cannot perform that action" });
    return false;
  }
  const header = kind === "ingest" ? "x-kea-ingest-key" : "x-kea-review-key";
  const environmentKey = kind === "ingest"
    ? config.trafficIngestApiKey
    : config.datasetReviewApiKey;
  const result = await checkApiKey(kind, request.header(header), environmentKey);

  if (result === "valid") return true;
  if (result === "missing") {
    response.status(503).json({
      error: kind === "ingest"
        ? "Traffic ingestion is disabled; configure TRAFFIC_INGEST_API_KEY"
        : "Human review is disabled; configure DATASET_REVIEW_API_KEY",
    });
    return false;
  }

  response.status(401).json({ error: kind === "ingest" ? "Invalid ingestion key" : "Reviewer key required" });
  return false;
}
