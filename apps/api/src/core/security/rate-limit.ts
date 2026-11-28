const readPositiveInt = (name: string, fallback: number): number => {
  const parsed = parseInt(process.env[name] ?? '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const WINDOW_MS = 60_000;

/** Global budget per client IP for every route except /health. */
export const globalRateLimit = {
  max: readPositiveInt('RATE_LIMIT_MAX', 120),
  timeWindow: WINDOW_MS,
};

/** Tighter budget for routes that create rows (rooms, games). */
export const createRateLimit = {
  max: readPositiveInt('RATE_LIMIT_CREATE_MAX', 10),
  timeWindow: WINDOW_MS,
};

export const isHealthPath = (url: string): boolean => {
  const pathname = url.split('?', 1)[0];
  return pathname === '/health' || pathname === '/health/';
};
