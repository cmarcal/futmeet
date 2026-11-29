import { afterEach, describe, expect, it, vi } from 'vitest';

const load = async () => {
  vi.resetModules();
  return (await import('../knexConfig.js')).knexConfig;
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('knexConfig', () => {
  it('uses DATABASE_URL as the connection', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('DATABASE_URL', 'postgresql://postgres:password@localhost:5432/futmeet');
    expect((await load()).connection).toBe('postgresql://postgres:password@localhost:5432/futmeet');
  });

  it('refuses a default-password URL in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DATABASE_URL', 'postgresql://postgres:password@h/db?sslmode=require');
    await expect(load()).rejects.toThrow('default password');
  });

  it('lets ENVIRONMENT win over the legacy NODE_ENV', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('ENVIRONMENT', 'production');
    vi.stubEnv('DATABASE_URL', 'postgresql://postgres:password@h/db?sslmode=require');
    await expect(load()).rejects.toThrow('default password');
  });

  it('refuses a URL without TLS in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DATABASE_URL', 'postgresql://app:x9y8z7@h/db');
    await expect(load()).rejects.toThrow('sslmode');
  });

  it('does not throw when DATABASE_URL is unset', async () => {
    vi.stubEnv('DATABASE_URL', undefined);
    expect((await load()).connection).toBeUndefined();
  });
});
