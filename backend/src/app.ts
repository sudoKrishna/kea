import cors from "cors";
import express from "express";
import { config } from "./config.js";
import { EvaluationDatabase } from "./db/database.js";
import { DeepSeekJudge } from "./judges/deepseek-judge.js";
import { registerEvaluationRoutes } from "./routes/evaluations.js";
import { registerGoldenCaseRoutes } from "./routes/golden-cases.js";
import { registerRegressionRoutes } from "./routes/regressions.js";

export function createApp(database = new EvaluationDatabase(config.databasePath)) {
  const app = express();
  app.use(cors({ origin: config.webOrigin }));
  app.use(express.json({ limit: "1mb" }));
  app.get("/health", (_request, response) => {
    response.json({ status: "ok" });
  });
  registerEvaluationRoutes(app, database, new DeepSeekJudge());
  registerGoldenCaseRoutes(app, database);
  registerRegressionRoutes(app, database);
  return app;
}
