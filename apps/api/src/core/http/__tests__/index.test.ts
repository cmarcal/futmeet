import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { clientIp, type AppEnv } from '../index.js';

const ipOf = async (
  trustProxy: boolean,
  headers: Record<string, string>,
  env?: unknown
): Promise<string> => {
  const app = new Hono<AppEnv>();
  app.get('/', (c) => c.text(clientIp(c, trustProxy)));
  return (await app.request('/', { headers }, env as never)).text();
};

describe('clientIp', () => {
  const env = { incoming: { socket: { remoteAddress: '10.0.0.9' } } };

  it('uses the socket address and ignores forwarding headers without a trusted proxy', async () => {
    expect(await ipOf(false, { 'x-forwarded-for': '1.1.1.1' }, env)).toBe('10.0.0.9');
  });

  it('falls back to "unknown" without a socket address', async () => {
    expect(await ipOf(false, {})).toBe('unknown');
  });

  it('prefers cf-connecting-ip behind a trusted proxy', async () => {
    expect(await ipOf(true, { 'cf-connecting-ip': '2.2.2.2', 'x-forwarded-for': '1.1.1.1' })).toBe(
      '2.2.2.2'
    );
  });

  it('uses the first x-forwarded-for entry behind a trusted proxy', async () => {
    expect(await ipOf(true, { 'x-forwarded-for': '1.1.1.1, 3.3.3.3' })).toBe('1.1.1.1');
  });

  it('falls back to the socket address when a trusted proxy sent no header', async () => {
    expect(await ipOf(true, {}, env)).toBe('10.0.0.9');
  });
});
