import { AppError } from '@core/error/index.js';

/** Sign-in with the provider failed: a bad or reused code, a token without a subject, or the provider being unreachable. */
export class AuthProviderError extends AppError {
  constructor() {
    super('AUTH_PROVIDER_FAILED', 'Sign-in failed. Try again.', 502);
  }
}

/** What the provider tells us about the person at login. Never stored whole: only `subject` reaches D1. */
export interface AuthProfile {
  /** The provider's stable id for the person (the OpenID Connect `sub`). */
  subject: string;
  /** Display name; empty when the provider gives none. */
  name: string;
}

/**
 * A third-party identity provider, seen from the inside. Everything that talks to a provider lives in
 * `core/auth`; modules depend on this interface only, so a provider can be replaced, added or faked in
 * tests without touching a module.
 */
export interface AuthProvider {
  /** Stable key stored next to the subject, for example `google`. */
  readonly id: string;
  createAuthorizationUrl(state: string, codeVerifier: string): URL;
  fetchProfile(code: string, codeVerifier: string): Promise<AuthProfile>;
}
