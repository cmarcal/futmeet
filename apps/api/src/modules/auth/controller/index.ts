import type { Context } from 'hono';
import {
  AUTH_COOKIE,
  OAUTH_COOKIE,
  OAUTH_COOKIE_SECONDS,
  buildCookie,
  clearCookie,
  createAuthCookieValue,
  createOauthCookieValue,
  readCookie,
  verifyAuthCookie,
  verifyOauthCookie,
} from '@core/security/authCookie.js';
import { InvalidLoginState } from '@modules/auth/error/index.js';
import { SESSION_TTL_SECONDS, type AuthService } from '@modules/auth/service/index.js';

export interface AuthCookieOptions {
  sessionSecret: string;
  secure: boolean;
}

export interface CallbackQuery {
  code?: string;
  state?: string;
  error?: string;
}

export class AuthController {
  constructor(
    private readonly service: AuthService,
    private readonly options: AuthCookieOptions
  ) {}

  /** Route middleware: every auth route is a 404 while the flag is off. */
  requireEnabled = async (_c: Context, next: () => Promise<void>): Promise<void> => {
    await this.service.requireEnabled();
    await next();
  };

  start = async (c: Context): Promise<Response> => {
    const { url, state, verifier } = await this.service.startLogin();
    const value = await createOauthCookieValue(state, verifier, this.options.sessionSecret);
    c.header(
      'set-cookie',
      buildCookie(OAUTH_COOKIE, value, OAUTH_COOKIE_SECONDS, this.options.secure)
    );
    return c.redirect(url.toString(), 302);
  };

  callback = async (c: Context): Promise<Response> => {
    const { secure, sessionSecret } = this.options;
    const query = c.req.query() as CallbackQuery;
    c.header('set-cookie', clearCookie(OAUTH_COOKIE, secure));
    // The user said no on the provider's screen: back to the app, nothing to report.
    if (query.error) return c.redirect('/', 302);

    const handshake = await verifyOauthCookie(
      readCookie(c.req.header('cookie'), OAUTH_COOKIE),
      sessionSecret
    );
    if (!handshake || !query.code || !query.state) throw new InvalidLoginState();

    const { token, name } = await this.service.completeLogin(
      query.code,
      query.state,
      handshake.state,
      handshake.verifier
    );
    const value = await createAuthCookieValue(token, name, sessionSecret);
    c.header('set-cookie', buildCookie(AUTH_COOKIE, value, SESSION_TTL_SECONDS, secure), {
      append: true,
    });
    return c.redirect('/', 302);
  };

  me = async (c: Context): Promise<Response> => {
    const { secure, sessionSecret } = this.options;
    const raw = readCookie(c.req.header('cookie'), AUTH_COOKIE);
    const cookie = await verifyAuthCookie(raw, sessionSecret);
    const session = cookie ? await this.service.getSession(cookie.token) : null;
    if (!cookie || !session) {
      // A stale or forged cookie is cleared; an anonymous visitor is the normal case, not an error.
      if (raw !== undefined) c.header('set-cookie', clearCookie(AUTH_COOKIE, secure));
      return c.json({ user: null });
    }
    if (session.refreshed) {
      c.header('set-cookie', buildCookie(AUTH_COOKIE, raw as string, SESSION_TTL_SECONDS, secure));
    }
    return c.json({ user: { id: session.userId, name: cookie.name } });
  };

  logout = async (c: Context): Promise<Response> => {
    const { secure, sessionSecret } = this.options;
    const cookie = await verifyAuthCookie(
      readCookie(c.req.header('cookie'), AUTH_COOKIE),
      sessionSecret
    );
    if (cookie) await this.service.logout(cookie.token);
    c.header('set-cookie', clearCookie(AUTH_COOKIE, secure));
    return c.body(null, 204);
  };
}
