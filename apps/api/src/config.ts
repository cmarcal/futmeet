import { assertProductionDatabaseUrl } from '@core/framework/postgres/databaseUrl.js';
import { assertProductionApiKey, assertProductionSecret } from '@core/security/apiKey.js';

const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

const positiveIntEnv = (name: string, fallback: number): number => {
  const parsed = parseInt(process.env[name] ?? '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const nodeEnv = process.env['NODE_ENV'] ?? 'development';
const databaseUrl = requireEnv('DATABASE_URL');
assertProductionDatabaseUrl(databaseUrl, nodeEnv);
const sessionSecret = requireEnv('SESSION_SECRET');
if (sessionSecret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');
assertProductionSecret('SESSION_SECRET', sessionSecret, nodeEnv, 32);

const apiKey = requireEnv('API_KEY');
assertProductionApiKey(apiKey, nodeEnv);

export const config = {
  // Requests per minute per client IP: every route except /health, and creation routes.
  rateLimitMax: positiveIntEnv('RATE_LIMIT_MAX', 120),
  rateLimitCreateMax: positiveIntEnv('RATE_LIMIT_CREATE_MAX', 10),
  // Requests per minute per client IP for POST /session, the only unauthenticated write.
  rateLimitSessionMax: positiveIntEnv('RATE_LIMIT_SESSION_MAX', 10),
  sessionSecret,
  sessionTtlSeconds: positiveIntEnv('SESSION_TTL_SECONDS', 2592000),
  port: parseInt(process.env['PORT'] ?? '3001', 10),
  nodeEnv,
  databaseUrl,
  corsOrigins: (process.env['ALLOWED_ORIGINS'] ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0),
  // true only behind a reverse proxy that overwrites X-Forwarded-For; otherwise clients can spoof their IP.
  trustProxy: process.env['TRUST_PROXY'] === 'true',
  apiKey,
} as const;
