import { describe, it, expect, beforeEach } from 'vitest';
import { ConfigError, buildConfig, parseConfig, resetConfigCache } from '../index.js';

const env = {
  API_KEY: 'k',
  SESSION_SECRET: 's'.repeat(32),
};

const production = {
  ENVIRONMENT: 'production',
  API_KEY: 'k3Jx9vQ2mT8wLp0RzY4nBc7HdFa1UeSg',
  SESSION_SECRET: 'Zq8Lm2Vx7Rt4Nw9Bc6Hd3Fa1UeSgK5Jy',
};

const failure = (input: Parameters<typeof buildConfig>[0]): ConfigError => {
  try {
    buildConfig(input);
  } catch (err) {
    return err as ConfigError;
  }
  throw new Error('expected buildConfig to throw');
};

describe('buildConfig', () => {
  it('reads from the given source and applies defaults', () => {
    expect(buildConfig(env)).toEqual({
      environment: 'development',
      apiKey: 'k',
      sessionSecret: 's'.repeat(32),
      sessionTtlSeconds: 2592000,
      trustProxy: false,
      corsOrigins: ['http://localhost:5173'],
    });
  });

  it('parses overrides, including the origin list and TRUST_PROXY', () => {
    const config = buildConfig({
      ...env,
      ENVIRONMENT: 'preview',
      TRUST_PROXY: 'true',
      ALLOWED_ORIGINS: 'https://a.example, https://b.example,',
      SESSION_TTL_SECONDS: '60',
    });
    expect(config.environment).toBe('preview');
    expect(config.trustProxy).toBe(true);
    expect(config.corsOrigins).toEqual(['https://a.example', 'https://b.example']);
    expect(config.sessionTtlSeconds).toBe(60);
  });

  it('ignores the removed RATE_LIMIT_* variables', () => {
    const config = buildConfig({ ...env, RATE_LIMIT_MAX: '5' } as never);
    expect(config).not.toHaveProperty('rateLimitMax');
  });

  it('enables trustProxy only for the exact value "true"', () => {
    expect(buildConfig({ ...env, TRUST_PROXY: '1' }).trustProxy).toBe(false);
  });

  it('falls back to the default on invalid or non-positive numbers', () => {
    const config = buildConfig({
      ...env,
      SESSION_TTL_SECONDS: 'abc',
    });
    expect(config.sessionTtlSeconds).toBe(2592000);
  });

  it('reports each missing required variable by name', () => {
    const err = failure({});
    expect(err).toBeInstanceOf(ConfigError);
    expect(err.issues.map((issue) => issue.variable).sort()).toEqual(['API_KEY', 'SESSION_SECRET']);
    expect(err.message).toContain('Missing required environment variable: API_KEY');
  });

  it('treats an empty value as missing', () => {
    expect(failure({ ...env, API_KEY: '' }).message).toBe(
      'Missing required environment variable: API_KEY'
    );
  });

  it('rejects a short SESSION_SECRET without echoing it', () => {
    const err = failure({ ...env, SESSION_SECRET: 'short-secret-value' });
    expect(err.message).toBe('SESSION_SECRET must be at least 32 characters');
    expect(err.message).not.toContain('short-secret-value');
  });

  it('rejects an unknown ENVIRONMENT without echoing it', () => {
    const err = failure({ ...env, ENVIRONMENT: 'staging-x' });
    expect(err.issues[0]?.variable).toBe('ENVIRONMENT');
    expect(err.message).toContain('ENVIRONMENT must be one of');
    expect(err.message).not.toContain('staging-x');
  });

  it('accepts real production secrets', () => {
    expect(buildConfig(production).environment).toBe('production');
  });

  it('rejects placeholder or short production secrets, naming the variable only', () => {
    const placeholder = failure({ ...production, API_KEY: 'change-me-in-production' });
    expect(placeholder.issues).toEqual([
      { variable: 'API_KEY', message: expect.stringContaining('placeholder') },
    ]);
    expect(placeholder.message).not.toContain('change-me-in-production');
    expect(failure({ ...production, API_KEY: 'short' }).message).toContain('too short');
    expect(failure({ ...production, SESSION_SECRET: 'change-me'.repeat(5) }).issues[0]).toEqual({
      variable: 'SESSION_SECRET',
      message: expect.stringContaining('placeholder'),
    });
  });

  it('does not apply production rules to other environments', () => {
    expect(() => buildConfig({ ...env, API_KEY: 'change-me' })).not.toThrow();
    expect(() =>
      buildConfig({ ...env, ENVIRONMENT: 'preview', API_KEY: 'change-me' })
    ).not.toThrow();
  });

  it('ignores a leftover DATABASE_URL: the app no longer reads it', () => {
    expect(buildConfig({ ...env, DATABASE_URL: 'postgresql://x' } as never)).not.toHaveProperty(
      'databaseUrl'
    );
  });
});

describe('buildConfig Google client', () => {
  const google = {
    GOOGLE_CLIENT_ID: ' id ',
    GOOGLE_CLIENT_SECRET: 'secret',
    GOOGLE_REDIRECT_URI: 'https://x.test/api/v1/auth/google/callback',
  };

  it('is undefined when none of the three is set, or all are blank', () => {
    expect(buildConfig(env).google).toBeUndefined();
    expect(
      buildConfig({
        ...env,
        GOOGLE_CLIENT_ID: '',
        GOOGLE_CLIENT_SECRET: ' ',
        GOOGLE_REDIRECT_URI: '',
      }).google
    ).toBeUndefined();
  });

  it('is built, trimmed, when all three are set', () => {
    expect(buildConfig({ ...env, ...google }).google).toEqual({
      clientId: 'id',
      clientSecret: 'secret',
      redirectUri: 'https://x.test/api/v1/auth/google/callback',
    });
  });

  it('rejects a partial setup, naming the variables and never the values', () => {
    const { GOOGLE_REDIRECT_URI: _omitted, ...partial } = google;
    const error = failure({ ...env, ...partial });
    expect(error.issues).toEqual([
      {
        variable: 'GOOGLE_CLIENT_ID',
        message:
          'GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI must be set together',
      },
    ]);
    expect(error.message).not.toContain('secret');
  });
});

describe('parseConfig', () => {
  beforeEach(() => {
    resetConfigCache();
  });

  it('returns the same config object for every call in the isolate', () => {
    const first = parseConfig(env);
    expect(parseConfig({ ...env, API_KEY: 'ignored-after-first-parse' })).toBe(first);
  });

  it('does not cache a failure, so a later valid env succeeds', () => {
    expect(() => parseConfig({})).toThrow(ConfigError);
    expect(parseConfig(env).apiKey).toBe('k');
  });

  it('parses again after the cache is reset', () => {
    parseConfig(env);
    resetConfigCache();
    expect(parseConfig({ ...env, API_KEY: 'second' }).apiKey).toBe('second');
  });
});
