import { Hono } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import type { FlagController } from '@modules/flags/controller/index.js';

/** Read only on purpose: flags are set with `npm run flag:set`, so no write route exists. */
export const flagRoutes = (controller: FlagController): Hono<AppEnv> => {
  const app = new Hono<AppEnv>();

  // GET /api/v1/flags: every stored flag as { name: boolean }
  app.get('/', (c) => controller.getFlags(c));

  return app;
};
