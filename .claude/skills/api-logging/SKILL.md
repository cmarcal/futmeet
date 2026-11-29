---
name: api-logging
description: Use when adding log statements to the API, choosing the right log level, or configuring logging for dev vs production.
---

# API Logging

## Overview
The API uses a small JSON logger (`src/core/logger/index.ts`, `createLogger(level)`): one JSON line per entry, no worker threads or transports, so it runs unchanged on Node and on Cloudflare Workers. Pino and pino-pretty were removed with Fastify (ADR 20261128-015). The `requestContext` middleware logs one `request completed` line per request with `requestId`, method, route, path, status and `durationMs`; secrets, cookies and keys are redacted by key name, so manual logging is only needed for business events and errors.

## Where the logger comes from
The entry (`src/server.ts` or `src/worker.ts`) calls `createLogger(LOG_LEVEL)` and passes it into `createApp({ logger, ... })`. Core middleware receives it as a parameter; there is no global logger to import.

| Context | Use |
|---|---|
| Middleware or core handler | The `logger` argument it was built with; include `requestId: c.get('requestId')` |
| Standalone script (migration) | `console` or `createLogger()` from `@core/logger/index.js` |

## Log Levels
| Level | When to use |
|---|---|
| `error` | Unexpected failures caught by the error handler |
| `warn` | Degraded state that doesn't stop the request |
| `info` | Business events worth tracking in production (e.g. game started) |
| `debug` | Developer detail, filtered out in production (written with `console.log`) |

Default level is `info`. Override with `LOG_LEVEL=debug`.

## Adding a Manual Log
```typescript
logger.info({ requestId: c.get('requestId'), roomId }, 'game started');
logger.error({ err, requestId: c.get('requestId') }, 'Readiness check failed');
```
`err` values that are `Error` instances are serialized to `{ name, message, stack }`.

## Common Mistakes
- **`console.log` in request code**: loses the structured format and `requestId`
- **Logging at `info` in a hot path**: use `debug` for high-frequency events
- **Logging sensitive data**: never log passwords, tokens, cookies or PII; the logger masks values of keys named like authorization, cookie, api key, secret, token, password or database url (depth 6), but not free-text messages or other keys
- **Top-level I/O in the logger module**: it must stay side-effect free for Workers
