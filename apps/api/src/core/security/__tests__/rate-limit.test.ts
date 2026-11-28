import { describe, it, expect, vi } from 'vitest';

vi.mock('@/config.js', () => ({
  config: {
    rateLimitMax: 7,
    rateLimitCreateMax: 3,
    rateLimitSessionMax: 5,
    sessionSecret: 's'.repeat(32),
  },
}));

import {
  globalRateLimit,
  createRateLimit,
  sessionRateLimit,
  isHealthPath,
  isReadyPath,
  isSessionPath,
  rateLimitKey,
} from '../rate-limit.js';
import { createSessionCookieValue } from '../session.js';

const requestWith = (cookie: string | undefined, ip = '1.2.3.4') =>
  ({ headers: cookie === undefined ? {} : { cookie }, ip }) as never;

describe('rate-limit budgets', () => {
  it('takes the global budget from config with a one minute window', () => {
    expect(globalRateLimit).toEqual({ max: 7, timeWindow: 60_000 });
  });

  it('takes the creation budget from config with a one minute window', () => {
    expect(createRateLimit).toMatchObject({ max: 3, timeWindow: 60_000 });
    expect(createRateLimit.keyGenerator(requestWith('fm_session=x', '8.8.8.8'))).toBe('8.8.8.8');
  });

  it('takes the session budget from config and keys on the IP', () => {
    expect(sessionRateLimit).toMatchObject({ max: 5, timeWindow: 60_000 });
    expect(sessionRateLimit.keyGenerator(requestWith('fm_session=x', '9.9.9.9'))).toBe('9.9.9.9');
  });
});

describe('rateLimitKey', () => {
  it('uses the session id for a valid cookie', () => {
    const value = createSessionCookieValue('s'.repeat(32), 60);
    expect(rateLimitKey(requestWith(`fm_session=${value}`))).toBe(`session:${value.split('.')[0]}`);
  });

  it('falls back to the IP without a cookie', () => {
    expect(rateLimitKey(requestWith(undefined))).toBe('1.2.3.4');
  });

  it('falls back to the IP for an invalid or foreign-signed cookie', () => {
    const foreign = createSessionCookieValue('o'.repeat(32), 60);
    expect(rateLimitKey(requestWith('fm_session=garbage'))).toBe('1.2.3.4');
    expect(rateLimitKey(requestWith(`fm_session=${foreign}`))).toBe('1.2.3.4');
  });
});

describe('isHealthPath', () => {
  it('matches /health variants', () => {
    expect(isHealthPath('/health')).toBe(true);
    expect(isHealthPath('/health/')).toBe(true);
    expect(isHealthPath('/health?x=1')).toBe(true);
  });

  it('rejects other paths', () => {
    expect(isHealthPath('/api/v1/rooms')).toBe(false);
    expect(isHealthPath('/healthz')).toBe(false);
  });
});

describe('isReadyPath', () => {
  it('matches /ready variants', () => {
    expect(isReadyPath('/ready')).toBe(true);
    expect(isReadyPath('/ready/')).toBe(true);
    expect(isReadyPath('/ready?x=1')).toBe(true);
  });

  it('rejects other paths', () => {
    expect(isReadyPath('/readyz')).toBe(false);
    expect(isReadyPath('/health')).toBe(false);
  });
});

describe('isSessionPath', () => {
  it('matches the session route with or without slash or query', () => {
    expect(isSessionPath('/api/v1/session')).toBe(true);
    expect(isSessionPath('/api/v1/session/')).toBe(true);
    expect(isSessionPath('/api/v1/session?x=1')).toBe(true);
  });

  it('rejects other paths', () => {
    expect(isSessionPath('/api/v1/sessions')).toBe(false);
    expect(isSessionPath('/api/v1/rooms')).toBe(false);
  });
});
