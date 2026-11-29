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
Repository    — atomic batches, guards in SQL, WriteResult<T>
    ↓
Query         — raw SQL execution, row → domain type mapping
    ↓
Db            — thin wrapper over the D1 binding (a node:sqlite adapter in Node)
    ↓
D1 (SQLite)
```

Each module owns its full vertical slice. Dependencies flow downward — services never import from controllers, repositories never import from services.

### Key design decisions

- **Composition root** — all dependencies are wired manually in `src/composition.ts` and `src/app.ts`. No DI container.
- **No interactive transactions** — D1 has none, so nothing reads, decides in JS and then writes. Each write is one statement or one `db.batch([...])` (atomic, one round trip) whose SQL carries the guards (room exists, no game started, position = max + 1). Race conditions (two concurrent `startGame`, N parallel `addPlayer`) are closed in SQL, not with row locks. See [ADR 021](../../src/docs/adr/20261129-021-d1-repositories.md) for the patterns and the rows-written cost of every operation.
- **WriteResult\<T\>** — repository write methods return a discriminated union `{ ok: true, data: T } | { ok: false, reason: string }` instead of throwing, keeping control flow explicit.
- **Query/Repository split** — `query/` holds raw SQL and row mapping (ISO text to `Date`, 0/1 to `boolean`); `repository/` turns the outcome into `WriteResult` and owns retries. This makes each layer independently testable.

---

## Project structure

```
src/
├── app.ts                # createApp(deps): the Hono app, no I/O and no listen
├── composition.ts        # Wires repositories → services → controllers
├── server.ts             # Node entry (@hono/node-server): SQLite file, listen, graceful shutdown
├── migrate.ts            # One-shot: apply migrations/*.sql to the SQLite file (Docker migrate stage)
├── nodeDatabase.ts       # Opens SQLITE_PATH behind the D1 interface (Node only)
├── worker.ts             # Cloudflare Worker entry: builds the app lazily from bindings
├── nodeEnv.ts            # The only process.env reader: builds an Env-like object for the Node entry
│
├── core/
│   ├── config/           # Env type, parseConfig(env): Zod-validated, memoized per isolate
│   ├── http/             # Hono env types, client IP resolution
│   ├── error/            # AppError base class and global error handler
│   ├── framework/d1/     # D1 types, Db wrapper, position SQL, node:sqlite adapter + migration runner
│   ├── logger/           # JSON-line logger (Node and Workers)
│   ├── request-id/       # Request id + one log line per request
│   ├── security/         # Secure headers, CORS, rate limits, origin check, session/API-key auth
│   └── validation/       # zod schemas and the validate() middleware
│
├── modules/
│   ├── room/             # Room module (see Modules section)
│   └── game/             # Game module (see Modules section)
│
```

Outside `src/`: `migrations/*.sql` (Wrangler D1 format, forward only) and `seeds/01_initial_data.sql`.

---

## Modules

### Room module (`src/modules/room/`)

Manages rooms — waiting areas where players are collected before a game starts.

| Layer | Responsibility |
|---|---|
| `route/` | Registers 8 Hono routes under `/api/v1/rooms` |
| `controller/` | HTTP handlers — parse params/body, call service, set status codes |
| `service/` | Business rules: room must exist, room must not have started, player must exist |
| `repository/` | Maps query outcomes to `WriteResult<T>`; retries a position clash |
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
| `repository/` | `createFromRoom` is one guarded batch (no duplicate games); `sort` writes teams only if the players are unchanged |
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
| **wrangler** | Runs the Worker entry and local D1 in workerd (`npm run dev:worker`, `npm run d1:*`) |
| **@futmeet/shared** | Internal monorepo package — domain types (`Room`, `Player`, `Game`, `Team`) and utilities (`generateGameId`, `generatePlayerId`, `sortTeams`) |
| **tsx** | Runs TypeScript files directly — used by `dev` watch and the Docker migrate stage |
| **vitest** | Unit testing framework |
| **oxlint** | Fast linter (Rust-based ESLint replacement) |

---

## Getting started

### Prerequisites

- Node.js 26+ (22.12+ is enough for `wrangler` and `node:sqlite`)

### 1. Environment

```bash
cp .dev.vars.example .dev.vars   # gitignored; read by `wrangler dev` and by the Node entry
```

Default values work out of the box. Every variable is listed in [Environment variables](#environment-variables).

### 2. Start the API

```bash
npm run dev         # hot reload at http://localhost:3001
```

The Node entry stores data in a SQLite file (`SQLITE_PATH`, default `.wrangler/node/futmeet.sqlite`, created on first start) and applies the files in `migrations/` itself, so there is no database to start and no migrate step. Delete the file to start from scratch.

There is no Swagger UI any more (it was removed with Fastify); the module tables above list the routes.

### 3. Run the Worker entry locally (optional)

```bash
npm run dev:worker               # wrangler dev (workerd) at http://localhost:8787
```

`wrangler dev` needs Node 22.12 or newer and runs fully local: no Cloudflare account, no deploy. The Worker uses the `DB` binding declared in `wrangler.toml`; create its local schema first with `npm run d1:migrate` (and `npm run d1:seed` for sample data). Config comes from `wrangler.toml` `[vars]` plus `.dev.vars` (step 1). If a variable is missing or invalid, the first request answers 500 and the Worker logs the variable names and rules, never the values.

---

## Environment variables

Configuration reaches the Worker as `env` (vars, secrets, bindings), typed by `Env` in `src/core/config/index.ts` and validated once per isolate by `parseConfig(env)`. Local values live in `.dev.vars` (gitignored, template `.dev.vars.example`); non-secret per-environment values live in `wrangler.toml` (`[vars]`, `[env.preview.vars]`, `[env.production.vars]`); secrets are set with `wrangler secret put`. See the [secrets runbook](../../docs/runbooks/secrets.md). A test (`src/__tests__/envDocs.test.ts`) keeps this table, `.dev.vars.example`, the `wrangler.toml` vars and the `Env` type in sync. Real values are never documented or committed.

`process.env` is read in exactly one place, `src/nodeEnv.ts`, which the Node entries (`src/server.ts`, `src/migrate.ts`) use. It loads `.dev.vars` (variables already in the process win) and maps the legacy `NODE_ENV` to `ENVIRONMENT`. A test fails if `process.env` appears anywhere else in `src`.

| Variable | Required | Secret | Purpose | Example |
|---|---|---|---|---|
| `ENVIRONMENT` | no | no | `development` (default), `test`, `preview` or `production`; `production` turns on the guards for `API_KEY` and `SESSION_SECRET`; anything but `development` and `test` sets the `Secure` cookie flag | `production` |
| `NODE_ENV` | no | no | Legacy name of `ENVIRONMENT`, read by the Node entry only (docker-compose sets it) | `production` |
| `PORT` | no | no | Node entry only: HTTP port (default 3001) | `3001` |
| `SQLITE_PATH` | no | no | Node entry only: SQLite file behind the D1 interface (default `.wrangler/node/futmeet.sqlite`; the Docker image uses `/data/futmeet.sqlite`) | `.wrangler/node/futmeet.sqlite` |
| `ALLOWED_ORIGINS` | production | no | Comma-separated browser origins allowed by CORS (default `http://localhost:5173`) | `https://futmeet.example.com` |
| `API_KEY` | yes | yes | Shared key the web proxy sends in `x-api-key`; in production it must not be a placeholder and needs at least 24 characters | `<output of openssl rand -hex 32>` |
| `SESSION_SECRET` | yes | yes | Signs the `fm_session` cookie; at least 32 characters everywhere, and in production not a placeholder | `<output of openssl rand -base64 48>` |
| `SESSION_TTL_SECONDS` | no | no | Session cookie lifetime in seconds (default 2592000, 30 days) | `2592000` |
| `LOG_LEVEL` | no | no | Log level: debug, info, warn or error (default `info`) | `info` |
| `RATE_LIMIT_MAX` | no | no | Requests per minute per client IP for all routes (default 120) | `120` |
| `RATE_LIMIT_CREATE_MAX` | no | no | Requests per minute per client IP for room and game creation (default 10) | `10` |
| `RATE_LIMIT_SESSION_MAX` | no | no | Requests per minute per client IP for `POST /api/v1/session` (default 10) | `10` |
| `TRUST_PROXY` | no | no | `true` where the platform sets the client IP header (Cloudflare does) | `true` |

Bindings are not variables: `DB` (D1) is required, and the Worker answers 500 naming it when it is missing; `ASSETS` (the static site) is wired by the deploy issue.

With `ENVIRONMENT=production` the API refuses to serve (Worker: HTTP 500 on every request; Node: exits at startup) if `SESSION_SECRET` is a placeholder, if `API_KEY` is a placeholder (contains `change-me`, `secret`, `password` and similar) or shorter than 24 characters. The error names the variable and the rule, never the value.

## Database

The database is Cloudflare D1 (SQLite). The schema is `migrations/*.sql` in Wrangler format, forward only; rollback is D1 Time Travel (7 days on the free plan). See [ADR 020](../../src/docs/adr/20261129-020-d1-schema-and-migrations.md) for the schema and [ADR 021](../../src/docs/adr/20261129-021-d1-repositories.md) for the repositories, the free-plan limits and the rows written per operation.

### D1 scripts (local, needs Node 22.12+)

They act on the local D1 that `npm run dev:worker` uses (`.wrangler/state`), not on the Node entry's SQLite file.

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
npm run test    # run unit tests
npm run lint    # run oxlint
```
