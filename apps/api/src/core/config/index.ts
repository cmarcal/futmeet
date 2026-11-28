import { assertProductionDatabaseUrl } from '@core/framework/postgres/databaseUrl.js';
import { assertProductionApiKey, assertProductionSecret } from '@core/security/apiKey.js';

export type EnvSource = Record<string, string | undefined>;

const requireEnv = (env: EnvSource, name: string): string => {
  const value = env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

const positiveIntEnv = (env: EnvSource, name: string, fallback: number): number => {
  const parsed = parseInt(env[name] ?? '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

/** Pure: reads from the given source, so Node (`process.env`) and Workers (bindings) share one definition. */
export const buildConfig = (env: EnvSource) => {
  const nodeEnv = env['NODE_ENV'] ?? 'development';
  const databaseUrl = requireEnv(env, 'DATABASE_URL');
  assertProductionDatabaseUrl(databaseUrl, nodeEnv);
  const sessionSecret = requireEnv(env, 'SESSION_SECRET');
  if (sessionSecret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');
  assertProductionSecret('SESSION_SECRET', sessionSecret, nodeEnv, 32);

  const apiKey = requireEnv(env, 'API_KEY');
  assertProductionApiKey(apiKey, nodeEnv);

  return {
    // Requests per minute per client IP: every route except /health, and creation routes.
    rateLimitMax: positiveIntEnv(env, 'RATE_LIMIT_MAX', 120),
    rateLimitCreateMax: positiveIntEnv(env, 'RATE_LIMIT_CREATE_MAX', 10),
    // Requests per minute per client IP for POST /session, the only unauthenticated write.
    rateLimitSessionMax: positiveIntEnv(env, 'RATE_LIMIT_SESSION_MAX', 10),
    sessionSecret,
    sessionTtlSeconds: positiveIntEnv(env, 'SESSION_TTL_SECONDS', 2592000),
    port: parseInt(env['PORT'] ?? '3001', 10),
    nodeEnv,
    databaseUrl,
    corsOrigins: (env['ALLOWED_ORIGINS'] ?? 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
    // true only behind a reverse proxy that overwrites X-Forwarded-For; otherwise clients can spoof their IP.
    trustProxy: env['TRUST_PROXY'] === 'true',
    apiKey,
  } as const;
};

export type AppConfig = ReturnType<typeof buildConfig>;
