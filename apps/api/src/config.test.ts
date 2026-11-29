import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

const load = async () => {
  vi.resetModules();
  return (await import('./config.js')).config;
};

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'postgresql://x');
  vi.stubEnv('API_KEY', 'k');
  vi.stubEnv('SESSION_SECRET', 's'.repeat(32));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('config', () => {
  it('throws when a required variable is missing', async () => {
    vi.stubEnv('API_KEY', '');
    await expect(load()).rejects.toThrow('Missing required environment variable: API_KEY');
  });

  it('throws when SESSION_SECRET is missing or shorter than 32 characters', async () => {
    vi.stubEnv('SESSION_SECRET', '');
    await expect(load()).rejects.toThrow('Missing required environment variable: SESSION_SECRET');
    vi.stubEnv('SESSION_SECRET', 'x'.repeat(31));
    await expect(load()).rejects.toThrow('SESSION_SECRET must be at least 32 characters');
  });

  it('reads the session settings and applies defaults', async () => {
    vi.stubEnv('SESSION_TTL_SECONDS', undefined);
    vi.stubEnv('RATE_LIMIT_SESSION_MAX', undefined);
    const defaults = await load();
    expect(defaults.sessionSecret).toBe('s'.repeat(32));
    expect(defaults.sessionTtlSeconds).toBe(2592000);
    expect(defaults.rateLimitSessionMax).toBe(10);
    vi.stubEnv('SESSION_TTL_SECONDS', '60');
    vi.stubEnv('RATE_LIMIT_SESSION_MAX', '3');
    const custom = await load();
    expect(custom.sessionTtlSeconds).toBe(60);
    expect(custom.rateLimitSessionMax).toBe(3);
  });

  it('falls back on invalid session numbers', async () => {
    vi.stubEnv('SESSION_TTL_SECONDS', 'abc');
    vi.stubEnv('RATE_LIMIT_SESSION_MAX', '-1');
    const config = await load();
    expect(config.sessionTtlSeconds).toBe(2592000);
    expect(config.rateLimitSessionMax).toBe(10);
  });

  it('does not judge the API_KEY at load time; the lazy security check does', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv(
      'DATABASE_URL',
      'postgresql://app:s3cr3t-Xk29@db.example.com/futmeet?sslmode=require'
    );
    vi.stubEnv('API_KEY', 'change-me-in-production');
    expect((await load()).apiKey).toBe('change-me-in-production');
  });

  it('accepts a real API_KEY when NODE_ENV=production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv(
      'DATABASE_URL',
      'postgresql://app:s3cr3t-Xk29@db.example.com/futmeet?sslmode=require'
    );
    vi.stubEnv('API_KEY', 'k3Jx9vQ2mT8wLp0RzY4nBc7HdFa1UeSg');
    expect((await load()).apiKey).toBe('k3Jx9vQ2mT8wLp0RzY4nBc7HdFa1UeSg');
  });

  it('applies defaults', async () => {
    vi.stubEnv('PORT', undefined);
    vi.stubEnv('ALLOWED_ORIGINS', undefined);
    vi.stubEnv('TRUST_PROXY', undefined);
    const config = await load();
    expect(config.port).toBe(3001);
    expect(config.corsOrigins).toEqual(['http://localhost:5173']);
    expect(config.trustProxy).toBe(false);
  });

  it('enables trustProxy only for the exact value "true"', async () => {
    vi.stubEnv('TRUST_PROXY', 'true');
    expect((await load()).trustProxy).toBe(true);
    vi.stubEnv('TRUST_PROXY', '1');
    expect((await load()).trustProxy).toBe(false);
  });

  it('reads rate limit overrides and falls back on invalid values', async () => {
    vi.stubEnv('RATE_LIMIT_MAX', '5');
    vi.stubEnv('RATE_LIMIT_CREATE_MAX', '0');
    const config = await load();
    expect(config.rateLimitMax).toBe(5);
    expect(config.rateLimitCreateMax).toBe(10);
  });

  it('uses rate limit defaults when unset', async () => {
    vi.stubEnv('RATE_LIMIT_MAX', undefined);
    vi.stubEnv('RATE_LIMIT_CREATE_MAX', undefined);
    const config = await load();
    expect(config.rateLimitMax).toBe(120);
    expect(config.rateLimitCreateMax).toBe(10);
  });

  it('rejects a default-password or non-TLS DATABASE_URL in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DATABASE_URL', 'postgresql://postgres:password@db/futmeet?sslmode=require');
    await expect(load()).rejects.toThrow('default password');
    vi.stubEnv('DATABASE_URL', 'postgresql://app:x9y8z7@db/futmeet');
    await expect(load()).rejects.toThrow('sslmode');
  });

  it('accepts a managed DATABASE_URL in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DATABASE_URL', 'postgresql://app:x9y8z7@db/futmeet?sslmode=require');
    vi.stubEnv('API_KEY', 'k3Jx9vQ2mT8wLp0RzY4nBc7HdFa1UeSg');
    expect((await load()).nodeEnv).toBe('production');
  });

  it('splits and trims allowed origins', async () => {
    vi.stubEnv('ALLOWED_ORIGINS', ' https://a.com , ,https://b.com');
    expect((await load()).corsOrigins).toEqual(['https://a.com', 'https://b.com']);
  });
});
