# Kea backend

TypeScript API for LLM-as-judge evaluation runs, built with Express and DeepSeek.

## Local setup

From the repository root, run bun install, copy backend/.env.example to backend/.env, put your DeepSeek key in DEEPSEEK_API_KEY, then run bun run --filter @repo/backend dev.

The default OpenAI-compatible DeepSeek endpoint is https://api.deepseek.com and the default model is deepseek-flash. Set DEEPSEEK_BASE_URL if using a different compatible endpoint. Cost is recorded only when both token-rate settings are configured.

## API

- GET /health
- POST /api/v1/evaluations with prompt, candidateResponse, and optional referenceAnswer
- GET /api/v1/evaluations?limit=25&offset=0
- GET /api/v1/evaluations/:id

Runs are stored in SQLite. Each judgment includes correctness, helpfulness, safety, and faithfulness scores with confidence and rationale, plus measured latency and token usage. Additional provider adapters, inter-judge aggregation, golden datasets, and regression comparison remain follow-up work.
