import cors from "cors";
import { requireWorkspaceAccess, workspaceAccess } from "./security/workspace-access.js";
import express from "express";
import { config } from "./config.js";
import { createJudges } from "./judges/providers.js";
import { registerBenchmarkRoutes } from "./routes/benchmark.js";
import { registerAutopilotRoutes } from "./routes/autopilot.js";
import { registerEvaluationRoutes } from "./routes/evaluations.js";
import { registerEvaluatorRoutes } from "./routes/evaluators.js";
import { registerHumanReviewRoutes } from "./routes/human-reviews.js";
import { registerFlightRoutes } from "./routes/flight.js";
import { registerGoldenCaseRoutes } from "./routes/golden-cases.js";
import { registerLocomotionRoutes } from "./routes/locomotion.js";
import { registerRegressionRoutes } from "./routes/regressions.js";
import { registerTrafficDatasetRoutes } from "./routes/traffic-datasets.js";
import { registerSettingsRoutes } from "./routes/settings.js";
import { registerPlaygroundRoutes } from "./routes/playground.js";

export function createApp(judges = createJudges()) {
  const app = express();
  app.use(cors({ origin: config.webOrigin }));
  app.use("/api/v1", requireWorkspaceAccess);
  app.use(express.json({ limit: "1mb" }));
  app.get("/health", (_request, response) => {
    response.json({ status: "ok" });
  });
  app.get("/api/v1/workspace/session", (_request, response) => {
    const access = workspaceAccess();
    response.set("Cache-Control", "no-store").json(access ? {
      workspaceId: access.workspace_id,
      role: access.role,
      subject: access.sub,
    } : { mode: "local" });
  });
  registerBenchmarkRoutes(app, judges);
  registerAutopilotRoutes(app);
  registerFlightRoutes(app, judges);
  registerEvaluationRoutes(app, judges);
  registerEvaluatorRoutes(app);
  registerHumanReviewRoutes(app);
  registerGoldenCaseRoutes(app);
  registerTrafficDatasetRoutes(app);
  registerSettingsRoutes(app);
  registerPlaygroundRoutes(app, judges);
  registerRegressionRoutes(app, judges);
  registerLocomotionRoutes(app, judges);
  return app;
}
