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
| Cloudflare first deploy, preview, `wrangler rollback`, D1 Time Travel | [Cloudflare first deploy](cloudflare-first-deploy.md) |
| Free-plan limits, polling cost, what to do at the daily limit | [Capacity](capacity.md) |

## Facts you need first

- Images are `ghcr.io/<owner>/<repo>-api:<sha>` and `-migrate:<sha>`, tagged with the full commit SHA of the release. There is no `latest` tag. Each CD run builds both from its own commit.
- The `.github/workflows/cd.yml` run order: build images, wait for approval on the `production` environment, run the `migrate` image once on the host (a failure stops the script before the API container is touched), replace the container `futmeet-api`, wait up to 60 s for the Docker health status, then the optional smoke test.
- `GET /health` is liveness (process up). `GET /ready` is readiness and runs `SELECT 1`, so it returns 503 `{"status":"unavailable"}` when the database is unreachable. Neither needs an API key. `/health` is exempt from the rate limit; `/ready` is rate limited per client IP (30 per minute, the `RL_READY` binding in `wrangler.toml`), so a monitor polling every few minutes is fine.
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
| CD run red at migrate step | Migration failed or lock stuck | The API still runs the old version. See [concurrent deploys](database-migrations.md#concurrent-deploys). Fix forward or roll back below. |
| CD run red "API did not become healthy" | New container crashes or cannot reach the database | Read the logged tail. Production guards refuse to start on a placeholder `SESSION_SECRET` or `API_KEY`, or a database URL without `sslmode` ([secrets](secrets.md#guards)). Fix the secret and redeploy, or roll back. |
| Smoke job red, container serving | Bad release behaviour | Decide fix forward or roll back. |
| `/health` fails | Process or host down | Check the host and container, restart `futmeet-api`, then roll back if it keeps failing. |
| `/ready` 503, `/health` ok | Database unreachable or credentials changed | Provider status, then the `DATABASE_URL` secret. After a password change, redeploy. |
| Users get 429 | Rate limit hit, or `TRUST_PROXY` wrong so all users share one IP | Check [the proxy setting](web-static-deploy.md#api-settings-the-front-depends-on). Raise the `RL_*` limits in `wrangler.toml` only after confirming it is not abuse. |
| Users get 401 everywhere | `SESSION_SECRET` or `API_KEY` changed or mismatched | Browsers request a new session once; a persistent 401 means the secrets differ between containers. Redeploy. |
| Users see the daily limit message, API answers 503 `SERVICE_UNAVAILABLE` | Cloudflare free plan daily limit spent | Wait for 00:00 UTC or raise the plan. See [capacity](capacity.md#when-the-limit-is-hit). |
| Data lost or corrupt | Bad migration or write | Restore, below. |

## Roll back a bad release

Work out first whether the release shipped a migration (look for new files in `apps/api/src/migrations/` between the two releases).

Without a migration:

1. Find the previous good release tag (`git tag --sort=-creatordate`).
2. Actions > CD > Run workflow, choose that tag in "Use workflow from", and approve the `production` deployment. The run rebuilds both images from that commit under its own SHA, migrates (nothing to do), and replaces the container.
3. Verify: the run and its smoke job are green and `/ready` returns 200.

With a migration, order matters. The older code does not contain the newer migration files, and Knex refuses to run when the database records a migration the code does not have, so the schema must be rolled back first:

1. Take a backup first ([backup and restore](database-backup-restore.md#backups)). Rolling back a migration can drop data.
2. Roll back the last batch with the bad release's own migrate image, which still has the files. On the deploy host, with `DATABASE_URL` exported from the provider (never written to a file):

   ```
   docker run --rm --network futmeet -e NODE_ENV=production -e DATABASE_URL \
     ghcr.io/<owner>/<repo>-migrate:<bad-sha> \
     node --import tsx/esm src/scripts/db.ts migrate:rollback
   ```

   This is the same entry point the compose command in [database migrations](database-migrations.md#rollback) uses. It rolls back only the latest batch; check the output names the migrations you expect.
3. Run the CD workflow from the previous tag as above.
4. Verify as above. If a migration has no safe `down`, restore from backup instead.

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
4. Abuse or traffic spike: the rate limits are per session or IP (the `RL_GLOBAL`, `RL_CREATE`, `RL_SESSION` and `RL_READY` bindings, with limits in `wrangler.toml` applied by a redeploy). Blocking an address belongs at the proxy or CDN in front of the API; the API has no blocklist.
5. Recover: confirm `/ready` 200 and a green smoke run, then close the alert issue by hand.
6. Afterwards: record what happened and any gap in this runbook. A decision that changes the architecture goes in an ADR.

## Gaps

- No live host, so deploy, rollback and restore are unexercised.
- No contact list or paging channel beyond GitHub issue notifications until an external monitor is set up ([observability](observability.md#uptime-monitoring-and-alerts)).
- Log shipping and error tracking are not wired ([observability](observability.md)).
