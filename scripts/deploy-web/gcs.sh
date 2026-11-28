#!/usr/bin/env bash
# Uploads the web build to a Google Cloud Storage bucket with gsutil.
#
# Required: GCS_BUCKET, GCS_SERVICE_ACCOUNT_KEY (the JSON key contents)
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

require_env GCS_BUCKET GCS_SERVICE_ACCOUNT_KEY
require_dist

key_file="$(mktemp)"
trap 'rm -f "${key_file}"' EXIT
printf '%s' "${GCS_SERVICE_ACCOUNT_KEY}" > "${key_file}"
gcloud auth activate-service-account --key-file "${key_file}"

gsutil -m -h "Cache-Control:${ASSET_CACHE_CONTROL}" \
  rsync -r "${DIST_DIR}/assets" "gs://${GCS_BUCKET}/assets"

gsutil -m -h "Cache-Control:${OTHER_CACHE_CONTROL}" \
  rsync -r -x '^(index\.html|assets/.*)$' "${DIST_DIR}" "gs://${GCS_BUCKET}"

gsutil -h "Cache-Control:${HTML_CACHE_CONTROL}" -h "Content-Type:${HTML_CONTENT_TYPE}" \
  cp "${DIST_DIR}/index.html" "gs://${GCS_BUCKET}/index.html"
