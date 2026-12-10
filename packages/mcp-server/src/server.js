import readline from "node:readline";
import { KeaClient } from "@kea/sdk";

const client = new KeaClient();
const tools = [
  { name: "create_evaluation", description: "Score a model response with configured Kea judges and deterministic evaluators. Pass candidate model latency/cost when available.", inputSchema: { type: "object", properties: { prompt: { type: "string" }, candidateResponse: { type: "string" }, modelVersion: { type: "string" }, candidateLatencyMs: { type: "number" }, candidateCostUsd: { type: "number" } }, required: ["prompt", "candidateResponse"] } },
  { name: "list_golden_cases", description: "List approved Kea golden dataset cases.", inputSchema: { type: "object", properties: {} } },
  { name: "create_regression", description: "Compare two model or prompt versions on available golden cases.", inputSchema: { type: "object", properties: { baselineVersion: { type: "string" }, candidateVersion: { type: "string" } }, required: ["baselineVersion", "candidateVersion"] } },
  { name: "ingest_traffic", description: "Send real prompt and response samples into Kea's human-review queue.", inputSchema: { type: "object", properties: { events: { type: "array", items: { type: "object" } } }, required: ["events"] } },
  { name: "list_dataset_candidates", description: "List traffic examples awaiting human review.", inputSchema: { type: "object", properties: { status: { type: "string", enum: ["pending", "approved", "rejected", "all"] } } } },
  { name: "run_autopilot", description: "Apply retention policies and report the active traffic review backlog.", inputSchema: { type: "object", properties: {} } },
  { name: "get_judge_calibration", description: "Compare stored human ratings with judge scores.", inputSchema: { type: "object", properties: {} } },
  { name: "review_dataset_candidate", description: "Review a traffic candidate; approval requires a human-verified reference answer.", inputSchema: { type: "object", properties: { id: { type: "string" }, decision: { type: "string", enum: ["approve", "reject"] }, referenceAnswer: { type: "string" }, reviewerNote: { type: "string" } }, required: ["id", "decision"] } },
  { name: "create_evaluator", description: "Save a reviewed deterministic evaluator definition.", inputSchema: { type: "object", properties: { name: { type: "string" }, description: { type: "string" }, rules: { type: "array", items: { type: "object" } } }, required: ["name", "description", "rules"] } },
  { name: "list_evaluator_proposals", description: "List evaluator drafts automatically proposed from human-approved traffic examples.", inputSchema: { type: "object", properties: { status: { type: "string" } } } },
  { name: "review_evaluator_proposal", description: "Approve or reject an evaluator draft; approval enables the checks on future evaluations.", inputSchema: { type: "object", properties: { id: { type: "string" }, decision: { type: "string", enum: ["approve", "reject"] }, rules: { type: "array", items: { type: "object" } } }, required: ["id", "decision"] } },
  { name: "submit_human_review", description: "Rate an evaluation across correctness, helpfulness, safety, and faithfulness.", inputSchema: { type: "object", properties: { evaluationId: { type: "string" }, reviewerId: { type: "string" }, dimensions: { type: "object" }, notes: { type: "string" } }, required: ["evaluationId", "reviewerId", "dimensions"] } },
];

async function call(name, args = {}) {
  switch (name) {
    case "create_evaluation": return client.createEvaluation(args);
    case "list_golden_cases": return client.listGoldenCases();
    case "create_regression": return client.createRegression(args);
    case "ingest_traffic": return client.ingestTraffic(args.events);
    case "list_dataset_candidates": return client.listDatasetCandidates(args);
    case "run_autopilot": return client.runAutopilot();
    case "get_judge_calibration": return client.getCalibration();
    case "review_dataset_candidate": return client.reviewDatasetCandidate(args.id, args);
    case "create_evaluator": return client.createEvaluator(args);
    case "list_evaluator_proposals": return client.listEvaluatorProposals(args);
    case "review_evaluator_proposal": return client.reviewEvaluatorProposal(args.id, args);
    case "submit_human_review": return client.submitHumanReview(args.evaluationId, args);
    default: throw new Error(`Unknown Kea tool: ${name}`);
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of rl) {
  if (!line.trim()) continue;
  let request;
  try {
    request = JSON.parse(line);
    if (request.method === "notifications/initialized" || request.method?.startsWith("notifications/")) continue;
    let result;
    if (request.method === "initialize") {
      result = { protocolVersion: request.params?.protocolVersion || "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "kea", version: "0.1.0" } };
    } else if (request.method === "ping") result = {};
    else if (request.method === "tools/list") result = { tools };
    else if (request.method === "tools/call") {
      const data = await call(request.params?.name, request.params?.arguments ?? {});
      result = { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data };
    } else if (request.method === "resources/list") result = { resources: [] };
    else throw new Error(`Unsupported method: ${request.method}`);
    if (request.id !== undefined) process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: request.id, result })}\n`);
  } catch (error) {
    if (request?.id !== undefined) process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: request.id, error: { code: -32000, message: error instanceof Error ? error.message : String(error) } })}\n`);
  }
}
