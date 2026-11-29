# Web static deploy

The web app is plain files from `apps/web/dist`. `.github/workflows/deploy-web.yml` builds it and uploads it to a static bucket through an adapter in `scripts/deploy-web/`. Design: ADR 20260406-011.

## Host requirements

1. A bucket or static host that serves files over HTTPS on a custom domain.
2. SPA fallback: unknown paths return `index.html` with status 200, so `/rooms/<id>` survives a refresh. S3 website hosting, CloudFront, Cloudflare and GCS all support this (error document or a rewrite rule set to `index.html`).
3. The site and the API on one registrable domain, for example `app.example.com` and `api.example.com`. The session cookie is `SameSite=Lax`; browsers drop it for unrelated domains.
4. TLS on both. The cookie is `Secure` when the API runs with `ENVIRONMENT=production` (`NODE_ENV=production` under Docker).

## GitHub configuration

Create the `production` environment, then set:

| Kind | Name | Value |
|---|---|---|
| Variable | `WEB_DEPLOY_PROVIDER` | `s3` or `gcs` |
| Variable | `VITE_API_URL` | Absolute API origin, e.g. `https://api.example.com` |
| Variable (s3) | `S3_BUCKET` | Bucket name |
| Variable (s3, optional) | `S3_ENDPOINT_URL` | Endpoint for R2 or another S3-compatible host |
| Variable (s3, optional) | `AWS_REGION` | Region (`auto` for R2) |
| Variable (s3, optional) | `CLOUDFRONT_DISTRIBUTION_ID` | Invalidates `/index.html` after upload |
| Secret (s3) | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Key limited to the bucket |
| Variable (gcs) | `GCS_BUCKET` | Bucket name |
| Secret (gcs) | `GCS_SERVICE_ACCOUNT_KEY` | JSON key of a service account with object admin on the bucket |

The workflow fails with an error message when `WEB_DEPLOY_PROVIDER` or `VITE_API_URL` is missing. Until they are set, pushes to `main` that touch the web inputs show a red deploy run.

Credentials come only from `secrets.*`. Never put them in the workflow or in a variable.

## API settings the front depends on

In the API environment: `ALLOWED_ORIGINS` set to the site origin (exact, with scheme), `SESSION_SECRET` (at least 32 random characters, for example `openssl rand -base64 48`), `TRUST_PROXY=true` only behind a proxy that overwrites `X-Forwarded-For`. Without a correct client IP the per-IP limit on `POST /api/v1/session` is shared by every visitor.

## Caching

`assets/*` is uploaded with `Cache-Control: public, max-age=31536000, immutable` (hashed file names). `index.html` is uploaded last with `no-cache`. Other root files get `max-age=3600`. The adapters never delete objects, so a tab holding the previous `index.html` still finds its assets. Clear old assets from the bucket by hand or with a lifecycle rule.

The `s3` adapter invalidates `/index.html` when `CLOUDFRONT_DISTRIBUTION_ID` is set. The `gcs` adapter has no invalidation step: it relies on `Cache-Control: no-cache` on `index.html`, so browsers revalidate it on every load. If a CDN sits in front of the bucket, purge `/index.html` there by hand after a deploy (for Cloud CDN, `gcloud compute url-maps invalidate-cdn-cache <url-map> --path /index.html`).

## Rollout order

1. Deploy the API with cookie support and `SESSION_SECRET` set.
2. Check `curl -i -X POST https://api.example.com/api/v1/session` returns 204 with `Set-Cookie: fm_session=...; HttpOnly; Secure; SameSite=Lax`.
3. Set the GitHub variables and run the workflow (`workflow_dispatch` or a push to `main`).
4. Open the site, create a room, refresh a deep link.
5. Retire the old nginx web container.

## Rollback

Run the workflow with `workflow_dispatch` on the previous good commit (choose that ref in the Actions UI). It rebuilds and uploads that commit; `index.html` is replaced last. To roll back the API, redeploy the previous image; browsers with a valid cookie keep working because the cookie format is unchanged between API versions that support it.

## Rotating SESSION_SECRET

Changing `SESSION_SECRET` invalidates every cookie. Browsers get `401`, request a new session and retry once, so users see no error.
