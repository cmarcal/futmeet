# API tests run in workerd with a local D1

* Status: accepted
* Date: 2026-11-29
* Branch/PR: refactor/fm-102 (issue #102, epic #93)

## Context and Problem Statement

The API tests ran in Node. Repository tests reached D1 through Wrangler's `getPlatformProxy` from a Node process, so the code under test ran in Node while production runs in workerd. A test suite that passes in Node says little about Web Crypto, `Request`/`Response`, bindings or D1 behavior in the real runtime.

## Considered Options

* `@cloudflare/vitest-pool-workers` (the package named in the issue).
* `@cloudflare/vitest-plugin`, the package that replaced it.
* Keep Node tests and add only a smoke test.

## Decision Outcome

Use `@cloudflare/vitest-plugin` 1.10.1 and move the API workspace to Vitest 4.

* `@cloudflare/vitest-pool-workers` 0.23.0 is marked deprecated in its README and points to `@cloudflare/vitest-plugin`. Versions up to 0.12 need Vitest 2 to 3.2 but bundle Miniflare builds that predate the `compatibility_date` in `wrangler.toml` (2026-08-10); 0.13 and later need Vitest 4.1. The plugin needs Vitest 4.1 or 5 and bundles Miniflare 5 beta, which accepts the date.
* Vitest moves from 2 to `^4.1.0` in api, shared, sensors and web (web was already on 4.0). One version keeps a single hoisted copy.
* `apps/api/vitest.config.ts` defines two projects. `workers` runs in workerd with the bindings, compatibility date and flags of `wrangler.toml`, and applies `migrations/*.sql` with `applyD1Migrations` before each file (`src/__tests__/helpers/workersSetup.ts`). It covers the D1 helpers, health, repository and query tests, and `src/__tests__/workerd/` (the Worker itself through `exports.default.fetch`, with real D1, the real rate limit bindings, session cookies, error shapes, concurrent position integrity, cascades and CHECK constraints). `node` runs everything else: pure logic, scripts, the `node:sqlite` schema test, `server.ts`, env docs.
* Coverage stays on `v8` with the same thresholds (statements and lines 78, branches and functions 90), reported across both projects. Vitest 4 counts `??` right-hand sides as branches, so controller tests now also call each handler without route params.
* `src/__tests__/bundle.test.ts` builds the Worker with `wrangler deploy --dry-run` and fails if the bundle holds `eval`, `new Function` or `Function("...")`.
* CI has a `worker-smoke` job: it migrates a local D1, boots `wrangler dev` and runs `scripts/smoke-test.sh` (health, ready, session, create room, read room). The script already takes any base URL, so the CD smoke job needs no change for a Cloudflare URL.

## Consequences

* The test suite needs workerd binaries for the platform, downloaded by `npm ci`.
* `npm install` 10.9 crashes in its peer resolution (`Cannot read properties of null (reading 'edgesOut')`) with the new dependency set; the lockfile was written with `--legacy-peer-deps`. `npm ci` accepts it. Plain `npm install` for a later dependency change may hit the same crash.
* The plugin and Miniflare 5 are beta or alpha builds. A new release can change behavior; versions are pinned exactly.
* Tests that mock modules or need Node APIs stay in the `node` project.
