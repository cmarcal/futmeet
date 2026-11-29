# CLAUDE.md

FutMeet is a TypeScript monorepo (npm workspaces + Turbo) for organizing casual football pickup games.

```
apps/api               Hono REST API (Node entry + Cloudflare Worker entry) + PostgreSQL
apps/web               React 19 + Vite SPA
packages/shared        Shared types and utils (@futmeet/shared)
packages/tsconfig      Reusable TypeScript configs
packages/oxlint-config Reusable oxlint configs + CLI wrappers
```

Scripts live in each `package.json`; The API database is local D1/SQLite: `npm run dev` in `apps/api` creates and migrates `.wrangler/node/futmeet.sqlite`, no Docker needed.

## Required workflow

- **Every change happens in a git worktree on its own branch.** Follow `worktree-workflow`; the pre-commit hook rejects commits from the primary checkout and from `main`.
- **Every file you create or modify ships with unit tests** in the same commit (`testing-vitest`).
- **A PR opens only when `npm run verify` is green** on lint, typecheck, test and build (`pr-gate`). A red sensor is fixed at its cause and rerun; a hook blocks `gh pr create` while any sensor is red (lint, typecheck, format, knip, skills, test presence, secrets, audit, tests with coverage floors, build, bundle budget; migrations in CI). CI treats warnings as errors.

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
| New API module, routes, DI wiring | `api-fastify-module` |
| Repository writes | `api-write-result-pattern`, `api-d1-batch-writes` |
| API errors, logging | `api-error-handling`, `api-logging` |
| Components and CSS Modules | `component-architecture-css-modules`, `design-tokens-strategy`, `mobile-first-strategy` |
| Accessibility, icons | `accessibility-wcag`, `icons-lucide-react` |
| Forms, error UI | `forms-react-hook-form-zod`, `error-handling-strategy` |
| State, server data, routing | `state-management-zustand`, `api-tanstack-query`, `routing-react-router` |
| Security review of a PR | `security-pr-review` |

## Conventions not found in config

**API** — layers run `Route → Controller → Service → Repository → Query`, wired by hand in `apps/api/src/composition.ts` and `apps/api/src/app.ts`. Services contain no try/catch and do no pre-check reads; D1 has no interactive transactions or row locks, so each repository write is one guarded statement or one `db.batch([...])` with the guards in the SQL (`api-d1-batch-writes`).

Path aliases (API): `@/*` → `src/*`, `@core/*` → `src/core/*`, `@modules/*` → `src/modules/*`.

**Database** — Cloudflare D1 (SQLite). Migrations are forward-only `apps/api/migrations/NNNN_description.sql` (Wrangler format), applied with `npm run d1:migrate`; the Node entry (local dev, Docker) runs the same SQL on a `node:sqlite` file. Runtime queries go through `Db` (`@core/framework/d1`), timestamps are ISO `TEXT`, booleans `0/1`, mapped in the query classes. Room and Game IDs are 21-character nanoids; Player and Team IDs are UUID text (`crypto.randomUUID()`).

**Web** — CSS Modules for all styling (no Tailwind, no inline styles). `const` arrow functions, not `function` declarations. Event handlers are prefixed `handle`. Guard clauses return early. Interactive elements carry `tabIndex`, `aria-label` and `onKeyDown`.

**Shared** — import `@futmeet/shared/types` and `@futmeet/shared/utils` by alias, never by relative path across packages.

**Linting** — oxlint (not ESLint); `oxlint-node` and `oxlint-web` wrap the shared configs.

## Docs

- Architectural decisions: `src/docs/adr/` (written per `adr-on-branch`)
- Database model: `docs/database-model.html`, `docs/adr/0001-database-schema.md`
- Security assessment: `docs/SECURITY_ASSESSMENT.md`
