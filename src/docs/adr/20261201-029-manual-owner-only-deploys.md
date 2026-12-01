# Manual deploys that only the repository owner can start

* Status: accepted
* Date: 2026-12-01
* Branch/PR: ci/manual-owner-deploy

## Context and Problem Statement

ADR 025 made `deploy.yml` run on pushes to main and on pull requests once `CLOUDFLARE_DEPLOY_ENABLED` is set. FutMeet has one maintainer. The first real deploys (preview, then production) showed that a brand-new custom domain can fail the first smoke test while DNS and the certificate settle, and that every merge would start a production deploy the owner has to watch. Should a deploy start from a merge, or only when the owner asks for it, and who may ask?

## Decision Drivers

* A single maintainer wants to decide when a release goes out, not have each merge queue one.
* The preview token cannot be fully isolated from production inside one Cloudflare account (ADR 025), so fewer ways to run `wrangler` with it means less exposure.
* The pull request trigger runs a workflow file that the pull request author can edit.
* The preview and production flows should stay identical, so a preview run rehearses the production one.
* Keep the existing production approval, so a mistaken click is not enough.

## Considered Options

* Keep push and pull request triggers behind `CLOUDFLARE_DEPLOY_ENABLED`.
* Manual `workflow_dispatch` only, with an `environment` input, restricted to the repository owner in the workflow.
* Manual dispatch with no owner check, relying on GitHub's write permission alone.

## Decision Outcome

Chosen option: **manual `workflow_dispatch` only, with an owner check in the workflow**, because it removes every automatic path that runs `wrangler` with the Cloudflare tokens and puts the release moment in the owner's hands.

* `deploy.yml` has only the `workflow_dispatch` trigger. The `environment` input (`preview` or `production`) picks the target, and the default is `preview`.
* Both jobs run only when `github.triggering_actor == github.repository_owner`. A re-run by someone else is skipped too, because `triggering_actor` is the person who clicked re-run.
* The `production` GitHub environment keeps its required reviewer, so a production deploy needs the trigger and an approval.
* `CLOUDFLARE_DEPLOY_ENABLED` is no longer read and can be deleted.
* Pull requests no longer deploy to preview. The preview environment is rehearsed on demand.

### Positive Consequences

* No merge starts a deploy, and no pull request can reach the Cloudflare tokens through this workflow.
* The owner chooses when production changes, and can run preview first with the same workflow.

### Negative Consequences

* Nothing deploys by itself. A merged fix stays unreleased until someone runs the workflow.
* The owner check is an application-level guard. It does not stop a collaborator with write access from editing the workflow in a branch and running that copy, so repository access stays the real boundary. The workflow file and the Cloudflare tokens are only as safe as the list of people with write access.
* An organization-owned repository would need the check changed, because `repository_owner` would then be the organization.

## Pros and Cons of the Options

### Keep push and pull request triggers

* Good: every merge reaches production without a manual step.
* Bad: a pull request author can change the workflow that runs with the preview token.
* Bad: each merge starts a production deploy to approve.

### Manual dispatch with an owner check

* Good: one trigger, one person, one approval for production.
* Bad: releases need a manual step, and the guard is bypassable by anyone who can push a branch.

### Manual dispatch, no owner check

* Good: simplest workflow.
* Bad: any collaborator with write access can start a deploy, and the intent is not written down in the workflow.
