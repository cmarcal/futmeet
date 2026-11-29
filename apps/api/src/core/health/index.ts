import type { Hono } from 'hono';
import { stmt, type Db } from '@core/framework/d1/index.js';
import type { AppEnv } from '@core/http/index.js';
import type { Logger } from '@core/logger/index.js';

/** Readiness check: resolves when the database answers, rejects otherwise. */
export interface ReadinessCheck {
  check: () => Promise<void>;
}

export const createD1ReadinessCheck = (db: Db): ReadinessCheck => ({
  check: async () => {
    await db.first(stmt('SELECT 1'));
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
