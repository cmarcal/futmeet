# FutMeet

FutMeet helps casual football players organize pickup games. One person opens a room and shares the link, players join a waiting room, and when the game starts FutMeet sorts everyone into balanced teams, keeping priority players in the game first.

## How a game flows

1. **Create a room** and share its link
2. **Join the waiting room** and add players
3. **Start the game** and mark priority players
4. **Sort into teams** and see the results

Priority players are shuffled between the first two teams, the ones that play the first match; if there are more of them than those two teams hold, the ones higher in the list get in and the rest go to Time 3, then Time 4, and so on. The list order decides the match group of everyone else: Time 1 and Time 2 get the first places, Time 3 and Time 4 the next ones, and a player only changes teams inside their own group when you sort again. Details: [how it works](docs/how-it-works.md#team-sorting).

## Monorepo layout

TypeScript monorepo on npm workspaces, orchestrated by Turbo.

| Path | What it is |
|---|---|
| `apps/api` | Hono REST API (Cloudflare Worker entry, Node entry for local dev) on Cloudflare D1 (`room` and `game` modules) |
| `apps/web` | React 19 + Vite single-page app |
| `packages/shared` | Domain types and utils shared by both apps (`@futmeet/shared`) |
| `packages/sensors` | The quality checks behind `npm run verify` (see [using AI](docs/using-ai.md#3-sensors)) |
| `packages/e2e` | Mobile end-to-end tests with Playwright (`@futmeet/e2e`) |
| `packages/tsconfig`, `packages/oxlint-config` | Shared TypeScript and oxlint configuration |

**Stack**: TanStack Query, React Hook Form + Zod, React Router 7, CSS Modules, Lucide icons, Cloudflare Workers and D1, Vitest, oxlint, GitHub Actions.

## Getting started

Requires Node 26.13 or newer 26.x, the current LTS line (`nvm use`, see `.nvmrc`), and npm. No Docker or database server is needed: the database is a local D1 file.

```bash
npm install
cp apps/api/.dev.vars.example apps/api/.dev.vars
npm run d1:migrate -w @futmeet/api
npm run dev:api    # http://localhost:3001
cp apps/web/.env.example apps/web/.env   # set API_KEY to the value in apps/api/.dev.vars
npm run dev:web    # http://localhost:5173
```

The web dev server proxies `/api` to `http://localhost:3001` and adds the `x-api-key` header from `API_KEY` in `apps/web/.env`. The variable has no `VITE_` prefix, so it never ships in the bundle. In production the browser has no key: it gets an `HttpOnly` session cookie from `POST /api/v1/session`; see [ADR 011](src/docs/adr/20260406-011-static-web-with-api-issued-session-cookie.md).

Check your work:

```bash
npm run test       # Vitest with coverage floors
npm run verify     # every sensor: the gate before a pull request
npx playwright install --with-deps chromium   # once, for the end-to-end tests
npm run e2e        # mobile end-to-end tests (see packages/e2e/README.md)
```

| Script | Description |
|---|---|
| `npm run dev:api` / `dev:web` | Start one app with hot reload |
| `npm run lint` | oxlint across all packages (warnings are errors) |
| `npm run typecheck` | `tsc --noEmit` across all packages |
| `npm run test` | Vitest with coverage floors |
| `npm run build` | Build every package in dependency order |
| `npm run verify` | Run every sensor; the gate before a pull request |
| `npm run format` | Format the files you changed with Prettier |
| `npm run e2e` | Mobile end-to-end tests ([packages/e2e](packages/e2e/README.md)) |
| `npm run d1:migrate -w @futmeet/api` | Apply migrations to the local D1 |
| `npm run flag:set -w @futmeet/api -- <name> <on or off>` | Set a feature flag, see [Feature flags](#feature-flags) |

## Feature flags

A flag is a row in the `feature_flags` table. A flag with no row, or set to off, is off, so a new feature stays hidden until someone turns it on. There is no environment logic: each database (local, preview, production) has its own rows.

The web app reads every flag with `GET /api/v1/flags`, which answers a record such as `{ "waitlist": true }`. `useFlag('waitlist')` returns a boolean that is false while loading, when the flag is missing and when the request fails. No route writes a flag.

Set a flag with the script, one run per database:

```bash
npm run flag:set -w @futmeet/api -- waitlist on                            # local (default)
npm run flag:set -w @futmeet/api -- waitlist off --local
npm run flag:set -w @futmeet/api -- waitlist on --remote --env preview     # futmeet-preview
npm run flag:set -w @futmeet/api -- waitlist on --remote --env production  # futmeet-production
```

Names match `^[a-z][a-z0-9-]{0,49}$` and are case sensitive (`Waitlist` is a different flag). The value is `on` or `off`. `--remote` needs a Cloudflare login (`wrangler login` or `CLOUDFLARE_API_TOKEN`). When a feature uses a flag, add its name to `FLAG_NAMES` in `packages/shared/src/types/index.ts`.

Flags are public: anyone can read them through `GET /api/v1/flags`. Use neutral names (`waitlist`, not a codename) and never put a secret in a flag.

## Production

One Cloudflare Worker serves the web build (static assets) and the API on one origin, with D1 as the database. Operating it (deploy, cutover, rollback, restore, incidents): [production runbook](docs/runbooks/README.md). Decisions: [ADR 026](src/docs/adr/20261129-026-cloudflare-workers-and-d1-as-hosting-target.md) (hosting target), [ADR 025](src/docs/adr/20261129-025-cloudflare-deploy-pipeline.md) (deploy pipeline), [ADR 027](src/docs/adr/20261129-027-production-data-is-disposable.md) (no data migration).

**Deploy.** `.github/workflows/deploy.yml` checks, builds the web, applies D1 migrations, deploys with Wrangler and runs the smoke test. It runs only when the owner starts it by hand (`gh workflow run deploy.yml -f environment=<preview|production>`); nothing deploys on push or pull request. First setup: [first deploy](docs/runbooks/cloudflare-first-deploy.md). Moving from an old host and retiring it: [cutover and rollback](docs/runbooks/cloudflare-cutover-and-rollback.md).

**Configuration.** Non-secret values are `[vars]` in `apps/api/wrangler.toml`; `SESSION_SECRET` and `API_KEY` are Worker secrets set with `wrangler secret put` ([secrets runbook](docs/runbooks/secrets.md)). Every variable is documented in [apps/api/README.md](apps/api/README.md#environment-variables). Rate limits are Workers Rate Limiting bindings ([ADR 022](src/docs/adr/20261129-022-workers-rate-limiting-binding.md)). The site and the API share one origin, so the session cookie is first-party ([ADR 011](src/docs/adr/20260406-011-static-web-with-api-issued-session-cookie.md)).

## CI/CD

GitHub Actions runs on every pull request and on pushes to `main`: Lint, Typecheck, Test, Sensors, D1 migrations, a Worker smoke test (`wrangler dev`), then Build with the bundle budget. An E2E mobile job (`npm run e2e`) also runs but is not blocking yet; every other check must pass before merging.

## Documentation

- [How it works](docs/how-it-works.md): architecture, API layers, D1 writes, sessions, polling, web structure, team sorting, deploy pipeline
- [Using AI on this project](docs/using-ai.md): the Spec, Build and Sensors workflow, the PR gate, hooks, how to start a task and write prompts
- [Production runbook](docs/runbooks/README.md): deploy, rollback, restore, secrets, observability, capacity
- [API reference and environment variables](apps/api/README.md)
- [End-to-end tests](packages/e2e/README.md)
- `CLAUDE.md`: required workflow, skill index and conventions the agent follows
- `.claude/skills/`: one folder per skill, details in `references/`
- `docs/superpowers/`: specs and plans produced by the Spec stage
- `src/docs/adr/`, `docs/adr/`, `adr/`: architecture decision records
- `docs/database-model.html`, `docs/SECURITY_ASSESSMENT.md`: database model and security assessment

## License

Private project
