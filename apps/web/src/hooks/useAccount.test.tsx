import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { createQueryWrapper } from '../test/queryWrapper';
import * as authApi from '../api/auth';
import * as flagsApi from '../api/flags';
import { useAccount } from './useAccount';

vi.mock('../api/auth');
vi.mock('../api/flags');

const fetchMe = vi.mocked(authApi.fetchMe);
const logout = vi.mocked(authApi.logout);
const fetchFlags = vi.mocked(flagsApi.fetchFlags);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.signInUrl).mockReturnValue('/api/v1/auth/start');
});

describe('useAccount', () => {
  it('stays hidden and never asks for /me while the flag is off', async () => {
    fetchFlags.mockResolvedValue({ auth: false });
    const { result } = renderHook(() => useAccount(), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(fetchFlags).toHaveBeenCalled());
    expect(result.current.visible).toBe(false);
    expect(fetchMe).not.toHaveBeenCalled();
  });

  it('stays hidden while the flag is loading', () => {
    fetchFlags.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useAccount(), { wrapper: createQueryWrapper() });
    expect(result.current.visible).toBe(false);
  });

  it('stays hidden when /me fails', async () => {
    fetchFlags.mockResolvedValue({ auth: true });
    fetchMe.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useAccount(), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(fetchMe).toHaveBeenCalled());
    expect(result.current.visible).toBe(false);
  });

  it('is visible and anonymous when /me answers null', async () => {
    fetchFlags.mockResolvedValue({ auth: true });
    fetchMe.mockResolvedValue(null);
    const { result } = renderHook(() => useAccount(), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(result.current.visible).toBe(true));
    expect(result.current.user).toBeNull();
    expect(result.current.signInHref).toBe('/api/v1/auth/start');
  });

  it('exposes the user and signs out through the API', async () => {
    fetchFlags.mockResolvedValue({ auth: true });
    fetchMe.mockResolvedValueOnce({ id: 'u1', name: 'Ana' }).mockResolvedValueOnce(null);
    logout.mockResolvedValue(undefined);
    const { result } = renderHook(() => useAccount(), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(result.current.user).toEqual({ id: 'u1', name: 'Ana' }));

    result.current.signOut();

    await waitFor(() => expect(result.current.user).toBeNull());
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
