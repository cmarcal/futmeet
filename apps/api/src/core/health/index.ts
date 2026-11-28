import type { Hono } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import type { Logger } from '@core/logger/index.js';

/** /health is liveness (the app is up); /ready is readiness (`checkReady` resolves when the database answers). */
export const registerHealthRoutes = (
  app: Hono<AppEnv>,
  checkReady: () => Promise<unknown>,
  logger: Logger
): void => {
  app.get('/health', (c) => c.json({ status: 'ok' }));

  app.get('/ready', async (c) => {
    try {
      await checkReady();
      return c.json({ status: 'ready' });
    } catch (err) {
      logger.error(
        { err, reqId: c.get('requestId') },
        'Readiness check failed: database unreachable'
      );
      return c.json({ status: 'unavailable' }, 503);
    }
  });
};
