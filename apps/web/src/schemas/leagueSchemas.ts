import { z } from 'zod';
import type { FieldErrors, Resolver } from 'react-hook-form';
import {
  MAP_URL_MAX_LENGTH,
  PLACE_NAME_MAX_LENGTH,
  roomDetailsBodySchema,
} from '@futmeet/shared/schemas';
import type { LeagueDetails } from '@futmeet/shared/types';
import { centsToReais, emptyToNull, reaisToCents, textToMaxPlayers } from './roomDetailsForm';

export const LEAGUE_NAME_MAX = 60;
export const LEAGUE_PLAYERS_MAX = 30;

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
});

export type CreateLeagueValues = z.input<typeof createLeagueSchema>;

/** Why `name` cannot join `existing`, or null when it can. Duplicates ignore case. */
export const checkNewLeaguePlayer = (name: string, existing: readonly string[]): string | null => {
  if (existing.length >= LEAGUE_PLAYERS_MAX) {
    return `No máximo ${LEAGUE_PLAYERS_MAX} jogadores fixos.`;
  }
  const key = name.toLowerCase();
  if (existing.some((other) => other.toLowerCase() === key)) {
    return `"${name}" já foi adicionado. Use "Lucas S." para diferenciar.`;
  }
  return null;
};

/** What the league form holds. Every input is text, so an empty input is an empty string. */
export interface LeagueFormValues {
  name: string;
  playTime: string;
  /** Amount in reais as typed, for example "12" or "12,50". */
  costAmount: string;
  placeName: string;
  mapUrl: string;
  /** As typed, for example "14". Empty means no limit. */
  maxPlayersText: string;
}

export const EMPTY_LEAGUE_FORM: LeagueFormValues = {
  name: '',
  playTime: '',
  costAmount: '',
  placeName: '',
  mapUrl: '',
  maxPlayersText: '',
};

type DetailsField = Exclude<keyof LeagueFormValues, 'name'>;

/** Same rules as a room's details, minus the date, which the host picks in the room. */
const leagueDetailsBodySchema = roomDetailsBodySchema.pick({
  time: true,
  placeName: true,
  mapUrl: true,
  costPerPlayerCents: true,
  maxPlayers: true,
});

const DETAILS_MESSAGES: Record<DetailsField, string> = {
  playTime: 'Horário inválido. Use o formato HH:mm.',
  placeName: `O local deve ter de 1 a ${PLACE_NAME_MAX_LENGTH} caracteres.`,
  mapUrl: `Use um endereço ou um link https:// com até ${MAP_URL_MAX_LENGTH} caracteres.`,
  costAmount: 'Valor inválido. Use reais, por exemplo 12 ou 12,50.',
  maxPlayersText: 'Máximo de jogadores deve ser um número de 2 a 100.',
};

const FIELD_BY_BODY_KEY: Record<string, DetailsField> = {
  time: 'playTime',
  costPerPlayerCents: 'costAmount',
  maxPlayers: 'maxPlayersText',
};

const valuesToDetails = (values: LeagueFormValues) => {
  const amount = emptyToNull(values.costAmount);
  return {
    time: emptyToNull(values.playTime),
    placeName: emptyToNull(values.placeName),
    mapUrl: emptyToNull(values.mapUrl),
    costPerPlayerCents: amount === null ? null : reaisToCents(amount),
    maxPlayers: textToMaxPlayers(values.maxPlayersText),
  };
};

/** The details to send: only the fields that were filled in, or undefined when none were. */
export const formToLeagueDetails = (
  values: LeagueFormValues
): Partial<LeagueDetails> | undefined => {
  const { time, placeName, mapUrl, costPerPlayerCents, maxPlayers } = valuesToDetails(values);
  const details: Partial<LeagueDetails> = {
    ...(time !== null && { playTime: time }),
    ...(placeName !== null && { placeName }),
    ...(mapUrl !== null && { mapUrl }),
    ...(costPerPlayerCents !== null && { costPerPlayerCents }),
    ...(maxPlayers !== null && { maxPlayers }),
  };
  return Object.keys(details).length > 0 ? details : undefined;
};

/** Prefills the details form from a league's details. */
export const leagueDetailsToForm = (details: LeagueDetails): LeagueFormValues => ({
  ...EMPTY_LEAGUE_FORM,
  playTime: details.playTime ?? '',
  costAmount: details.costPerPlayerCents === null ? '' : centsToReais(details.costPerPlayerCents),
  placeName: details.placeName ?? '',
  mapUrl: details.mapUrl ?? '',
  maxPlayersText: details.maxPlayers === null ? '' : String(details.maxPlayers),
});

/** Every details field for a PATCH: an emptied input is sent as null, which clears it. */
export const formToLeagueDetailsPatch = (values: LeagueFormValues): LeagueDetails => {
  const { time, placeName, mapUrl, costPerPlayerCents, maxPlayers } = valuesToDetails(values);
  return { playTime: time, placeName, mapUrl, costPerPlayerCents, maxPlayers };
};

export const CLEARED_LEAGUE_DETAILS: LeagueDetails = {
  playTime: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};

const detailsErrors = (values: LeagueFormValues): FieldErrors<LeagueFormValues> => {
  const errors: FieldErrors<LeagueFormValues> = {};
  const details = leagueDetailsBodySchema.safeParse(valuesToDetails(values));
  if (details.success) return errors;
  for (const issue of details.error.issues) {
    const key = issue.path[0] as string;
    const field = FIELD_BY_BODY_KEY[key] ?? (key as DetailsField);
    errors[field] ??= { type: 'validation', message: DETAILS_MESSAGES[field] };
  }
  return errors;
};

/** Checks only the optional details, for a league that already has a name. */
export const leagueDetailsResolver: Resolver<LeagueFormValues> = (values) => {
  const errors = detailsErrors(values);
  if (Object.keys(errors).length > 0) return { values: {}, errors };
  return { values, errors: {} };
};

/** Checks the name and the optional details together; messages are in Portuguese. */
export const leagueFormResolver: Resolver<LeagueFormValues> = (values) => {
  const errors = detailsErrors(values);

  const name = createLeagueSchema.safeParse({ name: values.name });
  if (!name.success) {
    errors.name = { type: 'validation', message: name.error.issues[0]?.message };
  }

  if (Object.keys(errors).length > 0) return { values: {}, errors };
  return { values: { ...values, name: values.name.trim() }, errors: {} };
};
