# Kea backend

TypeScript API for LLM-as-judge evaluations, built with Express and Prisma.

## Local setup

From the repository root, run `bun install`, copy `backend/.env.example` to `backend/.env`, and configure credentials for the judges you want to use. Start PostgreSQL with `docker compose up -d --wait postgres`, then run `bun run --filter @repo/backend dev`.

| Judge provider | API key | Model setting | Default model |
| --- | --- | --- | --- |
| `deepseek` | `DEEPSEEK_API_KEY` | `DEEPSEEK_MODEL` | `deepseek-flash` |
| `groq` | `GROQ_API_KEY` | `GROQ_MODEL` | `openai/gpt-oss-120b` |
| `cerebras` | `CEREBRAS_API_KEY` | `CEREBRAS_MODEL` | `qwen-3.8-27b` |
| `cohere` | `COHERE_API_KEY` | `COHERE_MODEL` | `command-a-plus-05-2026` |

Set `JUDGE_PROVIDER=groq` in `backend/.env` to make Groq the default. The dashboard's evaluation form also lets you choose a judge for that run. API clients can include `"judgeProvider": "groq"` in evaluation and regression requests. Single-judge mode uses one judge. To compare two versions using Groq, use Groq for both evaluations and the regression request. Kea matches the configured judge provider and model on both sides.

Cost is estimated when the selected judge reports both token counts and its input and output prices per million tokens are configured in `backend/.env`.

### Judge panel

Select **Panel** in the dashboard or send `"judgeMode": "panel"` on an evaluation request. Kea sends the same input to DeepSeek, Groq, Cerebras, and Cohere in parallel. The API accepts an optional `"judgeWeights": {"deepseek": 2, "groq": 1, "cerebras": 1, "cohere": 1}`. Unspecified weights default to 1.

Kea averages the successful judges' scores and confidence by weight for each dimension, then averages the four dimension scores equally. The dashboard shows each judge's score, confidence, rationale, and unweighted score range. Each panel call has a 45-second deadline. A missing key or failing provider is visible as a failed attempt and excluded from the average. If all providers fail, the evaluation fails. Panel token and cost totals are omitted when any contributor is missing.


## API

- GET /health
- POST /api/v1/golden-cases with name, prompt, referenceAnswer, and optional tags
- GET /api/v1/golden-cases and GET /api/v1/golden-cases/:id
- POST /api/v1/traffic/events (requires `x-kea-ingest-key`)
- GET /api/v1/dataset-candidates?status=pending (requires `x-kea-review-key`)
- POST /api/v1/dataset-candidates/:id/review (requires `x-kea-review-key`)
- GET/POST /api/v1/evaluators and POST /api/v1/evaluators/suggest
- POST /api/v1/evaluations/:id/reviews and GET /api/v1/reviews/calibration
- POST /api/v1/autopilot/policies, GET /api/v1/autopilot/policies, and POST /api/v1/autopilot/run
- POST /api/v1/evaluations with prompt and candidateResponse, or goldenCaseId, candidateResponse, and modelVersion
- Evaluations can include candidateLatencyMs and candidateCostUsd to make version experiments compare the model's own serving metrics
- GET /api/v1/evaluations?limit=25&offset=0
- GET /api/v1/evaluations/:id
- POST /api/v1/regressions with baselineVersion, candidateVersion, and optional scoreDropThreshold
- GET /api/v1/regressions and GET /api/v1/regressions/:id

## Golden case regression flow

Create a case and keep the returned id:

```sh
curl -X POST http://localhost:8000/api/v1/golden-cases \
  -H 'Content-Type: application/json' \
  -d '{"name":"addition","prompt":"What is 2 + 2?","referenceAnswer":"4","tags":["math"]}'
```

Submit one evaluated response for each version. The API uses the saved prompt and reference answer for that case:

```sh
curl -X POST http://localhost:8000/api/v1/evaluations \
  -H 'Content-Type: application/json' \
  -d '{"goldenCaseId":"<case-id>","candidateResponse":"4","modelVersion":"prompt-v1"}'
```

Repeat with the new response and a version such as `prompt-v2`, then compare them:

```sh
curl -X POST http://localhost:8000/api/v1/regressions \
  -H 'Content-Type: application/json' \
  -d '{"baselineVersion":"prompt-v1","candidateVersion":"prompt-v2","scoreDropThreshold":0.25}'
```

The comparison uses the latest successful score for each golden case and version. It reports per-case score deltas, average scores, missing cases, and regressions. Runs and comparisons are stored in PostgreSQL. Each judge result also includes correctness, helpfulness, safety, and faithfulness scores with confidence and rationale, plus measured latency and token usage. Regression comparisons currently use single-judge evaluations.

# Traffic dataset review

Kea can ingest real prompt/response samples, deduplicate them, and queue them for human review before they become golden cases.

Set `TRAFFIC_INGEST_API_KEY` and `DATASET_REVIEW_API_KEY` to separate random secrets in the backend environment. Traffic batches are accepted at `POST /api/v1/traffic/events` with the `x-kea-ingest-key` header. Reviewers use the `/datasets` page and the review key to inspect pending items. Approving requires entering a human-verified reference answer; that answer is stored as a golden case in the same transaction as the candidate decision.

After initial setup, open **Settings → API keys** to generate or rotate both credentials. Kea stores only SHA-256 hashes in PostgreSQL and returns the raw keys to the browser once; the web app keeps them in that browser's local storage and automatically uses the reviewer key on protected workspace pages. Copy the ingestion key to your application server's secret store. Rotating either key pair invalidates the previous keys immediately. On the first rotation, the existing `DATASET_REVIEW_API_KEY` from `backend/.env` authorizes the request; after that, the current reviewer key is required. This starter app is single-workspace and has no user login, so only trusted operators should have the reviewer key.

See [`docs/platform-architecture.md`](../docs/platform-architecture.md) for the full flow, API example, architecture map, six capability areas, and staged implementation plan.

## Public workspace access

Set `KEA_PUBLIC_WORKSPACES` on the backend to enable signed, workspace-scoped access. Keep the value private because it contains database URLs.

```json
{
  "issuer": "https://identity.example",
  "audience": "kea-api",
  "publicKey": "-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----",
  "databases": {
    "customer-a": "postgresql://user:password@postgres/customer_a",
    "customer-b": "postgresql://user:password@postgres/customer_b"
  }
}
```

Provision and migrate each workspace database before adding it to this map. Do not reuse a physical database across workspace IDs, including via host aliases. Run migrations separately against each workspace URL with deployment credentials. Keep the runtime database accounts separate and grant them access only to their assigned database. The default `DATABASE_URL` remains the local/deployment default and receives no public request traffic.

A trusted identity service must authenticate individuals, check workspace membership, and issue RS256 access tokens with `iss`, `aud`, `sub`, `workspace_id`, `role`, `iat`, and `exp`. Tokens expire within one hour. Issue a separate token to switch workspaces. The account menu accepts a workspace access token for the current browser tab. The SDK, CLI, and MCP server accept a token in `KEA_ACCESS_TOKEN`. For ingestion, issue role `ingest`, which can only submit traffic. Viewers can read, reviewers can read and modify, and admins can also permanently delete editable records. Legacy workspace keys are unavailable in this mode.

Before public deployment, connect your sign-in and membership management to the token issuer, configure HTTPS and abuse limits at your gateway, and verify migrations and credentials for every customer database. The puzzle socket is disabled in public mode until it supports workspace-aware authentication.
