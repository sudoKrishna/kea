import { timingSafeEqual } from "node:crypto";
import type { Express, Request, Response } from "express";
import { z } from "zod";
import { config } from "../config.js";
import { listAutopilotPolicies, runAutopilotMaintenance, saveAutopilotPolicy } from "../db/database.js";
import { autopilotPolicySchema } from "../domain/autopilot.js";

function authorized(request: Request) {
  const actual = request.header("x-kea-review-key"), expected = config.datasetReviewApiKey;
  if (!actual || !expected) return false;
  const a = Buffer.from(actual), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function registerAutopilotRoutes(app: Express): void {
  app.get("/api/v1/autopilot/policies", async (request: Request, response: Response): Promise<void> => {
    if (!authorized(request)) { response.status(401).json({ error: "Reviewer key required" }); return; }
    response.json({ items: await listAutopilotPolicies() });
  });
  app.post("/api/v1/autopilot/policies", async (request: Request, response: Response): Promise<void> => {
    if (!authorized(request)) { response.status(401).json({ error: "Reviewer key required" }); return; }
    const input = autopilotPolicySchema.safeParse(request.body);
    if (!input.success) { response.status(400).json({ error: "Invalid autopilot policy", details: z.treeifyError(input.error) }); return; }
    response.status(201).json(await saveAutopilotPolicy(input.data));
  });
  app.post("/api/v1/autopilot/run", async (request: Request, response: Response): Promise<void> => {
    if (!authorized(request)) { response.status(401).json({ error: "Reviewer key required" }); return; }
    response.json(await runAutopilotMaintenance());
  });
}
