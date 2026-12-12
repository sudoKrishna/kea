import { randomUUID } from "node:crypto";

export class KeaClient {
  #interactions = new Map();
  #users = new Map();
  #pending = new Set();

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

  identify(userId, properties) {
    this.#users.set(userId, { ...this.#users.get(userId), ...properties });
  }

  begin({ userId, agentName, input, conversationId, interactionId = randomUUID(), modelVersion, tags }) {
    if (!interactionId.trim()) throw new Error("Kea interaction IDs must be nonempty.");
    if (this.#interactions.has(interactionId)) {
      throw new Error(`Kea interaction "${interactionId}" is already active.`);
    }

    const startedAt = performance.now();
    const properties = {};
    const eventTags = tags?.slice();
    let event;
    let submission;

    const interaction = {
      id: interactionId,
      setProperties: (updates) => {
        if (event) throw new Error("Kea interaction properties are finalized after end().");
        Object.assign(properties, updates);
      },
      end: (output, success = true) => {
        event ??= {
          source: agentName,
          modelVersion,
          prompt: input,
          response: output,
          tags: eventTags,
          metadata: {
            ...properties,
            userId,
            conversationId,
            interactionId,
            userProperties: this.#users.get(userId),
            latencyMs: Math.round(performance.now() - startedAt),
            status: success ? "success" : "failed",
            success,
          },
        };
        if (submission) return submission;

        const delivery = this.ingestTraffic([event]).then(
          (result) => {
            this.#interactions.delete(interactionId);
            return result;
          },
          (error) => {
            submission = undefined;
            throw error;
          },
        ).finally(() => this.#pending.delete(delivery));
        submission = delivery;
        this.#pending.add(delivery);
        return delivery;
      },
    };
    this.#interactions.set(interactionId, interaction);
    return interaction;
  }

  getInteraction(interactionId) {
    return this.#interactions.get(interactionId);
  }

  async shutdown() {
    const results = await Promise.allSettled(this.#pending);
    const failure = results.find(({ status }) => status === "rejected");
    if (failure) throw failure.reason;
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
