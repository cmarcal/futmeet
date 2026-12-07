import { z } from 'zod';
import type { Db } from '@core/framework/d1/index.js';
import { assertProductionApiKey, assertProductionSessionSecret } from '@core/security/apiKey.js';

/** The part of the Workers Rate Limiting binding this app uses. Declared here so `core/config` imports nothing from `rate-limit.ts`. */
export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/**
 * Everything the Worker receives on `env`: plain-text vars, secrets and bindings.
 * Keep in sync with `wrangler.toml` and `.dev.vars.example`; `src/__tests__/envDocs.test.ts` enforces it.
 *
 * `ASSETS` stays opaque until the issue that uses it lands. `TRUST_PROXY` is transitional and leaves
 * with the Node entry.
 */
export interface Env {
  /** D1 binding. The Worker answers 500 on every request when it is missing. */
  DB?: Db;
  /** Static assets binding (not used yet). */
  ASSETS?: unknown;
  SESSION_SECRET: string;
  API_KEY: string;
  ALLOWED_ORIGINS?: string;
  SESSION_TTL_SECONDS?: string;
  /** development | test | preview | production. Replaces NODE_ENV. */
  ENVIRONMENT?: string;
  LOG_LEVEL?: string;
  /** Sentry DSN for error reporting, set as a Worker secret. Unset or blank disables Sentry. */
  SENTRY_DSN?: string;
  TRUST_PROXY?: string;
  /** Google OAuth client for optional sign-in (ADR 20261207-041). All three set together, or none; secrets set with `wrangler secret put`. */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
  /** Rate Limiting bindings, 60 s windows; the budgets are set in `wrangler.toml`. */
  RL_GLOBAL?: RateLimitBinding;
  RL_CREATE?: RateLimitBinding;
  RL_SESSION?: RateLimitBinding;
  RL_READY?: RateLimitBinding;
}

/** What `parseConfig` accepts: a Worker `env` (or an equivalent object) that may be incomplete. */
export type RawEnv = Readonly<Partial<Env>>;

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
    SESSION_SECRET: required('SESSION_SECRET', 32, 'SESSION_SECRET must be at least 32 characters'),
    API_KEY: required('API_KEY'),
    SESSION_TTL_SECONDS: positiveInt(2592000),
    ALLOWED_ORIGINS: originList,
    TRUST_PROXY: z.string().optional(),
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    GOOGLE_REDIRECT_URI: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    const google = [value.GOOGLE_CLIENT_ID, value.GOOGLE_CLIENT_SECRET, value.GOOGLE_REDIRECT_URI];
    const set = google.filter((item) => item !== undefined && item.trim() !== '').length;
    if (set !== 0 && set !== google.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['GOOGLE_CLIENT_ID'],
        message:
          'GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI must be set together',
      });
    }
    // Production rules (placeholder detection, minimum lengths), ADR 20260406-012.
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
    corsOrigins: value.ALLOWED_ORIGINS,
    // true only where the platform sets the client IP header; otherwise clients can spoof their IP.
    trustProxy: value.TRUST_PROXY === 'true',
    // Present only when the whole OAuth client is configured; the auth routes answer 404 without it.
    google:
      value.GOOGLE_CLIENT_ID?.trim() &&
      value.GOOGLE_CLIENT_SECRET?.trim() &&
      value.GOOGLE_REDIRECT_URI?.trim()
        ? {
            clientId: value.GOOGLE_CLIENT_ID.trim(),
            clientSecret: value.GOOGLE_CLIENT_SECRET.trim(),
            redirectUri: value.GOOGLE_REDIRECT_URI.trim(),
          }
        : undefined,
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
