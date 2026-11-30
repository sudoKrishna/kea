# Kea

Kea is an LLM evaluation workspace with a TypeScript/Express API, a Next.js dashboard, and a SQLite database accessed through Prisma ORM.

## Requirements

- Bun
- Node.js 24 or newer
- A DeepSeek API key

## Run locally

From the repository root:

```sh
bun install
cp backend/.env.example backend/.env
```

Add your key to `backend/.env`:

```env
DEEPSEEK_API_KEY=your_deepseek_api_key
DATABASE_URL=file:../data/kea.sqlite
```

The database URL points to `backend/data/kea.sqlite`, the same SQLite file used by the previous direct-SQLite backend.

If you already have a database created by the earlier Kea version, baseline it once before starting:

```sh
bun run --filter @repo/backend db:baseline
```

Only run this command for an existing Kea database. For a fresh database, skip it; the backend applies the initial Prisma migration automatically.

Start the API and dashboard in separate terminals:

```sh
bun run --filter @repo/backend dev
bun run --filter web dev
```

- Dashboard: http://localhost:3000
- API health: http://localhost:8000/health

The backend applies committed migrations before starting. Prisma Client is generated as part of the backend development and build commands.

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
  -d '{"prompt":"What is 2 + 2?","candidateResponse":"4","referenceAnswer":"4"}'
```

Compare versions on the golden dataset:

```sh
curl -X POST http://localhost:8000/api/v1/regressions \
  -H 'Content-Type: application/json' \
  -d '{"baselineVersion":"prompt-v1","candidateVersion":"prompt-v2","scoreDropThreshold":0.25}'
```
