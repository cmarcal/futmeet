---
name: pr-gate
description: Use when about to open a pull request, or when asked to verify that the sensors are green.
---

# PR Gate

A pull request opens only when every sensor reads green. Red means fix and rerun; it never means open anyway.

## Loop

1. From the worktree root run `npm run verify`. It runs every sensor and prints a GREEN/RED summary.
2. Any RED: run that sensor alone (`npm run <sensor>`), read the first error, fix the cause in the code.
3. Rerun `npm run verify` until every line reads GREEN.
4. Feature PR: the description has a `Feature flag:` line with the flag name and the command to turn it on (`feature-flags`). Fixes and chores write "not applicable".
5. Commit the fixes (`git-conventional-commits`), push, then `gh pr create`.

Done when `npm run verify` ends with `verify passed: all sensors green.` in this session, after the last edit.

## Sensors

| Sensor | Catches | Fix |
|---|---|---|
| `lint` | oxlint warnings (denied) | Fix the code |
| `typecheck` | `tsc --noEmit` errors | Fix the types |
| `format:check` | Changed files not matching Prettier | `npm run format` |
| `knip` | Unused files, dependencies, binaries | Delete or use it; real dynamic use goes in `knip.json` ignores |
| `skills:lint` | Skill over 100 lines, bad frontmatter, broken `references/` link, skill missing from the `CLAUDE.md` table | Move detail to `references/`, update the table |
| `test:presence` | Changed source file without a test; changed web component without `*.a11y.test.tsx` | Write the tests (`testing-vitest`) |
| `secrets` | Credentials in any file | Remove and rotate the secret |
| `audit:prod` | High or critical vulnerabilities in production dependencies | `npm update <pkg>`, then rerun tests |
| `test` | Failing tests or coverage under the floor in each `vitest.config` | Fix the code; add tests for uncovered code |
| `build` | Compile or bundle errors | Fix the code |
| `bundle` | Web bundle over `packages/sensors/bundle-budget.json` | Split or drop the weight; raise a limit only with a stated reason in the PR |
| `d1:check` | D1 migrations or seed that fail to apply to an empty local D1 | Fix the SQL in `apps/api/migrations/` (`VERIFY_DB=1`, needs Node 22+ for wrangler; always runs in CI) |

## Fix the cause

A fix changes code, tests or config so the sensor passes for the right reason. These make a sensor green without fixing anything, so none of them count:
- Skipping, deleting or weakening a test (`it.skip`, loosened assertions)
- Lowering a coverage threshold or raising a bundle limit to fit the change
- Lint disable comments or rule downgrades
- `@ts-ignore`, `@ts-expect-error`, `any` casts added to silence an error
- Adding a `knip.json` ignore or secret allowlist for something that is not a false positive
- Removing a sensor from `packages/sensors/src/verify.mjs` or CI

A test that fails because behavior changed on purpose: update the test and say so in the PR body.

## Environment check

`verify` warns when the running Node differs from `.nvmrc`. Failures that look unrelated to the diff (worker crashes, `EPIPE`, Vite engine warnings) point at the Node version first: switch with `nvm use`, then rerun before touching code.

## Enforcement

`.claude/settings.json` runs `npm run verify` before every `gh pr create` and blocks the command while any sensor is red. CI runs the same sensors as the backstop. Sensor code lives in `packages/sensors`.
