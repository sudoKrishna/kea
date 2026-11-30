# Kea backend

TypeScript API for submitting and reviewing LLM-as-judge evaluation runs, built with Express.

## Local setup

From the repository root, run bun install, copy backend/.env.example to backend/.env, then run bun run --filter @repo/backend dev.

Set OPENAI_API_KEY before submitting an evaluation. OPENAI_BASE_URL can point to an OpenAI-compatible local or hosted model. Cost is recorded only when both token-rate settings are configured.

## API

- GET /health
- POST /api/v1/evaluations with prompt, candidateResponse, and optional referenceAnswer
- GET /api/v1/evaluations?limit=25&offset=0
- GET /api/v1/evaluations/:id

Runs are stored in SQLite. Each judgment includes correctness, helpfulness, safety, and faithfulness scores with confidence and rationale, plus measured latency and token usage. Cost is calculated from the configured token rates. Additional provider adapters, inter-judge aggregation, golden datasets, and regression comparison remain follow-up work.
