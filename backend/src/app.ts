import cors from "cors";
import express from "express";
import { config } from "./config.js";
import { DeepSeekJudge } from "./judges/deepseek-judge.js";
import { registerEvaluationRoutes } from "./routes/evaluations.js";
import { registerGoldenCaseRoutes } from "./routes/golden-cases.js";
import { registerRegressionRoutes } from "./routes/regressions.js";

export function createApp() {
  const app = express();
  app.use(cors({ origin: config.webOrigin }));
  app.use(express.json({ limit: "1mb" }));
  app.get("/health", (_request, response) => {
    response.json({ status: "ok" });
  });
  registerEvaluationRoutes(app, new DeepSeekJudge());
  registerGoldenCaseRoutes(app);
  registerRegressionRoutes(app);
  return app;
}
