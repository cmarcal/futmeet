import { z } from 'zod';
import type { D1Database } from '@core/framework/d1/index.js';
import { assertProductionApiKey, assertProductionSessionSecret } from '@core/security/apiKey.js';

/**
 * Everything the Worker receives on `env`: plain-text vars, secrets and bindings.
 * Keep in sync with `wrangler.toml` and `.dev.vars.example`; `src/__tests__/envDocs.test.ts` enforces it.
 *
 * Bindings are opaque here until the issues that use them land (rate limiters in #98).
 * `TRUST_PROXY` and the `RATE_LIMIT_*` vars are transitional and leave with the in-memory limiter.
 */
export interface Env {
  /** D1 binding, required. The Node entry passes an adapter over `node:sqlite` (see `nodeSqlite.ts`). */
  DB: D1Database;
  /** Static assets binding (not used yet). */
  ASSETS?: unknown;
  SESSION_SECRET: string;
  API_KEY: string;
  ALLOWED_ORIGINS?: string;
  SESSION_TTL_SECONDS?: string;
  /** development | test | preview | production. Replaces NODE_ENV. */
  ENVIRONMENT?: string;
  LOG_LEVEL?: string;
  RATE_LIMIT_MAX?: string;
  RATE_LIMIT_CREATE_MAX?: string;
  RATE_LIMIT_SESSION_MAX?: string;
  TRUST_PROXY?: string;
}

/** What `parseConfig` accepts: a Worker `env` (or an equivalent object) that may be incomplete. */
export type RawEnv = Readonly<Partial<Env>>;

const isD1Database = (value: unknown): value is D1Database =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as D1Database).prepare === 'function' &&
  typeof (value as D1Database).batch === 'function';

const ENVIRONMENTS = ['development', 'test', 'preview', 'production'] as const;

const required = (name: string, minLength = 1, tooShort?: string) => {
  const missing = `Missing required environment variable: ${name}`;
  const base = z.string({ error: missing }).min(1, { error: missing, abort: true });
  return tooShort ? base.min(minLength, tooShort) : base;
};

const positiveInt = (fallback: number) =>
  z
    .string()
    .optional()
    .transform((value) => {
      const parsed = parseInt(value ?? '', 10);
      return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
    });

const originList = z
  .string()
  .optional()
  .transform((value) =>
    (value ?? 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0)
  );

// Messages name the variable and the rule, never the value.
const schema = z
  .object({
    ENVIRONMENT: z
      .enum(ENVIRONMENTS, { error: `ENVIRONMENT must be one of: ${ENVIRONMENTS.join(', ')}` })
      .default('development'),
    DB: z.custom<D1Database>(isD1Database, { error: 'Missing required binding: DB' }),
    SESSION_SECRET: required('SESSION_SECRET', 32, 'SESSION_SECRET must be at least 32 characters'),
    API_KEY: required('API_KEY'),
    SESSION_TTL_SECONDS: positiveInt(2592000),
    RATE_LIMIT_MAX: positiveInt(120),
    RATE_LIMIT_CREATE_MAX: positiveInt(10),
    RATE_LIMIT_SESSION_MAX: positiveInt(10),
    ALLOWED_ORIGINS: originList,
    TRUST_PROXY: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    // Production rules (placeholder detection, minimum lengths), ADR 20260406-005 and -012.
    const checks: [string, () => void][] = [
      [
        'SESSION_SECRET',
        () => assertProductionSessionSecret(value.SESSION_SECRET, value.ENVIRONMENT),
      ],
      ['API_KEY', () => assertProductionApiKey(value.API_KEY, value.ENVIRONMENT)],
    ];
    for (const [name, check] of checks) {
      try {
        check();
      } catch (err) {
        ctx.addIssue({
          code: 'custom',
          path: [name],
          message: err instanceof Error ? err.message : `${name} is invalid`,
        });
      }
    }
  })
  .transform((value) => ({
    environment: value.ENVIRONMENT,
    sessionSecret: value.SESSION_SECRET,
    apiKey: value.API_KEY,
    sessionTtlSeconds: value.SESSION_TTL_SECONDS,
    // Requests per minute per client IP: every route except /health, and creation routes.
    rateLimitMax: value.RATE_LIMIT_MAX,
    rateLimitCreateMax: value.RATE_LIMIT_CREATE_MAX,
    // Requests per minute per client IP for POST /session, the only unauthenticated write.
    rateLimitSessionMax: value.RATE_LIMIT_SESSION_MAX,
    corsOrigins: value.ALLOWED_ORIGINS,
    // true only where the platform sets the client IP header; otherwise clients can spoof their IP.
    trustProxy: value.TRUST_PROXY === 'true',
  }));

export type AppConfig = z.output<typeof schema>;

export interface ConfigIssue {
  /** Name of the offending variable. */
  variable: string;
  /** Rule that failed; never contains the value. */
  message: string;
}

/** Invalid configuration. `message` and `issues` name variables and rules only, never values. */
export class ConfigError extends Error {
  readonly issues: readonly ConfigIssue[];

  constructor(issues: readonly ConfigIssue[]) {
    super(issues.map((issue) => issue.message).join('; '));
    this.name = 'ConfigError';
    this.issues = issues;
  }
}

/** Pure and unmemoized. Throws `ConfigError`. */
export const buildConfig = (env: RawEnv): AppConfig => {
  const result = schema.safeParse(env);
  if (result.success) return result.data;
  throw new ConfigError(
    result.error.issues.map((issue) => ({
      variable: String(issue.path[0] ?? 'unknown'),
      message: issue.message,
    }))
  );
};

// Module scope lives for the isolate (Workers) or the process (Node). Only success is cached, so a bad
// value keeps failing every request instead of serving traffic. Nothing runs at import time.
let cached: AppConfig | undefined;

/** Validates `env` once per isolate and returns the same config afterwards (later `env` values are ignored). */
export const parseConfig = (env: RawEnv): AppConfig => {
  cached ??= buildConfig(env);
  return cached;
};

export const resetConfigCache = (): void => {
  cached = undefined;
};
