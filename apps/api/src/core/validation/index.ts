import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';

type Target = 'param' | 'json' | 'query';

const LABELS: Record<Target, string> = { param: 'params', json: 'body', query: 'query' };

/** Request validator that answers 400 `{ code: 'VALIDATION_ERROR', message }`, the shape clients already handle. */
export const validate = <T extends Target, S extends z.ZodType>(target: T, schema: S) =>
  zValidator(target, schema, (result, c) => {
    if (result.success) return;
    const issue = result.error.issues[0];
    const path = issue?.path.join('/') ?? '';
    const message = `${LABELS[target]}${path ? `/${path}` : ''} ${issue?.message ?? 'is invalid'}`;
    return c.json({ code: 'VALIDATION_ERROR', message }, 400);
  });
