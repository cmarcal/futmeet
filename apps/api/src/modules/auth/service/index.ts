import { safeEqual } from '@core/security/session.js';
import { randomToken } from '@core/security/authCookie.js';
import type { FlagService } from '@modules/flags/service/index.js';
import type { GoogleClient } from '@modules/auth/google/index.js';
import type { AuthRepository } from '@modules/auth/repository/index.js';
import { AuthNotAvailable, InvalidLoginState } from '@modules/auth/error/index.js';

export const AUTH_FLAG = 'auth-google';
/** Sessions last 30 days from the last refresh (ADR 20261207-041). */
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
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
    private readonly google: GoogleClient | undefined,
    private readonly now: () => number = Date.now
  ) {}

  /** Off unless the flag is on and the Google client is configured. */
  async requireEnabled(): Promise<GoogleClient> {
    if (!this.google) throw new AuthNotAvailable();
    const flags = await this.flags.getFlags();
    if (flags[AUTH_FLAG] !== true) throw new AuthNotAvailable();
    return this.google;
  }

  async startLogin(): Promise<LoginStart> {
    const google = await this.requireEnabled();
    const state = randomToken();
    const verifier = randomToken();
    return { url: google.createAuthorizationUrl(state, verifier), state, verifier };
  }

  async completeLogin(
    code: string,
    state: string,
    expectedState: string,
    verifier: string
  ): Promise<LoginResult> {
    const google = await this.requireEnabled();
    if (!(await safeEqual(state, expectedState))) throw new InvalidLoginState();
    const profile = await google.fetchProfile(code, verifier);
    const token = randomToken();
    const now = this.now();
    await this.repo.createSession({
      googleSub: profile.sub,
      userId: crypto.randomUUID(),
      tokenHash: await sha256Hex(token),
      expiresAt: new Date(now + SESSION_TTL_SECONDS * 1000).toISOString(),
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
      new Date(now + SESSION_TTL_SECONDS * 1000).toISOString(),
      new Date(now).toISOString()
    );
    return { userId: session.userId, refreshed: true };
  }

  async logout(token: string): Promise<void> {
    await this.repo.deleteSession(await sha256Hex(token));
  }
}
