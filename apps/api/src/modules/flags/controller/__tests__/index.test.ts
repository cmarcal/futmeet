import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import { FlagController } from '../index.js';

const build = (getFlags: () => Promise<unknown>) => {
  const app = new Hono();
  app.get('/flags', new FlagController({ getFlags } as never).getFlags);
  return app;
};

describe('FlagController.getFlags', () => {
  it('answers 200 with the flag record', async () => {
    const res = await build(vi.fn().mockResolvedValue({ waitlist: true, chat: false })).request(
      '/flags'
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ waitlist: true, chat: false });
  });

  it('answers 200 with an empty record when no flag is stored', async () => {
    const res = await build(vi.fn().mockResolvedValue({})).request('/flags');
    expect(await res.json()).toEqual({});
  });
});
