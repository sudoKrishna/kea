import { randomUUID } from "node:crypto";
import type { Express, Request, Response } from "express";
import { z } from "zod";
import { EvaluationDatabase } from "../db/database.js";
import { createGoldenCaseSchema } from "../domain/golden-case.js";

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export function registerGoldenCaseRoutes(app: Express, database: EvaluationDatabase): void {
  app.post("/api/v1/golden-cases", async (request: Request, response: Response): Promise<void> => {
    const input = createGoldenCaseSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json({ error: "Invalid golden case", details: z.treeifyError(input.error) });
      return;
    }
    const goldenCase = await database.createGoldenCase(randomUUID(), input.data);
    response.status(201).json(goldenCase);
  });

  app.get("/api/v1/golden-cases", async (request: Request, response: Response): Promise<void> => {
    const query = listQuerySchema.safeParse(request.query);
    if (!query.success) {
      response.status(400).json({ error: "Invalid pagination", details: z.treeifyError(query.error) });
      return;
    }
    response.json({ items: await database.listGoldenCases(query.data.limit, query.data.offset) });
  });

  app.get("/api/v1/golden-cases/:id", async (request: Request<{ id: string }>, response: Response): Promise<void> => {
    const goldenCase = await database.getGoldenCase(request.params.id);
    if (!goldenCase) {
      response.status(404).json({ error: "Golden case not found" });
      return;
    }
    response.json(goldenCase);
  });
}
