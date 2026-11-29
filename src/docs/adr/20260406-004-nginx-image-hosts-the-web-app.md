# Host the web app as an nginx image that also proxies the API

* Status: superseded by ADR-011 (20260406-011-static-web-with-api-issued-session-cookie) and then by ADR-025 (20261129-025-cloudflare-deploy-pipeline): no nginx image exists
* Date: 2026-11-28
* Branch/PR: chore/fm-65 (refs #65; the ticket's build-time API URL item is intentionally dropped, see below)

## Context and Problem Statement

`npm run build` in `apps/web` only produces `dist/`. ADR 20260406-003 requires production to serve the SPA and `/api` from one origin, with a proxy that adds `x-api-key`. Where does the SPA run, how do deep links like `/rooms/abc` survive a refresh, what is the API base URL, and what must `ALLOWED_ORIGINS` be?

## Decision Drivers

* The proxy in ADR 20260406-003 must hold the API key server-side and overwrite `X-Forwarded-For` for rate limiting
* Lowest cost and fewest moving parts for a single maintainer
* The existing deploy profile is already Docker Compose (db, migrate, api)
* No live account or vendor lock-in needed to verify the setup locally

## Considered Options

* Option 1 - nginx image in the compose deploy profile, serving `dist/` and proxying `/api`
* Option 2 - Cloudflare Pages or Netlify static hosting with an edge function or redirect proxy
* Option 3 - Serve `dist/` from the Fastify API with `@fastify/static`

## Decision Outcome

Chosen option: **Option 1**, because it implements the proxy from ADR 20260406-003 with plain config, runs next to the API with `docker compose --profile deploy up`, and needs no vendor account.

* `apps/web/Dockerfile` builds the SPA, then copies `dist/` into `nginx:alpine`. The image renders `apps/web/nginx.conf.template` at start from `API_UPSTREAM` and `API_KEY`.
* SPA fallback: `try_files $uri $uri/ /index.html`, so a room deep link loads on a fresh browser. `index.html` is `no-cache`; `/assets/` is immutable.
* API base URL: the client already calls the relative `/api/v1`. No build-time variable is added; a variable pointing at another origin would bypass the proxy and the key and reintroduce CORS.
* `ALLOWED_ORIGINS`: set to the public site origin (for example `https://futmeet.example.com`). Browsers using the bundled image are same-origin and send no CORS preflight, so the setting guards direct cross-origin callers and keeps any split-host setup working. `TRUST_PROXY=true` is required with this proxy, which overwrites `X-Forwarded-For` with the peer address.
* TLS is terminated in front of the container (host load balancer or platform), outside this repo.

### Positive Consequences

* One origin, no CORS in the normal path, key never in the bundle
* Reproducible locally and in CI-style smoke tests
* No new vendor

### Negative Consequences

* The operator runs a host with Docker and TLS termination; no managed CDN
* The key is injected via container environment, visible to anyone with host access
* The compose file and the real deploy were validated by config tests only; an image build and a live curl were not run in the authoring environment

## Pros and Cons of the Options

### Option 1 - nginx image

* Good, because the proxy, fallback and headers live in one reviewable file
* Bad, because no managed CDN or automatic TLS

### Option 2 - Cloudflare Pages / Netlify

* Good, because CDN and TLS come free
* Bad, because the key injection needs a vendor-specific function and account secrets, and the API still needs its own host
* Bad, because it cannot be exercised without a real account

### Option 3 - Fastify serves the SPA

* Good, because it is one process
* Bad, because the key check would have to be skipped for static routes and the API code gains a static-asset concern, against the layered design
