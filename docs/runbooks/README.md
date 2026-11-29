# Production runbook

Start here when you operate FutMeet in production: deploy, roll back, restore the database, or respond to an incident. This page is the index and the decision guide. The procedures live in the linked runbooks and are not repeated here.

Honesty note: no live host, Docker daemon, provider account or `production` secret existed when this was written. Every command below was checked against the workflows and code on `main`, not run against a real deployment. Steps that need the live system say so. When you run one for the first time, record the outcome in the relevant runbook.

## Runbooks

| Need | Runbook |
|---|---|
| Release, manual deploy, image rollback | [Continuous deployment](continuous-deployment.md) |
| Migration deploy, concurrent-deploy lock, migration rollback | [Database migrations](database-migrations.md) |
| Backups, restore drill, real restore | [Database backup and restore](database-backup-restore.md) |
| Secret names, rotation, leak response | [Secrets](secrets.md) |
| Smoke test, uptime alert, request IDs, logs | [Observability](observability.md) |
| Static web deploy and rollback | [Web static deploy](web-static-deploy.md) |

## Facts you need first

- Images are `ghcr.io/<owner>/<repo>-api:<sha>` and `-migrate:<sha>`, tagged with the full commit SHA of the release. There is no `latest` tag. Each CD run builds both from its own commit.
- The `.github/workflows/cd.yml` run order: build images, wait for approval on the `production` environment, run the `migrate` image once on the host (a failure stops the script before the API container is touched), replace the container `futmeet-api`, wait up to 60 s for the Docker health status, then the optional smoke test.
- `GET /health` is liveness (process up). `GET /ready` is readiness and runs `SELECT 1`, so it returns 503 `{"status":"unavailable"}` when the database is unreachable. Neither needs an API key. `/health` is exempt from the rate limit; `/ready` is rate limited per client IP like other routes (default 120 per minute, `RATE_LIMIT_MAX`), so a monitor polling every few minutes is fine.
- Logs are JSON on stdout. Every response carries `x-request-id`, and log lines carry the same value as `requestId`.

## Who and what to check first

There is no on-call rota or contact list in the repository: this is a solo-owner project, so the owner (the repository admin) is the contact. If that changes, add the names here.

When something looks wrong, in this order:

1. Is it the API or the site? Open the site, then `curl -i https://<api-host>/health` and `/ready`.
2. Did anything just ship? Actions > CD (last run, its smoke job) and Actions > Deploy web. A problem that starts at a deploy time points at that release.
3. Open uptime alert issue? Search issues for "Uptime alert: /ready is failing" ([observability](observability.md#uptime-monitoring-and-alerts)). It is closed by hand, so a stale open one can hide a new outage: read its latest comment time.
4. Logs on the host: `docker ps`, `docker inspect --format '{{.State.Health.Status}}' futmeet-api`, `docker logs --tail 200 futmeet-api`. Search by `requestId` for a single user report.
5. Database: the provider's dashboard (status, connections, storage). `/ready` 503 with a healthy process means the database.

## Decision guide

| Symptom | Likely cause | Action |
|---|---|---|
| CD run red before deploy, container unchanged | Image build or approval problem | Nothing live is affected. Fix and rerun. |
| CD run red at migrate step | Migration failed or lock stuck | The API still runs the old version. See [the Docker release step](database-migrations.md#docker-release-step-legacy). Fix forward or roll back below. |
| CD run red "API did not become healthy" | New container crashes or cannot reach the database | Read the logged tail. Production guards refuse to start on a placeholder `SESSION_SECRET` or `API_KEY`, or a database URL without `sslmode` ([secrets](secrets.md#guards)). Fix the secret and redeploy, or roll back. |
| Smoke job red, container serving | Bad release behaviour | Decide fix forward or roll back. |
| `/health` fails | Process or host down | Check the host and container, restart `futmeet-api`, then roll back if it keeps failing. |
| `/ready` 503, `/health` ok | The D1 binding or the SQLite file cannot run `SELECT 1` | Check the `DB` binding / the `apidata` volume. (The `DATABASE_URL` secret is no longer read.) |
| Users get 429 | Rate limit hit, or `TRUST_PROXY` wrong so all users share one IP | Check [the proxy setting](web-static-deploy.md#api-settings-the-front-depends-on). Raise `RATE_LIMIT_*` only after confirming it is not abuse. |
| Users get 401 everywhere | `SESSION_SECRET` or `API_KEY` changed or mismatched | Browsers request a new session once; a persistent 401 means the secrets differ between containers. Redeploy. |
| Data lost or corrupt | Bad migration or write | Restore, below. |

## Roll back a bad release

Work out first whether the release shipped a migration (look for new files in `apps/api/src/migrations/` between the two releases).

Without a migration:

1. Find the previous good release tag (`git tag --sort=-creatordate`).
2. Actions > CD > Run workflow, choose that tag in "Use workflow from", and approve the `production` deployment. The run rebuilds both images from that commit under its own SHA, migrates (nothing to do), and replaces the container.
3. Verify: the run and its smoke job are green and `/ready` returns 200.

With a migration, order matters. Migrations are forward only (no down files, see [database migrations](database-migrations.md#rollback)), so the schema cannot be rolled back with a command:

1. Take note of the time (a D1 Time Travel restore point, or a copy of the SQLite file on the `apidata` volume).
2. If the old code works with the new schema, skip to the next step. Otherwise restore the database to that time, or ship a new forward migration that undoes the change. Restoring loses writes made since.
3. Run the CD workflow from the previous tag as above.
4. Verify as above.

`<owner>/<repo>` is the lowercased repository path. Old SHA images stay in GHCR until deleted, so you can also pull one on the host by hand, but re-running CD is preferred because it uses the same audited path and the approval gate.

The web app rolls back separately: [web static deploy](web-static-deploy.md#rollback).

Not verified live: the CD re-run from an old tag and the host-side rollback command have not been executed because no host exists yet. Run through this once after the first real deploy and note the result here.

## Restore the database

Follow [Real restore](database-backup-restore.md#real-restore): stop writes, restore into a new database or branch, update the `DATABASE_URL` secret, redeploy, check `/ready` and a room load, and keep the old database until verified. The restore drill has not been run yet (see its drill log). That is the biggest unproven item in this runbook.

## Incident response

1. Acknowledge: comment on the uptime alert issue, or open one, with the start time.
2. Contain: if a bad release is the cause, roll back first and investigate after. If a secret leaked, rotate it now ([secrets](secrets.md#if-a-secret-leaks)).
3. Rotate when needed:
   - `API_KEY` or `DATABASE_URL`: update the secret and run CD manually ([secrets](secrets.md#rotation)).
   - `SESSION_SECRET`: invalidates every session cookie; browsers silently get a new one ([web static deploy](web-static-deploy.md#rotating-session_secret)). Use it if the signing key may be exposed.
4. Abuse or traffic spike: the rate limits are per session or IP (`RATE_LIMIT_MAX`, `RATE_LIMIT_CREATE_MAX`, `RATE_LIMIT_SESSION_MAX`, set in the API environment and applied by a redeploy). Blocking an address belongs at the proxy or CDN in front of the API; the API has no blocklist.
5. Recover: confirm `/ready` 200 and a green smoke run, then close the alert issue by hand.
6. Afterwards: record what happened and any gap in this runbook. A decision that changes the architecture goes in an ADR.

## Gaps

- No live host, so deploy, rollback and restore are unexercised.
- No contact list or paging channel beyond GitHub issue notifications until an external monitor is set up ([observability](observability.md#uptime-monitoring-and-alerts)).
- Log shipping and error tracking are not wired ([observability](observability.md)).
