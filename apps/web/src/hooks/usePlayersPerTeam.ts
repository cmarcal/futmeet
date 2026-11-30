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

const readStored = (gameId: string): number => {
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
 * Players per team is the input; the API still stores `teamCount`. Whenever the derived team count
 * differs from the stored one, send it once (also covers the first load of a game).
 */
export const usePlayersPerTeam = ({
  gameId,
  playerCount,
  teamCount,
  setTeamCount,
  enabled,
}: Options) => {
  const [playersPerTeam, setValue] = useState(() => readStored(gameId));
  const setRef = useRef(setTeamCount);
  setRef.current = setTeamCount;
  const lastSent = useRef<number | null>(null);
  const derived = deriveTeamCount(playerCount, playersPerTeam);

  useEffect(() => {
    if (!enabled) return;
    if (derived === teamCount) {
      lastSent.current = null;
      return;
    }
    if (lastSent.current === derived) return;
    lastSent.current = derived;
    setRef.current(derived);
  }, [enabled, derived, teamCount]);

  const setPlayersPerTeam = (value: number) => {
    if (!isValid(value)) return;
    setValue(value);
    writeStored(gameId, value);
  };

  return { playersPerTeam, setPlayersPerTeam, derivedTeamCount: derived };
};
