# Authenticate browser clients through a same-origin proxy and rate limit the API

* Status: accepted for the API key and session model (its in-memory rate limiting and Fastify `TRUST_PROXY` parts are superseded by ADR-022, 20261129-022-workers-rate-limiting-binding)
* Date: 2026-11-28
* Branch/PR: docs/fm-64 (refs #64)
* Note: the browser mechanism ("proxy injects the key") is replaced by an API-issued session cookie, see ADR-011 (20260406-011-static-web-with-api-issued-session-cookie). The rate limiting and `TRUST_PROXY` parts still apply.

## Context and Problem Statement

The API requires an `x-api-key` header on every route except `/health`. A key bundled into a Vite build is public, so it protects nothing. How do browser clients reach the API without a shipped secret, and how do we limit abuse of room creation, given that FutMeet has no user accounts?

## Decision Drivers

* No secret may be shipped in the web bundle
* Abuse of room and game creation must be bounded
* Simplicity: no accounts, no sessions, no new services in a casual-game app with a single maintainer
* Consistency with the dev setup, where the Vite dev server already proxies `/api` and injects the key
* Rooms are shared by link with friends, so per-user identity does not exist to authorize against

## Considered Options

* Option 1 — Same-origin reverse proxy (nginx, Caddy, edge function) adds the key; the browser never sees it
* Option 2 — Make browser-facing routes public and rely on rate limiting only (`@fastify/rate-limit`)
* Option 3 — Per-room or per-player tokens
* Option 4 — Option 1 plus `@fastify/rate-limit` on the API

## Decision Outcome

Chosen option: **Option 4 (proxy-injected key plus rate limiting)**, because Option 1 alone keeps the key out of the bundle but does nothing against a script that calls the public site, and Option 2 alone drops the cheap barrier that keeps direct-to-API traffic out.

How it works:

* Production serves the SPA and `/api` from one origin. The proxy forwards `/api` to the API and sets `x-api-key` server-side. The key lives only in proxy and API environment variables. Hosting is tracked in #65.
* The API keeps its API key check unchanged. It now means "the request came through our proxy", not "the caller is a trusted user".
* `@fastify/rate-limit` is registered before the key hook. Every route except `/health` gets a global budget (`RATE_LIMIT_MAX`, default 120 requests per minute per client IP). `POST /rooms` and `POST /rooms/:roomId/start` get a tighter budget (`RATE_LIMIT_CREATE_MAX`, default 10 per minute).
* Behind a proxy every request shares the proxy IP, so limits only work per client when Fastify trusts `X-Forwarded-For`. `TRUST_PROXY=true` enables that and must be set only when the proxy overwrites the header, otherwise clients can spoof their IP and dodge limits.
* Counters are in memory per process. That is correct for a single API instance. A multi-instance deployment needs a shared store (Redis or Postgres) and a new ADR.

### Positive Consequences

* No secret in the bundle; nothing to rotate on the client
* Room creation is capped per IP without any account system
* Small change: one plugin, two route configs, three env vars

### Negative Consequences

* The key is not user authentication. Anyone who can load the site can call the API through the proxy, bounded only by rate limits. A distributed attacker with many IPs is not stopped
* Rate limit correctness depends on `TRUST_PROXY` being set consistently with the deployment
* In-memory counters reset on restart and are not shared across instances

## Pros and Cons of the Options

### Option 1 — Same-origin reverse proxy injects the key

* Good, because the secret stays server-side and it matches the dev proxy
* Good, because it needs no API code change
* Bad, because it adds no abuse limit; any client of the site can create rooms

### Option 2 — Public routes plus rate limiting only

* Good, because there is no secret and no proxy requirement
* Bad, because the API is directly exposed to the internet with no gate besides per-IP limits
* Bad, because removing the key check is a breaking change for current deployments

### Option 3 — Per-room or per-player tokens

* Good, because it could authorize writes per room
* Bad, because there is nowhere to issue a token to the first visitor without an anonymous-session endpoint, which is itself the abuse target
* Bad, because it adds token storage, issuing, revocation and client plumbing for a link-shared casual app

### Option 4 — Proxy plus rate limiting

* Good, because it covers both acceptance criteria with the least new surface
* Bad, because see negative consequences above
