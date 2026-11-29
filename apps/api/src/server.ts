import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { composeControllers } from './composition.js';
import { Db } from '@core/framework/d1/index.js';
import { createD1ReadinessCheck } from '@core/health/index.js';
import { createLogger } from '@core/logger/index.js';
import { parseConfig } from '@core/config/index.js';
import { openNodeDatabase } from './nodeDatabase.js';
import { readNodeEnv } from './nodeEnv.js';

// Thin Node entry for local dev and the Docker image. The database is a SQLite file behind the D1 interface
// (src/nodeDatabase.ts); the Worker entry (src/worker.ts) builds the same app on the real D1 binding.
// readNodeEnv is the single environment adapter (src/nodeEnv.ts); everything below gets config as an argument.
const env = readNodeEnv();
const logger = createLogger(env.LOG_LEVEL);
const port = parseInt(env.PORT ?? '3001', 10);

const start = (): void => {
  // Fail fast on the long-lived Node process; the Worker entry validates on the first request.
  const database = openNodeDatabase(env);
  const db = new Db(database);
  const config = parseConfig({ ...env, DB: database });
  const app = createApp({
    config,
    logger,
    ...composeControllers(db),
    readiness: createD1ReadinessCheck(db),
  });

  const server = serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, (info) => {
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
      database.close();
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
