# Cloudflare cutover, retirement and rollback

Decisions: [ADR 026](../../src/docs/adr/20261129-026-cloudflare-workers-and-d1-as-hosting-target.md) (hosting target), [ADR 027](../../src/docs/adr/20261129-027-production-data-is-disposable.md) (data is disposable), [ADR 025](../../src/docs/adr/20261129-025-cloudflare-deploy-pipeline.md) (deploy pipeline). Do the account work in [first deploy](cloudflare-first-deploy.md) first; this page starts where that one ends.

Honesty note: no Cloudflare account, old host or production secret existed when this was written, so nothing below has been run. The code of the old stack (Dockerfile, compose, `cd.yml`, `deploy-web.yml`, GHCR images, SSH deploy, bucket upload, Knex) was removed from the repository in the same change, because it was never deployed. If you did deploy it somewhere, the old host keeps running by itself: the rollback section assumes that. You can get back to its code with `git checkout <commit before fm-104>`.

## What is cut over

The old setup was three pieces (static bucket, Docker API over SSH, managed Postgres). The new one is one Worker on one origin with D1. There is no data migration: the data is declared disposable in ADR 027.

## Human-only checklist

Do the steps in order. Every one needs your accounts. Tick each box in the pull request or issue that tracks the cutover.

### A. Before the cutover

- [ ] 1. Confirm the data is disposable (ADR 027). Check whether a Postgres instance with real rooms or games exists anywhere (any provider dashboard, any machine that ran `docker compose --profile deploy up`). If it is empty or only holds test data, tick this box. If it holds data you want to keep, stop and use [Fallback: keep the Postgres data](#fallback-keep-the-postgres-data) before step 7.
- [ ] 2. Finish [first deploy](cloudflare-first-deploy.md) steps 1 to 9 so the `preview` environment answers on its own hostname.
- [ ] 3. Test the production candidate on its own hostname first. Deploy production with the custom domain not yet attached (the `workers.dev` address, or a temporary hostname such as `next.<your-domain>` as the `production` route). Run `SMOKE_CHECK_SPA=1 bash scripts/smoke-test.sh https://<candidate-host>`, then open it in a browser with the real web build: create a room, add players, start a game, sort teams, refresh `/rooms/<id>`.
- [ ] 4. Sessions: you do not need to copy `SESSION_SECRET` from the old setup. The app mints a session on demand (`POST /api/v1/session`), so a user with an old cookie gets a new one and loses nothing. Reusing the old value is optional and only keeps old cookies valid.
- [ ] 5. If the old stack ran anywhere, snapshot its Postgres now (provider snapshot or `pg_dump --format=custom`) and store it outside the repository. It is the rollback point for the old path. Skip this step if step 1 found nothing.
- [ ] 6. Lower the DNS TTL of the production hostname to 300 seconds, at least one old TTL before the switch, so a rollback takes effect quickly.

### B. Cutover

- [ ] 7. If the hostname used to point at the old host, remove or replace the old DNS record first, because a custom domain route needs the hostname to be free. The site is unreachable from this moment until the deploy in step 8 finishes, so do both back to back.
- [ ] 8. Attach the production route: put the real host in `[[env.production.routes]]` in `apps/api/wrangler.toml` (`custom_domain = true`), set `ALLOWED_ORIGINS` to its origin, merge, and run the deploy (`gh workflow run deploy.yml -f environment=production`, approve the `production` environment). Cloudflare creates the DNS record for a custom domain on a zone in your account.
- [ ] 9. Verify right away: `SMOKE_CHECK_SPA=1 bash scripts/smoke-test.sh https://<production-host>`, then the browser flow from step 3.
- [ ] 10. Turn on automatic deploys and the uptime probe: `gh variable set CLOUDFLARE_DEPLOY_ENABLED --body true`, `gh variable set UPTIME_URL --body "https://<production-host>"`, `gh variable set UPTIME_CHECK_SPA --body true`.

### C. Watch window

Default window: **7 days**, adjustable. A longer window costs nothing; shorten it only if the old path never ran.

- [ ] 11. Daily during the window, check:
  - Workers Logs and `npx wrangler tail --env production` (run in `apps/api`): errors, `Invalid configuration`, 5xx. Search a user report by `x-request-id` as in [observability](observability.md).
  - Cloudflare dashboard > Workers & Pages > futmeet > Metrics: request count against the 100,000 per day free limit, error rate, CPU time.
  - Dashboard > Storage & Databases > D1 > the production database > Metrics: rows read and written against 5 million and 100,000 per day. Record the numbers in [capacity](capacity.md).
  - The uptime issue "Uptime alert: /ready is failing" ([observability](observability.md#uptime-monitoring-and-alerts)).
- [ ] 12. Write down the result of the first week in the cutover issue: error rate, peak requests per day, anything unexpected.

### D. Retirement (after the window, only if nothing needed a rollback)

- [ ] 13. Shut down and delete the old host and the old Postgres (take a last snapshot first if step 5 applied). Delete the snapshot after you decide you will not need it.
- [ ] 14. Delete the GitHub secrets and variables of the old path. In Settings > Secrets and variables > Actions, including the `production` environment: `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DATABASE_URL`, `ALLOWED_ORIGINS` (the old environment secret), the `API_KEY` and `SESSION_SECRET` environment secrets of the old path, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `GCS_SERVICE_ACCOUNT_KEY`, and the variables `WEB_DEPLOY_PROVIDER`, `VITE_API_URL`, `S3_BUCKET`, `S3_ENDPOINT_URL`, `AWS_REGION`, `CLOUDFRONT_DISTRIBUTION_ID`, `GCS_BUCKET`. Keep only `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` per environment and the variables from the first-deploy runbook (`CLOUDFLARE_DEPLOY_ENABLED`, `SMOKE_BASE_URL`, `UPTIME_URL`, `UPTIME_CHECK_SPA`).
- [ ] 15. Revoke what those secrets granted: the SSH public key on the old host, the S3 or GCS access key and service account, the bucket, any CDN distribution, and the GHCR packages `futmeet-api` and `futmeet-migrate` (GitHub > Packages > Package settings > Delete).
- [ ] 16. Branch protection: remove the required status checks `Migrations` and `Docker build`, which no longer exist, and add `D1 migrations` and `Worker smoke test` if you want them required (Settings > Branches).
- [ ] 17. Raise the DNS TTL back to its normal value.

## Rollback

Pick the case that matches what broke.

### The Worker release is bad (code, config, assets)

```
cd apps/api
npx wrangler deployments list --env production
npx wrangler rollback --env production            # previous version
npx wrangler rollback <version-id> --env production
cd ../..
SMOKE_CHECK_SPA=1 bash scripts/smoke-test.sh https://<production-host>
```

`wrangler rollback` changes the code and the static assets of the Worker only. It does not touch D1 and does not undo a migration. Secrets are not versioned with it: a secret set after the old version was deployed stays as it is.

### The data in D1 is damaged

Use D1 Time Travel. According to the Cloudflare documentation (<https://developers.cloudflare.com/d1/reference/time-travel/>, read on 2026-11-29), it is always on, costs nothing extra, and restores to any minute within the last **7 days on the Workers Free plan** (30 days on the Paid plan). The restore overwrites the database in place and cancels in-flight queries, and its output prints a bookmark you can use to undo it. It needs Wrangler 3.4 or newer and a database whose `wrangler d1 info` shows `version: production`. Not verified on a real database.

```
cd apps/api
npx wrangler d1 time-travel info futmeet-production
npx wrangler d1 time-travel info futmeet-production --timestamp=<UNIX_TIMESTAMP>   # bookmark for a time
npx wrangler d1 time-travel restore futmeet-production --timestamp=<UNIX_TIMESTAMP>
```

Note the current bookmark from `info` before you restore, so you can return to it. Time Travel restores the whole database, so it also drops good writes made after the chosen time. For a copy you can inspect instead, export first: `npx wrangler d1 export futmeet-production --remote --output=backup.sql` (the file holds player names; keep it outside the repository).

### The new stack must be abandoned: back to the old host

Only possible if the old host still exists (step 13 not done).

1. Re-point DNS (or the route) to the old host: delete the `[[env.production.routes]]` custom domain or detach it in the dashboard (Workers & Pages > futmeet > Settings > Domains & Routes), then restore the old DNS record. With the low TTL from step 6 it takes effect within minutes.
2. If the old database was changed or lost, restore the pre-cutover Postgres snapshot from step 5 into a new database, update the `DATABASE_URL` the old host uses, and restart it. Otherwise the old database still has its data.
3. Set the repository variable `CLOUDFLARE_DEPLOY_ENABLED` to `false` so pushes to `main` stop deploying.
4. Check the old site: `/health`, `/ready`, create a room.
5. Writes made to D1 during the window are not copied back. By ADR 027 they are disposable. If someone needs a room, export it first with `wrangler d1 export` (above) and read it from the SQL file, or tell the users the link is gone.
6. The old code is no longer in `main`. Redeploy it from the commit before fm-104 (`git checkout <commit>`), which still has the Dockerfile, compose file and `cd.yml`.

## Fallback: keep the Postgres data

Only if step 1 found data you want to keep. Untested; adapt it to the real rows.

1. Export the rows from Postgres as inserts, one table at a time, in this order: `rooms`, `room_players`, `games`, `game_players`, `teams`:

   ```
   pg_dump --data-only --column-inserts --no-owner --table=rooms --table=room_players --table=games --table=game_players --table=teams "$DATABASE_URL" > rows.sql
   ```

2. Edit `rows.sql` to the D1 types in [ADR 020](../../src/docs/adr/20261129-020-d1-schema-and-migrations.md): UUIDs and `varchar` as plain text, timestamps as ISO 8601 UTC text, booleans as 0 or 1. Remove the `SET` lines and anything SQLite rejects.
3. Apply it to the candidate database first: `npx wrangler d1 execute futmeet-production --remote --file=rows.sql`, run before the route is attached.
4. Check row counts per table (`SELECT count(*) FROM rooms;` on both sides) and foreign keys (`PRAGMA foreign_key_check;` on D1 returns no rows).
5. Delete `rows.sql` afterwards. It holds player names.

## Secrets rotation

Worker secrets are rotated with `wrangler secret put` as described in [secrets](secrets.md#rotation). The Cloudflare API token in GitHub is rotated in the dashboard (My Profile > API Tokens > Roll) and by running `gh secret set CLOUDFLARE_API_TOKEN --env <environment>` again. After the retirement step 14, none of the old secrets exists, so there is nothing else to rotate.

## Incident response

The incident steps are in [the production runbook](README.md#incident-response). They were updated for Workers: roll back with `wrangler rollback`, restore data with D1 Time Travel, read logs with `wrangler tail` or Workers Logs.
