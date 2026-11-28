# Continuous deployment runbook

Design: [ADR 010](../../src/docs/adr/20260406-010-tag-triggered-cd-with-gated-ssh-deploy.md).

## One-time owner setup

1. Settings > Environments > `production`: add required reviewers, and restrict deployment to `v*` tags (or `main`).
2. Add these environment secrets (purpose, rotation and guards: [secrets runbook](secrets.md)): `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY` (private key), `DEPLOY_KNOWN_HOSTS` (output of `ssh-keyscan <host>`), `DATABASE_URL`, `API_KEY`, `SESSION_SECRET`, `ALLOWED_ORIGINS`.
3. The host needs Docker and a user in the `docker` group. Without these secrets the deploy job skips and only images are pushed.
4. After the first push, set the two GHCR packages (`-api`, `-migrate`) to allow this repository access.

## Release

Push a tag, or run the CD workflow manually:

```
git tag v1.0.0 && git push origin v1.0.0
```

The workflow pushes images tagged with the commit SHA, waits for approval on `production`, runs migrations once, replaces the API container, and waits for it to be healthy.

After the deploy, the `smoke` job runs `scripts/smoke-test.sh` when the `SMOKE_BASE_URL` variable is set; a failure fails the run. Setup, uptime alerts and log shipping: [observability](observability.md).

The web app is not part of this workflow. It ships as static files through `deploy-web.yml`; see [web static deploy](web-static-deploy.md).

## Deploy on merge to main (deferred)

Issue #71 asked for a deploy on merge to `main`. That trigger is intentionally deferred while no host or secrets exist. Once the host is configured and the `production` reviewers are set, add `branches: [main]` under `push:` in `.github/workflows/cd.yml`; the deploy job already skips without secrets and waits for environment approval. Update the trigger test in `packages/sensors/src/__tests__/cd-workflow.test.mjs` in the same change.

## Rollback

Full procedure and incident guide: [production runbook](README.md#roll-back-a-bad-release).

Take a database backup first ([backup and restore](database-backup-restore.md)), roll back migrations if the release added any ([migrations](database-migrations.md)), then run the CD workflow manually from the commit of the previous release.
