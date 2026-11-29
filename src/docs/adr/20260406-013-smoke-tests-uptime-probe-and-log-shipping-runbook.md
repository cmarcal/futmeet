# Smoke tests, a scheduled uptime probe and a log shipping runbook

* Status: accepted (the smoke test and uptime probe now run from `deploy.yml` and `uptime.yml`, see ADR-025)
* Date: 2026-11-28
* Branch/PR: feat/fm-73 (closes #73)

## Context and Problem Statement

Nothing verifies a deploy or alerts when the service is down, and logs exist only on the host. Without a monitoring or logging account, how do we verify deploys, get notified, and make logs shippable, without touching a live deployment or storing credentials?

## Decision Drivers

* A failed smoke test must fail the deploy run
* Someone must be notified when the service goes down
* No vendor sign-up, no new secret, nothing that runs against a live deployment from this change
* Testable offline; skips cleanly when not configured (like the deploy job, ADR 20260406-010)

## Considered Options

* Option 1 - Bash smoke script in the CD workflow, a scheduled GitHub Actions probe, and a vendor-neutral runbook for external monitoring and log shipping
* Option 2 - Integrate a specific monitor and log vendor (Sentry, Better Stack, Datadog)
* Option 3 - Playwright or API test suite as the smoke test

## Decision Outcome

Chosen option: **Option 1**.

* `scripts/smoke-test.sh <base-url>` checks `/health`, `/ready`, then session, create room and read room with `curl` over the public session cookie flow (ADR 20260406-011), so it holds no secret. It exits 0 with a notice when no URL is given. It leaves one empty room per run; the API has no room delete route and adding one for tests would widen the public surface.
* `cd.yml` gains a `smoke` job that needs `deploy`, runs only when the deploy really ran (new `configured` output of the existing secrets gate) and the `SMOKE_BASE_URL` repository variable is set. A red smoke job fails the run. It does not roll back automatically; the runbook says how to decide.
* `uptime.yml` probes `/ready` every 15 minutes and skips without the `UPTIME_URL` variable. A failed run opens or updates an "Uptime alert" issue with `GITHUB_TOKEN` (`issues: write` on that job only), which notifies watchers and assignees. It is the zero-cost baseline; the runbook lists vendor-neutral settings for an external monitor.
* The API echoes its existing per-request UUID (`requestId` in pino logs) as an `x-request-id` response header, so a client report maps to log lines.
* Log shipping and error tracking are documented, not wired: a Vector example for the Docker log stream, and Sentry deferred because it needs an account, a DSN and a privacy review.

### Positive Consequences

* Deploys are verified end to end with no extra secret
* Down alerts work with only a repository variable
* Switching vendors changes a runbook sink, not code

### Negative Consequences

* GitHub scheduled runs are delayed under load and pause after 60 days without repository activity; the alert goes to one user's email by default
* The smoke flow leaves one empty room per deploy
* Nothing was run against a live deployment, so the first real run is an owner check
