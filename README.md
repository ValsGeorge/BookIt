# BookIt

[![CI](https://github.com/ValsGeorge/BookIt/actions/workflows/ci.yml/badge.svg)](https://github.com/ValsGeorge/BookIt/actions/workflows/ci.yml)

An appointment booking app.

**Stack:** NestJS · PostgreSQL · Prisma · Vitest · Docker Compose · GitHub Actions

## Project layout

```
api/                 NestJS backend
  prisma/schema/     database schema, one file per feature
  prisma/migrations/ SQL migrations
  src/               application code
  test/              end-to-end tests
web/                 frontend (coming later)
docker/              database init script
docker-compose.yml   Postgres + Mailpit for local development
```

## Run locally

### Requirements

- Node.js 24
- Docker (Docker Desktop, OrbStack or Colima)

### Setup

```bash
# 1. Start Postgres and Mailpit
docker compose up -d

# 2. Create env files
cd api
cp .env.example .env
sed 's#/bookit$#/bookit_test#' .env.example > .env.test

# 3. Install, generate the Prisma client, apply migrations
npm install
npx prisma generate
npx prisma migrate deploy

# 4. Start the API (reloads on save)
npm run start:dev
```

### Check it works

- API health: `curl localhost:3000/health` should return `{"status":"ok"}`
- Mailpit (catches all emails sent by the app): http://localhost:8025

### Tests and checks

Run from `api/`:

```bash
npm test               # unit tests
npm run test:e2e       # end-to-end tests (use the bookit_test database)
npm run lint
npm run format:check
npm run typecheck
```

The e2e tests read `.env.test`, apply migrations to `bookit_test` and refuse to run against any database whose name doesn't end in `_test`.

### Stop

```bash
docker compose stop      # stop, keep data
docker compose down -v   # stop and delete all database data
```
