import { z } from 'zod';

export const LEAGUE_NAME_MAX = 60;
export const LEAGUE_PLAYER_NAME_MAX = 50;
export const LEAGUE_PLAYERS_MAX = 30;

/** One name per line: trimmed, blank lines dropped. */
export const parsePlayerLines = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');

export const createLeagueSchema = z.object({
  name: z
    .string()
    .transform((value) => value.trim())
    .pipe(
      z
        .string()
        .min(1, 'Dê um nome à liga.')
        .max(LEAGUE_NAME_MAX, `O nome deve ter no máximo ${LEAGUE_NAME_MAX} caracteres.`)
    ),
  players: z.string().superRefine((text, ctx) => {
    const names = parsePlayerLines(text);
    if (names.length > LEAGUE_PLAYERS_MAX) {
      ctx.addIssue({
        code: 'custom',
        message: `Use no máximo ${LEAGUE_PLAYERS_MAX} jogadores.`,
      });
      return;
    }
    const tooLong = names.find((name) => name.length > LEAGUE_PLAYER_NAME_MAX);
    if (tooLong !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message: `"${tooLong}" passa de ${LEAGUE_PLAYER_NAME_MAX} caracteres.`,
      });
      return;
    }
    const seen = new Set<string>();
    for (const name of names) {
      const key = name.toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: 'custom',
          message: `"${name}" aparece duas vezes. Use "${name} S." para diferenciar.`,
        });
        return;
      }
      seen.add(key);
    }
  }),
});

/** What the inputs hold (text); the parsed output has the trimmed name. */
export type CreateLeagueValues = z.input<typeof createLeagueSchema>;
