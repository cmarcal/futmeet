# Tag-triggered CD with a gated SSH deploy

* Status: superseded by ADR-025 (20261129-025-cloudflare-deploy-pipeline): `cd.yml`, GHCR images and the SSH deploy were removed in fm-104
* Date: 2026-11-28
* Branch/PR: ci/fm-71 (closes #71; the ticket's "on merge to main" trigger is intentionally changed, see below)

## Context and Problem Statement

`ci.yml` verifies code but nothing builds a Docker image or deploys. How do images reach a registry, how do migrations and the two deploys run in order, and what stops a merge from shipping to production by accident while the hosting target and secrets are still undecided?

## Decision Drivers

* A merge to `main` must not change production without a human decision
* Production secrets live only in the GitHub Secrets `production` environment (issue #72), never in the repo or an image
* The deploy order is fixed: migrate, then API (ADR 20260406-008)
* The hosting target is a placeholder; the workflow must work with any Docker host reachable by SSH and skip cleanly when nothing is configured
* Testable without a live account or Docker daemon

## Considered Options

* Option 1 - `cd.yml` on `v*` tags and `workflow_dispatch`: build and push to GHCR, then a deploy job on the protected `production` environment that SSHes to a Docker host
* Option 2 - Same pipeline triggered on every push to `main`, relying only on environment approval
* Option 3 - Vendor deploy actions (Fly.io, Render, Railway CLI)

## Decision Outcome

Chosen option: **Option 1**.

* Trigger: `push` of `v*` tags and `workflow_dispatch`. Nothing runs on merge to `main`, so approving a PR never starts a release. This deliberately departs from the ticket text.
* Images: `ghcr.io/<owner>/<repo>-api` (target `runtime`), and `-migrate` (target `migrate`), tagged with the full commit SHA, built with `GITHUB_TOKEN` (`packages: write` on that job only). The pull request `docker` job in `ci.yml` builds the same two targets with `push: false`.
* Deploy job: `environment: production`, so required reviewers on that environment gate it. A first step checks that `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DATABASE_URL`, `API_KEY` and `ALLOWED_ORIGINS` are set; if any is missing every later step is skipped and the job ends green with a notice. Secrets are read from the environment only after approval.
* Remote step: `scripts/deploy-remote.sh` is piped over SSH with the secrets exported as `printf %q` lines, so values are never written to disk on the runner or the host, and never appear in the image. It pulls the two images, runs the migrate image once (a non-zero exit aborts before anything running is touched), replaces the API container, waits for its Docker HEALTHCHECK (ADR 20260406-009) to report healthy. Host key checking is strict against `DEPLOY_KNOWN_HOSTS`.
* Concurrency: one `cd-production` group, never cancelled mid-deploy.
* The repository settings (required reviewers and a tag or branch policy on `production`, the secrets, GHCR package visibility) are owner actions; the runbook lists them.

### Positive Consequences

* A merge cannot deploy; releasing is an explicit tag plus an approval
* Works with any SSH-reachable Docker host, so the hosting choice can change by editing one script
* Without secrets the pipeline still builds and pushes images and the deploy job passes without acting

### Negative Consequences

* Not run against live infrastructure: no account, host or Docker daemon was available; tests pin the workflow and script contract
* A skipped deploy shows as a green job, so a missing secret is easy to overlook; the notice names the missing ones
* Single host, containers replaced in place, so a few seconds of downtime on release and no automatic rollback beyond redeploying a previous SHA

## Pros and Cons of the Options

### Option 2 - Deploy on merge to main

* Good, because it matches the ticket wording
* Bad, because one approval click is the only barrier, and the target and secrets are not final

### Option 3 - Vendor actions

* Good, because less script to own
* Bad, because it picks a hosting vendor before that decision is made and cannot be tested offline
