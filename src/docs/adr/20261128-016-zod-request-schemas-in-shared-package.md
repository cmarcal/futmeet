# Zod request schemas live in @futmeet/shared

* Status: accepted
* Date: 2026-11-28
* Branch/PR: refactor/fm-95 (issue #95, epic #93)

## Context and Problem Statement

Ajv compiles validators with `new Function()`, which Cloudflare Workers blocks. The Hono PR (ADR 015) already ported validation to Zod with the schemas inside `apps/api`. Issue #95 finishes the job: where do the request schemas live, and how are they kept in step with the DB constraints and the web app?

## Decision Outcome

* The schemas (route params, add-player body, reorder body, team-count body) and the limits they use (`NAME_MAX_LENGTH` 50, `NOTES_MAX_LENGTH` 500, `TEAM_COUNT_MIN`/`MAX` 2 to 10, the 21-character alphanumeric id pattern, UUID player ids) live in `packages/shared/src/schemas`, exported as `@futmeet/shared/schemas`. The API and, later, the web app import them by alias.
* `apps/api/src/core/validation` keeps only the `validate(target, schema)` helper (`param`, `json`, `query`), which answers the unchanged `400 { code: 'VALIDATION_ERROR', message }`. Nothing in the API reads query strings today, so no query schema exists; the helper supports one when a route needs it.
* Limits mirror the migrations (`room_players.name` VARCHAR(50), `notes` VARCHAR(500), `games_team_count_check`), so the API answers 400 before the DB would raise a constraint error. Player ids use `z.guid()` (any UUID-shaped value, matching the previous `format: uuid` behaviour).
* `ajv` and `ajv-formats` are no longer dependencies of any workspace (the remaining `ajv` in the lockfile is a dev-only transitive of secretlint and the `table` package).

## Follow-up (not done here)

`apps/web/src/schemas/playerSchemas.ts` has localized messages, trimming and a `<`/`>` rule that the API does not enforce. Wiring the web forms to `@futmeet/shared/schemas` means deciding how to share or translate messages, so it is left as a separate small change. The package layout and the alias already allow it.
