#!/usr/bin/env bash
# Uploads the web build to an S3-compatible bucket with the aws cli.
# Works for AWS S3, Cloudflare R2 and others: set S3_ENDPOINT_URL for non-AWS hosts.
#
# Required: S3_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
# Optional: S3_ENDPOINT_URL, AWS_REGION (R2 uses "auto"), CLOUDFRONT_DISTRIBUTION_ID
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

require_env S3_BUCKET AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY
require_dist

endpoint=()
if [ -n "${S3_ENDPOINT_URL:-}" ]; then
  endpoint=(--endpoint-url "${S3_ENDPOINT_URL}")
fi

aws s3 sync "${DIST_DIR}/assets" "s3://${S3_BUCKET}/assets" "${endpoint[@]}" \
  --cache-control "${ASSET_CACHE_CONTROL}"

aws s3 sync "${DIST_DIR}" "s3://${S3_BUCKET}" "${endpoint[@]}" \
  --exclude "index.html" --exclude "assets/*" \
  --cache-control "${OTHER_CACHE_CONTROL}"

aws s3 cp "${DIST_DIR}/index.html" "s3://${S3_BUCKET}/index.html" "${endpoint[@]}" \
  --cache-control "${HTML_CACHE_CONTROL}" --content-type "${HTML_CONTENT_TYPE}"

if [ -n "${CLOUDFRONT_DISTRIBUTION_ID:-}" ]; then
  aws cloudfront create-invalidation --distribution-id "${CLOUDFRONT_DISTRIBUTION_ID}" \
    --paths "/index.html"
fi
