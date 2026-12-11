import type { Express, Request, Response } from "express";
import { rotateApiKeys } from "../db/database.js";
import { publicWorkspaceMode } from "../security/workspace-access.js";
import { requireApiKey } from "../security/api-key.js";

export function registerSettingsRoutes(app: Express): void {
  app.post("/api/v1/settings/api-keys/rotate", async (request: Request, response: Response): Promise<void> => {
    if (publicWorkspaceMode) {
      response.status(403).json({ error: "Public workspaces use signed access tokens for API access." });
      return;
    }
    if (!(await requireApiKey(request, response, "review"))) return;
    const keys = await rotateApiKeys();
    response.setHeader("cache-control", "no-store");
    response.json({ ...keys, message: "Copy the ingestion key now; it cannot be retrieved later." });
  });
}
