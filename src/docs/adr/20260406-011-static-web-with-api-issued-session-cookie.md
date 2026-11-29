# Deploy the web app as static files and authenticate browsers with an API-issued session cookie

* Status: accepted for the session cookie model (its bucket deploy, `deploy-web.yml`, the s3 and gcs adapters and `WEB_DEPLOY_PROVIDER` are superseded by ADR-025 and ADR-026: the Worker now serves the web build and the API from one origin; the separate-domain `VITE_API_URL` setup is gone)
* Date: 2026-11-28
* Branch/PR: feat/fm-84 (closes #84)

## Context and Problem Statement

ADR 20260406-004 ships the SPA in an nginx image that also proxies `/api` and injects `x-api-key`, so the web app and the API deploy together and need a host that runs containers. We want the web app to be plain static files that any bucket or static host can serve, deployed by its own CI job and independent of the API. A static host cannot inject a secret header or set cookies. How does a browser authenticate to the API without a shipped secret and without a proxy we operate?

## Decision Drivers

* The web build is static files, hostable on any provider (no vendor-specific edge function or proxy)
* The web and API deploy independently, each from its own pipeline
* No secret in the web bundle (ADR 20260406-003 still holds)
* Abuse of room and game creation stays bounded without user accounts
* Rate limiting must work per client even when the API is not behind our own proxy
* Single maintainer: few moving parts and low running cost

## Considered Options

* Option 1 - Keep the nginx image and proxy (status quo, ADR 20260406-004)
* Option 2 - Static front plus a CDN or edge rule that proxies `/api` and injects the key
* Option 3 - Static front plus an API-issued anonymous session cookie
* Option 4 - Static front calling a public API gated only by rate limiting

## Decision Outcome

Chosen option: **Option 3**, because it is the only option that makes the front static without depending on a specific provider's proxy features, and it replaces a shared secret with a per-browser credential the API controls.

How it works:

* **Session issue.** On first load the SPA calls `POST /api/v1/session`. The API answers `204` with `Set-Cookie: fm_session=<id>.<hmac>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=<ttl>`. `<id>` is a random 128-bit value and `<hmac>` is an HMAC-SHA-256 of it with `SESSION_SECRET`, which lives only in the API environment. No database row is needed: validity is the signature plus expiry.
* **Session check.** The `onRequest` hook accepts a request that carries a valid `fm_session` cookie. It still accepts a valid `x-api-key`, so server-to-server callers, smoke tests and any future proxy keep working. `/health` and `POST /session` stay exempt from the check.
* **Rate limits.** `@fastify/rate-limit` keys the global budget on the session id when present and on the client IP otherwise. The tighter creation budget (rooms, games) always keys on the client IP, since a client can mint any number of sessions and a session key would not bound creation. `POST /session` gets its own tight per-IP budget, because it is now the abuse target (ADR 20260406-003, Option 3).
* **Secure flag.** The cookie is `Secure` for every `NODE_ENV` except `development` and `test`, so staging and preview get it too. The relaxation exists because Safari rejects `Secure` cookies over plain `http://localhost`, which would break local development and test runs.
* **Same site.** The site and the API must share a registrable domain, for example `app.example.com` and `api.example.com`, so the cookie is first-party and `SameSite=Lax` works. Browsers block third-party cookies, so unrelated domains are unsupported.
* **CORS.** `credentials: true` with the explicit `ALLOWED_ORIGINS` allowlist (never `*`). Preflight responses are cached for 10 minutes (`maxAge: 600`). Writes also check that the `Origin` header is in that allowlist (CSRF defense in depth next to `SameSite` and JSON-only bodies).
* **Client.** `apps/web/src/api/client.ts` reads `VITE_API_URL` (absolute URL, baked at build) and sends `credentials: 'include'`. It calls `POST /session` once at startup and again on a `401`. The nginx image, `nginx.conf.template` and the web service in the compose deploy profile are removed.
* **Web deploy (superseded by ADR-025 and ADR-026).** The web build is no longer uploaded to a bucket; `deploy.yml` ships it as Workers static assets next to the API, and `deploy-web.yml`, the provider adapters and `WEB_DEPLOY_PROVIDER` were removed. The original text: A CI workflow builds `apps/web` and uploads `dist/` to a static bucket with long-lived immutable caching on `/assets/*` and `no-cache` on `index.html`, then invalidates the cache if the host has one. The workflow uses small provider adapters (a script per provider), so switching hosts changes one step, not the design. SPA fallback to `index.html` is configured on the host, which every static host supports.
* **Session route placement.** `POST /session` is registered inside `core/security`, next to the auth hook that exempts it, because both share the cookie and secret logic. The session is stateless, so a module with service and repository layers would have nothing to persist. Revisit if the session gains state.
* **Superseded.** ADR 20260406-004 is superseded by this ADR. ADR 20260406-003 stays accepted for its rate limiting and `TRUST_PROXY` parts; its "proxy injects the key" mechanism is replaced for browsers by the session cookie.

### Positive Consequences

* The front is plain files on any static host; no proxy, container host or vendor feature is required
* No shared secret to rotate on the client path; `SESSION_SECRET` is server-only
* Rate limits can be per browser session, not only per IP
* Web and API ship independently

### Negative Consequences

* The gate is "this browser called `/session` first". A script can do the same, bounded only by rate limits; it is not user authentication
* Needs a custom domain with the site and API on the same registrable domain
* New API surface (session module, cookie parsing, CORS credentials, Origin check) with tests and a new secret
* The API is directly reachable from the internet, so its own rate limiting and hosting must be sound
* Rotating `SESSION_SECRET` logs every browser out until it refetches a session (acceptable, the client refetches on `401`)
* Supersedes a deployed design, so rollout needs an ordering: ship the API with cookie support first, then the static front

## Pros and Cons of the Options

### Option 1 - nginx image and proxy

* Good, because the key never leaves the server and nothing changes
* Bad, because the front is not static and cannot deploy independently of a container host

### Option 2 - CDN or edge rule proxies `/api`

* Good, because no API code changes and the key stays secret
* Bad, because the rule is provider-specific, so moving provider means redoing the security-critical part
* Bad, because the edge must overwrite `X-Forwarded-For` correctly for `TRUST_PROXY`

### Option 3 - API-issued session cookie

* Good, because it is provider-agnostic and per-browser
* Good, because it supports independent deploys
* Bad, because it adds API surface and needs same-site domains

### Option 4 - Public API with rate limiting only

* Good, because it is the simplest client and server
* Bad, because there is no gate besides per-IP limits and a breaking change for the current key check
* Bad, because per-IP limits are weaker without a proxy-controlled client IP

## Resolved Questions

* Session lifetime: 30 days (`SESSION_TTL_SECONDS`), with no renewal. After expiry the API answers `401` and the client fetches a new session and retries once.
* `x-api-key` stays accepted next to the cookie, for server-to-server callers, smoke tests and the Vite dev proxy. Removing it is a separate change.
* Static host: the workflow ships `s3` (AWS S3, Cloudflare R2 and other S3-compatible hosts) and `gcs` adapters, selected by the `WEB_DEPLOY_PROVIDER` repository variable. The first host is the owner's choice and is not decided here.

* The CD workflow (ADR 20260406-010) no longer builds, pushes or deploys a web container. It ships the api and migrate images only; the web app goes out through `deploy-web.yml`.
