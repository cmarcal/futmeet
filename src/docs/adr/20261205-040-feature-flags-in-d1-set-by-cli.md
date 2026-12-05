# Feature flags live in a D1 table and are set by a CLI script

* Status: accepted
* Date: 2026-12-05
* Branch/PR: feat/fm-232 (issue #232, PR #234)

## Context and Problem Statement

The owner wants to ship a feature turned off and turn it on later without a new deploy, and to try a feature on production before everyone sees it. Where do the flags live, and who can change them? FutMeet has no accounts and no owner role (ADR 20261204-038), so there is nobody the API can trust to flip a flag.

## Decision Drivers

* A flag must change without a build or a deploy.
* One small mechanism, no new paid service and no new dependency for a solo project.
* The web app has to read all flags with one request.
* Nobody but the owner may change a flag.
* Preview and production must behave the same way.

## Considered Options

* **A. Build-time env variables.** Vite `VITE_*` values baked into the bundle.
* **B. Worker variables.** Cloudflare `vars` in `wrangler.toml`, read by the API.
* **C. A D1 table.** One row per flag, read by `GET /api/v1/flags`, written by a script.
* **D. A flag service.** GrowthBook, PostHog or LaunchDarkly.

## Decision Outcome

Chosen option: **C, a D1 table set by the `flag:set` script**, because it changes at runtime, uses the database the app already has and needs no new service.

* The `flags` table holds a flag name and a boolean. A flag that has no row is off.
* `GET /api/v1/flags` returns every flag as `{ name: boolean }`. It is read-only and sits behind the existing `/api/v1` auth like the other routes.
* Writes go through the `flag:set` script in `apps/api` (`src/cli/set-flag.ts`), run by the owner against D1. There is no write route: with no accounts and no owner role, a public write route would let anyone flip a flag.
* There is no environment logic. Preview and production read their own D1 and behave the same; a flag is off until someone sets it.
* The web app reads flags through `useFlagsQuery` in `hooks/api/flagHooks.ts`. A missing flag, a loading request and a failed request all give false, and there is one shared request.

### Positive Consequences

* A flag changes with one command and no deploy.
* No new dependency, service or bill.
* The default is safe: unknown or unreachable means off.

### Negative Consequences

* Flags can only be changed from a machine that can run the script against D1; there is no dashboard.
* `GET /api/v1/flags` is readable by any client that passes the `/api/v1` auth, so flag names must be neutral and never secret. Do not name a flag after an unannounced product.
* No per-user or percentage rollout; a flag is on for everyone or for nobody.
* Flags load lazily and are cached for ten minutes, so a change can take that long to reach an open page.

## Pros and Cons of the Options

### A. Build-time env variables

* Good: no runtime cost, nothing to read.
* Bad: a change needs a new build and deploy, which is what we want to avoid.

### B. Worker variables

* Good: no table, simple to read in the Worker.
* Bad: a change needs a deploy of the Worker config, and the web app still needs an endpoint to read them.

### C. A D1 table

* Good: runtime change, one request, uses existing infrastructure.
* Bad: no dashboard, and the read route is not secret.

### D. A flag service

* Good: dashboards, targeting and percentage rollouts.
* Bad: a new dependency and account, another network call from the client, and far more than one owner needs.
