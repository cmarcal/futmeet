import { useEffect, useRef, useState } from 'react';
import {
  MAX_PLAYERS_PER_TEAM,
  MIN_PLAYERS_PER_TEAM,
  defaultPlayersPerTeam,
  deriveTeamCount,
  maxPlayersPerTeam,
} from '../utils/teamSplit';

const storageKey = (gameId: string) => `futmeet:players-per-team:${gameId}`;

const isValid = (value: number) =>
  Number.isInteger(value) && value >= MIN_PLAYERS_PER_TEAM && value <= MAX_PLAYERS_PER_TEAM;

const readStored = (gameId: string): number | null => {
  try {
    const raw = window.localStorage.getItem(storageKey(gameId));
    if (raw === null) return null;
    const stored = Number(raw);
    return isValid(stored) ? stored : null;
  } catch {
    return null;
  }
};

/** The players-per-team choice of this browser for a game, or the default for its vagas. */
export const readPlayersPerTeam = (gameId: string, maxPlayers: number | null): number =>
  Math.min(readStored(gameId) ?? defaultPlayersPerTeam(maxPlayers), maxPlayersPerTeam(maxPlayers));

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
  /** Vagas of the game: seeds the default when this browser has no stored choice. */
  maxPlayers: number | null;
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
 *
 * Only an explicit choice is stored. Without one the value follows the vagas, so it is right as soon
 * as the game loads, and a stored choice always wins over it.
 */
export const usePlayersPerTeam = ({
  gameId,
  playerCount,
  teamCount,
  maxPlayers,
  setTeamCount,
  enabled,
}: Options) => {
  const [chosen, setChosen] = useState(() => readStored(gameId));
  const maxPerTeam = maxPlayersPerTeam(maxPlayers);
  const playersPerTeam = Math.min(chosen ?? defaultPlayersPerTeam(maxPlayers), maxPerTeam);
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
    if (!isValid(value) || value > maxPerTeam) return;
    setChosen(value);
    writeStored(gameId, value);
  };

  return {
    playersPerTeam,
    maxPlayersPerTeam: maxPerTeam,
    setPlayersPerTeam,
    derivedTeamCount: derived,
  };
};
