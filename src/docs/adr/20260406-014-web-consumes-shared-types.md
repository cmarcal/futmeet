# Web imports domain types from @futmeet/shared

* Status: accepted
* Date: 2026-11-28
* Branch/PR: chore/fm-76 (issue #76)

## Context and Problem Statement

`apps/web` redefined `Game`, `Room` and `ServerGameStatus`, which `@futmeet/shared` already exports. The copies had drifted: the shared types carry `createdAt: Date`, the web ones did not. How should the web app share the domain types with the API?

## Decision Drivers

* One source of truth for the wire model
* Runtime values must match the declared types (`createdAt` is a `Date`, not a string)
* No new build step for tests; the existing sensors (knip, typecheck, bundle budget) stay green

## Considered Options

* Keep the web copies and sync them by hand
* Depend on `@futmeet/shared` and import `@futmeet/shared/types`, with a Vitest alias to the shared source
* Generate web types from the OpenAPI schema

## Decision Outcome

Chosen option: **depend on `@futmeet/shared`**, because the API already consumes it the same way and the types are type-only, so nothing is added to the web bundle.

`apps/web/src/types/index.ts` re-exports the shared types (so existing imports keep working) and keeps the web-only `PlayerListActions`. The client JSON reviver turns `createdAt` into a `Date`, like `timestamp`. Vitest aliases `@futmeet/shared/types` to the shared source, as `apps/api` does, so tests need no prior shared build; `tsc` and `vite build` resolve the built package through Turbo's `^build` ordering.

### Positive Consequences

* Drift between API and web types becomes a compile error
* `createdAt` is a real `Date` at runtime

### Negative Consequences

* Web typecheck and build need `@futmeet/shared` built first (already guaranteed by Turbo)
* Web test fixtures must now provide `createdAt`

## Pros and Cons of the Options

### Keep copies

* Good, because there is no coupling
* Bad, because the copies already drifted

### Generate from OpenAPI

* Good, because it follows the real schema
* Bad, because it adds a generator and a build step for types that already exist
