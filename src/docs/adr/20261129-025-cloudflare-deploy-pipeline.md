# Cloudflare deploy pipeline: one Worker, gated workflow, shared preview

* Status: accepted (the push and pull request triggers are superseded by ADR 20261201-029; the rest stands)
* Date: 2026-11-29
* Branch/PR: refactor/fm-103 (issue #103, epic #93)

## Context and Problem Statement

The site and the API run on Cloudflare Workers with D1 (ADRs 015 to 024), but the only deploy paths are the old ones: `deploy-web.yml` uploads the web build to a bucket and `cd.yml` ships Docker images over SSH. The session cookie is first-party only if the site and the API share a registrable domain. No Cloudflare account, D1 database id or API token exists in the repository yet, so a workflow that deploys on every push to main would fail on placeholder ids.

## Considered Options

* Two Workers (a static site Worker and the API Worker) on two hostnames.
* One Worker that serves the web build through the assets binding and the API through Hono.
* A workflow that deploys on every push to main from the day it merges.
* The same workflow, run on push and pull request only when a repository variable says the account is set up.
* One D1 database and Worker per pull request, or one shared preview environment.
* Delete the old deploy paths in this change, or keep them until a separate cutover.

## Decision Outcome

* One Worker. `apps/api/wrangler.toml` has a top-level `[assets]` block: `directory = "../web/dist"`, `binding = "ASSETS"`, `not_found_handling = "single-page-application"`, `run_worker_first = ["/api", "/api/*", "/health", "/ready"]`. Wrangler inherits `assets` into `env.preview` and `env.production`. The config stays next to the Worker entry and the D1 migrations. `wrangler dev` needs the web build first (`npm run build -w @futmeet/web`); the workerd tests of the Worker do not read the assets setting, so they pass without a build.
* Only those paths run the Worker. Other requests are answered by the assets layer, which Cloudflare documents as not counting against the Worker request limit (not measured on a real account yet). Bare `/api` is in the list because `/api/*` does not match it: the routing test showed that `/api` otherwise returned `index.html`.
* An unknown path outside the API returns `index.html` with status 200, including a missing file such as `/missing.js`. That is how single-page-app fallback works and is accepted. An unknown path under `/api` reaches the Worker and gets the JSON 404. `apps/api/src/__tests__/assetsRouting.test.ts` starts `wrangler dev` with the real `assets` settings, a stub Worker and a temporary assets directory, and checks both.
* The web build uses the same-origin base `/api/v1` in production. `apps/web/.env.production` sets `VITE_API_URL` to empty, and the dev proxy is unchanged. The old `deploy-web.yml` sets `VITE_API_URL` in the environment, which overrides the file, so it keeps working.
* `apps/web/public/_headers` sets `Cache-Control: no-cache` for `/` and `/index.html` and `public, max-age=31536000, immutable` for `/assets/*`, whose file names carry a content hash.
* `.github/workflows/deploy.yml` runs lint, typecheck and test, builds the web, applies D1 migrations, deploys the Worker, then runs `scripts/smoke-test.sh` with `SMOKE_CHECK_SPA=1`. Migrations run before the deploy, so each migration must work with the Worker version that is still live. `cloudflare/wrangler-action` is pinned to a full commit SHA (the `actions/*` steps follow the existing `@v4` convention): the action receives the API token, so a moved tag is a larger risk there.
* The workflow does not deploy on push to main yet. On push and pull request it runs only when the repository variable `CLOUDFLARE_DEPLOY_ENABLED` is `true`; `workflow_dispatch` always runs. Until the owner has done the account steps in `docs/runbooks/cloudflare-first-deploy.md` and put real ids in `wrangler.toml`, a push to main skips the workflow and main stays green. This delays the acceptance line "a push to main deploys with no manual steps" until that variable is set, and it needs no code change then. Fork pull requests never deploy.
* Production deploys come from main and manual runs and wait for approval on the GitHub `production` environment. Pull requests from this repository deploy to one shared `preview` environment with its own Worker and its own D1 database (`futmeet-preview`). A database per pull request would need the workflow to create and delete D1 databases with a broader API token, and was left out. The cost: the last pull request wins on the preview Worker, and its migrations stay in the preview database.
* **Token separation.** Pull requests from this repository run `wrangler` with the `preview` environment secret, and a pull request author can edit `wrangler.toml` or the workflow first. So the preview token is mandatory and scoped to preview resources only; it must never be able to deploy or migrate production. The `production` GitHub environment has required reviewers and holds a different token. In the workflow, a pull request run that resolves to anything but `preview` fails before it uses any secret, and the sensors test asserts that. This is a guard against mistakes; the scoped token is the real boundary.
* Worker secrets (`SESSION_SECRET`, `API_KEY`) are set once by hand with `wrangler secret put --env <name>`. The workflow does not touch them, so GitHub holds only `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, as environment secrets.
* Rollback: `wrangler rollback --env production` returns the Worker to a previous version. D1 migrations are not rolled back; the data path is D1 Time Travel. Both are in the runbook and neither has been run against a real account.
* This issue builds the new pipeline and does not delete the old one. `deploy-web.yml`, the Docker, GHCR and SSH jobs of `cd.yml`, `apps/api/Dockerfile`, `apps/api/docker-compose.yml` and the `docker:*` and `db:*` scripts stay until the cutover and rollback plan (issue #104) is done, because they are the live path until then. The existing smoke job keeps working: the new smoke check for an unknown `/api/v1` path applies to an API-only origin too, and the SPA checks are opt-in.

## Consequences

* The pipeline is covered by tests and local `wrangler dev`, not by a real deploy. The first real run needs the human account steps and will probably need small fixes (token permissions, route syntax).
* Placeholder database ids stay in `wrangler.toml` until the runbook is followed; `wrangler deploy` fails on them, which is why the workflow is gated.
* A request for a file under `/assets/` that does not exist (for example an old hashed file after a deploy) gets `index.html` through the SPA fallback, and the `/assets/*` header rule makes that response immutable for a year. Seen with `wrangler dev`. It affects only requests for removed hashes; revisit if stale clients show up.
* Session cookie behavior on `workers.dev` and on the custom domain is not tested. With one origin the cookie is first-party in both; the `Secure` flag needs HTTPS, which both provide.
* Two deploy workflows exist side by side until #104. Only one should be enabled for production at a time.
