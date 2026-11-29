import type { Hono } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import type { Logger } from '@core/logger/index.js';

/** Readiness check: resolves when the database answers, rejects otherwise. */
export interface ReadinessCheck {
  check: () => Promise<void>;
}

/** Anything that can run a statement, such as the `pg` pool. The D1 issues add their own check. */
interface Queryable {
  query: (sql: string) => Promise<unknown>;
}

export const createPgReadinessCheck = (db: Queryable): ReadinessCheck => ({
  check: async () => {
    await db.query('SELECT 1');
  },
});

/** /health is liveness (the app is up); /ready is readiness (the check resolves when the database answers). */
export const registerHealthRoutes = (
  app: Hono<AppEnv>,
  readiness: ReadinessCheck,
  logger: Logger
): void => {
  app.get('/health', (c) => c.json({ status: 'ok' }));

  app.get('/ready', async (c) => {
    try {
      await readiness.check();
      return c.json({ status: 'ready' });
    } catch (err) {
      logger.error(
        { err, requestId: c.get('requestId') },
        'Readiness check failed: database unreachable'
      );
      return c.json({ status: 'unavailable' }, 503);
    }
  });
};
