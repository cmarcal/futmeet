import { describe, it, expect } from 'vitest';
import { buildConfig } from '../index.js';

const env = {
  DATABASE_URL: 'postgresql://x',
  API_KEY: 'k',
  SESSION_SECRET: 's'.repeat(32),
};

describe('buildConfig', () => {
  it('reads from the given source instead of process.env, with defaults', () => {
    expect(buildConfig(env)).toMatchObject({
      databaseUrl: 'postgresql://x',
      apiKey: 'k',
      nodeEnv: 'development',
      rateLimitMax: 120,
      rateLimitCreateMax: 10,
      rateLimitSessionMax: 10,
      sessionTtlSeconds: 2592000,
      port: 3001,
      trustProxy: false,
      corsOrigins: ['http://localhost:5173'],
    });
  });

  it('parses overrides, including the origin list and TRUST_PROXY', () => {
    const config = buildConfig({
      ...env,
      PORT: '4000',
      TRUST_PROXY: 'true',
      ALLOWED_ORIGINS: 'https://a.example, https://b.example,',
      RATE_LIMIT_MAX: '5',
    });
    expect(config.port).toBe(4000);
    expect(config.trustProxy).toBe(true);
    expect(config.corsOrigins).toEqual(['https://a.example', 'https://b.example']);
    expect(config.rateLimitMax).toBe(5);
  });

  it('throws when a required variable is missing', () => {
    expect(() => buildConfig({ ...env, DATABASE_URL: undefined })).toThrow(
      'Missing required environment variable: DATABASE_URL'
    );
  });

  it('rejects a short SESSION_SECRET', () => {
    expect(() => buildConfig({ ...env, SESSION_SECRET: 'short' })).toThrow(
      'SESSION_SECRET must be at least 32 characters'
    );
  });

  it('leaves production secret rules to the lazy security check', () => {
    expect(() =>
      buildConfig({
        ...env,
        NODE_ENV: 'production',
        API_KEY: 'change-me',
        DATABASE_URL: 'postgresql://u:p4ssw0rdXyz9@db.example/futmeet?sslmode=require',
      })
    ).not.toThrow();
  });
});
