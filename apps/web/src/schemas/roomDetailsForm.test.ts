import { describe, it, expect } from 'vitest';
import {
  EMPTY_DETAILS_BODY,
  EMPTY_DETAILS_FORM,
  centsToReais,
  emptyToNull,
  detailsToForm,
  formToBody,
  reaisToCents,
  roomDetailsResolver,
  textToMaxPlayers,
  type RoomDetailsFormValues,
} from './roomDetailsForm';

const form = (overrides: Partial<RoomDetailsFormValues> = {}): RoomDetailsFormValues => ({
  ...EMPTY_DETAILS_FORM,
  ...overrides,
});

const resolve = async (values: RoomDetailsFormValues) => {
  const result = await roomDetailsResolver(values, undefined, {} as never);
  return result as { errors: Record<string, { message: string }> };
};

describe('reaisToCents', () => {
  it.each([
    ['120', 12000],
    ['12,50', 1250],
    ['12.5', 1250],
    ['0', 0],
    ['0,05', 5],
    [' 7 ', 700],
  ])('reads %s as %i cents', (text, cents) => {
    expect(reaisToCents(text)).toBe(cents);
  });

  it.each(['abc', '-5', '1,234', '1,2,3', '12 reais', '1e3', ',5'])('rejects %s', (text) => {
    expect(reaisToCents(text)).toBeNaN();
  });
});

describe('centsToReais', () => {
  it('drops the decimals of whole reais and keeps two otherwise', () => {
    expect(centsToReais(12000)).toBe('120');
    expect(centsToReais(1250)).toBe('12,50');
    expect(centsToReais(5)).toBe('0,05');
    expect(centsToReais(0)).toBe('0');
  });
});

describe('formToBody', () => {
  it('sends null for every empty input', () => {
    expect(formToBody(EMPTY_DETAILS_FORM)).toEqual(EMPTY_DETAILS_BODY);
    expect(formToBody(form({ placeName: '   ', costAmount: ' ' }))).toEqual(EMPTY_DETAILS_BODY);
  });

  it('sends a null price when the amount is empty', () => {
    expect(formToBody(form({ costAmount: '' })).costPerPlayerCents).toBeNull();
  });

  it('builds a full body with the cost in cents', () => {
    expect(
      formToBody({
        date: '2026-12-05',
        time: '19:30',
        placeName: ' Quadra ',
        mapUrl: 'https://maps.example.com',
        costAmount: '12,50',
        maxPlayersText: ' 12 ',
      })
    ).toEqual({
      date: '2026-12-05',
      time: '19:30',
      placeName: 'Quadra',
      mapUrl: 'https://maps.example.com',
      costPerPlayerCents: 1250,
      maxPlayers: 12,
    });
  });

  it('sends null vagas for empty text, a number for digits and NaN for anything else', () => {
    expect(formToBody(form({ maxPlayersText: '' })).maxPlayers).toBeNull();
    expect(formToBody(form({ maxPlayersText: '  ' })).maxPlayers).toBeNull();
    expect(formToBody(form({ maxPlayersText: '12' })).maxPlayers).toBe(12);
    expect(formToBody(form({ maxPlayersText: 'abc' })).maxPlayers).toBeNaN();
    expect(formToBody(form({ maxPlayersText: '1,5' })).maxPlayers).toBeNaN();
  });
});

describe('detailsToForm', () => {
  it('turns null into empty inputs and cents into reais', () => {
    expect(detailsToForm(EMPTY_DETAILS_BODY)).toEqual(EMPTY_DETAILS_FORM);
    expect(
      detailsToForm({
        date: '2026-12-05',
        time: '19:30',
        placeName: 'Quadra',
        mapUrl: 'https://maps.example.com',
        costPerPlayerCents: 1200,
        maxPlayers: 12,
      })
    ).toEqual({
      date: '2026-12-05',
      time: '19:30',
      placeName: 'Quadra',
      mapUrl: 'https://maps.example.com',
      costAmount: '12',
      maxPlayersText: '12',
    });
  });
});

describe('roomDetailsResolver', () => {
  it('accepts an empty form and a full form', async () => {
    expect((await resolve(EMPTY_DETAILS_FORM)).errors).toEqual({});
    const full = form({
      date: '2026-12-05',
      time: '19:30',
      placeName: 'Quadra',
      mapUrl: 'https://maps.example.com',
      costAmount: '0',
      maxPlayersText: '12',
    });
    expect((await resolve(full)).errors).toEqual({});
  });

  it.each([
    ['date', { date: '2026-02-30' }, 'Data inválida'],
    ['time', { time: '25:00' }, 'Horário inválido'],
    ['placeName', { placeName: 'a'.repeat(101) }, 'O local deve ter'],
    ['mapUrl', { mapUrl: 'http://maps.example.com' }, 'https://'],
    ['mapUrl', { mapUrl: 'javascript:alert(1)' }, 'https://'],
    ['costAmount', { costAmount: 'abc' }, 'Valor inválido'],
    ['costAmount', { costAmount: '-3' }, 'Valor inválido'],
    ['costAmount', { costAmount: '1,234' }, 'Valor inválido'],
    ['maxPlayersText', { maxPlayersText: 'abc' }, 'Vagas deve ser'],
    ['maxPlayersText', { maxPlayersText: '1' }, 'Vagas deve ser'],
    ['maxPlayersText', { maxPlayersText: '101' }, 'Vagas deve ser'],
    ['maxPlayersText', { maxPlayersText: '2,5' }, 'Vagas deve ser'],
  ])('reports %s in Portuguese', async (field, values, message) => {
    const { errors } = await resolve(form(values));
    expect(Object.keys(errors)).toEqual([field]);
    expect(errors[field]!.message).toContain(message);
  });

  it('reports several fields at once', async () => {
    const { errors } = await resolve(form({ date: 'x', time: 'y' }));
    expect(Object.keys(errors).sort()).toEqual(['date', 'time']);
  });
});

describe('emptyToNull and textToMaxPlayers', () => {
  it('turns blank text into null and trims the rest', () => {
    expect(emptyToNull('   ')).toBeNull();
    expect(emptyToNull(' Arena ')).toBe('Arena');
  });

  it('reads vagas as a whole number, null when empty and NaN otherwise', () => {
    expect(textToMaxPlayers('')).toBeNull();
    expect(textToMaxPlayers(' 12 ')).toBe(12);
    expect(textToMaxPlayers('1x')).toBeNaN();
  });
});
