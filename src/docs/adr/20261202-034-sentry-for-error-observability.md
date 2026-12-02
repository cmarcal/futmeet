# Sentry free plan for error observability

* Status: accepted
* Date: 2026-12-02
* Branch/PR: feat/sentry-observability

## Context and Problem Statement

FutMeet runs as one Cloudflare Worker (web assets plus API) with D1 (ADR 20261129-026). Nothing reports an unhandled exception in the API or the SPA to the owner: a failure is only known when a player complains. Which observability tool gives the solo owner "what broke, and where in the code?" at no cost and with the least upkeep?

## Decision Drivers

* No cost at the current scale; hitting a quota should not produce a bill (see the caveat under Decision Outcome)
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

* API: use the `@sentry/hono` middleware (`sentry(app, options)` from `@sentry/hono/cloudflare`, DSN read from the Worker binding), with `@sentry/cloudflare` as its peer dependency and `nodejs_compat` plus a `compatibility_date` of 2024-09-23 or later in the Wrangler config. The older `honoIntegration` is deprecated and plain `withSentry` is the fallback. The Node entry for local dev does not send events.
* Web: initialise `@sentry/react`, lazy-loaded so it does not count against the entry bundle; source maps uploaded from the Vite build.
* Low sampling: `tracesSampleRate` around 0.1, replay off, `sampleRate` and `ignoreErrors` set so one noisy loop cannot use the monthly quota.
* Privacy: with SDK v11, `sendDefaultPii` is replaced by `dataCollection`, whose defaults collect cookies, headers, user info and query params. Turn every collection off explicitly (`userInfo`, `cookies`, `httpHeaders`, `httpBodies: []`, `urlQueryParams`), and add a `beforeSend` scrubber for player names, invite codes and cookies.
* Cloudflare Workers Logs and Analytics stay on for traffic and error-rate trends. Nothing else is added until a concrete question goes unanswered.

Figures checked on 2026-12-02 against Sentry documentation and release notes:

* Developer plan: 5,000 errors per month, 1 user, 30 days of error retention (sentry.io/pricing, docs.sentry.io data retention page). The search tool flagged the pricing page as old, so re-check it when the account is created.
* Browser SDK size: `@sentry/browser` about 23 KB and `@sentry/react` about 25 KB in the 9.x and 10.0.0 release-note tables, and about 37 KB with tracing. The tables do not clearly say gzipped, so the real cost is measured against the bundle budget in the implementation PR.
* Not confirmed: what happens on the Developer plan when the 5,000-error quota is used. The docs read say usage above quota is billed at pay-as-you-go rates, which applies to paid plans. Expect dropped events with no payment method on file, but confirm in the account's spend settings (keep on-demand spend at zero) before relying on it.

### Positive Consequences

* Errors in the API and the SPA reach the owner with stack trace, release and request context.
* No server, no dashboards to build, no stored credentials beyond a DSN and a source map upload token.
* No payment method is needed on the free plan, so quota exhaustion should stop events rather than bill (to be confirmed at account creation).

### Negative Consequences

* A new third-party processor sees error payloads; the scrubber is the control and needs tests.
* Weak on trends and business metrics (request rate, latency percentiles, games created per day).
* Extra bundle weight in the web app and a new secret (`SENTRY_AUTH_TOKEN`) in CI.
* Vendor lock-in is low (the SDK is isolated behind one init module per app) but not zero.

## Pros and Cons of the Options

### Sentry, free plan

* Good, because Sentry documents Hono on Cloudflare directly (`@sentry/hono` middleware).
* Good, because grouping, source maps, release tracking and alerts need no building.
* Good, because the free plan costs nothing.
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
