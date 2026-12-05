import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { createQueryWrapper, createTestQueryClient } from '../../test/queryWrapper';
import * as flagsApi from '../../api/flags';
import { flagsKey, useFlagsQuery } from './flagHooks';

vi.mock('../../api/flags');

const fetchFlags = vi.mocked(flagsApi.fetchFlags);

beforeEach(() => {
  fetchFlags.mockReset();
});

describe('useFlagsQuery', () => {
  it('loads the flags under flagsKey', async () => {
    fetchFlags.mockResolvedValue({ waitlist: true });
    const client = createTestQueryClient();
    const { result } = renderHook(() => useFlagsQuery(), { wrapper: createQueryWrapper(client) });
    await waitFor(() => expect(result.current.data).toEqual({ waitlist: true }));
    expect(client.getQueryData(flagsKey)).toEqual({ waitlist: true });
  });

  it('does not retry a failed request', async () => {
    fetchFlags.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useFlagsQuery(), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(fetchFlags).toHaveBeenCalledTimes(1);
  });

  it('shares one request between callers', async () => {
    fetchFlags.mockResolvedValue({ a: true });
    const wrapper = createQueryWrapper();
    const first = renderHook(() => useFlagsQuery(), { wrapper });
    const second = renderHook(() => useFlagsQuery(), { wrapper });
    await waitFor(() => expect(first.result.current.data).toEqual({ a: true }));
    await waitFor(() => expect(second.result.current.data).toEqual({ a: true }));
    expect(fetchFlags).toHaveBeenCalledTimes(1);
  });
});
