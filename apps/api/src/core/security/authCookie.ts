import { fromBase64Url, parseCookies, safeEqual, sign, toBase64Url } from './session.js';

/** Login session: `<token>.<name>.<hmac>`; the token is backed by a `sessions` row, the name is only for display. */
export const AUTH_COOKIE = 'fm_auth';
/** Short-lived OAuth handshake: `<state>.<verifier>.<hmac>`, set by the start route and read by the callback. */
export const OAUTH_COOKIE = 'fm_oauth';
export const OAUTH_COOKIE_SECONDS = 600;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const NAME_PATTERN = /^[A-Za-z0-9_-]*$/;

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

const seal = async (first: string, second: string, secret: string): Promise<string> => {
  const payload = `${first}.${second}`;
  return `${payload}.${await sign(payload, secret)}`;
};

const open = async (value: string, secret: string): Promise<[string, string] | null> => {
  const parts = value.split('.');
  if (parts.length !== 3) return null;
  const [first, second, signature] = parts as [string, string, string];
  if (!(await safeEqual(await sign(`${first}.${second}`, secret), signature))) return null;
  return [first, second];
};

export const randomToken = (): string => toBase64Url(crypto.getRandomValues(new Uint8Array(32)));

export const createAuthCookieValue = (token: string, name: string, secret: string) =>
  seal(token, toBase64Url(encoder.encode(name)), secret);

export const verifyAuthCookie = async (
  value: string | undefined,
  secret: string
): Promise<{ token: string; name: string } | null> => {
  const opened = value === undefined ? null : await open(value, secret);
  if (!opened) return null;
  const [token, encodedName] = opened;
  if (!TOKEN_PATTERN.test(token) || !NAME_PATTERN.test(encodedName)) return null;
  try {
    return { token, name: decoder.decode(fromBase64Url(encodedName)) };
  } catch {
    return null;
  }
};

export const createOauthCookieValue = (state: string, verifier: string, secret: string) =>
  seal(state, verifier, secret);

export const verifyOauthCookie = async (
  value: string | undefined,
  secret: string
): Promise<{ state: string; verifier: string } | null> => {
  const opened = value === undefined ? null : await open(value, secret);
  if (!opened) return null;
  const [state, verifier] = opened;
  if (!TOKEN_PATTERN.test(state) || !TOKEN_PATTERN.test(verifier)) return null;
  return { state, verifier };
};

export const readCookie = (header: string | undefined, name: string): string | undefined =>
  parseCookies(header)[name];

export const buildCookie = (
  name: string,
  value: string,
  maxAgeSeconds: number,
  secure: boolean
): string =>
  `${name}=${value}; HttpOnly; ${secure ? 'Secure; ' : ''}SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`;

export const clearCookie = (name: string, secure: boolean): string =>
  buildCookie(name, '', 0, secure);
