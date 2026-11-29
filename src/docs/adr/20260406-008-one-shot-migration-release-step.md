# Run migrations as a one-shot release step

* Status: superseded by ADR-020 (20261129-020-d1-schema-and-migrations) and ADR-025: migrations are `wrangler d1 migrations apply`, run by `deploy.yml` before the Worker deploy
* Date: 2026-11-28
* Branch/PR: chore/fm-69 (closes #69)

## Context and Problem Statement

The `migrate` compose service used `restart: on-failure`, so a broken migration retried forever. How do we run `migrate:latest` once per release, fail the release when it fails, and keep the running API up?

## Decision Drivers

* A failing migration must stop the release without taking down the running API
* Two deploys must not migrate at the same time
* Smallest change that fits the existing compose deploy profile

## Considered Options

* Option 1 - `restart: "no"` plus a deploy script that runs `migrate` first with `docker compose run --rm`
* Option 2 - Keep only `depends_on: service_completed_successfully` and drop the restart policy
* Option 3 - Move migrations into CI/CD as a separate pipeline job

## Decision Outcome

Chosen option: **Option 1**.

* `migrate` has `restart: "no"`: one run, non-zero exit on failure, no loop.
* `npm run docker:deploy` is `docker:migrate && docker compose --profile deploy up -d`. `docker:migrate` runs `migrate` once with `--build`; if it exits non-zero the `&&` stops before `up`, so the running api and web containers are neither rebuilt nor recreated.
* `api` keeps `depends_on: migrate: service_completed_successfully` as a safety net for anyone running `up -d` directly; the second run is a no-op ("Already up to date").
* Concurrency: Knex takes a lock row in `knex_migrations_lock`. A second concurrent `migrate:latest` fails with "Migration table is already locked" instead of waiting, which fails that deploy. No extra lock is added.
* Rollback: `npm run db:rollback` (`migrate:rollback`, last batch) locally, or in the deploy host `docker compose --profile deploy run --rm migrate node --import tsx/esm src/scripts/db.ts migrate:rollback`. Documented in the migrations runbook.

### Not done

The migrate image still carries tsx and the full source. Compiling migrations to JS and running them from a production-only image is a larger change and is left to a follow-up. The compose flow was not run against Docker (no daemon available); tests pin the compose and script contract.

### Negative Consequences

* Running `docker compose up -d` directly still migrates via `depends_on`, but a failure there is reported by compose rather than by a separate step.

## Pros and Cons of the Options

### Option 2 - depends_on only

* Bad, because `up -d` may recreate api before the dependency failure surfaces in some compose versions, and there is no explicit release step.

### Option 3 - CI/CD job

* Bad, because the repo deploys through compose and has no deploy pipeline yet.
