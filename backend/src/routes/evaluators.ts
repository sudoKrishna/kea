import { randomUUID, timingSafeEqual } from "node:crypto";
import type { Express, Request, Response } from "express";
import { z } from "zod";
import { config } from "../config.js";
import { createEvaluator, getGoldenCaseById, listEvaluators, listEvaluatorProposals, reviewEvaluatorProposal, setEvaluatorEnabled, updateEvaluator } from "../db/database.js";
import { evaluatorSchema, suggestEvaluator } from "../domain/evaluator.js";

function authorized(request: Request) {
  const provided = request.header("x-kea-review-key");
  const expected = config.datasetReviewApiKey;
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function registerEvaluatorRoutes(app: Express): void {
  app.get("/api/v1/evaluators", async (request: Request, response: Response): Promise<void> => {
    if (!authorized(request)) { response.status(401).json({ error: "Reviewer key required" }); return; }
    response.json({ items: await listEvaluators() });
  });

  app.post("/api/v1/evaluators/suggest", async (request: Request, response: Response): Promise<void> => {
    if (!authorized(request)) { response.status(401).json({ error: "Reviewer key required" }); return; }
    const input = z.object({ goldenCaseId: z.string().uuid() }).safeParse(request.body);
    if (!input.success) { response.status(400).json({ error: "goldenCaseId is required" }); return; }
    const golden = await getGoldenCaseById(input.data.goldenCaseId);
    if (!golden) { response.status(404).json({ error: "Golden case not found" }); return; }
    response.json(suggestEvaluator(golden.prompt, golden.referenceAnswer));
  });

  app.get("/api/v1/evaluator-proposals", async (request: Request, response: Response): Promise<void> => {
    if (!authorized(request)) { response.status(401).json({ error: "Reviewer key required" }); return; }
    const query = z.object({ status: z.enum(["pending", "approved", "rejected", "all"]).default("pending") }).safeParse(request.query);
    if (!query.success) { response.status(400).json({ error: "Invalid proposal status" }); return; }
    response.json({ items: await listEvaluatorProposals(query.data.status) });
  });

  app.post("/api/v1/evaluator-proposals/:id/review", async (request: Request<{ id: string }>, response: Response): Promise<void> => {
    if (!authorized(request)) { response.status(401).json({ error: "Reviewer key required" }); return; }
    const input = z.object({ decision: z.enum(["approve", "reject"]), rules: z.array(evaluatorSchema.shape.rules.element).min(1).max(30).optional() }).safeParse(request.body);
    if (!input.success) { response.status(400).json({ error: "Invalid evaluator proposal review", details: z.treeifyError(input.error) }); return; }
    const result = await reviewEvaluatorProposal(request.params.id, input.data.decision, input.data.rules);
    if (!result) { response.status(404).json({ error: "Evaluator proposal not found" }); return; }
    if (result.conflict) { response.status(409).json({ error: "Evaluator proposal was already reviewed" }); return; }
    response.json(result);
  });

  app.post("/api/v1/evaluators", async (request: Request, response: Response): Promise<void> => {
    if (!authorized(request)) { response.status(401).json({ error: "Reviewer key required" }); return; }
    const input = evaluatorSchema.safeParse(request.body);
    if (!input.success) { response.status(400).json({ error: "Invalid evaluator", details: z.treeifyError(input.error) }); return; }
    response.status(201).json(await createEvaluator(randomUUID(), input.data));
  });

  app.patch("/api/v1/evaluators/:id", async (request: Request<{ id: string }>, response: Response): Promise<void> => {
    if (!authorized(request)) { response.status(401).json({ error: "Reviewer key required" }); return; }
    const input = z.object({ enabled: z.boolean() }).safeParse(request.body);
    if (!input.success) { response.status(400).json({ error: "enabled must be a boolean" }); return; }
    const evaluator = await setEvaluatorEnabled(request.params.id, input.data.enabled);
    if (!evaluator) { response.status(404).json({ error: "Evaluator not found" }); return; }
    response.json(evaluator);
  });

  app.put("/api/v1/evaluators/:id", async (request: Request<{ id: string }>, response: Response): Promise<void> => {
    if (!authorized(request)) { response.status(401).json({ error: "Reviewer key required" }); return; }
    const input = evaluatorSchema.safeParse(request.body);
    if (!input.success) { response.status(400).json({ error: "Invalid evaluator", details: z.treeifyError(input.error) }); return; }
    const evaluator = await updateEvaluator(request.params.id, input.data);
    if (!evaluator) { response.status(404).json({ error: "Evaluator not found" }); return; }
    response.json(evaluator);
  });
}
