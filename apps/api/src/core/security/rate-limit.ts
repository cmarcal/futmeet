import type { FastifyRequest } from 'fastify';
import { config } from '@/config.js';
import { SESSION_COOKIE, parseCookies, verifySessionCookie } from './session.js';

const WINDOW_MS = 60_000;

export const SESSION_PATH = '/api/v1/session';

/** Global budget per session (or per client IP without a valid session) for every route except /health. */
export const globalRateLimit = {
  max: config.rateLimitMax,
  timeWindow: WINDOW_MS,
};

/**
 * Tighter budget for routes that create rows (rooms, games). Keyed by IP, not by session:
 * a client can mint any number of sessions, so a session key would not bound creation.
 */
export const createRateLimit = {
  max: config.rateLimitCreateMax,
  timeWindow: WINDOW_MS,
  keyGenerator: (request: FastifyRequest): string => request.ip,
};

const pathnameOf = (url: string): string => url.split('?', 1)[0] ?? '';

export const isHealthPath = (url: string): boolean => {
  const pathname = pathnameOf(url);
  return pathname === '/health' || pathname === '/health/';
};

/** Readiness probe: keyless, but still rate limited because each call runs a DB query. */
export const isReadyPath = (url: string): boolean => {
  const pathname = pathnameOf(url);
  return pathname === '/ready' || pathname === '/ready/';
};

export const isSessionPath = (url: string): boolean => {
  const pathname = pathnameOf(url);
  return pathname === SESSION_PATH || pathname === `${SESSION_PATH}/`;
};

/** Session id when the request carries a valid cookie, otherwise the client IP. */
export const rateLimitKey = (request: FastifyRequest): string => {
  const value = parseCookies(request.headers.cookie)[SESSION_COOKIE];
  const session = value ? verifySessionCookie(value, config.sessionSecret) : null;
  return session ? `session:${session.id}` : request.ip;
};

/** Per-IP budget for POST /session. Always IP keyed: a client can mint any number of sessions. */
export const sessionRateLimit = {
  max: config.rateLimitSessionMax,
  timeWindow: WINDOW_MS,
  keyGenerator: (request: FastifyRequest): string => request.ip,
};
