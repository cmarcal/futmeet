import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_PLAYERS_PER_TEAM,
  MAX_PLAYERS_PER_TEAM,
  MIN_PLAYERS_PER_TEAM,
  deriveTeamCount,
} from '../utils/teamSplit';

const storageKey = (gameId: string) => `futmeet:players-per-team:${gameId}`;

const isValid = (value: number) =>
  Number.isInteger(value) && value >= MIN_PLAYERS_PER_TEAM && value <= MAX_PLAYERS_PER_TEAM;

/** The players-per-team choice of this browser for a game, or the default. */
export const readPlayersPerTeam = (gameId: string): number => {
  try {
    const stored = Number(window.localStorage.getItem(storageKey(gameId)));
    return isValid(stored) ? stored : DEFAULT_PLAYERS_PER_TEAM;
  } catch {
    return DEFAULT_PLAYERS_PER_TEAM;
  }
};

const writeStored = (gameId: string, value: number) => {
  try {
    window.localStorage.setItem(storageKey(gameId), String(value));
  } catch {
    // Storage can be blocked; the choice then lasts for this visit only.
  }
};

interface Options {
  gameId: string;
  playerCount: number;
  teamCount: number;
  setTeamCount: (count: number) => void;
  /** False while the game is loading or being sorted: no team count is sent. */
  enabled: boolean;
}

/**
 * Players per team is the input; the API still stores `teamCount`. The derived team count is sent
 * on the first load of a game and whenever it changes (a stepper change or a player added or
 * removed), but only when it differs from the stored one. A mismatch alone never sends: the stepper
 * value is per browser, so two devices with different values would otherwise keep overwriting each
 * other's team count after every poll.
 */
export const usePlayersPerTeam = ({
  gameId,
  playerCount,
  teamCount,
  setTeamCount,
  enabled,
}: Options) => {
  const [playersPerTeam, setValue] = useState(() => readPlayersPerTeam(gameId));
  const setRef = useRef(setTeamCount);
  setRef.current = setTeamCount;
  const handled = useRef<number | null>(null);
  const teamCountRef = useRef(teamCount);
  teamCountRef.current = teamCount;
  const derived = deriveTeamCount(playerCount, playersPerTeam);

  useEffect(() => {
    if (!enabled) return;
    if (handled.current === derived) return;
    handled.current = derived;
    if (derived !== teamCountRef.current) setRef.current(derived);
  }, [enabled, derived]);

  const setPlayersPerTeam = (value: number) => {
    if (!isValid(value)) return;
    setValue(value);
    writeStored(gameId, value);
  };

  return { playersPerTeam, setPlayersPerTeam, derivedTeamCount: derived };
};
