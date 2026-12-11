import { randomUUID } from "node:crypto";
import type { Express, Request, Response } from "express";
import { z } from "zod";
import { config } from "../config.js";
import { ingestTrafficEvents } from "../db/database.js";
import type { createJudges } from "../judges/providers.js";
import { isJudgeNotConfiguredError } from "../judges/judge.js";
import { requireApiKey } from "../security/api-key.js";
import { publicWorkspaceMode } from "../security/workspace-access.js";
import { ecommerceDemoOrders, runEcommerceDemoTool } from "../playground/ecommerce.js";

const requestSchema = z.object({
  prompt: z.string().trim().min(1).max(4_000),
  orderId: z.string().trim().min(1).max(32),
  appName: z.string().trim().min(1).max(120).default("Kea Shop support"),
  promptVersion: z.enum(["shop-v1", "shop-v2"]).default("shop-v1"),
});

export function registerPlaygroundRoutes(app: Express, judges: ReturnType<typeof createJudges>): void {
  const active = new Set<string>();

  app.get("/api/v1/playground/orders", async (request: Request, response: Response): Promise<void> => {
    if (!publicWorkspaceMode && !(await requireApiKey(request, response, "review"))) return;
    response.setHeader("cache-control", "no-store");
    response.json({ items: ecommerceDemoOrders });
  });

  app.post("/api/v1/playground/chat", async (request: Request, response: Response): Promise<void> => {
    if (!publicWorkspaceMode && !(await requireApiKey(request, response, "review"))) return;
    const parsed = requestSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "Choose a demo order and enter a question (up to 4,000 characters)." });
      return;
    }
    const demoOrder = ecommerceDemoOrders.find(({ id }) => id === parsed.data.orderId);
    if (!demoOrder) {
      response.status(400).json({ error: "Choose one of the available fictional demo orders." });
      return;
    }

    const client = request.ip ?? "local";
    if (active.has(client) || active.size >= 3) {
      response.status(429).json({ error: "A playground response is already running. Try again when it finishes." });
      return;
    }

    const judge = judges[config.judgeProvider];
    if (!judge.configured) {
      response.status(503).json({ error: "Configure a model provider key on the Kea backend before using the live playground." });
      return;
    }
    const tool = runEcommerceDemoTool(parsed.data.prompt, demoOrder.id);
    const controller = new AbortController();
    const cancel = () => controller.abort();
    active.add(client);
    response.on("close", cancel);
    const startedAt = performance.now();

    try {
      const style = parsed.data.promptVersion === "shop-v1"
        ? "Answer in a concise, friendly paragraph. Give the most useful next step first."
        : "Answer with short numbered steps. Be careful about account security; never ask for or reveal passwords or private credentials.";
      const completion = await judge.completeText([
        {
          role: "system",
          content: [
            "You are ShopAssist, the support chatbot for a fictional ecommerce store inside Kea's playground.",
            "Answer only from the supplied order-service result. Never invent order, shipment, refund, or customer details.",
            "If order lookup failed, say tracking is temporarily unavailable and offer a human handoff; do not guess.",
            "For damaged items, explain that the demo can hand the customer to support, but no claim, return, or refund was submitted.",
            "For address changes, explain eligibility and say no address was changed in this demo.",
            "Do not ask for passwords, full payment details, or sensitive personal information. If needed, ask one short clarifying question.",
            style,
          ].join(" "),
        },
        { role: "user", content: JSON.stringify({
          orderId: demoOrder.id,
          customerMessage: parsed.data.prompt,
          ecommerceToolResult: tool.context,
        }) },
      ], controller.signal, 512);
      const latencyMs = Math.round(performance.now() - startedAt);
      const costUsd = completion.inputTokens !== null && completion.outputTokens !== null &&
        judge.inputUsdPerMillion !== undefined && judge.outputUsdPerMillion !== undefined
        ? ((completion.inputTokens * (judge.inputUsdPerMillion ?? 0)) +
            (completion.outputTokens * (judge.outputUsdPerMillion ?? 0))) / 1_000_000
        : null;
      const traffic = await ingestTrafficEvents([{
        source: parsed.data.appName,
        modelVersion: parsed.data.promptVersion,
        prompt: parsed.data.prompt,
        response: completion.text,
        tags: ["playground", "ecommerce", tool.intent],
        metadata: {
          origin: "kea-playground",
          domain: "ecommerce-support",
          orderId: demoOrder.id,
          intent: tool.intent,
          toolName: tool.toolCall.name,
          status: tool.toolCall.status === "error" ? "failed" : "success",
          ...(tool.toolCall.status === "error" ? { errorCode: tool.toolCall.errorCode } : {}),
          toolCall: tool.toolCall,
          toolResult: tool.context,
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
        orderId: demoOrder.id,
        assistantResponse: completion.text,
        source: parsed.data.appName,
        promptVersion: parsed.data.promptVersion,
        intent: tool.intent,
        toolCall: tool.toolCall,
        toolResult: tool.context,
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
