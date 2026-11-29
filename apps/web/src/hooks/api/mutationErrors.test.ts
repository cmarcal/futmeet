import { describe, it, expect, vi } from 'vitest';
import { clearOtherErrors, firstMutationError, type ErrorSource } from './mutationErrors';

const make = (error: Error | null = null): ErrorSource & { reset: ReturnType<typeof vi.fn> } => ({
  error,
  isError: error !== null,
  reset: vi.fn(),
});

describe('firstMutationError', () => {
  it('returns null when no mutation failed', () => {
    expect(firstMutationError([make(), make()])).toBeNull();
  });

  it('returns the first error in list order', () => {
    const first = new Error('first');
    expect(firstMutationError([make(), make(first), make(new Error('second'))])).toBe(first);
  });
});

describe('clearOtherErrors', () => {
  it('resets only the other mutations that failed', () => {
    const current = make(new Error('own'));
    const failed = make(new Error('stale'));
    const idle = make();
    clearOtherErrors([current, failed, idle], current);
    expect(failed.reset).toHaveBeenCalledTimes(1);
    expect(idle.reset).not.toHaveBeenCalled();
    expect(current.reset).not.toHaveBeenCalled();
  });
});
