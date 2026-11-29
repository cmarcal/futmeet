# @futmeet/api

REST API for Futmeet — manages rooms, players, games and team sorting for casual football pickup games.

---

## Architecture

The API follows a **layered architecture** with manual dependency injection wired at the composition root (`src/composition.ts`, `src/app.ts`).

```
HTTP Request
    ↓
Route         — endpoint definitions, zod request validation
    ↓
Controller    — parses request, calls service, formats response
    ↓
Service       — business rules, error translation, orchestration
    ↓
Repository    — guarded statements and atomic batches, WriteResult<T>
    ↓
Query         — raw SQL execution, row → domain type mapping
    ↓
PostgreSQL
```

Each module owns its full vertical slice. Dependencies flow downward — services never import from controllers, repositories never import from services.

### Key design decisions

- **Composition root** — all dependencies are wired manually in `src/composition.ts` and `src/app.ts`. No DI container.
- **Guarded writes** — D1 has no interactive transactions or row locks, so each write is one SQL statement that carries its own guard, or one atomic `db.batch`. No read sits between a check and the write it protects, which prevents TOCTOU races (e.g. two concurrent `startGame` calls). See [ADR 021](../../src/docs/adr/20261129-021-d1-writes-without-transactions.md).
- **WriteResult\<T\>** — repository write methods return a discriminated union `{ ok: true, data: T } | { ok: false, reason: string }` instead of throwing, keeping control flow explicit.
- **Query/Repository split** — `query/` holds raw SQL and row mapping; `repository/` chooses which statements share a batch and applies the guards. This makes each layer independently testable.

---

## Project structure

```
src/
├── app.ts                # createApp(deps): the Hono app, no I/O and no listen
├── composition.ts        # Wires repositories → services → controllers
├── server.ts             # Node entry (@hono/node-server): pool, listen, graceful shutdown
├── worker.ts             # Cloudflare Worker entry: builds the app lazily from bindings
├── nodeEnv.ts            # The only process.env reader: builds an Env-like object for the Node entry
│
├── core/
│   ├── config/           # Env type, parseConfig(env): Zod-validated, memoized per isolate
│   ├── http/             # Hono env types, client IP resolution
│   ├── error/            # AppError base class and global error handler
│   ├── framework/        # d1 (Db type, position helpers), postgres (databaseUrl guard for the Knex scripts)
│   ├── logger/           # JSON-line logger (Node and Workers)
│   ├── request-id/       # Request id + one log line per request
│   ├── security/         # Secure headers, CORS, rate limits, origin check, session/API-key auth
│   └── validation/       # zod schemas and the validate() middleware
│
├── modules/
│   ├── room/             # Room module (see Modules section)
│   └── game/             # Game module (see Modules section)
│
├── migrations/           # Knex migration files (one table per file)
└── seeds/                # Knex seed data for local development
```

---

## Modules

### Room module (`src/modules/room/`)

Manages rooms — waiting areas where players are collected before a game starts.

| Layer | Responsibility |
|---|---|
| `route/` | Registers 8 Hono routes under `/api/v1/rooms` |
| `controller/` | HTTP handlers — parse params/body, call service, set status codes |
| `service/` | Business rules: room must exist, room must not have started, player must exist |
| `repository/` | One guarded statement or one atomic `db.batch` per write; returns `WriteResult<T>` |
| `query/` | All SQL for rooms and room_players; row → `Room`/`Player` mapping |
| `entity/` | DB row types (`RoomRow`, `RoomPlayerRow`) |
| `error/` | `RoomNotFound` (404), `RoomPlayerNotFound` (404), `RoomAlreadyStarted` (409), `InvalidReorderIndices` (400) |


---

### Game module (`src/modules/game/`)

Manages games — created from a room or standalone, tracks players and team assignments.

| Layer | Responsibility |
|---|---|
| `route/` | Registers 8 Hono routes under `/api/v1/games` |
| `controller/` | HTTP handlers |
| `service/` | Business rules: game must exist, team count must be 2–10 |
| `repository/` | Atomic batches; `createFromRoom` guards on "room has no game" in SQL to prevent duplicate games |
| `query/` | All SQL for games, game_players, teams, team_players; full assembly in `findById` |
| `entity/` | DB row types (`GameRow`, `GamePlayerRow`, `TeamRow`, `TeamPlayerRow`) |
| `error/` | `GameNotFound` (404), `GamePlayerNotFound` (404), `InvalidTeamCount` (400), `InvalidReorderIndices` (400) |

---

## Libraries

| Library | Purpose |
|---|---|
| **hono** | HTTP framework on Web-standard Request/Response; runs on Node and Cloudflare Workers |
| **@hono/node-server** | Node adapter used by `src/server.ts` |
| **zod** + **@hono/zod-validator** | Request params/body validation |
| **pg** | PostgreSQL driver for the Knex scripts only (the runtime uses D1) |
| **knex** | Migration runner and schema builder — used only for `db:*` scripts |
| **wrangler** | Runs the Worker entry locally in workerd (`npm run dev:worker`) |
| **@futmeet/shared** | Internal monorepo package — domain types (`Room`, `Player`, `Game`, `Team`) and utilities (`generateGameId`, `generatePlayerId`, `sortTeams`) |
| **tsx** | Runs TypeScript files directly — used by migration/seed scripts and `dev` watch |
| **vitest** | Unit testing framework |
| **oxlint** | Fast linter (Rust-based ESLint replacement) |

---

## Getting started

### Prerequisites

- Node.js 26+
- Docker (for local PostgreSQL)

### 1. Environment

```bash
cp .dev.vars.example .dev.vars   # gitignored; read by `wrangler dev` and by the Node entry
```

Default values work out of the box with the Docker setup. Every variable is listed in [Environment variables](#environment-variables).

### 2. Start the database

```bash
npm run db:up       # starts postgres:16 on 127.0.0.1:5432 (dev only)
```

### 3. Run migrations

```bash
npm run db:migrate  # creates all tables
```

To also load seed data (8 players, 1 completed game, 2 teams):

```bash
npm run db:seed
```

Or do both at once:

```bash
npm run db:fresh    # rollback all → migrate → seed
```

### 4. Start the API

```bash
npm run dev         # hot reload at http://localhost:3001
```

There is no Swagger UI any more (it was removed with Fastify); the module tables above list the routes.

### 5. Run the Worker entry locally (optional)

```bash
npm run dev:worker               # wrangler dev (workerd) at http://localhost:8787
```

`wrangler dev` needs Node 22.12 or newer and runs fully local: no Cloudflare account, no deploy. The Worker uses the `DB` binding, a local D1 under `.wrangler/state`; run `npm run d1:migrate` once first. `npm run dev` (Node entry) opens the same local D1 through Wrangler's `getPlatformProxy`, so both entries share the data. The Docker image has no working database until the cutover issues (#103, #104) remove it. Config comes from `wrangler.toml` `[vars]` plus `.dev.vars` (step 1). If a variable is missing or invalid, the first request answers 500 and the Worker logs the variable names and rules, never the values.

---

## Environment variables

Configuration reaches the Worker as `env` (vars, secrets, bindings), typed by `Env` in `src/core/config/index.ts` and validated once per isolate by `parseConfig(env)`. Local values live in `.dev.vars` (gitignored, template `.dev.vars.example`); non-secret per-environment values live in `wrangler.toml` (`[vars]`, `[env.preview.vars]`, `[env.production.vars]`); secrets are set with `wrangler secret put`. See the [secrets runbook](../../docs/runbooks/secrets.md). A test (`src/__tests__/envDocs.test.ts`) keeps this table, `.dev.vars.example`, the `wrangler.toml` vars and the `Env` type in sync. Real values are never documented or committed.

`process.env` is read in exactly one place, `src/nodeEnv.ts`, which the Node entry (`src/server.ts`) and the Knex scripts use. It loads `.dev.vars` (variables already in the process win) and maps the legacy `NODE_ENV` to `ENVIRONMENT`. It goes away with the Node entry and the Knex scripts at the cutover; a test fails if `process.env` appears anywhere else in `src`.

| Variable | Required | Secret | Purpose | Example |
|---|---|---|---|---|
| `ENVIRONMENT` | no | no | `development` (default), `test`, `preview` or `production`; `production` turns on the guards for `API_KEY` and `SESSION_SECRET`; anything but `development` and `test` sets the `Secure` cookie flag | `production` |
| `NODE_ENV` | no | no | Legacy name of `ENVIRONMENT`, read by the Node entry only (docker-compose sets it) | `production` |
| `PORT` | no | no | Node entry only: HTTP port (default 3001) | `3001` |
| `DATABASE_URL` | Knex scripts only | yes | Postgres connection string for the `db:*` scripts; the app no longer reads it. In production it needs a real password and `sslmode=require` | `postgresql://USER:PASSWORD@HOST/futmeet?sslmode=require` |
| `ALLOWED_ORIGINS` | production | no | Comma-separated browser origins allowed by CORS (default `http://localhost:5173`) | `https://futmeet.example.com` |
| `API_KEY` | yes | yes | Shared key the web proxy sends in `x-api-key`; in production it must not be a placeholder and needs at least 24 characters | `<output of openssl rand -hex 32>` |
| `SESSION_SECRET` | yes | yes | Signs the `fm_session` cookie; at least 32 characters everywhere, and in production not a placeholder | `<output of openssl rand -base64 48>` |
| `SESSION_TTL_SECONDS` | no | no | Session cookie lifetime in seconds (default 2592000, 30 days) | `2592000` |
| `LOG_LEVEL` | no | no | Log level: debug, info, warn or error (default `info`) | `info` |
| `TRUST_PROXY` | no | no | `true` where the platform sets the client IP header (Cloudflare does) | `true` |

Bindings (`DB` for D1, `ASSETS` for the static site, `RL_GLOBAL`, `RL_CREATE`, `RL_SESSION` and `RL_READY` for rate limiting) are declared on `Env`; they are not variables. The Worker answers 500 on every request if `DB` is missing.

Rate limit budgets are not env vars: each is a Workers Rate Limiting binding with a 60 s window, and the limit lives in `wrangler.toml` (`[[ratelimits]]`, per environment). Current budgets per minute and location: `RL_GLOBAL` 120 (session or IP), `RL_CREATE` 10 (IP), `RL_SESSION` 10 (IP), `RL_READY` 30 (IP). `/health` is exempt. The Node entry (`npm run dev`) has no bindings and uses an in-memory counter with the same numbers.

With `ENVIRONMENT=production` the API refuses to serve (Worker: HTTP 500 on every request; Node: exits at startup) if `SESSION_SECRET` is a placeholder, if `API_KEY` is a placeholder (contains `change-me`, `secret`, `password` and similar) or shorter than 24 characters. The Knex scripts keep their own guard for a default `DATABASE_URL` password or a missing `sslmode`. The error names the variable and the rule, never the value.

## Production database

Production uses a managed Postgres, not the compose `db` (which is dev only). `DATABASE_URL` comes from GitHub Secrets (`production` environment) and must end in `?sslmode=require`. With `ENVIRONMENT=production` the API and `db:migrate` refuse a default password or a URL without `sslmode`. Backups and the restore drill: [runbook](../../docs/runbooks/database-backup-restore.md); decision: [ADR 005](../../src/docs/adr/20260406-005-managed-postgres-in-production.md).

Migrations are a one-shot release step: `npm run docker:deploy` migrates first and stops if it fails; rollback and lock handling are in the [migrations runbook](../../docs/runbooks/database-migrations.md).

---

## Database scripts

| Script | Description |
|---|---|
| `npm run db:up` | Start Docker Postgres |
| `npm run db:down` | Stop Docker Postgres |
| `npm run db:migrate` | Run pending migrations |
| `npm run db:rollback` | Rollback last migration batch |
| `npm run db:reset` | Rollback all + migrate latest |
| `npm run db:seed` | Run seed file |
| `npm run db:fresh` | Reset + seed (clean slate) |
| `npm run db:status` | Show migration status |

### D1 scripts (local, needs Node 22.12+)

The D1 schema lives in `migrations/*.sql` (Wrangler format, forward only) and is what the repositories query. Writes are one guarded statement or one `db.batch`, see [ADR 021](../../src/docs/adr/20261129-021-d1-writes-without-transactions.md). Rollback is D1 Time Travel (7 days on the free plan). See [ADR 020](../../src/docs/adr/20261129-020-d1-schema-and-migrations.md).

| Script | Description |
|---|---|
| `npm run d1:migrate` | Apply migrations to the local D1 (`wrangler d1 migrations apply DB --local`) |
| `npm run d1:seed` | Load `seeds/01_initial_data.sql` into the local D1 |
| `npm run d1:reset` | Delete the local D1 state and migrate again |
| `npm run d1:check` | Apply migrations and seed to an empty local D1 (what CI runs) |

---

## Other scripts

```bash
npm run build   # compile TypeScript → dist/
npm run start   # run compiled app
npm run test    # run the suite: Node project plus the workers project (workerd, local D1), see ADR 023
npm run lint    # run oxlint
```
