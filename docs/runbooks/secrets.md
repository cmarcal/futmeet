# Production secrets runbook

Design: [ADR 012](../../src/docs/adr/20260406-012-github-secrets-as-production-vault.md). Variable reference: [API README](../../apps/api/README.md#environment-variables).

GitHub Secrets is the single source of truth for production secrets. They are environment secrets on the protected `production` environment of this repository (Settings > Environments > `production`). No `.env` file, compose file, image layer or repository file holds a production value. This document names secrets and procedures only, never values.

## Secrets

| Secret | Purpose | Injected into |
|---|---|---|
| `API_KEY` | Shared key the web proxy sends to the API (`x-api-key`) | API container, web container |
| `DATABASE_URL` | Managed Postgres connection string, `sslmode=require` | migration step, API container |
| `SESSION_SECRET` | Signs the session cookie (at least 32 random characters). Rotation: [web static deploy](web-static-deploy.md#rotating-session_secret) | API container |
| `ALLOWED_ORIGINS` | Public site origin(s) for CORS | API container |
| `DEPLOY_HOST`, `DEPLOY_USER` | SSH target | deploy job only |
| `DEPLOY_SSH_KEY` | Private key for the deploy user | deploy job only |
| `DEPLOY_KNOWN_HOSTS` | Pinned host key (`ssh-keyscan <host>`) | deploy job only |

`DATABASE_URL` is stored as one secret, not assembled from parts. The deploy job streams the values over SSH stdin to the host shell as `export` lines, so they are not in the image, in command-line arguments, or in the repository. GitHub masks secret values in workflow logs; the workflow never echoes them.

## Guards

- With `NODE_ENV=production` the API refuses to start when `SESSION_SECRET` is a placeholder, and when `API_KEY` is a placeholder (for example `change-me-in-production`) or shorter than 24 characters.
- With `NODE_ENV=production` the API and `db:migrate` refuse a default database password or a URL without `sslmode`.
- The deploy job skips, with a notice naming the missing secrets, when any secret above is unset.
- `npm run secrets` (secretlint) scans the repository on every PR.

## Initial setup (owner)

1. Generate the key locally and paste it into the secret form, never into a file: `openssl rand -hex 32`.
2. Settings > Environments > `production` > Add secret, for each name in the table. Use the managed Postgres connection string for `DATABASE_URL`.
3. Add required reviewers and a deployment branch or tag policy ([continuous deployment](continuous-deployment.md)).

## Rotation

Rotate `API_KEY` and the database password once before launch, then on any suspected leak, on a team change, and at least yearly.

### API_KEY

1. Generate a new value with `openssl rand -hex 32`.
2. Update the `API_KEY` environment secret on `production`.
3. Run the CD workflow manually (Actions > CD > Run workflow) and approve the `production` deployment. Both the API and web containers are replaced in the same run, so they pick up the same key.
4. Verify: the run is green, `GET /ready` returns 200, and the site loads data. A request with the old key directly against the API returns 401.

### Database password

1. In the managed Postgres provider, set a new password for the application role (or create a new role, then drop the old one after step 4).
2. Update the `DATABASE_URL` environment secret with the new password. Keep `sslmode=require`.
3. Run the CD workflow manually and approve. Migrations run first with the new URL, then the API restarts.
4. Verify: the run is green, `GET /ready` returns 200 (it queries the database), and the old password no longer connects.

### Other secrets

`DEPLOY_SSH_KEY`: add the new public key to the deploy user's `authorized_keys`, update the secret, run the workflow, then remove the old public key. `ALLOWED_ORIGINS`: update the secret and redeploy.

### Rotation log

Record each rotation (date, secret name, who) in the PR or issue that tracks it, never the value. The pre-launch rotation of `API_KEY` and the database password is an owner action because it needs the live provider and repository settings; it is not performed by the automated change that added this runbook.

## If a secret leaks

Treat it as compromised: rotate it now as above, then check the repository history and workflow logs for the exposure and rewrite nothing without the owner.
