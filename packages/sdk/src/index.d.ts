export type KeaClientOptions = { baseUrl?: string; ingestKey?: string; reviewKey?: string };
export type TrafficEvent = { source: string; modelVersion?: string; prompt: string; response: string; tags?: string[]; metadata?: Record<string, unknown> };
export type EvaluatorRule = { type: "contains" | "not_contains"; value: string } | { type: "max_chars"; value: number } | { type: "valid_json" };
export declare class KeaClient {
  constructor(options?: KeaClientOptions);
  createEvaluation(input: { prompt?: string; candidateResponse: string; goldenCaseId?: string; modelVersion?: string; candidateLatencyMs?: number; candidateCostUsd?: number; judgeMode?: "panel"; judgeWeights?: Record<string, number> }): Promise<Record<string, unknown>>;
  listEvaluations(options?: { limit?: number; offset?: number }): Promise<{ items: Record<string, unknown>[] }>;
  listGoldenCases(options?: { limit?: number; offset?: number }): Promise<{ items: Record<string, unknown>[] }>;
  createRegression(input: { baselineVersion: string; candidateVersion: string; scoreDropThreshold?: number; maxCostIncreasePercent?: number; maxLatencyIncreasePercent?: number }): Promise<Record<string, unknown>>;
  ingestTraffic(events: TrafficEvent[]): Promise<Record<string, unknown>>;
  listDatasetCandidates(options?: { status?: string; limit?: number; offset?: number }): Promise<{ items: Record<string, unknown>[] }>;
  reviewDatasetCandidate(id: string, input: { decision: "approve" | "reject"; referenceAnswer?: string; reviewerNote?: string }): Promise<Record<string, unknown>>;
  listEvaluators(): Promise<{ items: Record<string, unknown>[] }>;
  listEvaluatorProposals(options?: { status?: string }): Promise<{ items: Record<string, unknown>[] }>;
  reviewEvaluatorProposal(id: string, input: { decision: "approve" | "reject"; rules?: EvaluatorRule[] }): Promise<Record<string, unknown>>;
  suggestEvaluator(goldenCaseId: string): Promise<{ name: string; description: string; rules: EvaluatorRule[] }>;
  createEvaluator(input: { name: string; description: string; rules: EvaluatorRule[] }): Promise<Record<string, unknown>>;
  setEvaluatorEnabled(id: string, enabled: boolean): Promise<Record<string, unknown>>;
  updateEvaluator(id: string, input: { name: string; description: string; rules: EvaluatorRule[] }): Promise<Record<string, unknown>>;
  submitHumanReview(evaluationId: string, input: { reviewerId: string; dimensions: Record<"correctness" | "helpfulness" | "safety" | "faithfulness", number>; notes?: string }): Promise<Record<string, unknown>>;
  getCalibration(options?: { limit?: number }): Promise<Record<string, unknown>>;
  listAutopilotPolicies(): Promise<{ items: Record<string, unknown>[] }>;
  saveAutopilotPolicy(input: { source: string; enabled?: boolean; sampleRate?: number; retentionDays?: number; dailyCandidateLimit?: number; redactPii?: boolean }): Promise<Record<string, unknown>>;
  runAutopilot(): Promise<Record<string, unknown>>;
}
