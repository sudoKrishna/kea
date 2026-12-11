import { randomUUID } from "node:crypto";
import type { Express, Request, Response } from "express";
import { z } from "zod";
import { config } from "../config.js";
import { ingestTrafficEvents } from "../db/database.js";
import type { createJudges } from "../judges/providers.js";
import { isJudgeNotConfiguredError } from "../judges/judge.js";
import { requireApiKey } from "../security/api-key.js";
import { publicWorkspaceMode } from "../security/workspace-access.js";

const requestSchema = z.object({
  prompt: z.string().trim().min(1).max(4_000),
  appName: z.string().trim().min(1).max(120).default("Support assistant playground"),
  promptVersion: z.enum(["support-v1", "support-v2"]).default("support-v1"),
});

export function registerPlaygroundRoutes(app: Express, judges: ReturnType<typeof createJudges>): void {
  const active = new Set<string>();

  app.post("/api/v1/playground/chat", async (request: Request, response: Response): Promise<void> => {
    if (!publicWorkspaceMode && !(await requireApiKey(request, response, "review"))) return;
    const parsed = requestSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "Enter a question (up to 4,000 characters)." });
      return;
    }

    const client = request.ip ?? "local";
    if (active.has(client) || active.size >= 3) {
      response.status(429).json({ error: "A playground response is already running. Try again when it finishes." });
      return;
    }

    const judge = judges[config.judgeProvider];
    const controller = new AbortController();
    const cancel = () => controller.abort();
    active.add(client);
    response.on("close", cancel);
    const startedAt = performance.now();

    try {
      const style = parsed.data.promptVersion === "support-v1"
        ? "Answer in a concise, friendly paragraph. Give the most useful next step first."
        : "Answer with short numbered steps. Be careful about account security; never ask for or reveal passwords or private credentials.";
      const completion = await judge.completeText([
        {
          role: "system",
          content: `You are the AI assistant inside a fictional company's support app. ${style} If the prompt lacks enough detail, ask one brief clarifying question. Do not claim to have performed account actions.`,
        },
        { role: "user", content: parsed.data.prompt },
      ], controller.signal, 512);
      const latencyMs = Math.round(performance.now() - startedAt);
      const costUsd = completion.inputTokens !== null && completion.outputTokens !== null
        ? ((completion.inputTokens * (judge.inputUsdPerMillion ?? 0)) +
            (completion.outputTokens * (judge.outputUsdPerMillion ?? 0))) / 1_000_000
        : null;
      const traffic = await ingestTrafficEvents([{
        source: parsed.data.appName,
        modelVersion: parsed.data.promptVersion,
        prompt: parsed.data.prompt,
        response: completion.text,
        tags: ["playground", "support"],
        metadata: {
          origin: "kea-playground",
          provider: judge.provider,
          model: judge.model,
          latencyMs,
          costUsd,
          inputTokens: completion.inputTokens,
          outputTokens: completion.outputTokens,
        },
      }]);

      response.setHeader("cache-control", "no-store");
      response.json({
        turnId: randomUUID(),
        prompt: parsed.data.prompt,
        assistantResponse: completion.text,
        source: parsed.data.appName,
        promptVersion: parsed.data.promptVersion,
        provider: judge.provider,
        model: judge.model,
        latencyMs,
        costUsd,
        trafficStatus: traffic.accepted.length ? "accepted" : traffic.duplicates.length ? "duplicate" : "not_sampled",
        traffic,
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      if (isJudgeNotConfiguredError(error)) {
        response.status(503).json({ error: "Configure a model provider key on the Kea backend before using the live playground." });
      } else {
        response.status(502).json({ error: "The demo assistant could not complete this message. Try again." });
      }
    } finally {
      active.delete(client);
      response.off("close", cancel);
    }
  });
}
