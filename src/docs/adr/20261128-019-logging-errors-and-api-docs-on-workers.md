# Request logging, error handling, readiness and API docs on Workers

* Status: accepted
* Date: 2026-11-28
* Branch/PR: refactor/fm-101 (issue #101, epic #93)

## Context and Problem Statement

ADR 015 replaced Fastify with Hono and already swapped pino for a JSON-line logger, dropped Swagger and moved the error handler to Hono. What remained for #101 was to check the result against the issue, close the gaps and decide the open questions: log field names, request id source, secret redaction, the shape of the readiness check, Workers observability on the free plan and OpenAPI.

## Decision Outcome

* **One line per request.** `requestContext` logs `request completed` with `requestId`, `method`, `route` (the matched Hono pattern, so cardinality stays low), `path`, `status` and `durationMs`. Level follows the status: 5xx `error`, 4xx `warn`, otherwise `info`. The fields were `reqId`, `statusCode` and `responseTimeMs` under pino; they are renamed to the names the issue asks for, and the runbooks and the `api-logging` skill are updated. The response header stays `x-request-id`.
* **Request id.** `x-request-id` if the caller sent one, else `cf-ray`, else `crypto.randomUUID()`. An inbound value is used only if it matches `[A-Za-z0-9._-]{1,64}`, because it ends up in logs and a response header; anything else is replaced by a UUID.
* **Redaction.** The logger replaces the value of any key that looks like `authorization`, `cookie`, `api key`, `secret`, `token`, `password`, `database url` or `connection string` (any depth, case-insensitive, depth capped at 6) with `[redacted]`. Request code logs no headers or bodies, so this is a backstop for future log calls, not the main defence.
* **Errors.** Unchanged from ADR 015: `AppError` keeps its `{ code, message[, details] }` body, a malformed-JSON `HTTPException` becomes `VALIDATION_ERROR`, unknown routes keep the Fastify-shaped 404, and every other error is logged with the request id and answered with a generic `500 { code: 'INTERNAL_ERROR', message: 'Internal server error' }`. Tests assert nothing from the error leaks.
* **Readiness behind an interface.** `registerHealthRoutes` takes a `ReadinessCheck` (`{ check(): Promise<void> }`). `createPgReadinessCheck(pool)` runs `SELECT 1` today; the D1 issues (#96/#97) add a D1 implementation and change only the two entry points. `/health` stays trivial and unlimited; `/ready` is covered by the global rate limiter, which a test now pins, since each call costs a database read.
* **Workers observability.** `wrangler.toml` enables `[observability]` with full sampling and sets `invocation_logs = false`. Workers Logs on the free plan keeps logs for 3 days and accepts 200,000 events per day (checked in the Cloudflare docs). The free plan also allows 100,000 requests per day, so one app line per request fits; the automatic invocation log would double the volume and bring the cap within reach, and it adds nothing the request line does not carry.
* **API docs: none for now.** `@hono/zod-openapi` would require re-declaring each route through its `createRoute` helper, which changes how every module registers routes, adds a dependency and bundle weight to a 10 ms CPU budget, and replaces the `@hono/zod-validator` setup from #95 for a doc UI that the owner (the sole consumer) does not use; the module tables in `apps/api/README.md` document the routes and `contract.test.ts` pins the shapes. Revisit if a second API consumer appears. Swagger and `/docs` stay removed, and `pino`, `pino-pretty`, `@fastify/swagger*` and `core/decorator` are verified absent by a test.

## Consequences

* Anything that searched logs for `reqId` must use `requestId` (the observability runbook is updated).
* Free-plan log retention is 3 days, so the uptime probe and smoke output, not logs, are the long-term record.
* Swapping the database in the D1 issues does not touch the health routes or their tests.
