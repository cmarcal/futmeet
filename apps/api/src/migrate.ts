import { createLogger } from '@core/logger/index.js';
import { openNodeDatabase } from './nodeDatabase.js';
import { readNodeEnv } from './nodeEnv.js';

// One-shot release step for the Docker image (the `migrate` stage): open the SQLite file, which applies the
// pending files from migrations/, then exit. The Node entry does the same on start-up, so this only exists
// to keep the compose/CD release order (migrate, then start) until the Cloudflare deploy replaces it.
const env = readNodeEnv();
const logger = createLogger(env.LOG_LEVEL);

try {
  openNodeDatabase(env).close();
  logger.info('Migrations applied');
} catch (err) {
  logger.error({ err }, 'Migration failed');
  process.exit(1);
}
