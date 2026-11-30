# Using AI on FutMeet

AI agents write most changes here, and three stages keep that work predictable: **Spec** decides what to build, **Build** produces it in isolation, and **Sensors** prove it is safe to merge. Each stage has written rules the agent loads on demand, so the process lives in the repository and not in anyone's head.

Back to the [README](../README.md). For how the code is organized see [how it works](how-it-works.md).

## How to start a task

1. Open Claude Code in the repository root. It reads `CLAUDE.md` on its own: the required workflow, the skill index and the conventions.
2. Describe the outcome, not the steps. Name the issue number if there is one (for example "do issue #141").
3. Let the agent clarify and plan first for anything new (Spec stage below). It creates a worktree and branch itself; you do not need to.
4. It works, runs `npm run verify` until green, commits, pushes and opens the pull request. A human reviews and merges.

## What agents may and may not do

May:

- Work in a git worktree on its own branch, commit there and push that branch
- Run `npm run verify`, any single sensor, tests and the dev servers
- Open a pull request once `npm run verify` is green
- Fix a red sensor at its cause and rerun

May not:

- Edit or commit in the primary checkout, or commit to `main` (the pre-commit hook rejects it); never push to `main`
- Open a pull request while a sensor is red: the Claude Code hook in `.claude/settings.json` blocks `gh pr create`
- Bypass hooks or change their configuration: no `--no-verify`, no editing hooks or settings to get around a block, no creating the PR by another route when the gate refuses. If a hook blocks, report why and stop or fix the cause
- Force push, delete branches it does not own, or merge a pull request without the owner
- Make a sensor green without fixing anything: skipping or deleting tests, lowering a coverage floor, raising the bundle budget to fit, lint disable comments, `@ts-ignore`, or adding ignores for real findings (`pr-gate` skill)
- Commit secrets: `.env`, `.dev.vars`, tokens (the `secrets` sensor scans for them)

## The workflow

### 1. Spec

![Spec stage: idea, brainstorm, spec, plan](ai-workflow/spec.svg)

Before any code, the idea is explored and written down:

- The agent clarifies intent and compares approaches before touching code
- The result is a spec in `docs/superpowers/specs/` and a step-by-step plan in `docs/superpowers/plans/`
- A decision that is hard to reverse also gets an ADR in `src/docs/adr/` (`adr-on-branch` skill)

### 2. Build

![Build stage: worktree, skills, tests with code, conventional commits](ai-workflow/build.svg)

Work happens in an isolated git worktree on its own branch, never on `main` (`worktree-workflow` skill):

- `git worktree add .worktrees/<type>-<name> -b <type>/<name>`; the pre-commit hook rejects commits from the primary checkout and from `main`
- Project conventions live in `.claude/skills/`: short `SKILL.md` files (100 lines or fewer) that point to `references/` for detail. `CLAUDE.md` holds the index, so the agent loads only the skill that matches the task
- Every changed file ships with its tests in the same commit (`testing-vitest` skill)
- Commits, branches and PR titles follow Conventional Commits (`git-conventional-commits` skill): `type(scope): subject`, lowercase, imperative, at most 50 characters, for example `docs: explain project and AI workflow` or `fix(store): correct team sorting`; branches are `type/short-name`

### 3. Sensors

![Sensors: npm run verify runs 11 checks plus d1:check in CI; red means fix and rerun, green opens the PR](ai-workflow/sensors.svg)

A sensor is an automated check that reads green or red. `npm run verify` runs all of them, and a pull request opens only when every one is green (`pr-gate` skill). A red sensor is fixed at its cause and rerun; skipping tests, lowering a threshold or silencing a rule does not count.

| Sensor | Catches |
|---|---|
| `lint`, `typecheck` | oxlint warnings, type errors |
| `format:check` | Changed files that do not match Prettier |
| `knip` | Unused files, dependencies and binaries |
| `skills:lint` | Skills over 100 lines, bad frontmatter, broken `references/` links, skills missing from the `CLAUDE.md` index |
| `test:presence` | A changed source file without a test, a changed web component without an a11y test |
| `secrets` | Credentials committed to the repo |
| `audit:prod` | High or critical vulnerabilities in production dependencies |
| `test` | Failing tests, coverage under the floor in each `vitest.config` |
| `build`, `bundle` | Compile errors, web bundle over the gzip budget in `packages/sensors/bundle-budget.json` |
| `d1:check` | D1 migrations and seed that fail to apply to an empty local D1 (`VERIFY_DB=1` locally, always in CI) |

`npm run verify` also warns when the running Node differs from `.nvmrc`; failures that look unrelated to the change (worker crashes, `EPIPE`) point at the Node version first, so run `nvm use` and rerun.

## Enforcement

Three layers, so the rules do not depend on anyone remembering them:

- **Claude Code hooks** in `.claude/settings.json`: before `git commit`, `npm run lint && npm run test && npm run build`; before `gh pr create`, `packages/sensors/src/pr-gate-hook.mjs` runs `npm run verify` and blocks the command (exit 2) while any sensor is red.
- **Git hooks** in `.githooks/` (installed by `npm install` through `core.hooksPath`): `pre-commit` blocks commits to `main` and from the primary checkout, `pre-push` blocks pushing to `main`.
- **CI** runs the same sensors on every pull request ([CI/CD in the README](../README.md#cicd)).

A maintainer may also run a local guardrail hook that blocks force pushes, pushes to protected branches and unchecked `gh pr merge`. It is personal setup, not part of the repository workflow.

## Skills

The agent loads a skill before working in its area; `CLAUDE.md` has the table that maps work to skills, and `skills:lint` keeps the table and the folders in sync. Skills live in `.claude/skills/`:

| Area | Skills |
|---|---|
| Process | `worktree-workflow`, `pr-gate`, `git-conventional-commits`, `adr-on-branch`, `testing-vitest`, `ci-cd-github-actions`, `security-pr-review` |
| API | `api-hono-module`, `api-write-result-pattern`, `api-d1-writes`, `api-error-handling`, `api-logging` |
| Web | `component-architecture-css-modules`, `design-tokens-strategy`, `mobile-first-strategy`, `accessibility-wcag`, `icons-lucide-react`, `forms-react-hook-form-zod`, `error-handling-strategy`, `state-management-zustand`, `api-tanstack-query`, `routing-react-router` |

To add one, create `.claude/skills/<name>/SKILL.md` with `name` equal to the folder and a `description` that starts with "Use when", keep it to 100 lines, put detail in `references/`, and add it to the `CLAUDE.md` table.

## Review

Open pull requests can be reviewed by the `heimdall-review` skill (`/heimdall-review <PR link or number>`), a personal user-level skill that is not part of this repository: several specialist agents (security, requirements, tests, architecture, regression, performance, standards) each verify their findings against the code. It starts as a dry run and publishes nothing until you confirm. The `security-pr-review` skill is the repository's own security checklist and posts findings as a PR review with `gh`. A human still decides the merge.

## Diagrams and MCP setup

The diagrams are drawn with the [Excalidraw MCP](https://mcp.excalidraw.com). `docs/ai-workflow/*.elements.json` holds each diagram's element list: paste one into the MCP's `create_view` tool to redraw or edit it, then update the matching `.svg`, which this page embeds. `.mcp.json` is gitignored because it can reference tokens, so each clone adds the entry itself:

```json
{
  "excalidraw": { "type": "http", "url": "https://mcp.excalidraw.com" }
}
```

Then run `/mcp` in Claude Code and sign in once. `.claude/settings.json` already lists `excalidraw` under `enabledMcpjsonServers`.

## Tips for prompts

- State the goal and the finish line: "add X; done when `npm run verify` is green and the PR is open".
- Point at the source: an issue number, a file path, or an ADR. Say which skill matters if it is not obvious ("follow `api-d1-writes`").
- Give one change per task and per branch; split unrelated work into separate tasks.
- Say what must not change (public API, database schema, styling tokens).
- Ask for tests with the code; the sensors require them anyway.
- Ask for evidence, not claims: the verify summary, the failing test before the fix, the exact command output.
- When something is blocked, ask the agent to report the blocker and the exact command to run instead of working around it.
- For an architectural choice, ask for options with trade-offs first and an ADR once you pick.
