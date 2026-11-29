import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  MEMORY_LIMITS,
  createMemoryRateLimit,
  createMemoryRateLimits,
} from '../memory-rate-limit.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('createMemoryRateLimit', () => {
  it('succeeds up to the limit per key, then fails', async () => {
    const binding = createMemoryRateLimit(2);
    expect(await binding.limit({ key: 'a' })).toEqual({ success: true });
    expect(await binding.limit({ key: 'a' })).toEqual({ success: true });
    expect(await binding.limit({ key: 'a' })).toEqual({ success: false });
  });

  it('counts each key on its own', async () => {
    const binding = createMemoryRateLimit(1);
    await binding.limit({ key: 'a' });
    expect(await binding.limit({ key: 'b' })).toEqual({ success: true });
    expect(await binding.limit({ key: 'a' })).toEqual({ success: false });
  });

  it('starts a new window once the previous one expired', async () => {
    vi.useFakeTimers();
    const binding = createMemoryRateLimit(1, 1_000);
    await binding.limit({ key: 'a' });
    expect((await binding.limit({ key: 'a' })).success).toBe(false);
    vi.advanceTimersByTime(1_001);
    expect((await binding.limit({ key: 'a' })).success).toBe(true);
  });

  it('does not count rejected calls, so the window ends on schedule', async () => {
    vi.useFakeTimers();
    const binding = createMemoryRateLimit(1, 1_000);
    await binding.limit({ key: 'a' });
    for (let i = 0; i < 5; i++) await binding.limit({ key: 'a' });
    vi.advanceTimersByTime(1_001);
    expect((await binding.limit({ key: 'a' })).success).toBe(true);
  });

  it('sweeps expired windows once the store reaches the sweep size', async () => {
    vi.useFakeTimers();
    const binding = createMemoryRateLimit(1, 1_000, 2);
    await binding.limit({ key: 'a' });
    await binding.limit({ key: 'b' });
    vi.advanceTimersByTime(1_001);
    expect((await binding.limit({ key: 'c' })).success).toBe(true);
    expect((await binding.limit({ key: 'a' })).success).toBe(true);
  });
});

describe('createMemoryRateLimits', () => {
  it('builds the four budgets with the documented limits', async () => {
    const bindings = createMemoryRateLimits();
    expect(Object.keys(bindings).sort()).toEqual(['create', 'global', 'ready', 'session']);
    for (const name of ['create', 'session'] as const) {
      for (let i = 0; i < MEMORY_LIMITS[name]; i++) {
        expect((await bindings[name].limit({ key: 'k' })).success).toBe(true);
      }
      expect((await bindings[name].limit({ key: 'k' })).success).toBe(false);
    }
  });
});
