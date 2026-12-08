import { describe, it, expect } from 'vitest';
import {
  EMPTY_LEAGUE_FORM,
  checkNewLeaguePlayer,
  createLeagueSchema,
  CLEARED_LEAGUE_DETAILS,
  formToLeagueDetails,
  formToLeagueDetailsPatch,
  leagueDetailsResolver,
  leagueDetailsToForm,
  leagueFormResolver,
  type LeagueFormValues,
} from './leagueSchemas';

const messageOf = (name: string) => {
  const result = createLeagueSchema.safeParse({ name });
  return result.success ? null : (result.error.issues[0]?.message ?? null);
};

describe('createLeagueSchema', () => {
  it('trims the name', () => {
    const result = createLeagueSchema.safeParse({ name: '  Quinta  ' });
    expect(result.success && result.data.name).toBe('Quinta');
  });

  it('requires a name', () => {
    expect(messageOf('   ')).toBe('Dê um nome à liga.');
  });

  it('caps the name at 60 characters', () => {
    expect(messageOf('a'.repeat(61))).toMatch(/no máximo 60/);
    expect(messageOf('a'.repeat(60))).toBeNull();
  });
});

describe('checkNewLeaguePlayer', () => {
  it('accepts a new name', () => {
    expect(checkNewLeaguePlayer('Bruno', ['Ana'])).toBeNull();
  });

  it('rejects a duplicate ignoring case', () => {
    expect(checkNewLeaguePlayer('ANA', ['Ana'])).toBe(
      '"ANA" já foi adicionado. Use "Lucas S." para diferenciar.'
    );
  });

  it('allows the 30th player and rejects the 31st', () => {
    const names = (count: number) => Array.from({ length: count }, (_, index) => `J${index}`);
    expect(checkNewLeaguePlayer('Novo', names(29))).toBeNull();
    expect(checkNewLeaguePlayer('Novo', names(30))).toBe('No máximo 30 jogadores fixos.');
  });
});

describe('formToLeagueDetails', () => {
  it('returns undefined when no detail was filled in', () => {
    expect(formToLeagueDetails(EMPTY_LEAGUE_FORM)).toBeUndefined();
    expect(formToLeagueDetails({ ...EMPTY_LEAGUE_FORM, placeName: '   ' })).toBeUndefined();
  });

  it('sends only the filled fields, with BRL converted to cents', () => {
    expect(
      formToLeagueDetails({
        ...EMPTY_LEAGUE_FORM,
        playTime: '20:30',
        costAmount: '12,50',
        placeName: ' Arena Sul ',
        maxPlayersText: '14',
      })
    ).toEqual({
      playTime: '20:30',
      costPerPlayerCents: 1250,
      placeName: 'Arena Sul',
      maxPlayers: 14,
    });
  });

  it('sends the map link when set', () => {
    expect(formToLeagueDetails({ ...EMPTY_LEAGUE_FORM, mapUrl: 'https://maps.example/x' })).toEqual(
      {
        mapUrl: 'https://maps.example/x',
      }
    );
  });
});

describe('leagueFormResolver', () => {
  const run = (overrides: Partial<LeagueFormValues>) =>
    leagueFormResolver({ ...EMPTY_LEAGUE_FORM, name: 'Quinta', ...overrides }, undefined, {
      fields: {},
      shouldUseNativeValidation: false,
    });

  it('accepts a name alone and trims it', async () => {
    const result = await run({ name: '  Quinta ' });
    expect(result.errors).toEqual({});
    expect(result.values).toMatchObject({ name: 'Quinta' });
  });

  it('accepts every detail filled in', async () => {
    const result = await run({
      playTime: '08:05',
      costAmount: '12',
      placeName: 'Arena',
      mapUrl: 'Rua A, 12',
      maxPlayersText: '14',
    });
    expect(result.errors).toEqual({});
  });

  it('reports the name', async () => {
    const result = await run({ name: ' ' });
    expect(result.errors.name?.message).toBe('Dê um nome à liga.');
  });

  it('reports a bad time, value, vagas, place and map', async () => {
    const result = await run({
      playTime: '25:00',
      costAmount: '12,345',
      maxPlayersText: '1',
      placeName: 'a'.repeat(101),
      mapUrl: 'http://x.example',
    });
    expect(Object.keys(result.errors).sort()).toEqual([
      'costAmount',
      'mapUrl',
      'maxPlayersText',
      'placeName',
      'playTime',
    ]);
    expect(result.errors.playTime?.message).toMatch(/HH:mm/);
    expect(result.errors.costAmount?.message).toMatch(/Valor inválido/);
  });
});

describe('leagueDetailsToForm', () => {
  it('writes the details the way a person types them', () => {
    expect(
      leagueDetailsToForm({
        playTime: '20:00',
        costPerPlayerCents: 2550,
        placeName: 'Arena Sul',
        mapUrl: 'https://maps.example/a',
        maxPlayers: 14,
      })
    ).toEqual({
      name: '',
      playTime: '20:00',
      costAmount: '25,50',
      placeName: 'Arena Sul',
      mapUrl: 'https://maps.example/a',
      maxPlayersText: '14',
    });
  });

  it('leaves unset details empty', () => {
    expect(leagueDetailsToForm(CLEARED_LEAGUE_DETAILS)).toEqual(EMPTY_LEAGUE_FORM);
  });
});

describe('formToLeagueDetailsPatch', () => {
  it('converts reais to cents and sends null for empty inputs', () => {
    expect(
      formToLeagueDetailsPatch({ ...EMPTY_LEAGUE_FORM, placeName: ' Arena ', costAmount: '12,5' })
    ).toEqual({
      playTime: null,
      placeName: 'Arena',
      mapUrl: null,
      costPerPlayerCents: 1250,
      maxPlayers: null,
    });
  });
});

describe('leagueDetailsResolver', () => {
  const run = (overrides: Partial<LeagueFormValues>) =>
    leagueDetailsResolver({ ...EMPTY_LEAGUE_FORM, ...overrides }, undefined, {
      fields: {},
      shouldUseNativeValidation: false,
    });

  it('accepts empty details and does not ask for a name', async () => {
    expect((await run({})).errors).toEqual({});
  });

  it('reports a bad value', async () => {
    const result = await run({ costAmount: 'abc' });
    expect(result.errors.costAmount?.message).toMatch(/Valor inválido/);
  });
});
