import type { LeagueHistoryRound, LeaguePlayer } from '@futmeet/shared/types';
import { ApiError } from '../api/client';
import type { ScoreRow } from '../components/LeagueScoresForm';
import { getApiErrorMessage } from './apiErrors';

const NOT_ELIGIBLE_MESSAGE =
  'Alguém da lista não é fixo nesta rodada. Atualize a página e tente de novo.';

/** A round without `playerIds` (created before the field existed) falls back to every current regular. */
export const playedRound = (round: LeagueHistoryRound, players: LeaguePlayer[]): LeaguePlayer[] => {
  if (round.playerIds.length === 0) return players;
  const played = new Set(round.playerIds);
  return players.filter((player) => played.has(player.id));
};

/** One row per regular who played, plus anyone already graded (a former regular stays visible). */
export const scoreRows = (round: LeagueHistoryRound, players: LeaguePlayer[]): ScoreRow[] => {
  const grades = new Map(round.scores.map((score) => [score.playerId, score]));
  return playedRound(round, players)
    .filter((player) => player.kind === 'regular' || grades.has(player.id))
    .map((player) => ({
      playerId: player.id,
      name: player.name,
      valueTenths: grades.get(player.id)?.valueTenths ?? null,
      goals: grades.get(player.id)?.goals ?? null,
      assists: grades.get(player.id)?.assists ?? null,
      editable: player.kind === 'regular',
    }));
};

/** Rotating players who played the round and have no grade. */
export const rotatingNames = (round: LeagueHistoryRound, players: LeaguePlayer[]): string[] => {
  if (round.playerIds.length === 0) return [];
  const graded = new Set(round.scores.map((score) => score.playerId));
  return playedRound(round, players)
    .filter((player) => player.kind === 'rotating' && !graded.has(player.id))
    .map((player) => player.name);
};

export const getScoresErrorMessage = (error: Error): string => {
  if (error instanceof ApiError && error.code === 'LEAGUE_SCORE_PLAYER_NOT_ELIGIBLE') {
    return NOT_ELIGIBLE_MESSAGE;
  }
  return getApiErrorMessage(error);
};
