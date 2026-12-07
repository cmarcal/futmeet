# Production secrets runbook

Design: [ADR 012](../../src/docs/adr/20260406-012-github-secrets-as-production-vault.md) (partly superseded, see below). Variable reference: [API README](../../apps/api/README.md#environment-variables).

Production secrets live in two places. Worker secrets (`SESSION_SECRET`, `API_KEY`, `SENTRY_DSN`) are set once per environment with `wrangler secret put` and stay in Cloudflare. The two deploy credentials (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) are GitHub environment secrets on `preview` and `production`. No `.env` file or repository file holds a production value. This document names secrets and procedures only, never values. The old SSH, GHCR, bucket and database URL secrets no longer exist in the code; delete them from GitHub ([cutover, step 14](cloudflare-cutover-and-rollback.md#d-retirement-after-the-window-only-if-nothing-needed-a-rollback)).

## Secrets

| Secret | Purpose | Lives in |
|---|---|---|
| `SESSION_SECRET` | Signs the `fm_session` cookie (at least 32 random characters) | Worker secret, per environment |
| `API_KEY` | Key for non-browser callers (`x-api-key`) | Worker secret, per environment |
| `SENTRY_DSN` | Where the Worker sends error reports (the `futmeet-api` Sentry project). Optional: unset turns Sentry off | Worker secret, per environment |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Optional Google sign-in (flag `auth`); all three or none. Setup: [Google sign-in setup](google-oauth.md) | Worker secret, per environment |
| `CLOUDFLARE_API_TOKEN` | Lets `deploy.yml` apply migrations and deploy | GitHub environment secret |
| `CLOUDFLARE_ACCOUNT_ID` | Account the workflow deploys to | GitHub environment secret |

Non-secret settings (`ENVIRONMENT`, `ALLOWED_ORIGINS`, `TRUST_PROXY`, `LOG_LEVEL`) are `[vars]` in `apps/api/wrangler.toml`; Wrangler does not inherit `[vars]`, so each environment lists its own. Local development uses `apps/api/.dev.vars` (gitignored, template `.dev.vars.example`) with placeholders only.

The Worker reads configuration from its `env` object, typed by `Env` in `apps/api/src/core/config/index.ts` and validated by `parseConfig(env)`. There is no `process.env` in the Worker.

Set a secret by piping it from the generator so it never touches disk or shell history (run by the owner, in `apps/api`):

```bash
openssl rand -hex 32 | npx wrangler secret put API_KEY --env production
openssl rand -base64 48 | npx wrangler secret put SESSION_SECRET --env production
```

Set the Sentry DSN the same way, pasting it at the prompt (copy it from Sentry, project `futmeet-api`, Settings, Client Keys (DSN)):

```bash
npx wrangler secret put SENTRY_DSN --env production
```

Use `--env preview` for the preview environment. `npx wrangler secret list --env production` shows names only.

If a secret is missing or invalid, every request answers HTTP 500 and the Worker logs `Invalid configuration` with the variable names and the rule that failed (`wrangler tail --env production`). It never logs the value. Fix the secret and the next request recovers; failures are not cached.

## Guards

Enforced by `parseConfig` on the first request:

- With `ENVIRONMENT=production` the API refuses to serve when `SESSION_SECRET` is a placeholder, and when `API_KEY` is a placeholder (for example `change-me-in-production`) or shorter than 24 characters. `SESSION_SECRET` must be at least 32 characters in every environment.
- `deploy.yml` fails, with a message, when `SMOKE_BASE_URL` is not set for the environment.
- `npm run secrets` (secretlint) scans the repository on every PR.

## Initial setup (owner)

Follow [first deploy](cloudflare-first-deploy.md) steps 5 to 7: generate each value locally, set it with `wrangler secret put`, and store the Cloudflare credentials with `gh secret set` (it prompts for the value).

## Rotation

Rotate `API_KEY` before launch, then on any suspected leak, on a team change, and at least yearly.

### API_KEY

1. `openssl rand -hex 32 | npx wrangler secret put API_KEY --env production`.
2. Cloudflare applies the new value to the next deployment of that environment. Redeploy: `gh workflow run deploy.yml -f environment=production` and approve.
3. Verify: the run is green, `GET /ready` returns 200. A request with the old key returns 401.

### Rotating SESSION_SECRET

Changing `SESSION_SECRET` invalidates every session cookie. Browsers get `401`, request a new session through `POST /api/v1/session` and retry once, so users see no error. Set the new value as above and redeploy.

### CLOUDFLARE_API_TOKEN

Roll the token in the dashboard (My Profile > API Tokens > Roll), then `gh secret set CLOUDFLARE_API_TOKEN --env production` (and `preview`). Run the deploy workflow to confirm.

### Rotation log

Record each rotation (date, secret name, who) in the PR or issue that tracks it, never the value.

## If a secret leaks

Treat it as compromised: rotate it now as above, then check the repository history and workflow logs for the exposure and rewrite nothing without the owner.
