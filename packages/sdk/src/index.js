export class KeaClient {
  constructor({ baseUrl = process.env.KEA_API_URL || "http://localhost:8000", ingestKey = process.env.KEA_INGEST_KEY, reviewKey = process.env.KEA_REVIEW_KEY, accessToken = process.env.KEA_ACCESS_TOKEN } = {}) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.accessToken = accessToken;
    this.keys = { ingestKey, reviewKey };
  }

  async request(path, { method = "GET", body, auth = "none" } = {}) {
    const key = this.keys[auth];
    const keyHeader = auth === "ingestKey" ? "x-kea-ingest-key" : "x-kea-review-key";
    const headers = { accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }), ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : key ? { [keyHeader]: key } : {}) };
    const response = await fetch(`${this.baseUrl}${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`Kea API ${response.status}: ${result.error || response.statusText}`);
    return result;
  }

  createEvaluation(input) { return this.request("/api/v1/evaluations", { method: "POST", body: input }); }
  listEvaluations({ limit = 25, offset = 0 } = {}) { return this.request(`/api/v1/evaluations?limit=${limit}&offset=${offset}`); }
  listGoldenCases({ limit = 50, offset = 0 } = {}) { return this.request(`/api/v1/golden-cases?limit=${limit}&offset=${offset}`); }
  createRegression(input) { return this.request("/api/v1/regressions", { method: "POST", body: input }); }
  ingestTraffic(events) { return this.request("/api/v1/traffic/events", { method: "POST", body: { events }, auth: "ingestKey" }); }
  listDatasetCandidates({ status = "pending", limit = 50, offset = 0 } = {}) { return this.request(`/api/v1/dataset-candidates?status=${encodeURIComponent(status)}&limit=${limit}&offset=${offset}`, { auth: "reviewKey" }); }
  reviewDatasetCandidate(id, input) { return this.request(`/api/v1/dataset-candidates/${encodeURIComponent(id)}/review`, { method: "POST", body: input, auth: "reviewKey" }); }
  listEvaluators() { return this.request("/api/v1/evaluators", { auth: "reviewKey" }); }
  listEvaluatorProposals({ status = "pending" } = {}) { return this.request(`/api/v1/evaluator-proposals?status=${encodeURIComponent(status)}`, { auth: "reviewKey" }); }
  reviewEvaluatorProposal(id, input) { return this.request(`/api/v1/evaluator-proposals/${encodeURIComponent(id)}/review`, { method: "POST", body: input, auth: "reviewKey" }); }
  suggestEvaluator(goldenCaseId) { return this.request("/api/v1/evaluators/suggest", { method: "POST", body: { goldenCaseId }, auth: "reviewKey" }); }
  createEvaluator(input) { return this.request("/api/v1/evaluators", { method: "POST", body: input, auth: "reviewKey" }); }
  submitHumanReview(evaluationId, input) { return this.request(`/api/v1/evaluations/${encodeURIComponent(evaluationId)}/reviews`, { method: "POST", body: input, auth: "reviewKey" }); }
  getCalibration({ limit = 200 } = {}) { return this.request(`/api/v1/reviews/calibration?limit=${limit}`, { auth: "reviewKey" }); }
  listAutopilotPolicies() { return this.request("/api/v1/autopilot/policies", { auth: "reviewKey" }); }
  saveAutopilotPolicy(input) { return this.request("/api/v1/autopilot/policies", { method: "POST", body: input, auth: "reviewKey" }); }
  runAutopilot() { return this.request("/api/v1/autopilot/run", { method: "POST", auth: "reviewKey" }); }
  setEvaluatorEnabled(id, enabled) { return this.request(`/api/v1/evaluators/${encodeURIComponent(id)}`, { method: "PATCH", body: { enabled }, auth: "reviewKey" }); }
  updateEvaluator(id, input) { return this.request(`/api/v1/evaluators/${encodeURIComponent(id)}`, { method: "PUT", body: input, auth: "reviewKey" }); }
}
