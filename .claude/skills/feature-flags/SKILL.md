---
name: feature-flags
description: Use when a change adds a user-visible feature, when gating a new feature behind a flag, turning a flag on, or removing a flag once the feature is stable.
---

# Feature Flags

A new user-visible feature ships behind a flag that is off by default. Merging never exposes it; someone turns it on afterwards. Fixes, refactors, chores, docs and tests need no flag.

## Rules

- Off by default everywhere. A flag is a row in the D1 `feature_flags` table; a missing row is off.
- No environment logic. Local, preview and production behave the same, each database holds its own rows.
- Flags are public (`GET /api/v1/flags`). Use neutral names (`waitlist`, not a codename) and never put a secret in a flag.
- Names match `^[a-z][a-z0-9-]{0,49}$` and are case sensitive.

## Add a flag

1. Add the name to `FLAG_NAMES` in `packages/shared/src/types/index.ts`.
2. Gate the UI: `const enabled = useFlag('waitlist');` (`apps/web/src/hooks/useFlag.ts`). It is false while loading, when the row is missing and when the request fails, so render nothing new in those cases. Use `useFlagState(name)` when you need `isLoading`.
3. If an API route must differ, read the same `feature_flags` table in the API (see `apps/api/src/modules/flags`). Do not add an environment switch.
4. Test both states (`testing-vitest`): flag on shows the feature, flag off (and loading, and a failed request) does not.
5. Name the flag in the PR description and say how to turn it on (see `pr-gate`).

## Turn it on

There is no write endpoint. Run the script once per database:

```bash
npm run flag:set -w @futmeet/api -- waitlist on                            # local (default)
npm run flag:set -w @futmeet/api -- waitlist on --remote --env preview
npm run flag:set -w @futmeet/api -- waitlist on --remote --env production
```

`off` turns it back off. `--remote` needs a Cloudflare login. Do not run remote commands unless the owner asked.

## Remove a flag

When the feature is live and stable, in its own PR:

1. Delete every `useFlag('name')` check and the off branch, keeping the on behavior.
2. Delete the API branches that read it.
3. Remove the name from `FLAG_NAMES` and the flag-off tests.
4. Optionally delete the row: `DELETE FROM feature_flags WHERE name = 'name'` with `wrangler d1 execute`. A leftover row is harmless.
