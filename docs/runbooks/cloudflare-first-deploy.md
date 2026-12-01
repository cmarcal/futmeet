# Cloudflare first deploy and rollback

Design: [ADR 025](../../src/docs/adr/20261129-025-cloudflare-deploy-pipeline.md). The workflow is `.github/workflows/deploy.yml`. One Worker serves the web app (static assets) and the API (`/api/*`, `/health`, `/ready`) on one origin.

Honesty note: no Cloudflare account existed when this was written. The commands below were checked against the Wrangler version in the lockfile and the workflow tests, not run against an account. When you run a step for the first time and it differs, fix this page.

The deploy workflow runs only when you start it by hand, and only for the repository owner ([ADR 029](../../src/docs/adr/20261201-029-manual-owner-only-deploys.md)). Nothing deploys on push or pull request. The old Docker and bucket deploys were removed from the repository by the cutover change; to cut over and retire the old host, follow [cutover and rollback](cloudflare-cutover-and-rollback.md) after step 9.

Run every `npx wrangler` command from `apps/api`.

## First deploy checklist

Do the steps in order. Steps 1 to 7 are account work only you can do.

1. Log in and check the account.

   ```
   cd apps/api
   npx wrangler login
   npx wrangler whoami
   ```

   Note the account id shown by `whoami` (also under Workers & Pages in the dashboard).

2. Create the two D1 databases.

   ```
   npx wrangler d1 create futmeet-preview
   npx wrangler d1 create futmeet-production
   ```

   Each command prints a `database_id`. In `apps/api/wrangler.toml`, replace the placeholder `database_id` under `[[env.preview.d1_databases]]` and `[[env.production.d1_databases]]` with the matching id. Leave the top-level one: it is only for local development. Database ids are not secrets.

3. Check the rate limit namespace ids. The `[[ratelimits]]` blocks use `1001` to `1004` (local), `2001` to `2004` (preview) and `3001` to `3004` (production). They only need to be unique among the Workers of your account. Change them if another Worker already uses them.

4. Add the custom domain. The domain must be a zone in your Cloudflare account. In `wrangler.toml`, add a route to each environment, with your real host names:

   ```
   [[env.production.routes]]
   pattern = "<production-host>"
   custom_domain = true

   [[env.preview.routes]]
   pattern = "<preview-host>"
   custom_domain = true
   ```

   Then set `ALLOWED_ORIGINS` in `[env.preview.vars]` and `[env.production.vars]` to the `https://` origin of that host. The site and the API share the origin, so the session cookie is first-party and CORS is not needed in production. Without a route the Worker answers on its `workers.dev` address.

5. Set the Worker secrets, once per environment. Generate each value locally and never write it to a file or a chat.

   ```
   openssl rand -base64 48
   npx wrangler secret put SESSION_SECRET --env preview
   npx wrangler secret put API_KEY --env preview
   npx wrangler secret put SESSION_SECRET --env production
   npx wrangler secret put API_KEY --env production
   ```

   If Wrangler asks to create a new Worker for the secret, answer yes. `SESSION_SECRET` needs at least 32 characters. Use different values for preview and production. Until both secrets exist the Worker answers 500 and logs the missing variable names.

6. Create two Cloudflare API tokens (dashboard > My Profile > API Tokens > Create Token > Custom), one for preview and one for production. The preview token is mandatory and must be scoped to the preview resources only: it must never be able to deploy or migrate production. Pull requests from this repository run `wrangler` with the preview environment secret, and a pull request author can change `wrangler.toml` or the workflow before the run, so the token itself has to be harmless to production. Restrict the preview token to the preview Worker and the `futmeet-preview` D1 database where the dashboard allows it (resource-level permissions), or put preview in its own Cloudflare account. Give each token only what the deploy needs: Account > Workers Scripts > Edit, Account > D1 > Edit, Account > Account Settings > Read, and, if you use routes, Zone > Workers Routes > Edit for the one zone. Restrict it to your account and zone. Copy the token once; it is shown a single time.

7. Create the GitHub environments (Settings > Environments): `preview`, and `production` with yourself as required reviewer. Then store the credentials as environment secrets and the smoke test URL as an environment variable. `gh` prompts for the secret value, so it never goes in shell history.

   ```
   gh secret set CLOUDFLARE_API_TOKEN --env preview
   gh secret set CLOUDFLARE_ACCOUNT_ID --env preview
   gh secret set CLOUDFLARE_API_TOKEN --env production
   gh secret set CLOUDFLARE_ACCOUNT_ID --env production
   gh variable set SMOKE_BASE_URL --env preview --body "https://<preview-host>"
   gh variable set SMOKE_BASE_URL --env production --body "https://<production-host>"
   ```

   The `preview` and `production` secrets must hold different tokens. The `production` environment requires reviewers, so a production deploy (and the production token) is never used without your approval; pull requests cannot reach it. The workflow also fails any pull request run that targets an environment other than `preview`.

   **If a Cloudflare rule blocks countries** (for example "block when not Brazil"), the GitHub runners and the uptime probe are blocked too: they run in the United States and get a 403 on `/health`, so the smoke test fails right after a good deploy. Let them through with a shared secret header instead of opening a whole network:

   ```
   # one random value, stored as an environment secret per deploy environment and as a repository secret for uptime.yml
   gh secret set SMOKE_TOKEN --env preview
   gh secret set SMOKE_TOKEN --env production
   gh secret set SMOKE_TOKEN
   ```

   In Cloudflare (Security > WAF > Custom rules) change the block rule so it skips requests that carry the header: `(not ip.geoip.country eq "BR") and not (http.request.headers["x-smoke-token"][0] eq "<the same value>")`, action Block. `scripts/smoke-test.sh` and `.github/workflows/uptime.yml` send `x-smoke-token` when `SMOKE_TOKEN` is set; the API ignores the header. The token is a bypass of the geo rule only: the API still needs a session. Rotate it by setting the new value in GitHub and in the rule. The script passes it to curl from a file and never prints it, so a failed run does not leak it.

8. Commit the `wrangler.toml` changes from steps 2 to 4 on a branch and open a pull request. Merge it once CI is green.

9. Run the preview deploy by hand and read the result.

   ```
   gh workflow run deploy.yml -f environment=preview
   gh run watch
   ```

   The run checks, builds the web, applies migrations to `futmeet-preview`, deploys and runs the smoke test. Then open the preview address in a browser, create a room, and confirm that the session cookie is set for the preview host and that a page refresh on `/rooms/<id>` still loads.

10. Deploy production and turn on monitoring.

    ```
    gh workflow run deploy.yml -f environment=production
    gh variable set UPTIME_URL --body "https://<production-host>"
    gh variable set UPTIME_CHECK_SPA --body true
    ```

    Approve the run on the `production` environment. Every later release is the same command: nothing deploys on push or pull request, and only the repository owner can start the workflow. Do the cutover checklist before this step if an old host serves users.

## What the workflow does

Order: lint, typecheck, test; build the web with a same-origin API base; `wrangler d1 migrations apply DB --remote --env <environment>`; `wrangler deploy --env <environment>`; `scripts/smoke-test.sh` with `SMOKE_CHECK_SPA=1`. A failed smoke test prints the rollback command.

Migrations run before the new Worker is live, so write each migration to work with both the old and the new Worker version: add columns and tables first, remove them in a later release.

Preview is one shared environment (one Worker, one D1 database). The last run wins, and its migrations stay in the preview database. To start over, create a new database with step 2 and update the id.

## Rollback

Worker and web assets:

```
npx wrangler deployments list --env production
npx wrangler rollback --env production
npx wrangler rollback <version-id> --env production
```

Without an id it returns to the previous version. Check with `bash scripts/smoke-test.sh https://<production-host>` (set `SMOKE_CHECK_SPA=1` to include the app shell checks).

Database: `wrangler rollback` does not roll back migrations. If a bad migration or write damaged data, use D1 Time Travel. It restores the whole database to a point in time (the last 7 days on the free plan, 30 on the paid plan, per the [Cloudflare documentation](https://developers.cloudflare.com/d1/reference/time-travel/)), so note the time first.

```
npx wrangler d1 time-travel info futmeet-production
npx wrangler d1 time-travel restore futmeet-production --timestamp=<UNIX_TIMESTAMP>
```

Not verified: rollback of a version that changed the assets, and Time Travel on a real database.

## Gaps

- No real deploy has run, so token permissions, route syntax and the smoke test against the real domain are unconfirmed.
- Cookie behavior on `workers.dev` against the custom domain is untested.
- According to Cloudflare's documentation only Worker invocations (`/api/*`, `/health`, `/ready`) count against the 100,000 requests per day on the free plan. Measure it after the first week and record the numbers in [capacity](capacity.md).
