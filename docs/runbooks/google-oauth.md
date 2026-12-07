# Google sign-in setup

Design: [ADR 041](../../src/docs/adr/20261207-041-optional-google-sso-as-the-identity-layer.md). Variables: [API README](../../apps/api/README.md#environment-variables). Secrets: [secrets runbook](secrets.md).

Sign-in is optional and sits behind the feature flag `auth` (off by default). The API answers 404 on `/api/v1/auth/*` until the flag is on and all three `GOOGLE_*` values are set, so CI and a fresh clone need nothing from Google.

## Run the wizard

From the repository root, in a terminal (it opens your browser and asks for pasted values):

```bash
bash scripts/google-oauth-wizard.sh
```

It has six stages: Google Cloud project, consent screen, OAuth client, local `apps/api/.dev.vars`, Worker secrets for preview and production, and a local sign-in test. It can be stopped and rerun; values already saved in `.dev.vars` are offered again.

## What it sets

| Value | Where | Notes |
|---|---|---|
| `GOOGLE_CLIENT_ID` | `apps/api/.dev.vars`, Worker secret per environment | From the Google Cloud OAuth client |
| `GOOGLE_CLIENT_SECRET` | same | Hidden when typed; never stored in D1, GitHub or logs |
| `GOOGLE_REDIRECT_URI` | same | Differs per environment: local `http://localhost:5173/api/v1/auth/callback`, preview `https://preview.futmeet.com/api/v1/auth/callback`, production `https://<host>/api/v1/auth/callback` |

All three redirect URIs must also be listed as authorized redirect URIs on the Google client, exactly as written, or Google answers `redirect_uri_mismatch`. The scopes are `openid` and `profile` only: the app never asks for the email.

## Turning it on

The wizard turns the flag on only in your local database. For a deployed environment, do it yourself once the secrets are set and the site is deployed with migration `0011`:

```bash
npm run flag:set -w @futmeet/api -- auth on --remote --env production
```

Turn it off the same way (`off`). Before real players use it, set the consent screen's publishing status to "In production" in Google Cloud; while it says "Testing" only the listed test users can sign in.

## Rotating the client secret

Create a new secret on the Google client, set it with `npx wrangler secret put GOOGLE_CLIENT_SECRET --env <preview|production>` (in `apps/api`), redeploy, then delete the old secret in Google Cloud.
