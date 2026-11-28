# Hono replaces Fastify so the API can run on Cloudflare Workers

* Status: accepted
* Date: 2026-11-28
* Branch/PR: refactor/fm-94 (issue #94, epic #93)

## Context and Problem Statement

The epic #93 moves the API to Cloudflare Workers and D1. Fastify cannot run on the Workers runtime: `find-my-way` and Ajv compile matchers and validators with `new Function()`, which `workerd` blocks (`EvalError: Code generation from strings disallowed`). Which HTTP framework hosts the API, and how do we change it without breaking `main` while Postgres is still the database?

## Decision Drivers

* Must start in `workerd` (no `new Function`/`eval`, no top-level I/O)
* Response shapes and status codes stay identical, so `apps/web` does not change
* `main` stays green on every PR in the epic (lint, typecheck, tests, coverage floors, knip)
* Local dev and CI tests keep working with the existing Postgres code until the D1 issues land
* Small bundle for the 10 ms CPU budget of the free plan

## Considered Options

* Hono, replacing Fastify in the same PR, with a thin Node entry next to a Worker entry
* Keep Fastify and Hono side by side until parity is proven
* Fastify through Node HTTP compatibility (`httpServerHandler`) or the `fastify-edge` package

## Decision Outcome

Chosen option: **Hono, replacing Fastify in one PR**, because it is the only option that runs on Workers without patching, and a single framework on `main` avoids two sets of routes, middleware and tests drifting apart.

Structure:

* `src/app.ts` exports `createApp(deps)`: pure construction of the Hono app (no listen, no signals, no I/O). Dependencies (config, logger, controllers, `checkReady`) are passed in; nothing reads `process.env` inside it.
* `src/composition.ts` wires repositories, services and controllers by hand, as before.
* `src/server.ts` is the thin Node entry (`@hono/node-server`) for local dev, tests and the Docker image while Postgres stays. It owns the pool, `listen` and graceful shutdown, and is deleted with the Docker artifacts in the deploy/cleanup issue.
* `src/worker.ts` is the Worker entry. It builds the app lazily on the first request from bindings (`buildConfig(env)`), so nothing runs at import time. `wrangler.toml` runs it with `wrangler dev` locally; there is no account and no deploy in this PR.
* Request validation is ported to Zod through `@hono/zod-validator` (a `validate()` helper answers `400 { code: 'VALIDATION_ERROR', message }`). `ajv-formats` is removed because every route schema is replaced. Issue #95 still owns sharing schemas with the web app and boundary tests.
* Fastify plugins are replaced by Hono equivalents: `hono/secure-headers`, `hono/cors`, a small in-memory fixed-window rate limiter (same budgets and keys as before), and middleware for the origin check and session or API-key auth. These are straight ports, not redesigns; #99 (security layer) and #98 (Workers Rate Limiting binding) refine them.
* Pino is replaced by a JSON-line logger with no transports or worker threads (`pino-pretty` spawns a worker thread). #101 owns the final logging design.
* Swagger and the `/docs` UI are dropped: they were generated from the Fastify route schemas and were dev-only. #101 owns the OpenAPI decision.
* Unknown routes keep the Fastify 404 body, and the request id is still echoed in `x-request-id`.

Known behaviour differences, accepted: validation error `message` text is Zod-flavoured (`params/roomId Invalid string...`) instead of Ajv-flavoured, while `code` and status are unchanged; bodies are validated strictly (Fastify's Ajv coerced types such as `"5"` to `5`); the JSON content type has no `; charset=utf-8` suffix; rate-limit 429 bodies keep `RATE_LIMITED` with a seconds-based message. The creation and session budgets now stack with the global budget instead of replacing it for those routes.

### Positive Consequences

* The bundle starts in `workerd`: `wrangler dev` serves `/health` and the validation and auth layers
* One framework on `main`; contract tests pin paths, methods, status codes and bodies
* Services and repositories are untouched

### Negative Consequences

* The Worker entry still talks to Postgres through `pg`, so data routes are not usable on Workers until the D1 issues land
* The in-memory rate limiter is per process (per isolate on Workers), so it is approximate there until #98
* The Docker deploy path starts `dist/server.js` and may be broken between this PR and the Cloudflare deploy PR; nothing is live yet

## Pros and Cons of the Options

### Hono, replacing Fastify in the same PR

* Good, because no `new Function()` in the default routers and first-class Workers support
* Good, because one framework and one test suite on `main`
* Bad, because the PR touches every route, controller and core plugin

### Keep Fastify and Hono side by side

* Good, because a smaller step at a time
* Bad, because two routing stacks on `main`, double the tests, and the epic review notes rule it out

### Fastify through Node HTTP compatibility or `fastify-edge`

* Good, because the existing code stays
* Bad, because tested on `workerd`, Fastify fails at route registration; `fastify-edge` is experimental with no plugins, logging or validation
