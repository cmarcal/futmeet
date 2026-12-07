import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '@core/http/index.js';
import { validate } from '@core/validation/index.js';
import type { AuthController } from '@modules/auth/controller/index.js';

const callbackQuery = z.object({
  code: z.string().min(1).max(2048).optional(),
  state: z.string().min(1).max(256).optional(),
  error: z.string().max(200).optional(),
});

/** Optional Google sign-in (ADR 20261207-041). Every route answers 404 while the `auth-google` flag is off. */
export const authRoutes = (controller: AuthController): Hono<AppEnv> => {
  const app = new Hono<AppEnv>();

  app.use('*', controller.requireEnabled);

  // GET /api/v1/auth/google/start: redirects to Google
  app.get('/google/start', (c) => controller.start(c));
  // GET /api/v1/auth/google/callback: Google sends the browser back here
  app.get('/google/callback', validate('query', callbackQuery), (c) => controller.callback(c));
  // GET /api/v1/auth/me: { user: { id, name } } or { user: null }
  app.get('/me', (c) => controller.me(c));
  // POST /api/v1/auth/logout
  app.post('/logout', (c) => controller.logout(c));

  return app;
};
