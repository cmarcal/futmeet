import { Google, decodeIdToken } from 'arctic';
import { AuthProviderError, type AuthProvider } from '@core/auth/index.js';

const SCOPES = ['openid', 'profile'];
const MAX_NAME_LENGTH = 100;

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
 * Google through arctic: authorization code flow with PKCE, scopes `openid profile`. The ID token comes
 * straight from Google's token endpoint over TLS, so its claims are trusted without a signature check
 * (OpenID Connect Core 3.1.3.7). Only `sub` and the display name are read; the access and refresh
 * tokens are dropped here.
 */
export const createGoogleProvider = (config: GoogleConfig): AuthProvider => {
  const google = new Google(config.clientId, config.clientSecret, config.redirectUri);

  return {
    id: 'google',

    createAuthorizationUrl: (state, codeVerifier) =>
      google.createAuthorizationURL(state, codeVerifier, SCOPES),

    fetchProfile: async (code, codeVerifier) => {
      try {
        const tokens = await google.validateAuthorizationCode(code, codeVerifier);
        const claims = decodeIdToken(tokens.idToken());
        const subject = readClaim(claims, 'sub');
        if (!subject) throw new AuthProviderError();
        return { subject, name: (readClaim(claims, 'name') ?? '').slice(0, MAX_NAME_LENGTH) };
      } catch {
        throw new AuthProviderError();
      }
    },
  };
};
