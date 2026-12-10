import { timingSafeEqual } from "node:crypto";
import type { Express, Request, Response } from "express";
import { z } from "zod";
import { config } from "../config.js";
import { getEvaluationById, getReviewCalibration, saveHumanReview } from "../db/database.js";
import { humanReviewSchema } from "../domain/human-review.js";

function authorized(request: Request) {
  const actual = request.header("x-kea-review-key");
  const expected = config.datasetReviewApiKey;
  if (!actual || !expected) return false;
  const a = Buffer.from(actual), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function registerHumanReviewRoutes(app: Express): void {
  app.post("/api/v1/evaluations/:id/reviews", async (request: Request<{ id: string }>, response: Response): Promise<void> => {
    if (!authorized(request)) { response.status(401).json({ error: "Reviewer key required" }); return; }
    const input = humanReviewSchema.safeParse(request.body);
    if (!input.success) { response.status(400).json({ error: "Invalid human review", details: z.treeifyError(input.error) }); return; }
    const run = await getEvaluationById(request.params.id);
    if (!run) { response.status(404).json({ error: "Evaluation run not found" }); return; }
    if (run.status !== "succeeded" || !run.result) { response.status(409).json({ error: "Only completed evaluations can be reviewed" }); return; }
    response.status(201).json(await saveHumanReview(request.params.id, input.data));
  });

  app.get("/api/v1/reviews/calibration", async (request: Request, response: Response): Promise<void> => {
    if (!authorized(request)) { response.status(401).json({ error: "Reviewer key required" }); return; }
    const query = z.object({ limit: z.coerce.number().int().min(1).max(1000).default(200) }).safeParse(request.query);
    if (!query.success) { response.status(400).json({ error: "Invalid limit" }); return; }
    response.json(await getReviewCalibration(query.data.limit));
  });
}
