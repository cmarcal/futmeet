import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { readPlayersPerTeam, usePlayersPerTeam } from './usePlayersPerTeam';

const KEY = 'futmeet:players-per-team:g1';

interface Props {
  playerCount: number;
  teamCount: number;
  enabled?: boolean;
  maxPlayers?: number | null;
}

const setup = (initial: Props) => {
  const setTeamCount = vi.fn();
  const hook = renderHook(
    (props: Props) =>
      usePlayersPerTeam({
        gameId: 'g1',
        setTeamCount,
        maxPlayers: null,
        ...props,
        enabled: props.enabled ?? true,
      }),
    { initialProps: initial }
  );
  return { setTeamCount, ...hook };
};

describe('usePlayersPerTeam', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('defaults to 6 players per team', () => {
    const { result } = setup({ playerCount: 12, teamCount: 2 });
    expect(result.current.playersPerTeam).toBe(6);
  });

  it('seeds the default from the vagas when nothing is stored', () => {
    const { result } = setup({ playerCount: 7, teamCount: 3, maxPlayers: 7 });
    expect(result.current.playersPerTeam).toBe(3);
    expect(result.current.derivedTeamCount).toBe(3);
  });

  it('keeps 6 when the vagas are null or large', () => {
    const none = setup({ playerCount: 12, teamCount: 2, maxPlayers: null });
    expect(none.result.current.playersPerTeam).toBe(6);
    const large = setup({ playerCount: 12, teamCount: 2, maxPlayers: 14 });
    expect(large.result.current.playersPerTeam).toBe(6);
  });

  it('clamps a stored value to half the vagas without rewriting it, sending once', () => {
    window.localStorage.setItem(KEY, '15');
    const { result, setTeamCount } = setup({ playerCount: 15, teamCount: 2, maxPlayers: 15 });
    expect(result.current.maxPlayersPerTeam).toBe(7);
    expect(result.current.playersPerTeam).toBe(7);
    expect(result.current.derivedTeamCount).toBe(3);
    expect(window.localStorage.getItem(KEY)).toBe('15');
    expect(setTeamCount).toHaveBeenCalledTimes(1);
    expect(setTeamCount).toHaveBeenCalledWith(3);
  });

  it('brings the stored choice back when the limit is removed', () => {
    window.localStorage.setItem(KEY, '15');
    const { result, rerender } = setup({ playerCount: 15, teamCount: 2, maxPlayers: 15 });
    expect(result.current.playersPerTeam).toBe(7);
    rerender({ playerCount: 15, teamCount: 2, maxPlayers: null });
    expect(result.current.playersPerTeam).toBe(15);
  });

  it('ignores a choice above the maximum', () => {
    const { result } = setup({ playerCount: 15, teamCount: 2, maxPlayers: 15 });
    act(() => result.current.setPlayersPerTeam(8));
    expect(result.current.playersPerTeam).toBe(6);
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it('reads a stored value clamped to half the vagas', () => {
    window.localStorage.setItem(KEY, '15');
    expect(readPlayersPerTeam('g1', 15)).toBe(7);
    expect(readPlayersPerTeam('g1', null)).toBe(15);
  });

  it('lets a stored value win over the seeded default', () => {
    window.localStorage.setItem(KEY, '5');
    const { result } = setup({ playerCount: 7, teamCount: 2, maxPlayers: 11 });
    expect(result.current.playersPerTeam).toBe(5);
  });

  it('uses the seeded default once the vagas load, sending the derived team count once', () => {
    const { setTeamCount, result, rerender } = setup({
      playerCount: 7,
      teamCount: 2,
      maxPlayers: null,
      enabled: false,
    });
    expect(result.current.playersPerTeam).toBe(6);
    rerender({ playerCount: 7, teamCount: 2, maxPlayers: 7, enabled: true });
    expect(result.current.playersPerTeam).toBe(3);
    expect(setTeamCount).toHaveBeenCalledTimes(1);
    expect(setTeamCount).toHaveBeenCalledWith(3);
    rerender({ playerCount: 7, teamCount: 2, maxPlayers: 7, enabled: true });
    expect(setTeamCount).toHaveBeenCalledTimes(1);
  });

  it('does not store the seeded default', () => {
    setup({ playerCount: 7, teamCount: 3, maxPlayers: 7 });
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it('keeps an explicit choice when the vagas change', () => {
    const { result, rerender } = setup({ playerCount: 7, teamCount: 3, maxPlayers: 14 });
    act(() => result.current.setPlayersPerTeam(6));
    rerender({ playerCount: 7, teamCount: 3, maxPlayers: 12 });
    expect(result.current.playersPerTeam).toBe(6);
  });

  it('does not send anything when the stored team count already matches', () => {
    const { setTeamCount } = setup({ playerCount: 12, teamCount: 2 });
    expect(setTeamCount).not.toHaveBeenCalled();
  });

  it('applies the derived team count once on first load', () => {
    const { setTeamCount, rerender } = setup({ playerCount: 13, teamCount: 2 });
    expect(setTeamCount).toHaveBeenCalledTimes(1);
    expect(setTeamCount).toHaveBeenCalledWith(3);
    rerender({ playerCount: 13, teamCount: 2 });
    expect(setTeamCount).toHaveBeenCalledTimes(1);
  });

  it('sends nothing while disabled', () => {
    const { setTeamCount } = setup({ playerCount: 13, teamCount: 2, enabled: false });
    expect(setTeamCount).not.toHaveBeenCalled();
  });

  it('re-derives when the player count changes', () => {
    const { setTeamCount, rerender } = setup({ playerCount: 12, teamCount: 2 });
    rerender({ playerCount: 13, teamCount: 2 });
    expect(setTeamCount).toHaveBeenCalledWith(3);
  });

  it('re-derives when the per-team value changes and stores it', () => {
    const { setTeamCount, result } = setup({ playerCount: 12, teamCount: 2 });
    act(() => result.current.setPlayersPerTeam(4));
    expect(setTeamCount).toHaveBeenCalledWith(3);
    expect(window.localStorage.getItem(KEY)).toBe('4');
  });

  it('does not send again when the polled team count changes without a new derived value', () => {
    const { setTeamCount, rerender } = setup({ playerCount: 13, teamCount: 2 });
    rerender({ playerCount: 13, teamCount: 3 });
    rerender({ playerCount: 13, teamCount: 2 });
    expect(setTeamCount).toHaveBeenCalledTimes(1);
  });

  it('does not overwrite a team count set from another device', () => {
    const { setTeamCount, rerender } = setup({ playerCount: 12, teamCount: 2 });
    rerender({ playerCount: 12, teamCount: 4 });
    expect(setTeamCount).not.toHaveBeenCalled();
  });

  it('ignores invalid per-team values', () => {
    const { result } = setup({ playerCount: 12, teamCount: 2 });
    act(() => result.current.setPlayersPerTeam(0));
    act(() => result.current.setPlayersPerTeam(99));
    expect(result.current.playersPerTeam).toBe(6);
  });

  it('readPlayersPerTeam falls back to the vagas default', () => {
    expect(readPlayersPerTeam('g1', 9)).toBe(4);
    expect(readPlayersPerTeam('g1', null)).toBe(6);
    window.localStorage.setItem(KEY, '3');
    expect(readPlayersPerTeam('g1', 9)).toBe(3);
  });

  it('reads a stored value and ignores a corrupt one', () => {
    window.localStorage.setItem(KEY, '4');
    expect(setup({ playerCount: 12, teamCount: 3 }).result.current.playersPerTeam).toBe(4);
    window.localStorage.setItem(KEY, 'abc');
    expect(setup({ playerCount: 12, teamCount: 2 }).result.current.playersPerTeam).toBe(6);
  });

  it('survives blocked storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = setup({ playerCount: 12, teamCount: 2 });
    expect(result.current.playersPerTeam).toBe(6);
    act(() => result.current.setPlayersPerTeam(5));
    expect(result.current.playersPerTeam).toBe(5);
  });
});
