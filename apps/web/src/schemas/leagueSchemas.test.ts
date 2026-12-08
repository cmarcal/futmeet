import { describe, it, expect } from 'vitest';
import { createLeagueSchema, parsePlayerLines } from './leagueSchemas';

const messageOf = (name: string, players: string, field: 'name' | 'players') => {
  const result = createLeagueSchema.safeParse({ name, players });
  if (result.success) return null;
  return result.error.issues.find((issue) => issue.path[0] === field)?.message ?? null;
};

describe('parsePlayerLines', () => {
  it('trims lines and drops blank ones', () => {
    expect(parsePlayerLines('  Ana \n\n Bruno\r\n   \nCarla')).toEqual(['Ana', 'Bruno', 'Carla']);
  });

  it('returns an empty list for empty text', () => {
    expect(parsePlayerLines('')).toEqual([]);
  });
});

describe('createLeagueSchema', () => {
  it('accepts a name with no players and trims the name', () => {
    const result = createLeagueSchema.safeParse({ name: '  Quinta  ', players: '' });
    expect(result.success && result.data.name).toBe('Quinta');
  });

  it('requires a name', () => {
    expect(messageOf('   ', '', 'name')).toBe('Dê um nome à liga.');
  });

  it('caps the name at 60 characters', () => {
    expect(messageOf('a'.repeat(61), '', 'name')).toMatch(/no máximo 60/);
    expect(messageOf('a'.repeat(60), '', 'name')).toBeNull();
  });

  it('catches duplicate players ignoring case', () => {
    expect(messageOf('Q', 'Ana\nbruno\nANA', 'players')).toMatch(/"ANA" aparece duas vezes/);
  });

  it('allows 30 players and rejects 31', () => {
    const lines = (count: number) =>
      Array.from({ length: count }, (_, index) => `Jogador ${index}`).join('\n');
    expect(messageOf('Q', lines(30), 'players')).toBeNull();
    expect(messageOf('Q', lines(31), 'players')).toMatch(/no máximo 30/);
  });

  it('caps a player name at 50 characters', () => {
    expect(messageOf('Q', 'a'.repeat(51), 'players')).toMatch(/passa de 50/);
    expect(messageOf('Q', 'a'.repeat(50), 'players')).toBeNull();
  });
});
