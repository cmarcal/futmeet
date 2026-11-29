# Ship only production dependencies in the API runtime image

* Status: superseded by ADR-026 (20261129-026-cloudflare-workers-and-d1-as-hosting-target): the API is bundled by Wrangler, not installed into a Docker image
* Date: 2026-11-28
* Branch/PR: chore/fm-68 (closes #68)

## Context and Problem Statement

The `runtime` stage of `apps/api/Dockerfile` copied the whole `node_modules` from the `deps` stage, so the production image carried vitest, tsx, typescript and oxlint. How do we ship only what the API needs at runtime without breaking the `@futmeet/shared` workspace link?

## Decision Drivers

* A smaller production image with no test or build tooling in it
* `build` and `migrate` still need dev dependencies (typescript, tsx)
* Keep the `@futmeet/shared` workspace symlink resolving at runtime
* Layer caching keyed on the lockfile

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

Measured without Docker by running `npm ci --ignore-scripts` over the same manifests: full install 212 MB of `node_modules`, `--omit=dev` about 35 MB. The `docker build`, the container start, the `/health` check and an end-to-end image size comparison were not run because no Docker daemon was available. CI does not build the image, so these remain unverified until someone builds it with `npm run docker:deploy` in `apps/api` and compares `docker image ls` before and after. `dockerDeployProfile.test.ts` only pins the Dockerfile layout.

### Negative Consequences

* One extra build stage and a second dependency install (cached on the lockfile)

## Pros and Cons of the Options

### Option 2 - prune in build

* Bad, because it couples the build stage to the runtime contents and invalidates the build cache

### Option 3 - bundle

* Bad, because it is a larger architectural change than the issue calls for
