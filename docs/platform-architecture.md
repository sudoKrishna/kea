# Kea evaluation platform: architecture and build map

Kea is an evaluation control plane. It collects examples from application traffic, turns reviewed examples into a test dataset, scores model outputs, compares versions, and exposes those workflows to products and automation.

## The six product areas

| Area | Purpose | Kea implementation |
| --- | --- | --- |
| Golden datasets | Keep a versioned collection of realistic prompts and trusted expected answers. | `TrafficEvent` stores a deduplicated traffic sample. `DatasetCandidate` stores its review state. A human-approved candidate creates a `GoldenCase`. |
| Evaluators | Score answers with model judges and repeatable programmatic rules. | `backend/src/judges` runs LLM judges. Versioned deterministic evaluator definitions support text contains/excludes, maximum length, and valid JSON checks. Suggestions can be drafted from a golden case and reviewed before enabling. |
| Human review | Measure and improve trust in generated scores and labels. | Reviewers score completed evaluations on four dimensions. Calibration reports mean absolute score error and within-one-point agreement. Dataset reviewers separately verify reference answers. |
| Experiments | Compare prompt or model versions on the same data, including quality, latency, and cost. | Regression runs report per-case and average quality, latency, and cost. Optional cost/latency increase limits can mark a comparison as regressed. |
| Runs anywhere | Let application code and automation call the same API. | A Node SDK, `kea` CLI, and stdio MCP server call the versioned HTTP API. |
| Autopilot | Keep samples and checks current as production traffic changes. | Source policies control deterministic sampling, email/phone redaction, daily candidate caps, and retention. Ingestion continuously queues new samples and human approval generates evaluator proposals. A daily GitHub Actions workflow calls the maintenance endpoint to delete expired traffic and report backlog; promotion remains human-approved. |

## Current request flow

1. The application sends a bounded batch of `{ source, modelVersion, prompt, response, tags, metadata }` to `POST /api/v1/traffic/events`.
2. The API validates the payload, fingerprints each prompt/response/source tuple, ignores duplicates, and stores each new event with a pending dataset candidate.
3. A reviewer opens `/datasets`, enters the reviewer key, checks the actual prompt and model response, and writes a trusted reference answer.
4. Approval transactionally creates a `GoldenCase` and marks the candidate approved. Rejection records the human decision without polluting the dataset.
5. Existing evaluation endpoints score model responses against approved cases. Callers can send `candidateLatencyMs` and `candidateCostUsd` measured by their model-serving application; Kea stores those separately from judge-call latency and cost.
6. Approval also creates a deterministic evaluator proposal from that golden example. A reviewer inspects or edits its rules in `/control/evaluators`, then approves it to enable the checks.
7. Regression endpoints compare candidate quality, latency, and cost across model versions.

The response copied from production is only a suggestion. It is deliberately not silently treated as ground truth: the reviewer must enter the reference answer before approval.

## Storage map

```text
backend/src/domain/       Input validation and stable API types
backend/src/routes/       HTTP boundary, authentication, status codes
backend/src/db/           Persistence operations and transactions
backend/src/judges/       LLM judge providers and score aggregation
backend/prisma/schema.prisma
backend/prisma/migrations/  Database evolution
apps/web/app/datasets/    Reviewer route
apps/web/components/datasets/ Reviewer queue UI
```

Keep routes thin: parse and authenticate requests there, then call one persistence or service operation. Keep database-specific queries out of the UI and judge provider modules.

## API examples

Configure two different secrets on the backend. Generate them with a password manager or `openssl rand -hex 32` and set `TRAFFIC_INGEST_API_KEY` and `DATASET_REVIEW_API_KEY` in the backend deployment environment. Never put either secret in a `NEXT_PUBLIC_*` variable.

```bash
curl -X POST "$KEA_API/api/v1/traffic/events" \
  -H "content-type: application/json" \
  -H "x-kea-ingest-key: $TRAFFIC_INGEST_API_KEY" \
  -d '{"events":[{"source":"support-assistant","modelVersion":"prompt-v3","prompt":"How do I reset my password?","response":"Use the reset link on the sign-in page.","tags":["account"],"metadata":{}}]}'
```

Open `https://<web-host>/datasets`, enter the review key, verify the answer, then approve or reject. The reviewer API is `GET /api/v1/dataset-candidates?status=pending` and `POST /api/v1/dataset-candidates/:id/review`.

## Clients

Install the workspace packages with Bun, then use `@kea/sdk` from your Node application server. Set `KEA_API_URL` and `KEA_INGEST_KEY` for a local workspace, or `KEA_ACCESS_TOKEN` to an ingestion-role token for a public workspace.

### Track interactions in TypeScript

```ts
import { randomUUID } from "node:crypto";
import { KeaClient } from "@kea/sdk";

const kea = new KeaClient();
const conversationId = randomUUID();
kea.identify("u-123", { plan: "pro" });

const turn = kea.begin({
  userId: "u-123",
  agentName: "support",
  input: "Where is my order?",
  conversationId,
});
turn.setProperties({ toolName: "lookup_order" });
await turn.end("Your order is in transit.");

kea.begin({
  userId: "u-123",
  agentName: "support",
  input: "When will it arrive?",
  conversationId,
  interactionId: "req-2",
});
const followUp = kea.getInteraction("req-2");
followUp?.setProperties({ errorCode: "TIMEOUT" });
await followUp?.end("Order lookup timed out.", false);
await kea.shutdown();
```

Start the interaction before your AI call and end it with the actual reply or a safe error summary. Kea measures elapsed time and records the outcome in Workspace Logs. Reuse a conversation ID across turns and a stable user ID across conversations. User properties are attached to events from the client that called `identify()`. Input and output must be nonempty strings within the traffic API limits.

Await `end()` to check delivery. If delivery fails, call `end()` again on the same interaction to retry the finalized event. `shutdown()` waits for sends already in progress. Saved events remain subject to the source's sampling and retention policies.

### CLI

The CLI accepts JSON files for request bodies.

```sh
KEA_API_URL=https://your-kea-api.example \
KEA_INGEST_KEY=... KEA_REVIEW_KEY=... \
node packages/cli/src/cli.js evaluate --file evaluation.json

node packages/cli/src/cli.js traffic send --file traffic-batch.json
node packages/cli/src/cli.js regression --file regression.json
node packages/cli/src/cli.js autopilot run
```

Start the MCP server with `node packages/mcp-server/src/server.js`. Configure `KEA_API_URL`, `KEA_INGEST_KEY`, and `KEA_REVIEW_KEY` in the MCP host. It exposes tools for evaluations, datasets, review, regression, calibration, evaluator creation, and autopilot maintenance.

Use `.github/workflows/kea-regression.yml` as a reusable GitHub Actions gate after your deployment has posted evaluation runs for both versions. It fails when the regression API reports a quality, cost, or latency regression, or when the configured metric gate is incomplete.

## Build sequence

1. Traffic ingestion, deduplication, review queue, approval into golden cases. **Implemented.**
2. Deterministic evaluator definitions and suggestions, run alongside the LLM judge panel. **Implemented for the initial rule set.**
3. Human scoring and judge calibration. **Implemented with shared reviewer key and caller-provided reviewer ID; production identity integration remains.**
4. Quality/cost/latency version comparisons. **Implemented as API and dashboard comparison flow.**
5. SDK, CLI, and MCP clients. **Initial implementations included.**
6. Autopilot policies for sampling, basic PII redaction, source caps, and retention. **Implemented.** A daily GitHub Actions workflow runs retention maintenance; configure the `KEA_API_URL` and `DATASET_REVIEW_API_KEY` repository secrets to enable it.
7. Production hardening: workspace isolation, individual identity and roles, key rotation, configurable redaction/retention, audit events, rate limits, near-duplicate detection, evaluator drift alerts, confidence calibration by slice, and automated CI gates.

## Production gaps to close

Local mode uses one workspace, shared service keys, and caller-provided reviewer IDs. Its older evaluation and golden-case APIs accept unauthenticated requests. Public workspace mode requires a trusted external token issuer and isolates each workspace in a dedicated database. See the backend README for provisioning and access requirements. A hosted identity flow, account and workspace provisioning, and deployment abuse controls still need integration before a public launch. PII redaction covers common email and phone patterns and is not a complete sensitive-data detector. Review policy and redaction behavior before connecting sensitive traffic; do not send secrets or unnecessary personal data in `metadata`.
