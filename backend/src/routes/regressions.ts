import type { Express, Request, Response } from "express";
import { z } from "zod";
import { EvaluationDatabase } from "../db/database.js";
import { createRegressionSchema } from "../domain/regression.js";

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

export function registerRegressionRoutes(app: Express, database: EvaluationDatabase): void {
  app.post("/api/v1/regressions", (request: Request, response: Response): void => {
    const input = createRegressionSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json({ error: "Invalid regression request", details: z.treeifyError(input.error) });
      return;
    }
    if (input.data.baselineVersion === input.data.candidateVersion) {
      response.status(400).json({ error: "baselineVersion and candidateVersion must be different" });
      return;
    }
    response.status(201).json(database.createRegression(input.data));
  });

  app.get("/api/v1/regressions", (request: Request, response: Response): void => {
    const query = listQuerySchema.safeParse(request.query);
    if (!query.success) {
      response.status(400).json({ error: "Invalid pagination", details: z.treeifyError(query.error) });
      return;
    }
    response.json({ items: database.listRegressions(query.data.limit, query.data.offset) });
  });

  app.get("/api/v1/regressions/:id", (request: Request<{ id: string }>, response: Response): void => {
    const regression = database.getRegression(request.params.id);
    if (!regression) {
      response.status(404).json({ error: "Regression run not found" });
      return;
    }
    response.json(regression);
  });
}
