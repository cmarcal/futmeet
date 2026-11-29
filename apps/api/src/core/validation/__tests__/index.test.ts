import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { z } from 'zod';
import { createErrorHandler } from '@core/error/index.js';
import { createLogger } from '@core/logger/index.js';
import { addPlayerBodySchema, idSchema } from '@futmeet/shared/schemas';
import { validate } from '../index.js';

const silent = createLogger('error', { error: () => undefined } as unknown as Console);

const build = () => {
  const app = new Hono();
  app.onError(createErrorHandler(silent) as never);
  app.get('/:id', validate('param', z.object({ id: idSchema })), (c) => c.text('ok'));
  app.get('/q/search', validate('query', z.object({ page: z.coerce.number().int().min(1) })), (c) =>
    c.text('ok')
  );
  app.post('/', validate('json', addPlayerBodySchema), (c) => c.text('ok'));
  return app;
};

const post = (body: string) =>
  build().request('/', { method: 'POST', headers: { 'content-type': 'application/json' }, body });

describe('validate', () => {
  it('passes valid params and body through', async () => {
    expect((await build().request(`/${'a'.repeat(21)}`)).status).toBe(200);
    expect((await post('{"name":"Ana"}')).status).toBe(200);
  });

  it('answers 400 VALIDATION_ERROR naming the failing param', async () => {
    const res = await build().request('/short');
    expect(res.status).toBe(400);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(body.message).toMatch(/^params\/id /);
  });

  it('answers 400 VALIDATION_ERROR naming the failing body field', async () => {
    const res = await post('{"name":""}');
    expect(res.status).toBe(400);
    expect(((await res.json()) as Record<string, unknown>).message).toMatch(/^body\/name /);
  });

  it('answers 400 VALIDATION_ERROR when the body is not an object', async () => {
    const res = await post('"text"');
    expect(res.status).toBe(400);
    expect(((await res.json()) as Record<string, unknown>).code).toBe('VALIDATION_ERROR');
  });

  it('answers 400 VALIDATION_ERROR for malformed JSON', async () => {
    const res = await post('{not json');
    expect(res.status).toBe(400);
    expect(((await res.json()) as Record<string, unknown>).code).toBe('VALIDATION_ERROR');
  });

  it('answers 400 VALIDATION_ERROR when a body route gets no body', async () => {
    const res = await build().request('/', { method: 'POST' });
    expect(res.status).toBe(400);
  });

  it('validates query strings and names the failing key', async () => {
    expect((await build().request('/q/search?page=2')).status).toBe(200);
    const res = await build().request('/q/search?page=0');
    expect(res.status).toBe(400);
    expect(((await res.json()) as Record<string, unknown>).message).toMatch(/^query\/page /);
  });
});
