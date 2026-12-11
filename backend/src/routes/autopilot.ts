import type { Express, Request, Response } from "express";
import { z } from "zod";
import { listAutopilotPolicies, runAutopilotMaintenance, saveAutopilotPolicy } from "../db/database.js";
import { autopilotPolicySchema } from "../domain/autopilot.js";
import { requireApiKey } from "../security/api-key.js";

export function registerAutopilotRoutes(app: Express): void {
  app.get("/api/v1/autopilot/policies", async (request: Request, response: Response): Promise<void> => {
    if (!(await requireApiKey(request, response, "review"))) return;
    response.json({ items: await listAutopilotPolicies() });
  });
  app.post("/api/v1/autopilot/policies", async (request: Request, response: Response): Promise<void> => {
    if (!(await requireApiKey(request, response, "review"))) return;
    const input = autopilotPolicySchema.safeParse(request.body);
    if (!input.success) { response.status(400).json({ error: "Invalid autopilot policy", details: z.treeifyError(input.error) }); return; }
    response.status(201).json(await saveAutopilotPolicy(input.data));
  });
  app.post("/api/v1/autopilot/run", async (request: Request, response: Response): Promise<void> => {
    if (!(await requireApiKey(request, response, "review"))) return;
    response.json(await runAutopilotMaintenance());
  });
}
