import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { createQueryWrapper } from '../test/queryWrapper';
import * as flagsApi from '../api/flags';
import { useFlag, useFlagState } from './useFlag';

vi.mock('../api/flags');

const fetchFlags = vi.mocked(flagsApi.fetchFlags);

beforeEach(() => {
  fetchFlags.mockReset();
});

describe('useFlag', () => {
  it('is false while the request is loading, then true for a true flag', async () => {
    fetchFlags.mockResolvedValue({ waitlist: true });
    const { result } = renderHook(() => useFlag('waitlist'), { wrapper: createQueryWrapper() });
    expect(result.current).toBe(false);
    await waitFor(() => expect(result.current).toBe(true));
  });

  it('is false for a flag stored as false', async () => {
    fetchFlags.mockResolvedValue({ waitlist: false });
    const { result } = renderHook(() => useFlagState('waitlist'), {
      wrapper: createQueryWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.enabled).toBe(false);
  });

  it('is false for a flag that is not in the answer', async () => {
    fetchFlags.mockResolvedValue({ chat: true });
    const { result } = renderHook(() => useFlagState('waitlist'), {
      wrapper: createQueryWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.enabled).toBe(false);
  });

  it('is false when the request fails, without retrying', async () => {
    fetchFlags.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useFlagState('waitlist'), {
      wrapper: createQueryWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.enabled).toBe(false);
    expect(fetchFlags).toHaveBeenCalledTimes(1);
  });

  it('treats names that differ in case as different flags', async () => {
    fetchFlags.mockResolvedValue({ Waitlist: true });
    const { result } = renderHook(() => useFlagState('waitlist'), {
      wrapper: createQueryWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.enabled).toBe(false);
  });

  it('shares one request between components', async () => {
    fetchFlags.mockResolvedValue({ a: true, b: true });
    const wrapper = createQueryWrapper();
    const first = renderHook(() => useFlag('a'), { wrapper });
    const second = renderHook(() => useFlag('b'), { wrapper });
    await waitFor(() => expect(first.result.current).toBe(true));
    await waitFor(() => expect(second.result.current).toBe(true));
    expect(fetchFlags).toHaveBeenCalledTimes(1);
  });
});
