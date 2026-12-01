import { describe, it, expect } from 'vitest';
import { sortTeams } from '../teamSorter.js';
import type { Player } from '../../types/index.js';

const makePlayer = (name: string, priority = false): Player => ({
  id: crypto.randomUUID(),
  name,
  priority,
  timestamp: new Date(),
});

describe('sortTeams', () => {
  it('returns empty array when teamCount < 2', () => {
    const players = [makePlayer('Alice')];
    expect(sortTeams(players, 1)).toEqual([]);
  });

  it('returns empty array when teamCount is 0', () => {
    expect(sortTeams([], 0)).toEqual([]);
  });

  it('returns teams with empty players arrays when players array is empty (still creates N teams)', () => {
    const teams = sortTeams([], 3);
    expect(teams).toHaveLength(3);
    teams.forEach((team) => {
      expect(team.players).toEqual([]);
    });
  });

  it('creates exactly teamCount teams', () => {
    const players = [makePlayer('Alice'), makePlayer('Bob'), makePlayer('Charlie')];
    const teams = sortTeams(players, 4);
    expect(teams).toHaveLength(4);
  });

  it('names teams "Time 1", "Time 2", etc.', () => {
    const teams = sortTeams([], 3);
    expect(teams[0].name).toBe('Time 1');
    expect(teams[1].name).toBe('Time 2');
    expect(teams[2].name).toBe('Time 3');
  });

  it('distributes 4 players into 2 teams — each team gets 2 players', () => {
    const players = [
      makePlayer('Alice'),
      makePlayer('Bob'),
      makePlayer('Charlie'),
      makePlayer('Diana'),
    ];
    const teams = sortTeams(players, 2);
    expect(teams[0].players).toHaveLength(2);
    expect(teams[1].players).toHaveLength(2);
  });

  it('distributes 3 players into 2 teams — total players preserved (3), not 4', () => {
    const players = [makePlayer('Alice'), makePlayer('Bob'), makePlayer('Charlie')];
    const teams = sortTeams(players, 2);
    const totalPlayers = teams.reduce((sum, team) => sum + team.players.length, 0);
    expect(totalPlayers).toBe(3);
  });

  it('all players in the output are a subset of the input players (none lost, none duplicated)', () => {
    const players = [
      makePlayer('Alice'),
      makePlayer('Bob'),
      makePlayer('Charlie'),
      makePlayer('Diana'),
    ];
    const inputIds = new Set(players.map((p) => p.id));
    const teams = sortTeams(players, 2);
    const outputPlayers = teams.flatMap((team) => team.players);

    expect(outputPlayers).toHaveLength(players.length);
    outputPlayers.forEach((p) => {
      expect(inputIds.has(p.id)).toBe(true);
    });

    const outputIds = outputPlayers.map((p) => p.id);
    const uniqueOutputIds = new Set(outputIds);
    expect(uniqueOutputIds.size).toBe(players.length);
  });

  it('priority players are placed before regular players', () => {
    const priority = makePlayer('PriorityPlayer', true);
    const regular = makePlayer('RegularPlayer', false);
    const teams = sortTeams([regular, priority], 2);

    expect(teams[0].players.map((p) => p.id)).toEqual([priority.id]);
    expect(teams[1].players.map((p) => p.id)).toEqual([regular.id]);
  });

  it('with 4 priority players and 2 teams: all 4 are distributed across teams', () => {
    const priorityPlayers = [
      makePlayer('P1', true),
      makePlayer('P2', true),
      makePlayer('P3', true),
      makePlayer('P4', true),
    ];
    const teams = sortTeams(priorityPlayers, 2);
    const totalPlayers = teams.reduce((sum, team) => sum + team.players.length, 0);
    expect(totalPlayers).toBe(4);
  });

  it('each returned team has id, name, and players properties', () => {
    const teams = sortTeams([], 2);
    teams.forEach((team) => {
      expect(team).toHaveProperty('id');
      expect(team).toHaveProperty('name');
      expect(team).toHaveProperty('players');
      expect(typeof team.id).toBe('string');
      expect(typeof team.name).toBe('string');
      expect(Array.isArray(team.players)).toBe(true);
    });
  });

  describe('with players per team', () => {
    const fill = (count: number) =>
      Array.from({ length: count }, (_, i) => makePlayer(`P${i + 1}`));

    it('fills teams of the given size and leaves the rest to the last team', () => {
      const teams = sortTeams(fill(16), 3, 6);
      expect(teams.map((t) => t.players.length)).toEqual([6, 6, 4]);
    });

    it('keeps every player exactly once', () => {
      const teams = sortTeams(fill(16), 3, 6);
      const ids = teams.flatMap((t) => t.players.map((p) => p.id));
      expect(new Set(ids).size).toBe(16);
    });

    it('puts priority players in the first teams, filling Time 1 before Time 2', () => {
      const priority = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => makePlayer(n, true));
      const teams = sortTeams([...fill(9), ...priority], 3, 6);
      expect(teams.map((t) => t.players.length)).toEqual([6, 6, 4]);
      expect(teams[0].players.every((p) => p.priority)).toBe(true);
      expect(teams[1].players.filter((p) => p.priority)).toHaveLength(1);
      expect(teams[2].players.some((p) => p.priority)).toBe(false);
    });

    it('splits evenly when the team size does not match the team count', () => {
      const teams = sortTeams(fill(5), 2, 6);
      expect(teams.map((t) => t.players.length)).toEqual([3, 2]);
    });

    it('splits evenly without a team size, as before', () => {
      const teams = sortTeams(fill(16), 3);
      expect(teams.map((t) => t.players.length)).toEqual([6, 5, 5]);
    });
  });

  describe('shuffling', () => {
    const names = (teams: ReturnType<typeof sortTeams>) =>
      teams.map((t) => t.players.map((p) => p.name));
    const keepOrder = () => 0.999999;
    const fill = (count: number) =>
      Array.from({ length: count }, (_, i) => makePlayer(`P${i + 1}`));

    it('fills the teams in list order when the random source never swaps', () => {
      const teams = sortTeams(fill(6), 2, undefined, keepOrder);
      expect(names(teams)).toEqual([
        ['P1', 'P2', 'P3'],
        ['P4', 'P5', 'P6'],
      ]);
    });

    it('gives a different result when the random source differs', () => {
      const players = fill(8);
      const ordered = names(sortTeams(players, 2, undefined, keepOrder));
      const swapped = names(sortTeams(players, 2, undefined, () => 0));
      expect(swapped).not.toEqual(ordered);
    });

    it('does not give the same teams on every sort with the real random source', () => {
      const players = fill(12);
      const results = new Set(
        Array.from({ length: 20 }, () => JSON.stringify(names(sortTeams(players, 3))))
      );
      expect(results.size).toBeGreaterThan(1);
    });

    it('keeps the team sizes and every player whatever the random source gives', () => {
      const players = fill(16);
      for (const random of [keepOrder, () => 0, () => 0.5]) {
        const teams = sortTeams(players, 3, 6, random);
        expect(teams.map((t) => t.players.length)).toEqual([6, 6, 4]);
        expect(new Set(teams.flatMap((t) => t.players.map((p) => p.id))).size).toBe(16);
      }
    });

    it('does not change the order of the players it was given', () => {
      const players = fill(6);
      const before = players.map((p) => p.name);
      sortTeams(players, 2, undefined, () => 0);
      expect(players.map((p) => p.name)).toEqual(before);
    });

    it('keeps the priority players in the first teams on every shuffle', () => {
      const players = [makePlayer('S1', true), makePlayer('S2', true), ...fill(6)];
      for (let run = 0; run < 20; run++) {
        const teams = sortTeams(players, 2);
        expect(teams[0].players.filter((p) => p.priority)).toHaveLength(2);
        expect(teams[1].players.filter((p) => p.priority)).toHaveLength(0);
      }
    });

    it('lists priority players first inside their team', () => {
      const players = [...fill(3), makePlayer('S1', true), makePlayer('S2', true)];
      const teams = sortTeams(players, 2, 3);
      expect(teams[0].players.map((p) => p.priority)).toEqual([true, true, false]);
    });

    it('moves on to the next team when the priority players fill the first one', () => {
      const priority = Array.from({ length: 4 }, (_, i) => makePlayer(`S${i}`, true));
      const teams = sortTeams([...priority, ...fill(5)], 3, 3);
      expect(teams.map((t) => t.players.length)).toEqual([3, 3, 3]);
      expect(teams[0].players.every((p) => p.priority)).toBe(true);
      expect(teams[1].players.filter((p) => p.priority)).toHaveLength(1);
      expect(teams[2].players.some((p) => p.priority)).toBe(false);
    });

    it('shuffles the priority players among themselves', () => {
      const priority = Array.from({ length: 4 }, (_, i) => makePlayer(`S${i}`, true));
      const keep = sortTeams(priority, 2, 2, keepOrder).map((t) => t.players.map((p) => p.name));
      const swapped = sortTeams(priority, 2, 2, () => 0).map((t) => t.players.map((p) => p.name));
      expect(swapped).not.toEqual(keep);
    });
  });
});
