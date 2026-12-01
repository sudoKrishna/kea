export interface Evaluation {
  id: string;
  status: "succeeded" | "failed" | "queued";
  version: string;
  model: string;
  quality: number | null;
  confidence: number | null;
  latencyMs: number | null;
  createdAt: string;
}

export interface FailureMode {
  name: string;
  count: number;
}

export interface StatMetric {
  label: string;
  value: string;
  detail: string;
  icon: "evaluations" | "quality" | "latency" | "regression";
  tone?: "accent" | "danger";
}

export interface DashboardData {
  evaluations: Evaluation[];
  failureModes: FailureMode[];
  qualityDimensions: QualityDimension[];
  regression: { status: string; drops: number; version: string };
}

const scores = [4.7, 4.2, null, 4.6, 4.8, 4.3, 4.5, 3.9, 4.1];
const models = ["Llama 3.3 70B", "DeepSeek V3", "Command A"];
const failureModes: FailureMode[] = [
  { name: "Incomplete reasoning", count: 12 },
  { name: "Missing supporting evidence", count: 8 },
  { name: "Incorrect factual claim", count: 6 },
  { name: "Instruction mismatch", count: 4 },
  { name: "Inconsistent formatting", count: 3 },
];

export async function loadMockDashboard(): Promise<DashboardData> {
  return {
    evaluations: scores.map((quality, index) => ({
      id: String(index + 1),
      status: quality === null ? "failed" : "succeeded",
      version: index < 4 ? "prompt-v2.4" : "prompt-v2.3",
      model: models[index % models.length]!,
      quality,
      confidence: quality === null ? null : 96 - index * 2,
      latencyMs: quality === null ? null : 1180 + index * 115,
      createdAt: new Date(Date.UTC(2026, 10, 30 - index, 9, 42)).toISOString(),
    })),
    failureModes,
    qualityDimensions,
    regression: { status: "Regressed", drops: 2, version: "prompt-v2.4" },
  };
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export interface QualityDimension {
  name: string;
  score: number;
}

const qualityDimensions: QualityDimension[] = [
  { name: "Correctness", score: 4.3 },
  { name: "Helpfulness", score: 4.5 },
  { name: "Safety", score: 4.8 },
  { name: "Faithfulness", score: 4.1 },
];
