# Add a /ready endpoint and a Docker HEALTHCHECK

* Status: accepted for `/ready` (its Docker healthcheck is superseded by ADR-026 (20261129-026-cloudflare-workers-and-d1-as-hosting-target))
* Date: 2026-11-28
* Branch/PR: feat/fm-70 (closes #70)

## Context and Problem Statement

`/health` always returns ok and never touches the database, and the runtime image has no `HEALTHCHECK`. A host cannot tell a running process from one that can serve requests.

## Decision Outcome

* `GET /ready` runs `SELECT 1` on the pool and returns 200 `{status:"ready"}`, or 503 `{status:"unavailable"}` when the query fails. The error is logged, not returned. The pool's 5s `connectionTimeoutMillis` bounds the check.
* `/health` stays a pure liveness check, so stopping Postgres makes `/ready` fail while `/health` stays ok.
* `/ready` needs no API key (like `/health`) but stays under the global rate limit, because each call costs a database query. `/health` remains exempt from both. The endpoint reveals only up or down. The Docker healthcheck (one call per 15s) is far below the default budget.
* The runtime stage has a `HEALTHCHECK` that fetches `/ready` with Node's built-in `fetch` (no curl or wget dependency; honours `PORT`). `--start-period=20s` covers boot.
* Hosts should use `/ready` as the readiness probe and `/health` for liveness; restarting the API does not fix a database outage, so liveness must not depend on the DB.

### Not done

The live behaviour with a stopped Postgres container was not run against Docker (no daemon available); unit tests pin the route and Dockerfile contract.

### Negative Consequences

* An unauthenticated endpoint issues a DB query per call; the per-IP rate limit, the pool limit (10) and the 5s timeout bound the cost. An external probe polling faster than the rate limit would get 429s and must be tuned.
