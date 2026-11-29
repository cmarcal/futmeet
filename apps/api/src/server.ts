import { serve } from '@hono/node-server';
import { config } from './config.js';
import { createApp } from './app.js';
import { composeControllers } from './composition.js';
import { createPool } from '@core/framework/postgres/index.js';
import { createLogger } from '@core/logger/index.js';
import { assertProductionSecrets } from '@core/security/apiKey.js';

// Thin Node entry for local dev, tests and the Docker image while Postgres is still the database.
// The Worker entry (src/worker.ts) builds the same app.
const logger = createLogger(process.env['LOG_LEVEL']);

const start = (): void => {
  // Fail fast on the long-lived Node process; the Worker entry validates lazily on the first request.
  assertProductionSecrets(config);
  const db = createPool(config.databaseUrl);
  const app = createApp({
    config,
    logger,
    ...composeControllers(db),
    checkReady: () => db.query('SELECT 1'),
  });

  const server = serve({ fetch: app.fetch, port: config.port, hostname: '0.0.0.0' }, (info) => {
    logger.info({ port: info.port }, 'Server listening');
  });

  let shutdownPromise: Promise<void> | null = null;

  const shutdown = (signal: string): Promise<void> => {
    if (shutdownPromise) {
      logger.info({ signal }, 'Shutdown already in progress');
      return shutdownPromise;
    }
    shutdownPromise = (async () => {
      logger.info({ signal }, 'Shutting down');
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      await db.end();
      process.exit(0);
    })();
    return shutdownPromise;
  };

  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(signal, () => {
      shutdown(signal).catch((err: unknown) => {
        logger.error({ err, signal }, 'Error during shutdown');
        process.exitCode = 1;
      });
    });
  }
};

try {
  start();
} catch (err) {
  logger.error({ err }, 'Failed to start');
  process.exit(1);
}
