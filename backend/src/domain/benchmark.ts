export const benchmarkProviders = [
  "deepseek",
  "groq",
  "cerebras",
  "cohere",
] as const;
export type BenchmarkProvider = (typeof benchmarkProviders)[number];

export const benchmarkSkills = [
  "math",
  "coding",
  "writing",
  "reasoning",
  "general",
] as const;
export type BenchmarkSkill = (typeof benchmarkSkills)[number];

export const benchmarkDimensions = [
  "correctness",
  "reasoning",
  "clarity",
  "helpfulness",
  "skill",
] as const;
export type BenchmarkDimension = (typeof benchmarkDimensions)[number];

export interface BenchmarkHistoryTurn {
  prompt: string;
  answers: Partial<Record<BenchmarkProvider, string>>;
}

export interface BenchmarkUsage {
  latencyMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
}

export interface BenchmarkJudgment {
  provider: BenchmarkProvider;
  model: string;
  dimensions: Record<BenchmarkDimension, { score: number; rationale: string }>;
  confidence: number;
  usage: BenchmarkUsage;
}

export type BenchmarkAnswer = {
  provider: BenchmarkProvider;
  model: string;
} & (
  | {
      status: "answered";
      text: string;
      usage: BenchmarkUsage;
      judgments: BenchmarkJudgment[];
      expectedJudges: number;
      scores: Record<BenchmarkDimension, number> | null;
      overall: number | null;
      agreement: number | null;
      confidence: number | null;
    }
  | {
      status: "failed";
      reason: string;
    }
);

export interface BenchmarkTraceSpan {
  id: string;
  phase: "classification" | "answer" | "judge";
  provider: BenchmarkProvider;
  model: string;
  startMs: number;
  durationMs: number;
  status: "completed" | "partial" | "failed";
}

export interface BenchmarkTrace {
  durationMs: number;
  spans: BenchmarkTraceSpan[];
}

export interface BenchmarkTurn {
  id: string;
  createdAt: string;
  prompt: string;
  skill: BenchmarkSkill;
  classification: "model" | "fallback";
  answers: BenchmarkAnswer[];
  trace?: BenchmarkTrace;
}
