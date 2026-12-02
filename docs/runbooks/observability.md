# Observability runbook

Design: [ADR 013](../../src/docs/adr/20260406-013-smoke-tests-uptime-probe-and-log-shipping-runbook.md). Nothing here needs a vendor account to stay green; every item below is off until the owner sets a repository variable or follows the steps.

## Post-deploy smoke test

`scripts/smoke-test.sh <base-url>` checks `/health`, `/ready`, then a real flow: `POST /api/v1/session`, `POST /api/v1/rooms`, `GET /api/v1/rooms/:roomId`. It uses the session cookie, so it needs no secret. `/health` and `/ready` retry (15 attempts, 4 s apart; `SMOKE_ATTEMPTS`, `SMOKE_DELAY_SECONDS`). With no URL it prints a notice and exits 0. Each run leaves one empty room in the database.

The last step of `deploy.yml` runs it (with `SMOKE_CHECK_SPA=1`) after the Worker deploy, against the `SMOKE_BASE_URL` variable of the GitHub environment. A failed smoke test fails the run, and the run prints the rollback command.

Owner setup: `gh variable set SMOKE_BASE_URL --env production --body "https://<production-host>"` (and `preview`), see [first deploy](cloudflare-first-deploy.md). Run it by hand any time: `bash scripts/smoke-test.sh https://<production-host>`.

If the smoke step is red, the new Worker version is already serving. Decide between fixing forward and the rollback in [cutover and rollback](cloudflare-cutover-and-rollback.md#rollback).

## Uptime monitoring and alerts

`.github/workflows/uptime.yml` calls `GET <UPTIME_URL>/ready` every 15 minutes (`/ready` also proves the database is reachable) and fails on any non-2xx after 2 retries. A failed run opens an issue titled "Uptime alert: /ready is failing" (or comments on the open one), which notifies repository watchers and assignees, and also emails the person who last edited the schedule. Recovery is not detected automatically: close the issue by hand. Set the `UPTIME_URL` repository variable to enable it. GitHub may delay scheduled runs by several minutes under load and disables schedules after 60 days without repository activity, so treat this as the free baseline.

For faster or independent alerting, point any external monitor at the same URL (UptimeRobot, Better Stack, Healthchecks, Grafana Synthetic Monitoring, cloud provider checks). Vendor-neutral settings:

| Setting | Value |
|---|---|
| URL | `https://<production-host>/ready` (liveness only: `/health`) |
| Method, expected status | `GET`, `200` |
| Interval, timeout | 1 to 5 minutes, 10 seconds |
| Alert after | 2 consecutive failures |
| Channel | email plus one chat or SMS channel |

Both probe paths skip auth, so no key is needed. `/health` also skips the rate limit; `/ready` does not (30 requests per minute per IP), which a 1 to 5 minute interval stays far below. Keep monitor credentials in the vendor, never in this repository.

## Request IDs and logs

The API logs one JSON line per entry (`level`, `time`, `msg`) to stdout. Every request line carries `requestId` (`x-request-id` or `cf-ray` from the caller when valid, otherwise a UUID), and every response carries the same value in `x-request-id`. To trace a user report, take the `x-request-id` from the browser network tab or the failed smoke output and search the logs for `requestId`.

Workers Logs and live tailing work with no setup: `npx wrangler tail --env production` (run in `apps/api`) streams the lines, and the dashboard (Workers & Pages > futmeet > Logs) keeps recent ones. Retention on the free plan was not checked.

### Shipping logs elsewhere

To keep logs longer, use Cloudflare Logpush or a Tail Worker to a sink you choose (both need a plan or setup that was not checked here). Keep any sink credential in the vendor, never in the repository. The logger redacts the values of keys that look like secrets (authorization, cookie, api key, token, password, database url), but free-text messages are not scanned; the API never logs request bodies, headers or secrets, and `/ready` failures log the error to the Worker log only. Review any new log statement against [secrets](secrets.md) before shipping logs elsewhere.

## Status against issue #73

Delivered: smoke test in the deploy workflow, an uptime probe with an issue-based alert, request IDs. Only partly delivered: there is no log sink beyond Workers Logs, and the alert channel is GitHub notifications until an external monitor is set up. Both need owner decisions and vendor accounts.

## Error tracking (Sentry, API)

The Worker reports unexpected failures to the `futmeet-api` Sentry project through `@sentry/cloudflare` (`withSentry` in `apps/api/src/worker.ts`, options in `apps/api/src/core/sentry`).

- **Off by default.** Without the `SENTRY_DSN` secret nothing is sent. Set it per environment as described in [secrets](secrets.md); the owner does this, the DSN never goes in the repository, a PR or chat.
- **What is reported:** unhandled exceptions and the 500 branch of the error handler. `AppError`, 4xx and the documented D1 quota or overload answers (503) are not reported.
- **What is not sent:** `dataCollection` is fully off and `beforeSend` also removes cookies, headers (`x-api-key`, the session cookie), the query string, the request body and the user. The route, method and stack remain.
- **Traces:** 10% in `preview` and `production`, 100% elsewhere.
- **Check it works:** after setting the secret and deploying, trigger a 500 in preview and look for the issue in the `futmeet-api` project. Remove the secret to turn reporting off.

## Error tracking (Sentry, web)

The browser reports errors to the `futmeet-web` Sentry project through a lazily loaded SDK (`apps/web/src/lib/sentry.ts`). The DSN is read at build time from `VITE_SENTRY_DSN`, so turning it on means rebuilding and deploying.

- **Enable:** set the variable `VITE_SENTRY_DSN` on the GitHub environment (`production`, and `preview` if wanted) with the DSN of `futmeet-web` (Sentry, Settings, Projects, `futmeet-web`, Client Keys). It is public in the bundle, so a variable is enough: `gh variable set VITE_SENTRY_DSN --env production`. `deploy.yml` passes it to the web build; run Deploy afterwards.
- **Disable:** delete the variable and deploy again. Unset or empty means off.
- **Bundle budget:** the SDK is a separate lazy chunk (about 29 kB gzip), so the entry stays under 100 kB; total JS is capped at 200 kB in `packages/sensors/bundle-budget.json`.

Source map upload and releases (a `SENTRY_AUTH_TOKEN` GitHub secret) are not wired yet.
