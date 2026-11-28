import { describe, it, expect, vi } from 'vitest';

vi.mock('@/config.js', () => ({ config: { rateLimitMax: 7, rateLimitCreateMax: 3 } }));

import { globalRateLimit, createRateLimit, isHealthPath } from '../rate-limit.js';

describe('rate-limit budgets', () => {
  it('takes the global budget from config with a one minute window', () => {
    expect(globalRateLimit).toEqual({ max: 7, timeWindow: 60_000 });
  });

  it('takes the creation budget from config with a one minute window', () => {
    expect(createRateLimit).toEqual({ max: 3, timeWindow: 60_000 });
  });
});

describe('isHealthPath', () => {
  it('matches /health variants', () => {
    expect(isHealthPath('/health')).toBe(true);
    expect(isHealthPath('/health/')).toBe(true);
    expect(isHealthPath('/health?x=1')).toBe(true);
    expect(isHealthPath('/ready')).toBe(true);
    expect(isHealthPath('/ready/')).toBe(true);
    expect(isHealthPath('/ready?x=1')).toBe(true);
    expect(isHealthPath('/readyz')).toBe(false);
  });

  it('rejects other paths', () => {
    expect(isHealthPath('/api/v1/rooms')).toBe(false);
    expect(isHealthPath('/healthz')).toBe(false);
  });
});
