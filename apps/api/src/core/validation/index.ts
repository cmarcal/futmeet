import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';

export const ID_PATTERN = /^[A-Za-z0-9]{21}$/;

export const idSchema = z.string().regex(ID_PATTERN);
export const playerIdSchema = z.guid();

export const addPlayerBodySchema = z.object({
  name: z.string().min(1).max(50),
  notes: z.string().max(500).optional(),
});

export const reorderBodySchema = z.object({
  fromIndex: z.number().int().min(0),
  toIndex: z.number().int().min(0),
});

type Target = 'param' | 'json';

const LABELS: Record<Target, string> = { param: 'params', json: 'body' };

/** Request validator that answers 400 `{ code: 'VALIDATION_ERROR', message }`, the shape clients already handle. */
export const validate = <T extends Target, S extends z.ZodType>(target: T, schema: S) =>
  zValidator(target, schema, (result, c) => {
    if (result.success) return;
    const issue = result.error.issues[0];
    const path = issue?.path.join('/') ?? '';
    const message = `${LABELS[target]}${path ? `/${path}` : ''} ${issue?.message ?? 'is invalid'}`;
    return c.json({ code: 'VALIDATION_ERROR', message }, 400);
  });
