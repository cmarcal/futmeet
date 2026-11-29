# Use a managed Postgres in production and keep compose Postgres for dev only

* Status: superseded by ADR-026 (20261129-026-cloudflare-workers-and-d1-as-hosting-target): the database is Cloudflare D1, not a managed Postgres
* Date: 2026-11-28
* Branch/PR: chore/fm-66 (refs #66)

## Context and Problem Statement

`apps/api/docker-compose.yml` ran the database in both the `dev` and `deploy` profiles with `POSTGRES_PASSWORD: password`, published 5432 on every interface and kept data in a local volume with no backups. Where does the production database run, how do credentials reach it, and how do we get backups and TLS?

## Decision Drivers

* No default credentials in any production path
* Automated backups with point-in-time recovery, without writing and operating our own backup job
* Keep the Fastify + PostgreSQL architecture (plain `pg` pool, Knex migrations), so no vendor SDK or data API
* Lowest cost for a single maintainer; a free tier is enough at launch
* Secrets live only in GitHub Secrets, `production` environment (issue #72); nothing hardcoded in compose or workflows
* The decision must be enforceable and testable without a live account

## Considered Options

* Option 1 - Managed Postgres (Neon recommended; Supabase, Railway or RDS work the same way), reached through `DATABASE_URL`
* Option 2 - Keep the compose `db` container in production, harden it (secret password, no published port) and add a backup cron
* Option 3 - A full backend platform (Supabase client APIs, Firebase)

## Decision Outcome

Chosen option: **Option 1**, because the provider owns patching, storage, TLS and backups, and the app only needs a connection string, which is the interface it already has.

* The compose `db` service is on the `dev` profile only, publishes `127.0.0.1:5432` (never the LAN), and takes `POSTGRES_PASSWORD` from the shell with a dev-only default. The `deploy` profile no longer contains a database: `migrate` and `api` read `DATABASE_URL` from the environment.
* `DATABASE_URL` for production comes from GitHub Secrets (`production` environment, #72) and is injected by the CD workflow. It must include `sslmode=require` (or `verify-full`).
* Enforcement in code: with `NODE_ENV=production`, `config.ts` and `knexConfig.ts` call `assertProductionDatabaseUrl`, which throws on an empty password, a default password (`password`, `postgres`, `changeme`, `change-me`) or a missing or weak `sslmode`. The error never prints the URL. The `deploy` compose services set `NODE_ENV: production` explicitly (overriding `.env`), so the guard always runs there.
* Backups: the provider's automated backups with point-in-time recovery are the primary mechanism; a periodic logical `pg_dump` is the independent second copy. The procedure and restore drill are in `docs/runbooks/database-backup-restore.md`.
* The provider choice is revisitable: any Postgres reachable by a TLS `DATABASE_URL` satisfies this ADR.

### Positive Consequences

* No credentials or open database port in the repo or compose
* Backups and PITR without owning a job
* A misconfigured production boot fails fast instead of running insecurely

### Negative Consequences

* A third-party dependency and a free-tier limit to watch (storage, compute auto-suspend cold starts)
* Local `docker compose --profile deploy up` no longer brings its own database; a local smoke test needs `DATABASE_URL` pointing at the dev db or another Postgres
* The restore drill and a live managed instance were not exercised in the authoring environment (no account, no Docker daemon); the runbook records the drill as pending until the owner runs it

## Pros and Cons of the Options

### Option 1 - Managed Postgres

* Good, because backups, patching and TLS are provider responsibilities
* Good, because the app code is unchanged apart from a startup guard
* Bad, because it adds a vendor account and a free-tier ceiling

### Option 2 - Hardened compose db

* Good, because no new vendor or cost beyond the host
* Bad, because backups, restore testing, upgrades and disk failure are ours to run
* Bad, because the volume shares a host with the API

### Option 3 - Backend platform

* Good, because it bundles auth and storage
* Bad, because it replaces the architecture the owner wants to keep
