#!/usr/bin/env bash
# Runs on the deploy host (piped over SSH by .github/workflows/cd.yml).
# Expects IMAGE_PREFIX, IMAGE_TAG, GHCR_USER, GHCR_TOKEN, DATABASE_URL, API_KEY, ALLOWED_ORIGINS in the environment.
set -euo pipefail

api="$IMAGE_PREFIX-api:$IMAGE_TAG"
migrate="$IMAGE_PREFIX-migrate:$IMAGE_TAG"
web="$IMAGE_PREFIX-web:$IMAGE_TAG"

printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin
docker pull "$api"
docker pull "$migrate"
docker pull "$web"
docker network inspect futmeet >/dev/null 2>&1 || docker network create futmeet

# One-shot migration: a non-zero exit stops the script before the running containers are touched (ADR 20260406-008).
docker run --rm --network futmeet -e NODE_ENV=production -e DATABASE_URL "$migrate"

docker rm -f futmeet-api >/dev/null 2>&1 || true
docker run -d --name futmeet-api --network futmeet --network-alias api --restart unless-stopped \
  -e NODE_ENV=production -e DATABASE_URL -e API_KEY -e ALLOWED_ORIGINS "$api"

status=starting
for _ in $(seq 1 30); do
  status=$(docker inspect --format '{{.State.Health.Status}}' futmeet-api)
  [ "$status" = healthy ] && break
  sleep 2
done
if [ "$status" != healthy ]; then
  echo "API did not become healthy (status: $status)" >&2
  docker logs --tail 50 futmeet-api >&2 || true
  exit 1
fi

docker rm -f futmeet-web >/dev/null 2>&1 || true
docker run -d --name futmeet-web --network futmeet --restart unless-stopped \
  -e API_UPSTREAM=http://api:3001 -e API_KEY -p 8080:80 "$web"
