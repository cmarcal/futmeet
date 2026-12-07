import { safeEqual } from '@core/security/session.js';
import { randomToken } from '@core/security/authCookie.js';
import type { FlagService } from '@modules/flags/service/index.js';
import type { AuthProvider } from '@core/auth/index.js';
import type { AuthRepository } from '@modules/auth/repository/index.js';
import { AuthNotAvailable, InvalidLoginState } from '@modules/auth/error/index.js';

export const AUTH_FLAG = 'auth';
/**
 * Sessions last 30 days from the last refresh (ADR 20261207-041). Fixed on purpose: the
 * `SESSION_TTL_SECONDS` setting only sets the lifetime of the anonymous `fm_session` cookie.
 */
export const AUTH_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
/** The expiry moves forward at most once a day, so a request does not write every time. */
const REFRESH_AFTER_MS = 24 * 60 * 60 * 1000;

const sha256Hex = async (value: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

export interface LoginStart {
  url: URL;
  state: string;
  verifier: string;
}

export interface LoginResult {
  token: string;
  name: string;
}

export class AuthService {
  constructor(
    private readonly repo: AuthRepository,
    private readonly flags: FlagService,
    private readonly provider: AuthProvider | undefined,
    private readonly now: () => number = Date.now
  ) {}

  /** Off unless the flag is on and an identity provider is configured. */
  async requireEnabled(): Promise<AuthProvider> {
    if (!this.provider) throw new AuthNotAvailable();
    const flags = await this.flags.getFlags();
    if (flags[AUTH_FLAG] !== true) throw new AuthNotAvailable();
    return this.provider;
  }

  /** The caller has already passed `requireEnabled`, so the flag is read once per request. */
  startLogin(provider: AuthProvider): LoginStart {
    const state = randomToken();
    const verifier = randomToken();
    return { url: provider.createAuthorizationUrl(state, verifier), state, verifier };
  }

  async completeLogin(
    provider: AuthProvider,
    code: string,
    state: string,
    expectedState: string,
    verifier: string
  ): Promise<LoginResult> {
    if (!(await safeEqual(state, expectedState))) throw new InvalidLoginState();
    const profile = await provider.fetchProfile(code, verifier);
    const token = randomToken();
    const now = this.now();
    await this.repo.createSession({
      provider: provider.id,
      subject: profile.subject,
      userId: crypto.randomUUID(),
      tokenHash: await sha256Hex(token),
      expiresAt: new Date(now + AUTH_SESSION_TTL_SECONDS * 1000).toISOString(),
      now: new Date(now).toISOString(),
    });
    return { token, name: profile.name };
  }

  /** The signed-in user for a cookie token, or null. `refreshed` tells the caller to re-send the cookie. */
  async getSession(token: string): Promise<{ userId: string; refreshed: boolean } | null> {
    const tokenHash = await sha256Hex(token);
    const session = await this.repo.findSession(tokenHash);
    const now = this.now();
    if (!session || Date.parse(session.expiresAt) <= now) return null;
    if (now - Date.parse(session.refreshedAt) < REFRESH_AFTER_MS) {
      return { userId: session.userId, refreshed: false };
    }
    await this.repo.refreshSession(
      tokenHash,
      new Date(now + AUTH_SESSION_TTL_SECONDS * 1000).toISOString(),
      new Date(now).toISOString()
    );
    return { userId: session.userId, refreshed: true };
  }

  async logout(token: string): Promise<void> {
    await this.repo.deleteSession(await sha256Hex(token));
  }
}
