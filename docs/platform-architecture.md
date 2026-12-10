# Kea evaluation platform: architecture and build map

Kea is an evaluation control plane. It collects examples from application traffic, turns reviewed examples into a test dataset, scores model outputs, compares versions, and exposes those workflows to products and automation.

## The six product areas

| Area | Purpose | Kea implementation |
| --- | --- | --- |
| Golden datasets | Keep a versioned collection of realistic prompts and trusted expected answers. | `TrafficEvent` stores a deduplicated traffic sample. `DatasetCandidate` stores its review state. A human-approved candidate creates a `GoldenCase`. |
| Evaluators | Score answers with model judges and repeatable programmatic rules. | `backend/src/judges` contains the judge adapters and scoring panel. Deterministic checks should be stored as versioned evaluator definitions and run alongside the panel. |
| Human review | Measure and improve trust in generated scores and labels. | Dataset reviewers edit the expected answer before approval. The next extension is paired judge/human labels with agreement and calibration metrics. |
| Experiments | Compare prompt or model versions on the same data, including quality, latency, and cost. | Evaluation runs persist quality, latency, token counts, and cost. Regression runs compare baseline and candidate versions. |
| Runs anywhere | Let application code and automation call the same API. | Versioned HTTP API is the shared core. Add thin TypeScript SDK, `kea` CLI, MCP server, and CI examples as clients of that API. |
| Autopilot | Keep samples and checks current as production traffic changes. | Traffic ingestion continuously deduplicates and queues examples. Human approval gates promotion. Next: configurable sampling, privacy filters, retention, and scheduled evaluator refresh proposals. |

## Current request flow

1. The application sends a bounded batch of `{ source, modelVersion, prompt, response, tags, metadata }` to `POST /api/v1/traffic/events`.
2. The API validates the payload, fingerprints each prompt/response/source tuple, ignores duplicates, and stores each new event with a pending dataset candidate.
3. A reviewer opens `/datasets`, enters the reviewer key, checks the actual prompt and model response, and writes a trusted reference answer.
4. Approval transactionally creates a `GoldenCase` and marks the candidate approved. Rejection records the human decision without polluting the dataset.
5. Existing evaluation endpoints can score model responses against approved cases. Existing regression endpoints compare model versions on those cases.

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

## Build sequence

1. Traffic ingestion, deduplication, review queue, approval into golden cases. **Implemented in this change.**
2. Add project/workspace identity and per-project API keys; replace shared secrets with scoped, revocable keys before onboarding multiple customers.
3. Add deterministic evaluator definitions (`contains`, JSON schema, regex, latency/cost thresholds) and version them. Run those with the existing judge panel.
4. Record reviewer labels for evaluator results; show judge/human agreement, disagreement reasons, and confidence calibration.
5. Build experiment orchestration on the current evaluation/regression primitives; report quality, latency, and cost distributions per version.
6. Publish typed SDK and CLI clients. Add MCP tools for `create_evaluation`, `run_experiment`, `list_dataset_candidates`, and `submit_review`; have all clients call the same API.
7. Add autopilot policies: sampling rate, PII redaction, retention, duplicate/near-duplicate clustering, minimum reviewer agreement, dataset drift alerts, and proposed evaluator updates. Autopilot can propose; explicit policies control what it is allowed to publish automatically.

## Production gaps to close

This is a first vertical slice, not a multi-tenant production release. It uses shared service keys and stores submitted prompts and outputs as supplied. Before connecting sensitive production traffic, add workspace isolation, scoped key management, configurable redaction/retention, audit records, rate limits, and reviewer identity. Do not send secrets or unnecessary personal data in `metadata`.
