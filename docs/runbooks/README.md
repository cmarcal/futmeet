# Production runbook

Start here when you operate FutMeet in production: deploy, roll back, restore the database, or respond to an incident. This page is the index and the decision guide. The procedures live in the linked runbooks and are not repeated here.

Honesty note: no Cloudflare account, domain or Worker secret existed when this was written. Every command below was checked against the workflows, `wrangler.toml` and the code on this branch, not run against a real deployment. Steps that need the live system say so. When you run one for the first time, record the outcome in the relevant runbook.

## Runbooks

| Need | Runbook |
|---|---|
| Cloudflare first deploy, preview, `wrangler rollback` | [Cloudflare first deploy](cloudflare-first-deploy.md) |
| Cutover checklist, watch window, retirement, rollback paths, GitHub secrets to delete | [Cloudflare cutover and rollback](cloudflare-cutover-and-rollback.md) |
| D1 migrations: apply, check, rollback | [Database migrations](database-migrations.md) |
| D1 export, Time Travel restore, restore drill | [Database backup and restore](database-backup-restore.md) |
| Secret names, rotation, leak response | [Secrets](secrets.md) |
| Optional Google sign-in: Google Cloud OAuth client, secrets, local test | [Google sign-in setup](google-oauth.md) |
| Smoke test, uptime alert, request IDs, logs | [Observability](observability.md) |
| Free-plan limits, polling cost, what to do at the daily limit | [Capacity](capacity.md) |

## Facts you need first

- One Worker serves the web app (static assets) and the API (`/api/*`, `/health`, `/ready`) on one origin. The database is Cloudflare D1. Decisions: [ADR 026](../../src/docs/adr/20261129-026-cloudflare-workers-and-d1-as-hosting-target.md) and [ADR 025](../../src/docs/adr/20261129-025-cloudflare-deploy-pipeline.md).
- The `.github/workflows/deploy.yml` run order: check (lint, typecheck, test), build the web, apply D1 migrations, deploy the Worker, smoke test. It starts only by hand (`gh workflow run deploy.yml -f environment=<preview|production>`), only for the repository owner, and production also waits for approval on the `production` GitHub environment.
- `GET /health` is liveness (the Worker answers). `GET /ready` is readiness and runs `SELECT 1` on D1, so it returns 503 `{"status":"unavailable"}` when the database is unreachable. Neither needs an API key. `/health` is exempt from the rate limit; `/ready` is rate limited per client IP (30 per minute, the `RL_READY` binding in `wrangler.toml`), so a monitor polling every few minutes is fine.
- Logs are JSON lines. Every response carries `x-request-id`, and log lines carry the same value as `requestId`. Read them with `npx wrangler tail --env production` (in `apps/api`) or Workers Logs in the dashboard.

## Who and what to check first

There is no on-call rota or contact list in the repository: this is a solo-owner project, so the owner (the repository admin) is the contact. If that changes, add the names here.

When something looks wrong, in this order:

1. Is it the site or the API? Open the site, then `curl -i https://<host>/health` and `/ready`.
2. Did anything just ship? Actions > Deploy (last run, its smoke step). A problem that starts at a deploy time points at that release.
3. Open uptime alert issue? Search issues for "Uptime alert: /ready is failing" ([observability](observability.md#uptime-monitoring-and-alerts)). It is closed by hand, so a stale open one can hide a new outage: read its latest comment time.
4. Logs: `npx wrangler tail --env production`, or Workers Logs. Search by `requestId` for a single user report.
5. Database: dashboard > D1 > the production database > Metrics (rows read and written against the daily limits). `/ready` 503 with a healthy Worker means D1.

## Decision guide

| Symptom | Likely cause | Action |
|---|---|---|
| Deploy run red before the deploy step | Lint, test or build problem | Nothing live is affected. Fix and rerun. |
| Deploy run red at "Apply D1 migrations" | Migration failed | The live Worker still runs the old version. See [database migrations](database-migrations.md#failed-migration). Fix forward. |
| Deploy run red at "Deploy Worker" | Bad token permission, route or config | Read the log. The previous version keeps serving. Fix and rerun. |
| Smoke step red after the deploy | Bad release behaviour | Roll back the Worker, below. |
| Every request answers 500 and logs `Invalid configuration` | A Worker secret is missing or invalid | `npx wrangler secret list --env production`, set the missing one ([secrets](secrets.md#guards)). The next request recovers. |
| `/health` fails | Worker or Cloudflare problem | Check the Cloudflare status page and the last deploy. Roll back if the last deploy caused it. |
| `/ready` 503, `/health` ok | D1 unreachable or over its daily limit | Check D1 Metrics, then [capacity](capacity.md#when-the-limit-is-hit). |
| Users get 429 | Rate limit hit, or the client IP is wrong so users share one budget | Check `TRUST_PROXY` in `wrangler.toml` (`true` on Workers). Raise the `RL_*` limits only after confirming it is not abuse. |
| Users get 401 everywhere | `SESSION_SECRET` or `API_KEY` changed | Browsers request a new session once; a persistent 401 means the secret differs between environments. |
| Users see the daily limit message, API answers 503 `D1_QUOTA_EXCEEDED` | Cloudflare free plan daily limit spent | Wait for 00:00 UTC or raise the plan. See [capacity](capacity.md#when-the-limit-is-hit). |
| Data lost or corrupt | Bad migration or write | Time Travel restore, below. |

## Roll back a bad release

Worker and web assets:

```
cd apps/api
npx wrangler deployments list --env production
npx wrangler rollback --env production
```

Then run the smoke test: `SMOKE_CHECK_SPA=1 bash scripts/smoke-test.sh https://<production-host>`. `wrangler rollback` does not undo migrations. Write each migration to work with the old and the new Worker version (add first, remove in a later release), so a rollback needs no schema change. Full steps, including the old-host path: [cutover and rollback](cloudflare-cutover-and-rollback.md#rollback).

Not verified live: no rollback has been run against a real account.

## Restore the database

D1 Time Travel restores the whole database to a point in the last 7 days on the free plan: [cutover and rollback](cloudflare-cutover-and-rollback.md#the-data-in-d1-is-damaged) and [backup and restore](database-backup-restore.md). Not verified on a real database.

## Incident response

1. Acknowledge: comment on the uptime alert issue, or open one, with the start time.
2. Contain: if a bad release is the cause, roll back first and investigate after. If a secret leaked, rotate it now ([secrets](secrets.md#if-a-secret-leaks)).
3. Rotate when needed:
   - `API_KEY`: `wrangler secret put API_KEY --env production` ([secrets](secrets.md#rotation)).
   - `SESSION_SECRET`: invalidates every session cookie; browsers silently get a new one ([secrets](secrets.md#rotating-session_secret)). Use it if the signing key may be exposed.
   - `CLOUDFLARE_API_TOKEN`: roll it in the dashboard and update the GitHub environment secret.
4. Abuse or traffic spike: the rate limits are per session or IP (the `RL_GLOBAL`, `RL_CREATE`, `RL_SESSION` and `RL_READY` bindings, with limits in `wrangler.toml` applied by a redeploy). A zone-level WAF rule in Cloudflare can block an address before it reaches the Worker; the API has no blocklist.
5. Recover: confirm `/ready` 200 and a green smoke run, then close the alert issue by hand.
6. Afterwards: record what happened and any gap in this runbook. A decision that changes the architecture goes in an ADR.

## Gaps

- No real deploy has run, so deploy, rollback and restore are unexercised.
- No contact list or paging channel beyond GitHub issue notifications until an external monitor is set up ([observability](observability.md#uptime-monitoring-and-alerts)).
- Log shipping beyond Workers Logs and error tracking are not wired ([observability](observability.md)).
