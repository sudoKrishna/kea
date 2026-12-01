import type { Express, Request, Response } from "express";
import { z } from "zod";
import { config } from "../config.js";
import type { JudgeProvider } from "../domain/evaluation.js";
import type { Judge } from "../judges/judge.js";
import {
  createRegressionRun,
  getRegressionRunById,
  listRegressionRuns,
} from "../db/database.js";
import { createRegressionSchema } from "../domain/regression.js";

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

export function registerRegressionRoutes(app: Express, judges: Record<JudgeProvider, Judge>): void {
  app.post(
    "/api/v1/regressions",
    async (request: Request, response: Response): Promise<void> => {
      const input = createRegressionSchema.safeParse(request.body);
      if (!input.success) {
        response
          .status(400)
          .json({
            error: "Invalid regression request",
            details: z.treeifyError(input.error),
          });
        return;
      }
      if (input.data.baselineVersion === input.data.candidateVersion) {
        response
          .status(400)
          .json({
            error: "baselineVersion and candidateVersion must be different",
          });
        return;
      }
      const judge = judges[input.data.judgeProvider ?? config.judgeProvider];
      response.status(201).json(await createRegressionRun(input.data, judge));
    },
  );

  app.get(
    "/api/v1/regressions",
    async (request: Request, response: Response): Promise<void> => {
      const query = listQuerySchema.safeParse(request.query);
      if (!query.success) {
        response
          .status(400)
          .json({
            error: "Invalid pagination",
            details: z.treeifyError(query.error),
          });
        return;
      }
      response.json({
        items: await listRegressionRuns(query.data.limit, query.data.offset),
      });
    },
  );

  app.get(
    "/api/v1/regressions/:id",
    async (
      request: Request<{ id: string }>,
      response: Response,
    ): Promise<void> => {
      const regression = await getRegressionRunById(request.params.id);
      if (!regression) {
        response.status(404).json({ error: "Regression run not found" });
        return;
      }
      response.json(regression);
    },
  );
}
