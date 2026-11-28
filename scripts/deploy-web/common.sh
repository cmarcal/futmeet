#!/usr/bin/env bash
# Shared by the provider adapters. Sourced, not run.
#
# Upload order matters: hashed assets first, other files next, index.html last.
# A visitor then never gets an index.html that points at assets not uploaded yet.
# Nothing is deleted, so a browser holding the previous index.html still finds its assets.
set -euo pipefail

DIST_DIR="${DIST_DIR:-dist}"
ASSET_CACHE_CONTROL="public, max-age=31536000, immutable"
OTHER_CACHE_CONTROL="public, max-age=3600"
HTML_CACHE_CONTROL="no-cache"
HTML_CONTENT_TYPE="text/html; charset=utf-8"

require_env() {
  local name
  for name in "$@"; do
    if [ -z "${!name:-}" ]; then
      echo "Missing required variable: ${name}" >&2
      exit 1
    fi
  done
}

require_dist() {
  if [ ! -f "${DIST_DIR}/index.html" ]; then
    echo "No ${DIST_DIR}/index.html found. Build the web app first." >&2
    exit 1
  fi
}
