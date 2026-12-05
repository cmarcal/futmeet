import { describe, it, expect, vi } from 'vitest';
import { FlagService } from '../index.js';

describe('FlagService.getFlags', () => {
  it('returns what the repository finds', async () => {
    const repo = { findAll: vi.fn().mockResolvedValue({ waitlist: true }) };
    expect(await new FlagService(repo as never).getFlags()).toEqual({ waitlist: true });
    expect(repo.findAll).toHaveBeenCalledOnce();
  });

  it('lets a repository error through', async () => {
    const repo = { findAll: vi.fn().mockRejectedValue(new Error('boom')) };
    await expect(new FlagService(repo as never).getFlags()).rejects.toThrow('boom');
  });
});
