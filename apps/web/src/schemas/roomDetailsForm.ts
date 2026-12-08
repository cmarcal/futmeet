import type { FieldErrors, Resolver } from 'react-hook-form';
import { roomDetailsBodySchema, type RoomDetailsBody } from '@futmeet/shared/schemas';
import type { RoomDetails } from '../types';

/** What the form holds: every input is text, so an empty input is an empty string. */
export interface RoomDetailsFormValues {
  date: string;
  time: string;
  placeName: string;
  mapUrl: string;
  /** Amount in reais as typed, for example "120" or "12,50". */
  costAmount: string;
  /** Vagas as typed, for example "12". Empty means no limit. */
  maxPlayersText: string;
}

export const EMPTY_DETAILS_FORM: RoomDetailsFormValues = {
  date: '',
  time: '',
  placeName: '',
  mapUrl: '',
  costAmount: '',
  maxPlayersText: '',
};

export const EMPTY_DETAILS_BODY: RoomDetailsBody = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};

const REAIS_PATTERN = /^\d{1,7}(?:[.,]\d{1,2})?$/;

/** "12,50" or "12.5" to 1250 cents. NaN when the text is not an amount with at most two decimals. */
export const reaisToCents = (text: string): number => {
  const trimmed = text.trim();
  if (!REAIS_PATTERN.test(trimmed)) return Number.NaN;
  const [whole = '0', fraction = ''] = trimmed.replace(',', '.').split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
};

/** 1250 cents to "12,50" and 12000 to "120", the way a person types it back. */
export const centsToReais = (cents: number): string => {
  const whole = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest === 0 ? String(whole) : `${whole},${String(rest).padStart(2, '0')}`;
};

export const emptyToNull = (text: string): string | null => {
  const trimmed = text.trim();
  return trimmed === '' ? null : trimmed;
};

const MAX_PLAYERS_PATTERN = /^\d{1,3}$/;

/** "12" to 12. NaN when the text is not a whole number, so the schema reports it. */
export const textToMaxPlayers = (text: string): number | null => {
  const trimmed = emptyToNull(text);
  if (trimmed === null) return null;
  return MAX_PLAYERS_PATTERN.test(trimmed) ? Number(trimmed) : Number.NaN;
};

/** Empty inputs become null. */
export const formToBody = (values: RoomDetailsFormValues): RoomDetailsBody => {
  const amount = emptyToNull(values.costAmount);
  return {
    date: emptyToNull(values.date),
    time: emptyToNull(values.time),
    placeName: emptyToNull(values.placeName),
    mapUrl: emptyToNull(values.mapUrl),
    costPerPlayerCents: amount === null ? null : reaisToCents(amount),
    maxPlayers: textToMaxPlayers(values.maxPlayersText),
  };
};

export const detailsToForm = (details: RoomDetails): RoomDetailsFormValues => ({
  date: details.date ?? '',
  time: details.time ?? '',
  placeName: details.placeName ?? '',
  mapUrl: details.mapUrl ?? '',
  costAmount: details.costPerPlayerCents === null ? '' : centsToReais(details.costPerPlayerCents),
  maxPlayersText: details.maxPlayers === null ? '' : String(details.maxPlayers),
});

type FieldName = 'date' | 'time' | 'placeName' | 'mapUrl' | 'costAmount' | 'maxPlayersText';

const MESSAGES: Record<FieldName, string> = {
  date: 'Data inválida. Use uma data do calendário.',
  time: 'Horário inválido. Use o formato HH:mm.',
  placeName: 'O local deve ter de 1 a 100 caracteres.',
  mapUrl: 'Use um endereço ou um link https:// com até 500 caracteres.',
  costAmount: 'Valor inválido. Use reais, por exemplo 12 ou 12,50.',
  maxPlayersText: 'Vagas deve ser um número de 2 a 100.',
};

const FIELD_BY_BODY_KEY: Record<string, FieldName> = {
  costPerPlayerCents: 'costAmount',
  maxPlayers: 'maxPlayersText',
};

const fieldOf = (path: readonly PropertyKey[]): FieldName =>
  FIELD_BY_BODY_KEY[path[0] as string] ?? (path[0] as FieldName);

/**
 * Validates with the same schema the API uses, so the form and the server agree. Issue paths are
 * mapped back to form field names and given Portuguese messages.
 */
export const roomDetailsResolver: Resolver<RoomDetailsFormValues> = (values) => {
  const result = roomDetailsBodySchema.safeParse(formToBody(values));
  if (result.success) return { values, errors: {} };

  const errors: FieldErrors<RoomDetailsFormValues> = {};
  for (const issue of result.error.issues) {
    const field = fieldOf(issue.path);
    errors[field] ??= { type: 'validation', message: MESSAGES[field] };
  }
  return { values: {}, errors };
};
