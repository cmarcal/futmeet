# CLAUDE.md

FutMeet is a TypeScript monorepo (npm workspaces + Turbo) for organizing casual football pickup games.

```
apps/api               Hono REST API (Cloudflare Worker entry + Node entry for local dev) + D1
apps/web               React 19 + Vite SPA
packages/shared        Shared types and utils (@futmeet/shared)
packages/tsconfig      Reusable TypeScript configs
packages/oxlint-config Reusable oxlint configs + CLI wrappers
```

Scripts live in each `package.json`. The database is Cloudflare D1: `npm run d1:migrate` in `apps/api` creates the local one under `.wrangler/state` (no Docker). Production is one Cloudflare Worker (web assets plus API), see ADR 20261129-026.

## Required workflow

- **Every change happens in a git worktree on its own branch.** Follow `worktree-workflow`; the pre-commit hook rejects commits from the primary checkout and from `main`.
- **Every file you create or modify ships with unit tests** in the same commit (`testing-vitest`).
- **A new user-visible feature adds a feature flag that is off by default** (`feature-flags`). Fixes, refactors, chores and docs need none.
- **A PR opens only when `npm run verify` is green** on lint, typecheck, test and build (`pr-gate`). A red sensor is fixed at its cause and rerun; a hook blocks `gh pr create` while any sensor is red (lint, typecheck, format, knip, skills, test presence, secrets, audit, tests with coverage floors, build, bundle budget; D1 migrations in CI). CI treats warnings as errors.

## Skills

Load the matching skill from `.claude/skills/` before working in its area.

| Working on | Skill |
|---|---|
| Any change, branch, or cleanup | `worktree-workflow` |
| Before opening a PR | `pr-gate` |
| Branch names, commits, PR titles | `git-conventional-commits` |
| Architectural decision | `adr-on-branch` |
| Tests (api or web) | `testing-vitest` |
| CI workflow | `ci-cd-github-actions` |
| New API module, routes, DI wiring | `api-hono-module` |
| Repository writes | `api-write-result-pattern`, `api-d1-writes` |
| API errors, logging | `api-error-handling`, `api-logging` |
| Components and CSS Modules | `component-architecture-css-modules`, `design-tokens-strategy`, `mobile-first-strategy` |
| Accessibility, icons | `accessibility-wcag`, `icons-lucide-react` |
| Forms, error UI | `forms-react-hook-form-zod`, `error-handling-strategy` |
| State, server data, routing | `state-management-zustand`, `api-tanstack-query`, `routing-react-router` |
| Feature flags, gating a new feature | `feature-flags` |
| Security review of a PR | `security-pr-review` |

## Conventions not found in config

**API** — layers run `Route → Controller → Service → Repository → Query`, wired by hand in `apps/api/src/composition.ts` and `apps/api/src/app.ts`. Services contain no try/catch and do no pre-check reads; repositories write with one guarded statement or one `db.batch` (D1 has no transactions or row locks, see ADR 20261129-021).

Path aliases (API): `@/*` → `src/*`, `@core/*` → `src/core/*`, `@modules/*` → `src/modules/*`.

**Database** — Runtime queries use D1 (`prepare().bind()`, `db.batch()`). Migrations are forward-only SQL files `apps/api/migrations/NNNN_description.sql`, applied by Wrangler (`npm run d1:migrate`, `npm run d1:check`); there is no Knex, `pg` or Docker. Room and Game IDs are 21-character nanoids; Player and Team IDs are UUIDs (`crypto.randomUUID()`); both are TEXT in SQLite. Timestamps are ISO 8601 UTC text.

**Web** — CSS Modules for all styling (no Tailwind, no inline styles). `const` arrow functions, not `function` declarations. Event handlers are prefixed `handle`. Guard clauses return early. Interactive elements carry `tabIndex`, `aria-label` and `onKeyDown`.

**Shared** — import `@futmeet/shared/types` and `@futmeet/shared/utils` by alias, never by relative path across packages.

**Linting** — oxlint (not ESLint); `oxlint-node` and `oxlint-web` wrap the shared configs.

## Docs

- Architectural decisions: `src/docs/adr/` (written per `adr-on-branch`)
- Database model: `docs/database-model.html`, `docs/adr/0001-database-schema.md`
- Security assessment: `docs/SECURITY_ASSESSMENT.md`
