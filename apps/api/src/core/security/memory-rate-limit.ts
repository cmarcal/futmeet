import type { RateLimitBinding } from '@core/config/index.js';
import type { RateLimitBindings } from './rate-limit.js';

const WINDOW_MS = 60_000;
const SWEEP_AT = 10_000;

/** Budgets per minute, the same numbers `wrangler.toml` sets for the Workers bindings. */
export const MEMORY_LIMITS = { global: 120, create: 10, session: 10, ready: 30 } as const;

/**
 * Fixed-window counter in process memory with the same shape as the Workers Rate Limiting binding.
 * Only for the Node entry (local dev, Docker): one process, so the count is exact there.
 */
export const createMemoryRateLimit = (
  limit: number,
  windowMs = WINDOW_MS,
  sweepAt = SWEEP_AT
): RateLimitBinding => {
  const windows = new Map<string, { count: number; resetAt: number }>();
  let nextSweepAt = 0;

  return {
    limit: async ({ key }) => {
      const now = Date.now();
      if (windows.size >= sweepAt && now >= nextSweepAt) {
        nextSweepAt = now + windowMs;
        for (const [name, entry] of windows) if (entry.resetAt <= now) windows.delete(name);
      }
      const current = windows.get(key);
      const entry =
        current && current.resetAt > now ? current : { count: 0, resetAt: now + windowMs };
      // Like the binding, a rejected call does not count.
      if (entry.count >= limit) return { success: false };
      entry.count += 1;
      windows.set(key, entry);
      return { success: true };
    },
  };
};

export const createMemoryRateLimits = (): Required<RateLimitBindings> => ({
  global: createMemoryRateLimit(MEMORY_LIMITS.global),
  create: createMemoryRateLimit(MEMORY_LIMITS.create),
  session: createMemoryRateLimit(MEMORY_LIMITS.session),
  ready: createMemoryRateLimit(MEMORY_LIMITS.ready),
});
