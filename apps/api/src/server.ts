import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { composeControllers } from './composition.js';
import type { Db } from '@core/framework/d1/index.js';
import { createD1ReadinessCheck } from '@core/health/index.js';
import { createLogger } from '@core/logger/index.js';
import { parseConfig } from '@core/config/index.js';
import { createMemoryRateLimits } from '@core/security/memory-rate-limit.js';
import { readNodeEnv } from './nodeEnv.js';

// Thin Node entry for local dev. The database is the local D1 (SQLite under .wrangler/state) that
// Wrangler's getPlatformProxy exposes, the same file `wrangler dev` and `npm run d1:migrate` use.
// The Docker image has no working database until the cutover issues remove it.
// The Worker entry (src/worker.ts) builds the same app.
// readNodeEnv is the single environment adapter (src/nodeEnv.ts); everything below gets config as an argument.
const env = readNodeEnv();
const logger = createLogger(env.LOG_LEVEL);
const port = parseInt(env.PORT ?? '3001', 10);

const start = async (): Promise<void> => {
  // Fail fast on the long-lived Node process; the Worker entry validates on the first request.
  const config = parseConfig(env);
  // Imported here so a production install without devDependencies only fails if it starts this entry.
  const { getPlatformProxy } = await import('wrangler');
  const proxy = await getPlatformProxy<{ DB: Db }>();
  const db = proxy.env.DB;
  const app = createApp({
    config,
    logger,
    ...composeControllers(db),
    readiness: createD1ReadinessCheck(db),
    rateLimits: createMemoryRateLimits(),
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
      await proxy.dispose();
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

start().catch((err: unknown) => {
  logger.error({ err }, 'Failed to start');
  process.exit(1);
});
