#!/usr/bin/env bash
# Post-deploy smoke test. Usage: scripts/smoke-test.sh <base-url>   (or SMOKE_BASE_URL=<base-url>)
# Skips with exit 0 when no URL is configured. Exits non-zero on the first failed check.
# Checks /health, /ready, then a real flow: open a session, create a room, read it back.
# Uses only the public session cookie flow, so it needs no secret. It leaves one empty room behind.
set -euo pipefail

base="${1:-${SMOKE_BASE_URL:-}}"
if [ -z "$base" ]; then
  echo "SMOKE_BASE_URL not set, skipping smoke test"
  exit 0
fi
case "$base" in
  http://* | https://*) ;;
  *) echo "smoke: base URL must start with http:// or https://" >&2; exit 2 ;;
esac
base="${base%/}"

attempts="${SMOKE_ATTEMPTS:-15}"
delay="${SMOKE_DELAY_SECONDS:-4}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
jar="$work/cookies"
body="$work/body"

# request <label> <expected-status> <curl args...>; leaves the response body in $body.
request() {
  local label="$1" expected="$2" status
  shift 2
  status="$(curl -sS --max-time 15 -o "$body" -w '%{http_code}' -b "$jar" -c "$jar" "$@")" || status="000"
  if [ "$status" != "$expected" ]; then
    echo "smoke: FAIL $label (expected $expected, got $status)" >&2
    return 1
  fi
  echo "smoke: ok   $label"
}

# The API can need a few seconds after the Docker healthcheck passes, so liveness and readiness retry.
retry() {
  local n=1
  until "$@"; do
    [ "$n" -ge "$attempts" ] && return 1
    n=$((n + 1))
    sleep "$delay"
  done
}

retry request "GET /health" 200 "$base/health"
retry request "GET /ready" 200 "$base/ready"
request "POST /api/v1/session" 204 -X POST "$base/api/v1/session"
request "POST /api/v1/rooms" 201 -X POST "$base/api/v1/rooms"

room_id="$(sed -n 's/.*"roomId" *: *"\([A-Za-z0-9]\{21\}\)".*/\1/p' "$body")"
if [ -z "$room_id" ]; then
  echo "smoke: FAIL create room returned no valid roomId" >&2
  exit 1
fi

request "GET /api/v1/rooms/:roomId" 200 "$base/api/v1/rooms/$room_id"
grep -q "$room_id" "$body" || { echo "smoke: FAIL room read does not contain the created id" >&2; exit 1; }

echo "smoke: all checks passed"
