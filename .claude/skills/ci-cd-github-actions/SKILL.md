---
name: ci-cd-github-actions
description: Use when setting up, modifying, or debugging the GitHub Actions CI workflow, adding new jobs, or understanding what must pass before a PR can merge.
---

# CI/CD with GitHub Actions

The CI workflow (`.github/workflows/ci.yml`) runs on every pull request, whatever its base branch (so stacked PRs are checked), and on all pushes to `main`.

## Jobs

| Job | Description | Blocking |
|-----|-------------|----------|
| `lint` | oxlint with `--deny-warnings` | Yes |
| `test` | Vitest tests | Yes |
| `build` | Build (depends on lint & test) | Yes |

The `d1-migrations` job applies the D1 migrations and the seed to an empty local database (`npm run d1:check`). The `worker-smoke` job boots `wrangler dev` and runs `scripts/smoke-test.sh` against it.

## Deploy workflow

`.github/workflows/deploy.yml` deploys the single Worker (web assets plus API) to Cloudflare: check, build the web, apply D1 migrations, deploy, smoke test. It is manual only (`gh workflow run deploy.yml -f environment=<preview|production>`), starts only for the repository owner, and production waits for approval on the `production` environment. Nothing deploys on push or pull request (ADR 20261201-029). See `docs/runbooks/cloudflare-first-deploy.md`, `docs/runbooks/cloudflare-cutover-and-rollback.md` and ADR 20261129-025. There is no Docker, GHCR or SSH workflow any more; do not add one.

## Local Verification (Always Run Before Pushing)

```bash
npm run lint && npm run test && npm run build
```

## Adding New CI Jobs

```yaml
typecheck:
  name: Type Check
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
    - uses: actions/setup-node@v4
      with:
        node-version: '26.13'
        cache: 'npm'
    - run: npm ci
    - run: npx tsc --noEmit
```

Rules for new jobs:
- Independent jobs run in parallel (no `needs`)
- Dependent jobs use `needs: [lint, test]`
- Always use `npm ci` — never `npm install`
- Always cache with `cache: 'npm'`

## Concurrency Control

```yaml
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true
```

## Troubleshooting

- **Lint failures**: Run `npm run lint` locally. Fix all errors and warnings — `--deny-warnings` means zero tolerance.
- **Test failures**: Run `npm run test` locally to reproduce.
- **Build failures**: Run `npm run build` then `npx tsc --noEmit` to isolate TypeScript errors.

## Branch Protection Setup

Settings > Branches > Add rule for `main`:
1. Require status checks: `lint`, `test`, `build`
2. Require branches to be up to date before merging

## Best Practices

- Never use `[skip ci]` on commits to main
- Fix CI failures immediately — do not merge with failing checks
- This project uses **oxlint** (not ESLint) — `--deny-warnings` is the flag, not `--max-warnings 0`
