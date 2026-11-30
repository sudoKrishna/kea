# Kea backend

TypeScript API for LLM-as-judge evaluation runs, built with Express and DeepSeek.

## Local setup

From the repository root, run bun install, copy backend/.env.example to backend/.env, put your DeepSeek key in DEEPSEEK_API_KEY, then run bun run --filter @repo/backend dev.

The default OpenAI-compatible DeepSeek endpoint is https://api.deepseek.com and the default model is deepseek-flash. Set DEEPSEEK_BASE_URL if using a different compatible endpoint. Cost is recorded only when both token-rate settings are configured.

## API

- GET /health
- POST /api/v1/golden-cases with name, prompt, referenceAnswer, and optional tags
- GET /api/v1/golden-cases and GET /api/v1/golden-cases/:id
- POST /api/v1/evaluations with prompt and candidateResponse, or goldenCaseId, candidateResponse, and modelVersion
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

The comparison uses the latest successful score for each golden case and version. It reports per-case score deltas, average scores, missing cases, and regressions. Runs and comparisons are stored in SQLite. Each judge result also includes correctness, helpfulness, safety, and faithfulness scores with confidence and rationale, plus measured latency and token usage. Additional provider adapters and inter-judge aggregation remain follow-up work.
