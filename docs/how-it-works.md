# How FutMeet works

This page explains how the code is organized and why. For setup and scripts see the [README](../README.md); for operating production see the [runbooks](runbooks/README.md).

## Big picture

```mermaid
flowchart LR
  Browser["Browser (React SPA)"] -->|"static files"| Assets["Workers assets layer"]
  Browser -->|"/api/*, /health, /ready"| Worker["Worker (Hono API)"]
  Worker --> RL["Rate limiting bindings"]
  Worker --> D1[("Cloudflare D1")]
```

One Cloudflare Worker serves everything on one origin. `apps/api/wrangler.toml` lists `run_worker_first = ["/api", "/api/*", "/health", "/ready"]`: only those paths run the Worker, every other request is answered by the assets layer from `apps/web/dist`, and unknown paths fall back to `index.html` (single-page app). Decisions: [ADR 026](../src/docs/adr/20261129-026-cloudflare-workers-and-d1-as-hosting-target.md), [ADR 025](../src/docs/adr/20261129-025-cloudflare-deploy-pipeline.md).

## Monorepo layout

npm workspaces orchestrated by Turbo.

| Path | Role |
|---|---|
| `apps/api` | Hono API. `src/worker.ts` is the Cloudflare entry, `src/server.ts` the Node entry for local dev. Migrations in `migrations/`, seeds in `seeds/` |
| `apps/web` | React 19 + Vite SPA |
| `packages/shared` | Types, Zod schemas and utils used by both apps, imported as `@futmeet/shared/types`, `@futmeet/shared/schemas` and `@futmeet/shared/utils` (never by relative path across packages) |
| `packages/sensors` | The checks behind `npm run verify` |
| `packages/e2e` | Playwright mobile end-to-end tests |
| `packages/tsconfig`, `packages/oxlint-config` | Shared TypeScript and oxlint configuration |

## API

### Layers

The API has two feature modules, `room` and `game` (`apps/api/src/modules/`), plus shared infrastructure in `apps/api/src/core/` (config, error, health, http, logger, request-id, security, validation, and the D1 helpers in `framework/d1`). Inside a module the layers run:

```
Route -> Controller -> Service -> Repository -> Query
```

| Layer | Does |
|---|---|
| Route | Declares paths, validation (Zod schemas from `@futmeet/shared`) and per-route middleware |
| Controller | Reads the request, calls the service, shapes the response |
| Service | Business rules. It contains no try/catch and does no pre-check reads |
| Repository | Runs the writes and reads and assembles entities |
| Query | Only builds D1 prepared statements |

Everything is wired by hand: `apps/api/src/composition.ts` builds the controllers from the D1 binding and `apps/api/src/app.ts` (`createApp`) builds the Hono app. The app does no I/O at import time; the Worker builds it on the first request and reuses it for the life of the isolate. Errors are thrown as typed errors and converted to HTTP responses by one error handler (`api-error-handling` skill). Path aliases: `@/*`, `@core/*`, `@modules/*`.

Request order in `createApp`: request context and request id, error handler, security (headers, CORS, rate limits, origin check, auth), a 1 MiB body limit, health routes, then `/api/v1/rooms` and `/api/v1/games`.

### D1 writes without transactions

D1 has no interactive transactions and no row locks. Each repository write is therefore either one guarded SQL statement or one `db.batch([...])`, which runs its statements in order and applies all of them or none. Guards (for example "the room exists and has no game yet") live inside the SQL, so there is no read between a check and the write it protects. Position renumbering uses a negative-position detour so the unique `(room_id, position)` index never collides. Repositories return a `WriteResult` so the service can tell "not found" from "already started" without try/catch. Full reasoning: [ADR 021](../src/docs/adr/20261129-021-d1-writes-without-transactions.md); skills `api-d1-writes` and `api-write-result-pattern`.

Schema changes are forward-only SQL files in `apps/api/migrations/NNNN_description.sql`, applied by Wrangler (`npm run d1:migrate -w @futmeet/api` locally, `npm run d1:check` for an empty-database check). See [database migrations](runbooks/database-migrations.md) and [ADR 020](../src/docs/adr/20261129-020-d1-schema-and-migrations.md). Room and Game ids are 21-character nanoids, Player and Team ids are UUIDs, timestamps are ISO 8601 UTC text.

### Sessions and authentication

Browsers hold no secret. The first call is `POST /api/v1/session`, which answers 204 and sets an `HttpOnly` cookie `fm_session`. Its value is `<id>.<expiry>.<hmac>`, signed with `SESSION_SECRET` using Web Crypto HMAC-SHA256; the expiry is part of the signed payload, so the server stores nothing. Every route except `/health`, `/ready`, the session route and `GET /api/v1/flags` (public data, so a page can read it on load without spending a session) requires a valid session cookie or a valid `x-api-key` header (`API_KEY`, used by the local dev proxy and server-to-server calls). Write requests that carry an `Origin` header must match `ALLOWED_ORIGINS`. Because the site and API share one origin the cookie is first-party. Reasoning: [ADR 011](../src/docs/adr/20260406-011-static-web-with-api-issued-session-cookie.md), [ADR 017](../src/docs/adr/20261128-017-web-crypto-security-layer.md). Environment variables: [apps/api/README.md](../apps/api/README.md#environment-variables), secrets: [secrets runbook](runbooks/secrets.md).

### Rate limiting

Four Workers Rate Limiting bindings, each a 60 second window, declared in `wrangler.toml` (and repeated per `[env.*]`, because Wrangler does not inherit them):

| Binding | Limit per minute | Key | Applies to |
|---|---|---|---|
| `RL_GLOBAL` | 120 | session id, or IP without a valid session | every route except `/health` and `/ready` |
| `RL_CREATE` | 10 | IP | creating rooms and starting games |
| `RL_SESSION` | 10 | IP | `POST /api/v1/session` |
| `RL_READY` | 30 | IP | `/ready`, which runs a D1 query |

Creation and session budgets are keyed by IP because a client can mint any number of sessions. Counters are per Cloudflare location and eventually consistent, so this stops abuse and is not an exact counter. A missing binding fails open in development and test and is a configuration error in preview and production. Over the limit the API answers `429 RATE_LIMITED` with `retry-after: 60`. See [ADR 022](../src/docs/adr/20261129-022-workers-rate-limiting-binding.md).

### Tests

API tests run in workerd with a local D1 ([ADR 023](../src/docs/adr/20261129-023-api-tests-in-workerd.md)), so repositories are exercised against the real constraints. Rules: `testing-vitest` skill.

## Web

`apps/web/src` is organized as:

| Folder | Holds |
|---|---|
| `pages/` | Route pages `Home`, `Game`, `Results`, `WaitingRoom`, lazy loaded in `App.tsx` (routes `/`, `/waiting-room/:roomId`, `/game/:gameId`, `/results/:gameId`) |
| `components/` | One folder per component with its `.tsx`, `.module.css`, tests and an accessibility test |
| `api/` | The HTTP client and room and game calls |
| `hooks/` | `useWaitingRoom`, `useGame`, drag and drop, undo, and TanStack Query hooks in `hooks/api/` |
| `lib/queryClient.ts` | Query client and the polling policy |
| `schemas/`, `types/`, `utils/` | Form schemas, local types and helpers |
| `styles/` | `tokens.css`, `global.css`, `media.css`, `utilities.css` |

Styling is CSS Modules only (no Tailwind, no inline styles), mobile first. Components use the semantic roles from `styles/tokens.css` (such as `--color-primary`), never the raw palette values; yellow is reserved for priority players. Server data lives in TanStack Query, forms use React Hook Form with Zod. Skills: `component-architecture-css-modules`, `design-tokens-strategy`, `mobile-first-strategy`, `api-tanstack-query`, `forms-react-hook-form-zod`.

### Polling and the capacity budget

There is no push channel; other players' changes arrive by polling. `pollingOptions` in `lib/queryClient.ts` polls every 10 seconds, backs off to 20 seconds after 6 unchanged polls and to 30 seconds after 18, sends nothing from hidden tabs, refetches when a tab becomes visible, and stops once a game is final. A `SERVICE_UNAVAILABLE` or `D1_QUOTA_EXCEEDED` answer is not retried and polls at 30 seconds. This keeps usage inside the Cloudflare free plan (100,000 Worker requests and 5,000,000 D1 rows read per day, 100,000 rows written). The measurements and what to do when a limit is hit are in [capacity](runbooks/capacity.md); the policy is [ADR 024](../src/docs/adr/20261129-024-web-polling-policy-for-the-free-plan.md).

## Team sorting

`sortTeams(players, teamCount, playersPerTeam?, random?)` in `packages/shared/src/utils/teamSorter.ts` is a pure function used by the API when a game is sorted (`POST /api/v1/games/:gameId/sort`, optionally with `?playersPerTeam=N`). It creates `teamCount` empty teams named `Time 1`, `Time 2` and so on (the count is between 2 and 10), puts the priority players first and the others after them, each in list order (the API reads the players by `position`). The priority players take the places of the first two teams, the ones that play the first match, in list order: when there are more of them than those places, the ones higher in the list get in. Those are shuffled and dealt alternately to the first two teams, starting with a random one of the two, so the teams get the same number of them give or take one. The priority players that do not fit go to `Time 3`, then `Time 4`, in list order, each filled before the next. Teams play in groups of two (`Time 1` + `Time 2`, `Time 3` + `Time 4`, and so on; with an odd count the last team is a group of one). Each group takes as many players from that order as its teams have places, so the list order decides the group of every player: 12 players at 5 per team give 5, 5 and 2, and the last two places of the list are in `Time 3` on every sort. Inside a group the players are grouped by role, shuffled and given to the team with room that has the fewest of that role; players with no role take the places left in the group. Every sort gives a new split inside each group but never moves a player to another group, and goalkeepers stay out of the teams. Team sizes come from `getTeamSizes` (`teamSizes.ts`): with `playersPerTeam` and exactly the teams it needs, every team gets that many players and the last one gets the rest (16 players, 6 per team: 6, 6 and 4); otherwise sizes differ by at most one ([ADR 030](../src/docs/adr/20261201-030-fill-teams-in-order-and-shuffle-the-draw.md), [ADR 031](../src/docs/adr/20261201-031-priority-players-fill-the-first-teams.md), [ADR 032](../src/docs/adr/20261201-032-priority-players-share-the-first-match-teams.md), [ADR 033](../src/docs/adr/20261201-033-list-order-decides-which-priority-players-make-the-first-teams.md), [ADR 039](../src/docs/adr/20261204-039-list-order-decides-the-match-group.md)). The repository replaces all teams in one `db.batch` and marks the game `complete`; the last of two concurrent sorts wins.

## Game flow in API terms

1. `POST /api/v1/rooms` creates a room and returns its id; the id in the link is the room id.
2. `POST /api/v1/rooms/:roomId/players` adds players (`PATCH` toggles priority, `DELETE` removes, `POST .../reorder` reorders).
3. `POST /api/v1/rooms/:roomId/start` creates a game from the room's players in one batch; a room starts only one game, so repeating the call returns that game with 200 instead of 201.
4. `PATCH /api/v1/games/:gameId` sets the team count and `POST /api/v1/games/:gameId/sort` sorts.
5. The results page reads `GET /api/v1/games/:gameId`.

## Deploy pipeline

```mermaid
flowchart LR
  PR["Pull request"] --> CI["CI: lint, typecheck, test, sensors, d1 check, worker smoke, build + bundle budget"]
  CI --> Merge["Merge to main"]
  Merge --> Check["Deploy workflow: check"]
  Check --> Build["Build web"]
  Build --> Mig["Apply D1 migrations"]
  Mig --> Dep["wrangler deploy"]
  Dep --> Smoke["Smoke test"]
```

CI (`.github/workflows/ci.yml`) runs on pull requests and on pushes to `main`, including a non-blocking E2E mobile job. The deploy workflow (`.github/workflows/deploy.yml`) runs check, web build, D1 migrations, Worker deploy and smoke test; it runs only when the repository owner starts it by hand, never on push or pull request ([ADR 029](../src/docs/adr/20261201-029-manual-owner-only-deploys.md), setup in the [first deploy](runbooks/cloudflare-first-deploy.md)). Migrations run before the new Worker goes live, so each migration must work with the Worker version still serving. The `environment` input picks `preview` or `production`, and `production` waits for approval on the GitHub environment of that name. Rollback and restore: [production runbook](runbooks/README.md), [cutover and rollback](runbooks/cloudflare-cutover-and-rollback.md).

## More

- ADRs: `src/docs/adr/`. Many of ADR 001 to 013 describe the retired Docker, Fastify and Postgres stack; each one's Status line says what is superseded.
- Database model: [database-model.html](database-model.html), [ADR 0001](adr/0001-database-schema.md) (table design still accepted; its Postgres types are superseded by D1)
- [Security assessment](SECURITY_ASSESSMENT.md)
