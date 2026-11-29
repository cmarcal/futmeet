# GitHub Secrets as the production secrets vault

* Status: accepted (the production vault is now Worker secrets set with `wrangler secret put` plus the two Cloudflare credentials in GitHub environments, see ADR-025; the SSH, GHCR and database URL secrets no longer exist)
* Date: 2026-11-28
* Branch/PR: chore/fm-72 (closes #72)

## Context and Problem Statement

`.env.example` carries a placeholder `API_KEY` and a localhost `DATABASE_URL`, and nothing says where production values live or how to rotate them. Where do production secrets live, and how do we keep a placeholder from reaching production?

## Decision Drivers

* No secret in the repository, an image or a compose file
* The CD workflow (ADR 010) already reads environment secrets
* Single operator, no budget for a separate secrets service

## Considered Options

* Option 1 - GitHub environment secrets on `production` as the only source, plus a startup guard
* Option 2 - A dedicated vault service or a separate vault repository
* Option 3 - Secrets in an `.env` file on the host

## Decision Outcome

Chosen option: **Option 1**.

* `API_KEY`, `SESSION_SECRET` (added by ADR 011, static web), `DATABASE_URL` and `ALLOWED_ORIGINS` are environment secrets on `production`, next to the `DEPLOY_*` secrets. `DATABASE_URL` stays one secret instead of `DB_USER`, `DB_PASSWORD`, `DB_HOST` and `DB_NAME`, because the existing guard and deploy script already take the whole URL.
* `config.ts` calls `assertProductionApiKey`: with `NODE_ENV=production` it throws on a placeholder-looking key or one under 24 characters, without printing it. This joins the existing `assertProductionDatabaseUrl` guard.
* Every variable is documented in a table in the API README. A test fails when the table and `.env.example` drift apart, so a new variable cannot ship undocumented. A sensor test checks that the runbook names every secret the CD workflow reads.
* The [secrets runbook](../../../docs/runbooks/secrets.md) holds the secret list, setup and rotation steps.

### Positive Consequences

* One place to set and rotate values; the repo holds names only
* A forgotten placeholder stops the container at boot instead of running unauthenticated in effect

### Negative Consequences

* Rotation needs a redeploy; there is no live reload
* GitHub is the single point of trust; repository admins can write secrets
* Placeholder detection is a substring heuristic and rejects a random key that happens to contain a marker word (the chance is negligible for 64 hex characters)
* The pre-launch rotation and the live deploy check need the real environment and are owner actions, so "tested once" is documented but not executed here

## Pros and Cons of the Options

### Option 2 - Dedicated vault

* Good, because of audit logs and dynamic credentials
* Bad, because it adds a service and an auth bootstrap for a one-host app

### Option 3 - `.env` on the host

* Good, because it is simple
* Bad, because values live on disk outside any access control or audit, and rotation is manual per host
