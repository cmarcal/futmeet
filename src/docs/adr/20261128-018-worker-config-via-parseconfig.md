# Worker configuration through a validated Env, not process.env

* Status: accepted
* Date: 2026-11-28
* Branch/PR: refactor/fm-100 (issue #100, epic #93)

## Context and Problem Statement

`config.ts` built a module-level `config` from `process.env` at import time and threw when a value was missing. On Workers, configuration arrives on the per-request `env` object, and module top-level code must not do work that can fail. The Postgres code and the Node entry (`src/server.ts`, used by local dev, tests and the Docker deploy) still exist until the D1 issues, so they must keep working in the meantime.

## Decision Outcome

* **`Env` type and `parseConfig(env)`** in `core/config`. A Zod schema validates the raw `env`, applies defaults and returns the `AppConfig`. The result is memoized in module scope, so it is computed once per isolate on the first request; only success is cached, so a bad value keeps failing every request and recovers when fixed. Nothing runs at import time.
* **Rules and messages unchanged.** Missing variables, the 32-character `SESSION_SECRET` minimum (now in the schema, unconditional) and the production placeholder and length rules (`assertProductionSecret`, `assertProductionDatabaseUrl`) keep their texts. Failures become a `ConfigError` carrying `{ variable, message }` issues. Messages name the variable and the rule, never the value.
* **Failure is a 500, not a crash.** The Worker catches `ConfigError` on the request, logs `Invalid configuration` with the variable names and rules, and answers `500 {"code":"INTERNAL_ERROR"}`. The lazy middleware from #99 (`assertSecretsOnce`) is gone because `parseConfig` now owns the production secret rules; the Node entry still fails fast at startup by calling `parseConfig`.
* **`ENVIRONMENT` replaces `NODE_ENV`** (`development` default, `test`, `preview`, `production`; anything else is rejected). The `Secure` cookie flag and the production rules key off it. `PORT` is read by the Node entry only and is not part of `Env`.
* **One `process.env` reader.** `src/nodeEnv.ts` builds an `Env`-like object for `server.ts` and the Knex scripts, loads `.dev.vars` with `process.loadEnvFile` (variables already set, for example by Docker, win), and maps the legacy `NODE_ENV` that docker-compose still sets. This is the documented exception to "no `process.env` in `apps/api/src`"; `envDocs.test.ts` fails if any other source file reads it. `--env-file` is gone from the npm scripts because of it. The adapter is deleted with the Node entry.
* **Where values live.** Non-secret vars in `wrangler.toml` (`[vars]`, `[env.preview.vars]`, `[env.production.vars]`, repeated because Wrangler does not inherit them), secrets with `wrangler secret put`, local values in `.dev.vars` (gitignored) with `.dev.vars.example` as the documented template. `.env.example` shrinks to a Docker-only note until the Docker artifacts are removed. `envDocs.test.ts` checks the example, the README table, the `wrangler.toml` vars and the `Env` type against each other.
* **Transitional settings stay.** `DATABASE_URL` (Postgres), `TRUST_PROXY` and `RATE_LIMIT_*` remain on `Env` until D1 (#96/#97) and the rate limiting binding (#98) remove them. Bindings `DB` and `ASSETS` are declared as opaque optional members and get real types when they are used, to avoid pulling `@cloudflare/workers-types` globals into a package that also type-checks against Node.

## Consequences

* A misconfigured deploy returns 500 with a log line naming the variable instead of failing to boot; the owner sees it in `wrangler tail`.
* The preview and production domains in `wrangler.toml` are placeholders until the deploy issue.
* Behavior change for Node: `NODE_ENV=production` still works through the adapter; any other `NODE_ENV` value (for example `staging`) is now rejected instead of being treated as non-production.
