import type { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '@core/http/index.js';
import { validate } from '@core/validation/index.js';
import type { LeagueScoreController } from '@modules/league/controller/scores.js';

export const MAX_SCORES_PER_REQUEST = 60;
/** A sane ceiling for one player's goals or assists in one round; typos like 100 are rejected. */
export const MAX_STAT = 99;

export const writeScoresBodySchema = z.object({
  scores: z
    .array(
      z
        .object({
          playerId: z.uuid(),
          valueTenths: z.number().int().min(0).max(100).nullable(),
          goals: z.number().int().min(0).max(MAX_STAT).nullable().default(null),
          assists: z.number().int().min(0).max(MAX_STAT).nullable().default(null),
        })
        // The row exists only with a grade, so goals or assists without one cannot be stored.
        .refine((s) => s.valueTenths !== null || (s.goals === null && s.assists === null), {
          message: 'goals and assists need a grade',
        })
    )
    .min(1)
    .max(MAX_SCORES_PER_REQUEST)
    .refine((scores) => new Set(scores.map((s) => s.playerId)).size === scores.length, {
      message: 'playerId must not repeat',
    }),
});

const idSchema = z.string().regex(/^[A-Za-z0-9]{21}$/);
const historyParams = z.object({ leagueId: idSchema });
const writeParams = z.object({ leagueId: idSchema, roundId: idSchema });

const SCORE_PATHS = ['/:leagueId/history', '/:leagueId/rounds/:roundId/scores'];

/** The `league-scores` flag check. Call it before the league sign-in middleware, so a disabled feature stays a 404. */
export const registerScoreGate = (app: Hono<AppEnv>, controller: LeagueScoreController): void => {
  for (const path of SCORE_PATHS) app.use(path, controller.requireEnabled);
};

/** Adds the grade routes to the league app, after its flag and sign-in middleware. */
export const registerScoreRoutes = (app: Hono<AppEnv>, controller: LeagueScoreController): void => {
  // PUT /api/v1/leagues/:leagueId/rounds/:roundId/scores: { scores: { playerId, valueTenths | null }[] } -> { round }
  app.put(
    '/:leagueId/rounds/:roundId/scores',
    validate('param', writeParams),
    validate('json', writeScoresBodySchema),
    (c) => controller.write(c)
  );
  // GET /api/v1/leagues/:leagueId/history: { rounds, averages }
  app.get('/:leagueId/history', validate('param', historyParams), (c) => controller.history(c));
};
