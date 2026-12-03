import { describe, it, expect, vi } from 'vitest';
import { renderHook, screen, act, fireEvent, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ToastProvider } from '../components/Toast';
import { useUndoRemove } from './useUndoRemove';
import type { Player } from '../types';

const wrapper = ({ children }: { children: ReactNode }) => (
  <ToastProvider>{children}</ToastProvider>
);

const makePlayer = (overrides: Partial<Player> = {}): Player => ({
  id: 'p1',
  name: 'Ana',
  timestamp: new Date(0),
  priority: false,
  ...overrides,
});

const setup = () => {
  const addPlayer = vi.fn().mockResolvedValue(makePlayer({ id: 'new' }));
  const togglePriority = vi.fn().mockResolvedValue(undefined);
  const hook = renderHook(() => useUndoRemove({ addPlayer, togglePriority }), { wrapper });
  return { addPlayer, togglePriority, ...hook };
};

// The toast region lives in the provider that wraps the hook, so render it through the same tree.
const renderWithRegion = () => {
  const addPlayer = vi.fn().mockResolvedValue(makePlayer({ id: 'new' }));
  const togglePriority = vi.fn().mockResolvedValue(undefined);
  let announce: (player: Player) => void = () => undefined;
  const Probe = () => {
    announce = useUndoRemove({ addPlayer, togglePriority });
    return null;
  };
  render(
    <ToastProvider>
      <Probe />
    </ToastProvider>
  );
  return { addPlayer, togglePriority, announce: (p: Player) => announce(p) };
};

describe('useUndoRemove', () => {
  it('returns a function', () => {
    expect(typeof setup().result.current).toBe('function');
  });

  it('announces the removal with an Undo action', () => {
    const { announce } = renderWithRegion();
    act(() => announce(makePlayer()));
    expect(screen.getByRole('status')).toHaveTextContent('Ana removido');
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
  });

  it('re-adds the player by name on Undo', async () => {
    const { announce, addPlayer, togglePriority } = renderWithRegion();
    act(() => announce(makePlayer()));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Desfazer' })));
    expect(addPlayer).toHaveBeenCalledWith({ name: 'Ana', role: undefined });
    expect(togglePriority).not.toHaveBeenCalled();
  });

  it('restores priority on the re-added player', async () => {
    const { announce, addPlayer, togglePriority } = renderWithRegion();
    act(() => announce(makePlayer({ priority: true })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Desfazer' })));
    expect(addPlayer).toHaveBeenCalledWith({ name: 'Ana', role: undefined });
    expect(togglePriority).toHaveBeenCalledWith('new');
  });

  it('re-adds the player with the same role, then restores priority', async () => {
    const { announce, addPlayer, togglePriority } = renderWithRegion();
    act(() => announce(makePlayer({ priority: true, role: 'attacker' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Desfazer' })));
    expect(addPlayer).toHaveBeenCalledWith({ name: 'Ana', role: 'attacker' });
    expect(togglePriority).toHaveBeenCalledWith('new');
  });

  it('swallows a failed re-add so the page alert is the only report', async () => {
    const { announce, addPlayer } = renderWithRegion();
    addPlayer.mockRejectedValue(new Error('x'));
    act(() => announce(makePlayer()));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Desfazer' })));
    expect(addPlayer).toHaveBeenCalledOnce();
  });
});
