import {
  AUTH_COOKIE,
  OAUTH_COOKIE,
  OAUTH_COOKIE_SECONDS,
  clearCookie,
  createAuthCookieValue,
  createOauthCookieValue,
  readCookie,
  verifyAuthCookie,
  verifyOauthCookie,
} from '@core/security/authCookie.js';
import { buildCookie } from '@core/security/session.js';
import type { AppContext } from '@core/http/index.js';
import type { AuthProvider } from '@core/auth/index.js';
import { AuthNotAvailable, InvalidLoginState } from '@modules/auth/error/index.js';
import { AUTH_SESSION_TTL_SECONDS, type AuthService } from '@modules/auth/service/index.js';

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

  /** Route middleware: every auth route is a 404 while the flag is off. The only flag read of the request. */
  requireEnabled = async (c: AppContext, next: () => Promise<void>): Promise<void> => {
    c.set('authProvider', await this.service.requireEnabled());
    await next();
  };

  private providerOf = (c: AppContext): AuthProvider => {
    const provider = c.get('authProvider');
    if (!provider) throw new AuthNotAvailable();
    return provider;
  };

  start = async (c: AppContext): Promise<Response> => {
    const { url, state, verifier } = this.service.startLogin(this.providerOf(c));
    const value = await createOauthCookieValue(state, verifier, this.options.sessionSecret);
    c.header(
      'set-cookie',
      buildCookie(OAUTH_COOKIE, value, OAUTH_COOKIE_SECONDS, this.options.secure)
    );
    return c.redirect(url.toString(), 302);
  };

  callback = async (c: AppContext): Promise<Response> => {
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
      this.providerOf(c),
      query.code,
      query.state,
      handshake.state,
      handshake.verifier
    );
    const value = await createAuthCookieValue(token, name, sessionSecret);
    c.header('set-cookie', buildCookie(AUTH_COOKIE, value, AUTH_SESSION_TTL_SECONDS, secure), {
      append: true,
    });
    return c.redirect('/', 302);
  };

  /**
   * The signed-in user of this request, or null. A stale or forged cookie is cleared and an
   * anonymous visitor is the normal case, not an error. A session that slid forward gets its cookie again.
   */
  resolveSession = async (c: AppContext): Promise<{ userId: string; name: string } | null> => {
    const { secure, sessionSecret } = this.options;
    const raw = readCookie(c.req.header('cookie'), AUTH_COOKIE);
    const cookie = await verifyAuthCookie(raw, sessionSecret);
    const session = cookie ? await this.service.getSession(cookie.token) : null;
    if (!cookie || !session) {
      if (raw !== undefined) c.header('set-cookie', clearCookie(AUTH_COOKIE, secure));
      return null;
    }
    if (session.refreshed) {
      c.header(
        'set-cookie',
        buildCookie(AUTH_COOKIE, raw as string, AUTH_SESSION_TTL_SECONDS, secure)
      );
    }
    return { userId: session.userId, name: cookie.name };
  };

  me = async (c: AppContext): Promise<Response> => {
    const session = await this.resolveSession(c);
    return c.json({ user: session ? { id: session.userId, name: session.name } : null });
  };

  logout = async (c: AppContext): Promise<Response> => {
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
