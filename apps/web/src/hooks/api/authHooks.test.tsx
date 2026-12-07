import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { createQueryWrapper, createTestQueryClient } from '../../test/queryWrapper';
import * as authApi from '../../api/auth';
import { meKey, useLogout, useMeQuery } from './authHooks';

vi.mock('../../api/auth');

const fetchMe = vi.mocked(authApi.fetchMe);
const logout = vi.mocked(authApi.logout);

beforeEach(() => {
  fetchMe.mockReset();
  logout.mockReset();
});

describe('useMeQuery', () => {
  it('loads the user under meKey when enabled', async () => {
    fetchMe.mockResolvedValue({ id: 'u1', name: 'Ana' });
    const client = createTestQueryClient();
    const { result } = renderHook(() => useMeQuery(true), { wrapper: createQueryWrapper(client) });
    await waitFor(() => expect(result.current.data).toEqual({ id: 'u1', name: 'Ana' }));
    expect(client.getQueryData(meKey)).toEqual({ id: 'u1', name: 'Ana' });
  });

  it('does not call the API while disabled', () => {
    renderHook(() => useMeQuery(false), { wrapper: createQueryWrapper() });
    expect(fetchMe).not.toHaveBeenCalled();
  });

  it('does not retry a failed request', async () => {
    fetchMe.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useMeQuery(true), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(fetchMe).toHaveBeenCalledTimes(1);
  });
});

describe('useLogout', () => {
  it('calls logout and refetches the user', async () => {
    fetchMe.mockResolvedValueOnce({ id: 'u1', name: 'Ana' }).mockResolvedValueOnce(null);
    logout.mockResolvedValue(undefined);
    const client = createTestQueryClient();
    const wrapper = createQueryWrapper(client);
    const me = renderHook(() => useMeQuery(true), { wrapper });
    await waitFor(() => expect(me.result.current.data).toEqual({ id: 'u1', name: 'Ana' }));

    const mutation = renderHook(() => useLogout(), { wrapper });
    mutation.result.current.mutate();

    await waitFor(() => expect(me.result.current.data).toBeNull());
    expect(logout).toHaveBeenCalledTimes(1);
    expect(fetchMe).toHaveBeenCalledTimes(2);
  });
});
