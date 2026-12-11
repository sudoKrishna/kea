import type { Express, Request, Response } from "express";
import { z } from "zod";
import { deleteAutopilotPolicy, listAutopilotPolicies, runAutopilotMaintenance, saveAutopilotPolicy } from "../db/database.js";
import { autopilotPolicySchema } from "../domain/autopilot.js";
import { workspaceAccess } from "../security/workspace-access.js";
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
    const access = workspaceAccess();
    if (access && access.role !== "admin") {
      response.status(403).json({ error: "Only workspace admins can run traffic retention" });
      return;
    }
    response.json(await runAutopilotMaintenance());
  });
  app.delete("/api/v1/autopilot/policies/:id", async (request: Request<{ id: string }>, response: Response): Promise<void> => {
    if (!(await requireApiKey(request, response, "review"))) return;
    if (request.body?.confirm !== request.params.id) {
      response.status(400).json({ error: "Confirm deletion with the record ID" });
      return;
    }
    if (!(await deleteAutopilotPolicy(request.params.id))) {
      response.status(404).json({ error: "Record not found" });
      return;
    }
    response.json({ deleted: true });
  });

}
