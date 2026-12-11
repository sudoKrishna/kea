import type { TrafficSample } from "./observability";

const scenarios = [
  { source: "Helpdesk assistant", tool: "lookup_help", tag: "Account access", prompt: "How do I reset my password?", answer: "Open the sign-in page and choose Forgot password." },
  { source: "Order assistant", tool: "find_order", tag: "Order tracking", prompt: "Where can I see the status of my order?", answer: "Open Orders and select Track shipment." },
  { source: "Helpdesk assistant", tool: "search_policy", tag: "Refund policy", prompt: "How long do I have to request a refund?", answer: "Request a refund within 30 days from the Orders page." },
  { source: "Order assistant", tool: "create_return", tag: "Returns", prompt: "How do I start a return?", answer: "Select Start a return next to the item on your Orders page." },
];

export function sampleTraffic(): TrafficSample[] {
  const now = Date.now();
  return Array.from({ length: 32 }, (_, index) => {
    const scenario = scenarios[index % scenarios.length]!;
    const timeout = index % 8 === 1 && index !== 9;
    const rejected = index % 12 === 3;
    const response = timeout ? "Order lookup timed out. Please try again." : rejected ? "This order is not eligible for a return." : scenario.answer;
    return {
      id: `sample-event-${32 - index}`,
      source: scenario.source,
      modelVersion: index < 16 ? "assistant-v2" : "assistant-v1",
      prompt: scenario.prompt,
      response,
      tags: [scenario.tag, ...(timeout ? ["Tool timeout"] : rejected ? ["Eligibility check"] : [])],
      createdAt: new Date(now - (index + 1) * 4 * 3_600_000).toISOString(),
      metadata: {
        userId: `sample-user-${index % 8 + 1}`,
        conversationId: `sample-thread-${index % 8 + 1}-${index < 16 ? 1 : 2}`,
        traceId: `sample-trace-${index % 8 + 1}-${index < 16 ? 1 : 2}`,
        agent: scenario.source,
        locale: "en-US",
        input: { message: scenario.prompt, userId: `sample-user-${index % 8 + 1}` },
        output: { message: response },
        toolName: scenario.tool,
        status: timeout || rejected ? "failed" : "success",
        ...(timeout ? { errorCode: "LOOKUP_TIMEOUT" } : rejected ? { errorCode: "RETURN_INELIGIBLE" } : {}),
        latencyMs: timeout ? 3500 + index * 17 : 135 + index * 19,
        costUsd: (12 + index % 8 * 3) / 10_000,
      },
    };
  });
}
