import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { createQueryWrapper, createTestQueryClient } from '../../test/queryWrapper';
import { useReorderMutation } from './reorderMutation';

interface Holder {
  players: string[];
}

const KEY = ['holder', '1'] as const;

describe('useReorderMutation', () => {
  it('optimistically reorders the cached players and invalidates on settle', async () => {
    const client = createTestQueryClient();
    client.setQueryData<Holder>(KEY, { players: ['a', 'b', 'c'] });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const reorder = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useReorderMutation<Holder>({ queryKey: KEY, reorder }), {
      wrapper: createQueryWrapper(client),
    });

    await act(async () => {
      await result.current.mutateAsync({ fromIndex: 0, toIndex: 2 });
    });

    expect(reorder).toHaveBeenCalledWith(0, 2);
    expect(client.getQueryData<Holder>(KEY)?.players).toEqual(['b', 'c', 'a']);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: KEY });
  });

  it('rolls the cache back when the request fails', async () => {
    const client = createTestQueryClient();
    client.setQueryData<Holder>(KEY, { players: ['a', 'b'] });
    const reorder = vi.fn().mockRejectedValue(new Error('nope'));
    const { result } = renderHook(() => useReorderMutation<Holder>({ queryKey: KEY, reorder }), {
      wrapper: createQueryWrapper(client),
    });

    act(() => result.current.mutate({ fromIndex: 0, toIndex: 1 }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(client.getQueryData<Holder>(KEY)?.players).toEqual(['a', 'b']);
  });

  it('does nothing optimistic when there is no cached data', async () => {
    const client = createTestQueryClient();
    const reorder = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useReorderMutation<Holder>({ queryKey: KEY, reorder }), {
      wrapper: createQueryWrapper(client),
    });

    await act(async () => {
      await result.current.mutateAsync({ fromIndex: 0, toIndex: 1 });
    });

    expect(client.getQueryData(KEY)).toBeUndefined();
  });
});
