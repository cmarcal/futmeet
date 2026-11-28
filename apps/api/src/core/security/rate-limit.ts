import { config } from '@/config.js';

const WINDOW_MS = 60_000;

/** Global budget per client IP for every route except /health. */
export const globalRateLimit = {
  max: config.rateLimitMax,
  timeWindow: WINDOW_MS,
};

/** Tighter budget for routes that create rows (rooms, games). */
export const createRateLimit = {
  max: config.rateLimitCreateMax,
  timeWindow: WINDOW_MS,
};

const pathOf = (url: string): string => url.split('?', 1)[0] ?? '';

/** Liveness probe: keyless and unthrottled (it never touches the database). */
export const isHealthPath = (url: string): boolean => {
  const pathname = pathOf(url);
  return pathname === '/health' || pathname === '/health/';
};

/** Readiness probe: keyless, but still rate limited because each call runs a DB query. */
export const isReadyPath = (url: string): boolean => {
  const pathname = pathOf(url);
  return pathname === '/ready' || pathname === '/ready/';
};
