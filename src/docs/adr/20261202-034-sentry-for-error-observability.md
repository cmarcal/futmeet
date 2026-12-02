# Sentry free plan for error observability

* Status: proposed
* Date: 2026-12-02
* Branch/PR: feat/sentry-observability

## Context and Problem Statement

FutMeet runs as one Cloudflare Worker (web assets plus API) with D1 (ADR 20261129-026). Nothing reports an unhandled exception in the API or the SPA to the owner: a failure is only known when a player complains. Which observability tool gives the solo owner "what broke, and where in the code?" at no cost and with the least upkeep?

## Decision Drivers

* No cost at the current scale; hitting a quota must drop events, not produce a bill
* Works on `workerd`: no long-running process and no scrape endpoint
* Answers the first question a solo dev has (which exception, which line, which release) without building dashboards
* No server to run, consistent with ADR 20261129-026
* Stays inside the web bundle budget enforced by `npm run verify`
* Player names, invite links and session cookies must not leave the app

## Considered Options

* Sentry, Developer (free) plan, with `@sentry/cloudflare` in the API and `@sentry/react` in the web app.
* Grafana Cloud free tier fed over OpenTelemetry (OTLP), without Prometheus.
* Self-hosted Prometheus and Grafana.
* Cloudflare Workers Logs and Analytics only.

## Decision Outcome

Chosen option: **Sentry on the free plan**, because it is the only option that turns an exception into an actionable, grouped, source-mapped alert with a few hours of setup and no ongoing work.

Scope of the decision:

* API: wrap the Worker handler with `Sentry.withSentry`; the Node entry for local dev does not send events.
* Web: initialise `@sentry/react`, lazy-loaded so it does not count against the entry bundle; source maps uploaded from the Vite build.
* Low sampling: `tracesSampleRate` around 0.1, replay off, `sampleRate` and `ignoreErrors` set so one noisy loop cannot use the monthly quota.
* Privacy: `sendDefaultPii: false` and a `beforeSend` scrubber for player names, invite codes and cookies.
* Cloudflare Workers Logs and Analytics stay on for traffic and error-rate trends. Nothing else is added until a concrete question goes unanswered.

Free plan figures (about 5,000 errors per month, one user, small tracing and replay quotas, about 30 days of retention) and the SDK bundle size (about 20 to 30 KB gzipped) are from memory, not checked against the current Sentry documentation. They must be verified before this ADR moves to `accepted`.

### Positive Consequences

* Errors in the API and the SPA reach the owner with stack trace, release and request context.
* No server, no dashboards to build, no stored credentials beyond a DSN and a source map upload token.
* Quota exhaustion drops events instead of billing.

### Negative Consequences

* A new third-party processor sees error payloads; the scrubber is the control and needs tests.
* Weak on trends and business metrics (request rate, latency percentiles, games created per day).
* Extra bundle weight in the web app and a new secret (`SENTRY_AUTH_TOKEN`) in CI.
* Vendor lock-in is low (the SDK is isolated behind one init module per app) but not zero.

## Pros and Cons of the Options

### Sentry, free plan

* Good, because `@sentry/cloudflare` targets Workers directly and works with Hono.
* Good, because grouping, source maps, release tracking and alerts need no building.
* Good, because the free plan costs nothing and drops events at quota.
* Bad, because the quota is small (a bug in a loop can consume it) and tracing is limited.
* Bad, because it adds bundle weight to the SPA.

### Grafana Cloud free tier over OTLP

* Good, because it is strong for metrics, traces and logs, and generous at the free tier.
* Good, because it has little web bundle impact.
* Bad, because it needs OpenTelemetry wiring on `workerd` plus dashboards and alert rules written by hand.
* Bad, because it does not give grouped exceptions with source-mapped stack traces without building that from logs.

### Self-hosted Prometheus and Grafana

* Good, because it gives full control and unlimited retention.
* Bad, because Prometheus pulls from a long-running process; a Worker has no scrape target, so a Pushgateway or an exporter service would be needed.
* Bad, because it means running and securing a server, which contradicts ADR 20261129-026.

### Cloudflare Workers Logs and Analytics only

* Good, because it is free, already available and needs no code.
* Bad, because it has no grouping or alerting on exceptions and does not see browser errors.
