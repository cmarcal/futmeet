#!/usr/bin/env bash
# Post-deploy smoke test. Usage: scripts/smoke-test.sh <base-url>   (or SMOKE_BASE_URL=<base-url>)
# Skips with exit 0 when no URL is configured. Exits non-zero on the first failed check.
# Checks /health, /ready, then a real flow: open a session, create a room, read it back, and that an unknown
# /api/v1 path answers JSON (never the HTML app shell).
# With SMOKE_CHECK_SPA=1 it also checks the single-page app: / and a client route (/rooms/<id>) answer with
# index.html. Set it when the base URL is the combined Cloudflare Worker (site and API on one origin).
# Uses only the public session cookie flow. It leaves one empty room behind.
# SMOKE_TOKEN (optional) is sent as the x-smoke-token header on every request so a Cloudflare WAF rule can let the
# runner through a geo block (see docs/runbooks/cloudflare-first-deploy.md). The API ignores the header. The value
# goes to curl through a file, never on a command line, and is never printed.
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
token_file="$work/smoke-token"
jar="$work/cookies"
body="$work/body"
headers="$work/headers"

# diagnose: on a failed check, say who answered. A Cloudflare edge block (cf-mitigated, a cloudflare Server header
# with an HTML body) looks different from an app error (x-request-id and a JSON body). Prints to stderr, never fails.
diagnose() {
  local name value excerpt
  for name in server cf-mitigated cf-ray x-request-id content-type; do
    value="$(grep -i "^$name:" "$headers" 2>/dev/null | head -n 1 | cut -d: -f2- | tr -d '\r' | sed 's/^ *//')" || value=""
    [ -n "$value" ] && echo "smoke:      $name: $value" >&2
  done
  excerpt="$(head -c 300 "$body" 2>/dev/null | tr '\r\n\t' '   ' | sed 's/  */ /g')" || excerpt=""
  [ -n "$excerpt" ] && echo "smoke:      body: $excerpt" >&2
  return 0
}

auth=()
if [ -n "${SMOKE_TOKEN:-}" ]; then
  (umask 077 && printf 'x-smoke-token: %s\n' "$SMOKE_TOKEN" > "$token_file")
  auth=(-H "@$token_file")
fi

# request <label> <expected-status> <curl args...>; leaves the response body in $body and headers in $headers.
request() {
  local label="$1" expected="$2" status
  shift 2
  status="$(curl -sS --max-time 15 -o "$body" -D "$headers" -w '%{http_code}' -b "$jar" -c "$jar" ${auth[@]+"${auth[@]}"} "$@")" || status="000"
  if [ "$status" != "$expected" ]; then
    echo "smoke: FAIL $label (expected $expected, got $status)" >&2
    # 000 means nothing answered, so the header and body files still hold the previous request.
    [ "$status" = "000" ] || diagnose
    return 1
  fi
  echo "smoke: ok   $label"
}

# expect_header <label> <header-name> <pattern>: a header of the last response must match (case-insensitive).
expect_header() {
  local label="$1" name="$2" pattern="$3"
  if ! grep -i "^$name:" "$headers" | grep -qi "$pattern"; then
    echo "smoke: FAIL $label (header $name does not match $pattern)" >&2
    return 1
  fi
}

# The API can need a few seconds after a deploy, so liveness and readiness retry.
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

request "GET unknown /api/v1 path" 404 "$base/api/v1/smoke-unknown-path"
expect_header "unknown /api/v1 path answers JSON" content-type "application/json"
if grep -qi "<html" "$body"; then
  echo "smoke: FAIL unknown /api/v1 path answered HTML" >&2
  exit 1
fi

if [ "${SMOKE_CHECK_SPA:-}" = "1" ]; then
  for spa_path in / /rooms/smoke-spa-check; do
    request "GET $spa_path (SPA)" 200 "$base$spa_path"
    expect_header "$spa_path answers HTML" content-type "text/html"
    grep -q 'id="root"' "$body" || { echo "smoke: FAIL $spa_path did not return the app shell" >&2; exit 1; }
  done
fi

echo "smoke: all checks passed"
