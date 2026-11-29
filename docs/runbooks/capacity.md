# Capacity and the Cloudflare free plan

Design: [ADR 024](../../src/docs/adr/20261129-024-web-polling-policy-for-the-free-plan.md). Write costs: [ADR 021](../../src/docs/adr/20261129-021-d1-writes-without-transactions.md).

The Worker and D1 free plan allow, per day: 100,000 Worker requests, 5,000,000 D1 rows read and 100,000 D1 rows written. The counters reset at 00:00 UTC. Check the current limits on the Cloudflare pricing page before relying on these figures.

Honesty note: rows read and written were measured on the local D1 (workerd), not on a deployed database. The request counts are arithmetic from the polling constants. Nothing here was observed against the real free-plan counters.

## What one poll costs

Measured with `meta.rows_read` of the exact statements the repositories run (`apps/api/src/__tests__/workerd/readCost.test.ts` asserts these bounds). `n` is the number of players.

| Poll | D1 statements | Rows read | Example |
|---|---|---|---|
| GET room | 2 | n + 1 | 12 players: 13 |
| GET game, setup (no teams) | 4 | n + 2 | 12 players: 14 |
| GET game, teams sorted (2 teams) | 4 | 2n + 8 | 12 players: 32 |

Every poll is one Worker request. Session cookie checks and the rate limit bindings read no D1 rows. Opening the app adds one `POST /session` request. A write is one request, plus one refetch of the room or game that the web app starts after it succeeds.

## Rows written per operation

From ADR 021 (table row plus index entries). `k` is the players after the removed one, `m = |from - to| + 1`, `t` teams.

| Operation | Rows written |
|---|---|
| add player | 4 |
| remove player | 1 + 4k |
| reorder | 4m |
| create game from a room | 2 + 4n |
| sort teams, first time | 1 + 3t + 2n |

A game of 12 players (12 adds, 2 reorders, a few removes, 1 game, 1 sort) writes about 150 to 250 rows, so writes allow roughly 400 to 650 such games per day. Rows read by the write statements themselves were not measured.

## Requests per day

One client is one visible tab. Hidden tabs send nothing.

| Client behavior | Interval | Requests per hour | Requests per day if open 8 h | Client-hours before 100,000 requests |
|---|---|---|---|---|
| Before this change | 5 s | 720 | 5,760 | 139 |
| Active room, people changing it | 10 s | 360 | 2,880 | 277 |
| Quiet for about 5 minutes or more | 30 s | 120 | 960 | 833 |
| Finished game, or hidden tab | none | 0 | 0 | no limit |

Rows read per client-hour with 12 players: a room at 10 s reads 13 x 360 = 4,680, and a sorted game at 10 s reads 32 x 360 = 11,520. The 5,000,000 row budget lasts about 434 client-hours of a sorted game at 10 s, so Worker requests run out first (277 client-hours). Rows read only become the limit for rooms of roughly 25 players or more polled at 10 s.

Per active room: 3 people with the tab open for 3 hours at 10 s is 3,240 requests, about 3 percent of the request budget.

## Delay people see

Players added in another tab appear within 10 s while the room is active, at once when the tab becomes visible or the user acts, and within 30 s after about 5 minutes without any change.

## When the limit is hit

* D1 rows: queries fail until 00:00 UTC. D1 answers with "Your account has exceeded D1's free tier daily row read limit." (or "write"), taken from Cloudflare's [D1 debugging page](https://developers.cloudflare.com/d1/observability/debug-d1/). The API maps exactly that text to `503` with the code `D1_QUOTA_EXCEEDED` and a `Retry-After` of the seconds left to 00:00 UTC. The web app then shows "O serviço atingiu o limite de uso diário e está indisponível por enquanto. Tente novamente mais tarde.", does not retry the failed request, and polls at 30 s while that error is current.
* D1 overload ("D1 DB is overloaded. ..."): `503` with the code `SERVICE_UNAVAILABLE` and `Retry-After: 60`. The web app shows a neutral "O serviço está temporariamente indisponível" message and treats it like the quota case for retries and polling.
* Worker requests: Cloudflare answers itself and the Worker does not run, so the response has no FutMeet JSON body and the web app shows its generic error. This path was not tested.
* Every other D1 error (a missing table or column, a syntax error, a constraint failure) is a bug: the API answers `500 INTERNAL_ERROR` and logs it at error level, so it is never mistaken for the daily limit. The matching texts are in `apps/api/src/core/error/index.ts` (`classifyD1Failure`). If Cloudflare changes the wording, the quota case shows up as a 500 in the logs; update the pattern.

No data is lost: refused writes were never applied, and everything works again after 00:00 UTC.

## What to do

1. Confirm it is the limit: the Cloudflare dashboard (Workers and D1 usage) and a `503` with `D1_QUOTA_EXCEEDED` in the logs (`requestId`, see [observability](observability.md)).
2. Wait for 00:00 UTC, or move to a paid plan, which raises these limits.
3. To spend less, raise `POLL_INTERVAL_MS` and `MAX_POLL_INTERVAL_MS` in `apps/web/src/lib/queryClient.ts` and deploy (the web build ships with the Worker, see [first deploy](cloudflare-first-deploy.md#what-the-workflow-does)).
4. Caching in front of the GET routes and conditional requests (ETag) are not implemented. ETag needs a version column on `rooms` and `games`, because a 304 must not read the player rows. See the ADR.

The uptime check in [observability](observability.md#uptime-monitoring-and-alerts) calls `/ready` every 15 minutes: about 96 requests a day and one `SELECT 1` each.
