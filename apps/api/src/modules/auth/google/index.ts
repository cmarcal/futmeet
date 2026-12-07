import { Google, decodeIdToken } from 'arctic';
import type { GoogleProfile } from '@modules/auth/entity/index.js';
import { GoogleLoginFailed } from '@modules/auth/error/index.js';

const SCOPES = ['openid', 'profile'];
const MAX_NAME_LENGTH = 100;

/** The two Google calls the login needs. Declared here so the service can be tested with a fake. */
export interface GoogleClient {
  createAuthorizationUrl(state: string, codeVerifier: string): URL;
  fetchProfile(code: string, codeVerifier: string): Promise<GoogleProfile>;
}

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

const readClaim = (claims: unknown, key: string): string | undefined => {
  if (typeof claims !== 'object' || claims === null) return undefined;
  const value = (claims as Record<string, unknown>)[key];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
};

/**
 * Authorization code flow with PKCE through arctic. The ID token comes straight from Google's token
 * endpoint over TLS, so its claims are trusted without a signature check (OpenID Connect Core 3.1.3.7).
 * Only `sub` and the display name are read; the access and refresh tokens are dropped here.
 */
export const createGoogleClient = (config: GoogleConfig): GoogleClient => {
  const google = new Google(config.clientId, config.clientSecret, config.redirectUri);

  return {
    createAuthorizationUrl: (state, codeVerifier) =>
      google.createAuthorizationURL(state, codeVerifier, SCOPES),

    fetchProfile: async (code, codeVerifier) => {
      try {
        const tokens = await google.validateAuthorizationCode(code, codeVerifier);
        const claims = decodeIdToken(tokens.idToken());
        const sub = readClaim(claims, 'sub');
        if (!sub) throw new GoogleLoginFailed();
        return { sub, name: (readClaim(claims, 'name') ?? '').slice(0, MAX_NAME_LENGTH) };
      } catch {
        throw new GoogleLoginFailed();
      }
    },
  };
};
