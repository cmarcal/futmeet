import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { z } from 'zod';
import { createErrorHandler } from '@core/error/index.js';
import { createLogger } from '@core/logger/index.js';
import {
  addPlayerBodySchema,
  idSchema,
  playerIdSchema,
  reorderBodySchema,
  validate,
} from '../index.js';

const silent = createLogger('error', { error: () => undefined } as unknown as Console);

const build = () => {
  const app = new Hono();
  app.onError(createErrorHandler(silent) as never);
  app.get('/:id', validate('param', z.object({ id: idSchema })), (c) => c.text('ok'));
  app.post('/', validate('json', addPlayerBodySchema), (c) => c.text('ok'));
  return app;
};

const post = (body: string) =>
  build().request('/', { method: 'POST', headers: { 'content-type': 'application/json' }, body });

describe('schemas', () => {
  it('accepts 21 alphanumeric characters as an id and rejects other lengths and symbols', () => {
    expect(idSchema.safeParse('a'.repeat(21)).success).toBe(true);
    expect(idSchema.safeParse('a'.repeat(22)).success).toBe(false);
    expect(idSchema.safeParse('a'.repeat(20)).success).toBe(false);
    expect(idSchema.safeParse(`${'a'.repeat(20)}-`).success).toBe(false);
  });

  it('accepts UUIDs and rejects anything else for player ids', () => {
    expect(playerIdSchema.safeParse('550e8400-e29b-41d4-a716-446655440000').success).toBe(true);
    expect(playerIdSchema.safeParse('not-a-uuid').success).toBe(false);
  });

  it('bounds name to 1..50 and notes to 500', () => {
    const ok = (value: unknown) => addPlayerBodySchema.safeParse(value).success;
    expect(ok({ name: 'a' })).toBe(true);
    expect(ok({ name: 'a'.repeat(50), notes: 'n'.repeat(500) })).toBe(true);
    expect(ok({ name: '' })).toBe(false);
    expect(ok({ name: 'a'.repeat(51) })).toBe(false);
    expect(ok({ name: 'a', notes: 'n'.repeat(501) })).toBe(false);
    expect(ok({})).toBe(false);
  });

  it('requires non-negative integer indices', () => {
    const ok = (value: unknown) => reorderBodySchema.safeParse(value).success;
    expect(ok({ fromIndex: 0, toIndex: 3 })).toBe(true);
    expect(ok({ fromIndex: -1, toIndex: 3 })).toBe(false);
    expect(ok({ fromIndex: 1.5, toIndex: 3 })).toBe(false);
    expect(ok({ fromIndex: 1 })).toBe(false);
  });
});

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
});
