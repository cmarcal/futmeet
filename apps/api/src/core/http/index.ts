import type { Context } from 'hono';
import type { AuthProvider } from '@core/auth/index.js';

/** Node adapter (`@hono/node-server`) passes the raw request as `c.env.incoming`; Workers pass bindings. */
export interface AppBindings {
  incoming?: { socket?: { remoteAddress?: string } };
}

export interface AppEnv {
  Bindings: AppBindings;
  /** `authProvider` is set by the auth routes' flag check, so handlers behind it never read the flag again. `userId` is set by the league routes' sign-in check. */
  Variables: { requestId: string; authProvider?: AuthProvider; userId?: string };
}

export type AppContext = Context<AppEnv>;

/**
 * Client IP. Behind a trusted proxy (Cloudflare, nginx) the forwarding headers are used, otherwise
 * only the socket address, because any client can send those headers.
 */
export const clientIp = (c: AppContext, trustProxy: boolean): string => {
  if (trustProxy) {
    const forwarded =
      c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
    if (forwarded) return forwarded;
  }
  return c.env?.incoming?.socket?.remoteAddress ?? 'unknown';
};
