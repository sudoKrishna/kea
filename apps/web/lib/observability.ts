export const observabilitySections = {
  users: { title: "Users", description: "Review activity grouped by the user IDs reported by your application." },
  patterns: { title: "Patterns", description: "Find recurring themes using traffic tags." },
  architecture: { title: "Architecture", description: "See how traffic sources use model versions and tools." },
  tools: { title: "Tools", description: "Compare reported tool activity, outcomes, cost, and latency." },
  errors: { title: "Errors", description: "Investigate failure signatures in recorded traffic." },
  logs: { title: "Logs", description: "Inspect recorded inputs, outputs, and event metadata." },
  alerts: { title: "Alerts", description: "Monitor failure thresholds in the workspace." },
  integrations: { title: "Integrate your agent", description: "Connect traffic, evaluations, and deployment checks to Kea." },
} as const;

export type ObservabilitySection = keyof typeof observabilitySections;

export type TrafficSample = {
  id: string;
  source: string;
  modelVersion: string | null;
  prompt: string;
  response: string;
  tags: string[];
  metadata: Record<string, unknown>;
  createdAt: string;
};

function stringValue(metadata: Record<string, unknown>, field: string) {
  const value = metadata[field];
  return typeof value === "string" ? value.trim() : "";
}

function metricValue(metadata: Record<string, unknown>, field: string) {
  const value = metadata[field];
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

export function readTrafficSample(sample: TrafficSample) {
  const status = stringValue(sample.metadata, "status").toLowerCase();
  const error = stringValue(sample.metadata, "errorCode") || stringValue(sample.metadata, "error");
  return {
    ...sample,
    user: stringValue(sample.metadata, "userId"),
    conversation: stringValue(sample.metadata, "conversationId"),
    tool: stringValue(sample.metadata, "toolName"),
    outcome: error || ["failed", "error"].includes(status) ? "Failed" : ["success", "succeeded", "ok"].includes(status) ? "Success" : "Unreported",
    error,
    cost: metricValue(sample.metadata, "costUsd"),
    latency: metricValue(sample.metadata, "latencyMs"),
  } as const;
}

export type ObservedEvent = ReturnType<typeof readTrafficSample>;

export function groupTraffic(events: ObservedEvent[], keys: (event: ObservedEvent) => string[]) {
  const groups = new Map<string, [ObservedEvent, ...ObservedEvent[]]>();
  for (const event of events) {
    for (const key of new Set(keys(event))) {
      if (!key) continue;
      const items = groups.get(key);
      if (items) items.push(event);
      else groups.set(key, [event]);
    }
  }
  return Array.from(groups).sort((a, b) => b[1].length - a[1].length);
}

export function reportedCost(events: ObservedEvent[]) {
  const costs = events.flatMap(({ cost }) => cost === null ? [] : [cost]);
  return costs.length ? costs.reduce((sum, cost) => sum + cost, 0) : null;
}
