# Production data is disposable: no data migration to D1

* Status: accepted, pending owner confirmation (checkbox in `docs/runbooks/cloudflare-cutover-and-rollback.md`)
* Date: 2026-11-29
* Branch/PR: refactor/fm-104 (issue #104, epic #93)

## Context and Problem Statement

Issue #104 asks whether existing production data must be copied from PostgreSQL to D1, or whether the old stack can be dropped. Rooms and games are short-lived: a host opens a room, shares a link and sorts teams.

## Evidence

* The repository was never deployed to a real host. The old `cd.yml` skipped its deploy job when `DEPLOY_HOST`, `DEPLOY_SSH_KEY`, `DATABASE_URL` and the other secrets were missing, and the runbooks stated that no live host, provider account or `production` secret existed.
* The review notes on issue #104 say the same: no host or production secrets configured, so production data likely does not exist.
* The data has little value after the match. The session cookie holds no user data, and `POST /api/v1/session` mints a new one on demand.

## Considered Options

* Export every Postgres table and import it into D1, converting UUID, timestamp and boolean representations.
* Declare the data disposable, deploy the new stack empty, and retire the old one.

## Decision Outcome

Chosen: the data is disposable. The new stack starts with an empty D1 database. No export or import script is written.

* The owner must confirm there is no real data before the cutover. This is a checkbox in the cutover runbook, not a blocker for the code. Only the owner knows whether a Postgres instance was ever started somewhere.
* If the owner finds data worth keeping, the runbook has a short fallback: export the Postgres rows as `INSERT` statements, convert the types as in ADR 020 (UUID and `varchar` become TEXT, `timestamptz` becomes ISO 8601 UTC TEXT, `boolean` becomes 0 or 1), run `wrangler d1 execute --file`, and compare row counts and foreign keys. That path is untested.

## Consequences

* Good: no throwaway migration code to write, review or maintain.
* Bad: if production data did exist and the owner did not check, it is lost once the Postgres instance is deleted. The runbook keeps the Postgres snapshot until the retirement window ends.
* The seed file `apps/api/seeds/01_initial_data.sql` is for local development only and is never applied to production.
