# Ship only production dependencies in the API runtime image

* Status: accepted
* Date: 2026-11-28
* Branch/PR: chore/fm-68 (closes #68)

## Context and Problem Statement

The `runtime` stage of `apps/api/Dockerfile` copied the whole `node_modules` from the `deps` stage, so the production image carried vitest, tsx, typescript and oxlint. How do we ship only what the API needs at runtime without breaking the `@futmeet/shared` workspace link?

## Considered Options

* Option 1 - New `prod-deps` stage running `npm ci --omit=dev`, copied into `runtime`
* Option 2 - Run `npm prune --omit=dev` in the `build` stage and copy from there
* Option 3 - Bundle the API into one file

## Decision Outcome

Chosen option: **Option 1**. It is what the issue asks for, keeps `deps` (used by `build` and `migrate`, which need tsx and typescript) unchanged, and caches on the lockfile like `deps` does.

* `prod-deps` copies the same workspace manifests as `deps`, then runs `npm ci --omit=dev`.
* `node_modules/@futmeet/shared` stays a symlink to `/app/packages/shared`; `runtime` already copies that package's `package.json` and `dist`, so it resolves.
* A test in `dockerDeployProfile.test.ts` pins the stage layout.

### Size comparison

Measured without Docker by running `npm ci --ignore-scripts` over the same manifests: full install 212 MB of `node_modules`, `--omit=dev` about 35 MB. The `docker build` and `/health` check were not run locally because no Docker daemon was available; CI and the deploy smoke test cover the build.

### Negative Consequences

* One extra build stage and a second dependency install (cached on the lockfile)

## Pros and Cons of the Options

### Option 2 - prune in build

* Bad, because it couples the build stage to the runtime contents and invalidates the build cache

### Option 3 - bundle

* Bad, because it is a larger architectural change than the issue calls for
