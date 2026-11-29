# Observability runbook

Design: [ADR 013](../../src/docs/adr/20260406-013-smoke-tests-uptime-probe-and-log-shipping-runbook.md). Nothing here needs a vendor account to stay green; every item below is off until the owner sets a repository variable or follows the steps.

## Post-deploy smoke test

`scripts/smoke-test.sh <base-url>` checks `/health`, `/ready`, then a real flow: `POST /api/v1/session`, `POST /api/v1/rooms`, `GET /api/v1/rooms/:roomId`. It uses the session cookie, so it needs no secret. `/health` and `/ready` retry (15 attempts, 4 s apart; `SMOKE_ATTEMPTS`, `SMOKE_DELAY_SECONDS`). With no URL it prints a notice and exits 0. Each run leaves one empty room in the database.

The `smoke` job in `cd.yml` runs it after the `deploy` job, only when the deploy really ran (production secrets set) and the `SMOKE_BASE_URL` repository variable is set. A failed smoke test fails the CD run.

Owner setup: Settings > Secrets and variables > Actions > Variables > add `SMOKE_BASE_URL` = the public API origin, for example `https://api.example.com`. Run it by hand any time: `bash scripts/smoke-test.sh https://api.example.com`.

If the smoke job is red, the new container is already serving. Decide between fixing forward and the rollback in [continuous deployment](continuous-deployment.md#rollback).

## Uptime monitoring and alerts

`.github/workflows/uptime.yml` calls `GET <UPTIME_URL>/ready` every 15 minutes (`/ready` also proves the database is reachable) and fails on any non-2xx after 2 retries. A failed run opens an issue titled "Uptime alert: /ready is failing" (or comments on the open one), which notifies repository watchers and assignees, and also emails the person who last edited the schedule. Recovery is not detected automatically: close the issue by hand. Set the `UPTIME_URL` repository variable to enable it. GitHub may delay scheduled runs by several minutes under load and disables schedules after 60 days without repository activity, so treat this as the free baseline.

For faster or independent alerting, point any external monitor at the same URL (UptimeRobot, Better Stack, Healthchecks, Grafana Synthetic Monitoring, cloud provider checks). Vendor-neutral settings:

| Setting | Value |
|---|---|
| URL | `https://<api-host>/ready` (liveness only: `/health`) |
| Method, expected status | `GET`, `200` |
| Interval, timeout | 1 to 5 minutes, 10 seconds |
| Alert after | 2 consecutive failures |
| Channel | email plus one chat or SMS channel |

Both probe paths skip auth, so no key is needed. `/health` also skips the rate limit; `/ready` does not (default 120 requests per minute per IP), which a 1 to 5 minute interval stays far below. Keep monitor credentials in the vendor, never in this repository.

## Request IDs and logs

The API logs one JSON line per entry (`level`, `time`, `msg`) to stdout. Every request line carries `requestId` (`x-request-id` or `cf-ray` from the caller when valid, otherwise a UUID), and every response carries the same value in `x-request-id`. To trace a user report, take the `x-request-id` from the browser network tab or the failed smoke output and search the logs for `requestId`.

`docker logs futmeet-api` works with no setup. Use Docker's default `json-file` driver with rotation so the host disk cannot fill:

```
docker run ... --log-driver json-file --log-opt max-size=10m --log-opt max-file=5 ...
```

### Shipping logs to a log service

Run one collector next to the API container that tails Docker and forwards to any HTTP, Loki, Elasticsearch or S3 sink. Example [Vector](https://vector.dev) config (`vector.yaml`, run with `/var/run/docker.sock` mounted read-only); replace the sink with the one you choose and keep its credential in an environment variable on the host:

```yaml
sources:
  api:
    type: docker_logs
    include_containers: [futmeet-api]
transforms:
  parse:
    type: remap
    inputs: [api]
    source: |
      parsed, err = parse_json(.message)
      if err == null { . = merge!(., object!(parsed)) }
sinks:
  out:
    type: loki
    inputs: [parse]
    endpoint: ${LOG_SINK_ENDPOINT}
    encoding: { codec: json }
    labels: { app: futmeet-api }
```

The logger redacts the values of keys that look like secrets (authorization, cookie, api key, token, password, database url), but free-text messages are not scanned; the API never logs request bodies, headers or secrets, and `/ready` failures log the error to the server log only. Review any new log statement against [secrets](secrets.md) before shipping logs off the host.

## Status against issue #73

Delivered: smoke test in the deploy workflow, an uptime probe with an issue-based alert, request IDs. Only partly delivered: log shipping is a documented example, not a running collector, and the alert channel is GitHub notifications until an external monitor is set up. Both need owner decisions and vendor accounts.

## Error tracking (deferred)

Sentry or similar for the API and web is not wired. It needs a vendor account, a DSN secret and a privacy review of web payloads, so it is left for a later change.
