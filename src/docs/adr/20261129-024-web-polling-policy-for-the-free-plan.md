# Web polling policy for the Cloudflare free plan

* Status: accepted
* Date: 2026-11-29
* Branch/PR: refactor/fm-105 (issue #105, epic #93)

## Context and Problem Statement

The web app polled the room and game queries every 5 s, in every open tab, including hidden ones. One tab open for 8 hours sent about 5,760 requests. The Cloudflare free plan allows 100,000 Worker requests and 5 million D1 rows read per day, and since 2026-09-01 D1 queries fail until 00:00 UTC once a free limit is spent. Roughly 17 such client-days would use up the request budget.

## Considered Options

* Keep 5 s and rely on a paid plan.
* A longer fixed interval only.
* A longer interval, no polling in hidden tabs, backoff while nothing changes, no polling for finished games, and a refetch when the tab becomes visible.
* Conditional requests (ETag and `If-None-Match`, answered with 304).
* WebSockets or Durable Objects for push updates.

## Decision Outcome

The third option, in `apps/web/src/lib/queryClient.ts` (`pollingOptions`), used by `useRoomQuery` and `useGameQuery`.

* Base interval 10 s (`POLL_INTERVAL_MS`). After 6 polls in a row that return the same data it becomes 20 s, after 18 it becomes 30 s (`MAX_POLL_INTERVAL_MS`). Any change, including the user's own action, returns it to 10 s.
* `refetchIntervalInBackground: false`. TanStack Query v5 checks `focusManager.isFocused()`, which is `document.visibilityState !== 'hidden'`, before each interval fetch, so hidden tabs send nothing (covered by a test with fake timers).
* `refetchOnWindowFocus: 'always'` on these two queries only. The global default stays `false` and `staleTime` is 5 minutes, so `'always'` is what makes a tab that becomes visible refetch at once.
* A game with `gameStatus: 'complete'` is not polled again.
* While the API answers `D1_QUOTA_EXCEEDED` (the documented daily row limit text) or `SERVICE_UNAVAILABLE` (D1 overload) the interval is the longest one and the query is not retried. Other failures keep one retry. Only the quota code shows the daily limit message; the generic 503 shows a neutral one, and any other D1 error is a 500.
* The agreed delay for a player added in another tab: at most 10 s while the room is active, immediately when the tab becomes visible, up to 30 s after about 5 minutes without changes.
* ETag is not implemented. Neither `rooms` nor `games` has a version or `updated_at` column, so a 304 without a D1 read is not possible. Deriving a tag from the player rows reads the same rows a full response does, and a version column needs a migration and a change in every write. Revisit it if polling is still too costly after this change.
* WebSockets or Durable Objects are not adopted: a different architecture for a limit that interval tuning moves far enough.

## Consequences

* Requests per visible client over 24 hours drop from 17,280 (5 s) to 8,640 (10 s) at worst, and an idle visible client settles at 2,880. Hidden tabs cost nothing.
* Another person's change can take longer to appear than before (10 to 30 s instead of 5 s).
* The backoff state lives in a module-level `WeakMap` keyed by query, so it resets when the query is garbage collected.
* Numbers per operation and the failure mode are in `docs/runbooks/capacity.md`.
