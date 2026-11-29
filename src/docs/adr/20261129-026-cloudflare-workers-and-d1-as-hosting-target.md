# Cloudflare Workers and D1 as the hosting target

* Status: accepted
* Date: 2026-11-29
* Branch/PR: refactor/fm-104 (issue #104, epic #93)

## Context and Problem Statement

FutMeet was built as three pieces on three hosts: a static site in a bucket, a Fastify API in a Docker image started over SSH, and a managed PostgreSQL. None of them was ever deployed (no host, no secrets). The owner wants the whole project on the Cloudflare free plan, on one domain, because the session cookie is first-party only when the site and the API share a registrable domain. Where does each part run?

## Decision Drivers

* No cost at the current scale (a pickup-game organizer with no WebSockets, uploads or cron jobs)
* One origin for the site and the API, so the `HttpOnly` cookie needs no CORS or `SameSite=None`
* One place for the code, the database and the secrets
* No server to patch and no database credentials to rotate

## Considered Options

* Keep Docker on a VPS and Postgres on a managed provider.
* Cloudflare Workers for the API, with Postgres through Hyperdrive.
* Cloudflare Workers for the API and the static site, with D1 (SQLite) as the database.

## Decision Outcome

Chosen: one Worker that serves the web build (assets binding) and the API (`/api/*`, `/health`, `/ready`), with D1 as the database.

* Hyperdrive with Postgres was not chosen. It still needs a managed Postgres account and a connection string secret, so it adds a vendor and keeps the credential problem. D1 is a binding: no connection string exists. Whether Hyperdrive is available on the free plan was not checked.
* The API had to change, not only move. Fastify does not start on `workerd` (evidence in ADR 015), so the framework, validation, logging and security layers were ported by the other issues of the epic (ADR 015 to 025). Rate limiting is the Workers binding (ADR 022), tests run in `workerd` (ADR 023), writes are single guarded statements or `db.batch` because D1 has no interactive transactions (ADR 021), and the deploy pipeline is ADR 025.
* Free plan limits that shaped the design, from the Cloudflare documentation checked when the epic was filed: Workers 100,000 requests per day and 10 ms CPU per request; D1 500 MB per database, 5 million rows read and 100,000 rows written per day. The polling policy and the capacity budget are in ADR 024 and `docs/runbooks/capacity.md`.
* Recovery: D1 Time Travel restores the whole database to a point in the last 7 days on the free plan (30 days on the paid plan), per the Cloudflare documentation read on 2026-11-29. Worker versions roll back with `wrangler rollback`. Both are in `docs/runbooks/cloudflare-cutover-and-rollback.md`.
* The Node entry (`npm run dev`) stays for local development only. It opens the same local D1 through Wrangler's `getPlatformProxy`.

## Consequences

* Good: one origin, no servers, no Docker, no database credential, no cost at the current scale.
* Good: the old stack (Dockerfile, compose, GHCR, SSH deploy, bucket upload, Knex, `pg`) is deleted, so tooling cannot bring it back by accident.
* Bad: lock-in to Cloudflare runtime APIs (D1, bindings). A move off Cloudflare means a new database layer and a new rate limiter.
* Bad: D1 has no interactive transactions and no `SELECT ... FOR UPDATE`; the repository code is written around that (ADR 021).
* Bad: the free plan limits are hard. At the daily limit the API answers 503 `SERVICE_UNAVAILABLE` until 00:00 UTC (capacity runbook).
* Not verified: nothing has been deployed to a real Cloudflare account. The first deploy is the owner's checklist in `docs/runbooks/cloudflare-first-deploy.md`.
