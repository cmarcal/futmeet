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

const PROBE_PATHS = new Set(['/health', '/health/', '/ready', '/ready/']);

/** Keyless, unthrottled infrastructure probes: /health (liveness) and /ready (readiness). */
export const isHealthPath = (url: string): boolean => PROBE_PATHS.has(url.split('?', 1)[0] ?? '');
