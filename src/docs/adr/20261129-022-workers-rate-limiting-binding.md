# Workers Rate Limiting binding replaces the in-memory limiter

* Status: accepted
* Date: 2026-11-29
* Branch/PR: refactor/fm-98 (issue #98, epic #93)

## Context and Problem Statement

The Hono port kept a fixed-window limiter with counters in process memory. On Workers, requests spread over many isolates and Cloudflare locations, each with its own memory, so that counter does not enforce a real limit. The four budgets (global, create, session, ready) need a store that works across isolates.

## Considered Options

* Workers Rate Limiting binding, one binding per budget.
* Cloudflare WAF rate limiting rules at the zone.
* Durable Objects for exact counters.
* D1 or KV counters.

D1 and KV counters would spend the 100,000 daily D1 row writes (or KV writes) on traffic we want to drop, and they are not atomic. Durable Objects give exact counts but add a class, a binding and a request hop for an app that only needs abuse protection. WAF rules need a zone and run before the Worker (cheaper for blocked traffic), but they live outside the repository and cannot key on the session id.

## Decision Outcome

Use the Workers Rate Limiting binding. WAF rules stay an optional follow-up for the IP-keyed routes once the deploy issue (#103) has a zone.

What the Cloudflare docs say (checked 2026-11-29, developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/):

* Configured under `[[ratelimits]]` with `name`, `namespace_id` (a string holding a positive integer, unique in the account) and `[ratelimits.simple]` `limit` and `period`. Needs Wrangler 4.36 or later.
* `period` is `10` or `60` seconds only. Every budget here uses 60.
* `limit({ key })` resolves to `{ success: boolean }`. It reports no remaining count and no reset time.
* Limits are enforced per Cloudflare location. Each check reads a locally cached count and shared counts sync in the background, so the limit is approximate and can be exceeded.
* The docs advise against IP addresses as keys because many users can share one. We key creation and `POST /session` by IP anyway: they are unauthenticated or cheap to re-mint, so a session key would not bound them (the reason the old limiter did the same).
* GA, "recommended for all production workloads". The docs I read do not state which plans include it and do not list a price, so free-plan availability is not confirmed from documentation. Nothing there says it is paid only. Confirm with the first deploy (#103).

Design:

* `rateLimit({ binding, key, skip })` in `core/security/rate-limit.ts` calls `binding.limit({ key })` and throws `AppError('RATE_LIMITED', 'Rate limit exceeded, retry in 60 seconds', 429)` on `success: false`. The 429 body and the `retry-after` header (the 60 s window) match the old limiter. The `x-ratelimit-limit`, `-remaining` and `-reset` headers are gone because the binding does not provide those numbers.
* `RateLimitBinding` is a local type with only `limit`, so no new dependency is needed. It is declared next to `Env` in `core/config`, so `core/config` does not import from `core/security`.
* Four bindings, 60 s windows: `RL_GLOBAL` (120, session id from the signed cookie, else IP; skips `/health` and `/ready`), `RL_CREATE` (10, IP, room create and start), `RL_SESSION` (10, IP, `POST /session`), `RL_READY` (30, IP, `/ready`). `/health` stays exempt. `/ready` moved out of the global budget into its own.
* Limits are set in `wrangler.toml`, in the default, `preview` and `production` sections (Wrangler does not inherit bindings). `RATE_LIMIT_MAX`, `RATE_LIMIT_CREATE_MAX` and `RATE_LIMIT_SESSION_MAX` and the matching `AppConfig` fields are removed. `namespace_id` values are placeholders, distinct per environment so preview traffic does not use production counters, to be confirmed in #103.
* **Missing binding.** `createRateLimiters` takes the bindings. In `production` and `preview` a missing binding throws a `ConfigError` naming the variables (`RL_GLOBAL` and so on, never values), so the Worker answers 500 on every request like it does for a bad secret; Wrangler does not inherit `[[ratelimits]]` into `[env.*]`, so a forgotten section would otherwise run unlimited. In `development` and `test` the absent budgets fail open and one warning names them. The Node entry (`npm run dev`, Docker) has no bindings, so `src/server.ts` passes `createMemoryRateLimits()`: an in-memory fixed-window counter with the same shape and the same numbers. This keeps local development enforcing something. It is exact because there is one process. It goes away with the Node entry.
* **Client IP.** `clientIp` is unchanged: with `TRUST_PROXY=true` it reads `cf-connecting-ip` first. `TRUST_PROXY` becomes unnecessary on Workers because clients cannot set that header; it is removed with the Node entry and Postgres (issue #97/#103 cleanup, not here).

## Consequences

* Limits are eventually consistent and per location. A client that reaches two locations gets a budget in each, and bursts can pass. This is abuse protection, not billing-grade counting. `docs/SECURITY_ASSESSMENT.md` says so.
* The 429 no longer tells the client how many requests remain. The web app does not read those headers.
* A production or preview deploy without the bindings refuses to serve (500, logged with the missing names). Only development and test run unlimited, with a warning in the logs. The `envDocs` test checks that all three `wrangler.toml` environments declare the four bindings.
* Namespace ids and the free-plan question are left for the deploy issue (#103).
