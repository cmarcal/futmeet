import { describe, it, expect, vi, afterEach } from 'vitest';

const load = async () => {
  vi.resetModules();
  return import('../rate-limit.js');
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('rate-limit config', () => {
  it('uses defaults when env is unset', async () => {
    vi.stubEnv('RATE_LIMIT_MAX', '');
    vi.stubEnv('RATE_LIMIT_CREATE_MAX', '');
    const mod = await load();
    expect(mod.globalRateLimit).toEqual({ max: 120, timeWindow: 60_000 });
    expect(mod.createRateLimit).toEqual({ max: 10, timeWindow: 60_000 });
  });

  it('reads overrides from env', async () => {
    vi.stubEnv('RATE_LIMIT_MAX', '5');
    vi.stubEnv('RATE_LIMIT_CREATE_MAX', '2');
    const mod = await load();
    expect(mod.globalRateLimit.max).toBe(5);
    expect(mod.createRateLimit.max).toBe(2);
  });

  it('falls back on invalid or non-positive values', async () => {
    vi.stubEnv('RATE_LIMIT_MAX', 'abc');
    vi.stubEnv('RATE_LIMIT_CREATE_MAX', '0');
    const mod = await load();
    expect(mod.globalRateLimit.max).toBe(120);
    expect(mod.createRateLimit.max).toBe(10);
  });
});

describe('isHealthPath', () => {
  it('matches /health variants', async () => {
    const { isHealthPath } = await load();
    expect(isHealthPath('/health')).toBe(true);
    expect(isHealthPath('/health/')).toBe(true);
    expect(isHealthPath('/health?x=1')).toBe(true);
  });

  it('rejects other paths', async () => {
    const { isHealthPath } = await load();
    expect(isHealthPath('/api/v1/rooms')).toBe(false);
    expect(isHealthPath('/healthz')).toBe(false);
  });
});
