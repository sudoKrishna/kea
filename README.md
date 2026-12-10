# Kea

Kea is an LLM evaluation workspace with a TypeScript/Express API, a Next.js dashboard, and a PostgreSQL database accessed through Prisma ORM.

The evaluation platform includes traffic-to-golden-case review, LLM judges plus deterministic evaluators, human/judge calibration, model-version quality/cost/latency comparisons, a Node SDK, CLI, stdio MCP server, and per-source autopilot policies. See the [platform architecture guide](docs/platform-architecture.md) for endpoint details and production boundaries.

## Requirements

- Bun
- Node.js 24 or newer
- Docker with Compose for local PostgreSQL
- An API key for DeepSeek, Groq, Cerebras, or Cohere

## Run locally

From the repository root:

```sh
bun install
cp -n backend/.env.example backend/.env
```

Set your judge credentials and PostgreSQL connection URL in `backend/.env`. For example, to use Groq:

```env
JUDGE_PROVIDER=groq
GROQ_API_KEY=your_groq_api_key
DATABASE_URL=postgresql://kea:kea@127.0.0.1:5433/kea
TRAFFIC_INGEST_API_KEY=<random-secret>
DATASET_REVIEW_API_KEY=<different-random-secret>
```

See the [backend README](backend/README.md) for judge models and pricing settings.

Start PostgreSQL from the repository root:

```sh
docker compose up -d --wait postgres
```

If you have existing SQLite data, run the one-time import into a fresh PostgreSQL database:

```sh
bun run --filter @repo/backend db:deploy
bun run --filter @repo/backend db:generate
bun run --filter @repo/backend db:import-sqlite
```

The import reads `backend/data/kea.sqlite` by default and preserves IDs, timestamps, and comparisons. It leaves the SQLite file intact and skips IDs already present in PostgreSQL. Pass an absolute file path after `db:import-sqlite` to import a different SQLite database.

Start the API and dashboard in separate terminals:

```sh
bun run --filter @repo/backend dev
bun run --filter web dev
```

- Dashboard: http://localhost:3000
- Puzzle Lab: http://localhost:3000/puzzle
- Locomotion Lab: http://localhost:3000/locomotion
- API health: http://localhost:8000/health
- Dataset review: http://localhost:3000/datasets
- Evaluator and autopilot controls: http://localhost:3000/control/evaluators

Puzzle Lab streams a live room over WebSockets. Select **Start run** to let DeepSeek, Groq, Cerebras, and Cohere play automatically. Configure all four provider keys to complete the room. The room and its round log last as long as the browser connection. If you serve the dashboard from a custom origin, set `WEB_ORIGIN` to that exact origin in `backend/.env`.

Locomotion Lab trains a simplified humanoid controller on an optional three-hurdle course. The gait uses foot support, balance, a preparatory crouch, and a low jump arc; collisions and hurdle clearance affect scores when obstacles are enabled. The strongest controller becomes the next generation's parent, while optional provider feedback can focus the parameter search. Simulation and replay work without an API key. Training history stays in the current page session.

The backend applies pending migrations before starting. Prisma Client is generated as part of the backend development and build commands.

## Prisma commands

Run these from the repository root:

```sh
bun run --filter @repo/backend db:generate
bun run --filter @repo/backend db:studio
bun run --filter @repo/backend db:migrate
```

`db:migrate` opens Prisma's development migration flow. Commit the created migration under `backend/prisma/migrations`.

The database code is split by responsibility:

- `backend/prisma/schema.prisma` defines the database models and their table mappings.
- `backend/src/db/client.ts` creates the shared Prisma client.
- `backend/src/db/evaluations.ts`, `golden-cases.ts`, and `regressions.ts` contain named database functions for each feature.
- `backend/src/db/database.ts` re-exports those functions as the small database API used by the rest of the backend.

Routes call functions such as `listEvaluations()` directly; there is no database class to construct or pass around.

## API examples

Create a golden case:

```sh
curl -X POST http://localhost:8000/api/v1/golden-cases \
  -H 'Content-Type: application/json' \
  -d '{"name":"addition","prompt":"What is 2 + 2?","referenceAnswer":"4","tags":["math"]}'
```

Create an evaluation:

```sh
curl -X POST http://localhost:8000/api/v1/evaluations \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"What is 2 + 2?","candidateResponse":"4","referenceAnswer":"4","modelVersion":"prompt-v1","candidateLatencyMs":420,"candidateCostUsd":0.0002}'
```

`candidateLatencyMs` and `candidateCostUsd` are optional metrics from the model-serving application. Kea keeps them separate from the judge's own call latency and cost, and uses the candidate metrics in version experiments.

Compare versions on the golden dataset:

```sh
curl -X POST http://localhost:8000/api/v1/regressions \
  -H 'Content-Type: application/json' \
  -d '{"baselineVersion":"prompt-v1","candidateVersion":"prompt-v2","scoreDropThreshold":0.25}'
```
