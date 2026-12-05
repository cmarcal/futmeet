import { describe, it, expect } from 'vitest';
import { sortTeams } from '../teamSorter.js';
import type { Player, PlayerRole } from '../../types/index.js';
import { getTeamSizes } from '../teamSizes.js';

const makePlayer = (name: string, priority = false, role?: PlayerRole): Player => ({
  id: crypto.randomUUID(),
  name,
  priority,
  timestamp: new Date(),
  ...(role ? { role } : {}),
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
    const teams = sortTeams([regular, priority], 2, undefined, () => 0);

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

    it('shares the priority players between the first two teams and keeps them out of Time 3', () => {
      const priority = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => makePlayer(n, true));
      const teams = sortTeams([...fill(9), ...priority], 3, 6);
      expect(teams.map((t) => t.players.length)).toEqual([6, 6, 4]);
      const stars = teams.map((t) => t.players.filter((p) => p.priority).length);
      expect(stars[0] + stars[1]).toBe(7);
      expect(Math.abs(stars[0] - stars[1])).toBeLessThanOrEqual(1);
      expect(stars[2]).toBe(0);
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

    it('splits the priority players between the first two teams on every shuffle', () => {
      const players = [makePlayer('S1', true), makePlayer('S2', true), ...fill(6)];
      for (let run = 0; run < 20; run++) {
        const teams = sortTeams(players, 2);
        expect(teams.map((t) => t.players.filter((p) => p.priority).length)).toEqual([1, 1]);
      }
    });

    it('does not always give the extra priority player to Time 1', () => {
      const players = [
        makePlayer('S1', true),
        makePlayer('S2', true),
        makePlayer('S3', true),
        ...fill(5),
      ];
      const extra = new Set<number>();
      for (let run = 0; run < 40; run++) {
        const teams = sortTeams(players, 2);
        extra.add(teams[0].players.filter((p) => p.priority).length);
      }
      expect(extra).toEqual(new Set([1, 2]));
    });

    it('picks which of the first two teams starts with the random source', () => {
      const players = [
        makePlayer('S1', true),
        makePlayer('S2', true),
        makePlayer('S3', true),
        ...fill(5),
      ];
      const starts0 = sortTeams(players, 2, undefined, () => 0);
      const starts1 = sortTeams(players, 2, undefined, keepOrder);
      expect(starts0[0].players.filter((p) => p.priority)).toHaveLength(2);
      expect(starts1[1].players.filter((p) => p.priority)).toHaveLength(2);
    });

    it('lists priority players first inside their team', () => {
      const players = [...fill(3), makePlayer('S1', true), makePlayer('S2', true)];
      const teams = sortTeams(players, 2, 3);
      for (const team of teams) {
        expect(team.players[0].priority).toBe(true);
        expect(team.players.slice(1).some((p) => p.priority)).toBe(false);
      }
    });

    it('sends priority players that do not fit in the first two teams to Time 3 first', () => {
      const priority = Array.from({ length: 7 }, (_, i) => makePlayer(`S${i}`, true));
      const teams = sortTeams([...priority, ...fill(2)], 3, 3);
      expect(teams.map((t) => t.players.length)).toEqual([3, 3, 3]);
      expect(teams[0].players.every((p) => p.priority)).toBe(true);
      expect(teams[1].players.every((p) => p.priority)).toBe(true);
      expect(teams[2].players.filter((p) => p.priority)).toHaveLength(1);
    });

    it('fills Time 3 before Time 4 when the priority players overflow further', () => {
      const priority = Array.from({ length: 8 }, (_, i) => makePlayer(`S${i}`, true));
      const teams = sortTeams([...priority, ...fill(4)], 4, 3);
      expect(teams.map((t) => t.players.length)).toEqual([3, 3, 3, 3]);
      expect(teams[2].players.filter((p) => p.priority)).toHaveLength(2);
      expect(teams[3].players.filter((p) => p.priority)).toHaveLength(0);
    });

    it('lets the priority players higher in the list take the first two teams', () => {
      const stars = Array.from({ length: 7 }, (_, i) => makePlayer(`S${i}`, true));
      for (let run = 0; run < 20; run++) {
        const teams = sortTeams([...stars, ...fill(2)], 3, 3);
        const firstMatch = [...teams[0].players, ...teams[1].players].map((p) => p.name);
        expect(firstMatch.sort()).toEqual(['S0', 'S1', 'S2', 'S3', 'S4', 'S5']);
        expect(teams[2].players.filter((p) => p.priority).map((p) => p.name)).toEqual(['S6']);
      }
    });

    it('uses the order of the priority players in the list, whatever sits between them', () => {
      const stars = Array.from({ length: 9 }, (_, i) => makePlayer(`S${i}`, true));
      const [r1, r2, r3] = fill(3);
      const mixed = [
        stars[0],
        r1,
        stars[1],
        stars[2],
        r2,
        stars[3],
        stars[4],
        stars[5],
        r3,
        stars[6],
        stars[7],
        stars[8],
      ];
      for (let run = 0; run < 20; run++) {
        const teams = sortTeams(mixed, 3, 4);
        expect(teams.map((t) => t.players.length)).toEqual([4, 4, 4]);
        const firstMatch = [...teams[0].players, ...teams[1].players].filter((p) => p.priority);
        expect(firstMatch.map((p) => p.name).sort()).toEqual([
          'S0',
          'S1',
          'S2',
          'S3',
          'S4',
          'S5',
          'S6',
          'S7',
        ]);
        expect(teams[2].players.filter((p) => p.priority).map((p) => p.name)).toEqual(['S8']);
      }
    });

    it('fills Time 3 and then Time 4 with the next priority players in list order', () => {
      const stars = Array.from({ length: 11 }, (_, i) => makePlayer(`S${i}`, true));
      const teams = sortTeams([...stars, ...fill(1)], 4, 3);
      expect(teams.map((t) => t.players.length)).toEqual([3, 3, 3, 3]);
      const names = (i: number) => teams[i].players.filter((p) => p.priority).map((p) => p.name);
      expect(names(2)).toEqual(['S6', 'S7', 'S8']);
      expect(names(3)).toEqual(['S9', 'S10']);
    });

    it('still shuffles the priority players that make the first two teams', () => {
      const stars = Array.from({ length: 7 }, (_, i) => makePlayer(`S${i}`, true));
      const splits = new Set<string>();
      for (let run = 0; run < 40; run++) {
        const teams = sortTeams([...stars, ...fill(2)], 3, 3);
        splits.add(
          teams[0].players
            .filter((p) => p.priority)
            .map((p) => p.name)
            .sort()
            .join()
        );
      }
      expect(splits.size).toBeGreaterThan(1);
    });

    it('gives the places the priority players leave to the other players, from Time 1', () => {
      const priority = [makePlayer('S1', true), makePlayer('S2', true)];
      const teams = sortTeams([...priority, ...fill(7)], 3, 3);
      expect(teams.map((t) => t.players.length)).toEqual([3, 3, 3]);
      expect(teams[2].players.some((p) => p.priority)).toBe(false);
    });

    it('shuffles the priority players among themselves', () => {
      const priority = Array.from({ length: 4 }, (_, i) => makePlayer(`S${i}`, true));
      const keep = sortTeams(priority, 2, 2, keepOrder).map((t) => t.players.map((p) => p.name));
      const swapped = sortTeams(priority, 2, 2, () => 0).map((t) => t.players.map((p) => p.name));
      expect(swapped).not.toEqual(keep);
    });
  });

  describe('with roles', () => {
    const roster = (counts: Partial<Record<PlayerRole, number>>, noRole = 0, priority = false) => [
      ...(['defender', 'midfielder', 'attacker'] as const).flatMap((role) =>
        Array.from({ length: counts[role] ?? 0 }, (_, i) =>
          makePlayer(`${role}${i}`, priority, role)
        )
      ),
      ...Array.from({ length: noRole }, (_, i) => makePlayer(`none${i}`, priority)),
    ];
    const countRole = (team: { players: Player[] }, role: PlayerRole | undefined) =>
      team.players.filter((p) => p.role === role).length;
    const seeded = (seed: number) => () => {
      seed = (seed * 1664525 + 1013904223) % 2 ** 32;
      return seed / 2 ** 32;
    };

    it('gives each of 2 teams one player of every role from 2 per role', () => {
      const teams = sortTeams(roster({ defender: 2, midfielder: 2, attacker: 2 }), 2);
      for (const team of teams) {
        expect(countRole(team, 'defender')).toBe(1);
        expect(countRole(team, 'midfielder')).toBe(1);
        expect(countRole(team, 'attacker')).toBe(1);
      }
    });

    it('splits 5 defenders into 3 and 2', () => {
      const teams = sortTeams(roster({ defender: 5 }), 2);
      expect(teams.map((t) => countRole(t, 'defender')).sort()).toEqual([2, 3]);
    });

    it('places everyone when there are fewer players of a role than teams', () => {
      const teams = sortTeams(roster({ attacker: 2 }, 2), 4);
      expect(teams.map((t) => t.players.length)).toEqual([1, 1, 1, 1]);
      expect(teams.flatMap((t) => t.players)).toHaveLength(4);
      expect(teams.map((t) => countRole(t, 'attacker')).filter((n) => n === 1)).toHaveLength(2);
    });

    it('keeps the team sizes when a role does not fill them', () => {
      const players = roster({ defender: 3, attacker: 2 }, 2);
      const teams = sortTeams(players, 3);
      expect(teams.map((t) => t.players.length)).toEqual(getTeamSizes(7, 3));
    });

    it('lets players with no role fill the places that are left', () => {
      const teams = sortTeams(roster({ defender: 2 }, 4), 2);
      expect(teams.map((t) => t.players.length)).toEqual([3, 3]);
      expect(teams.map((t) => countRole(t, 'defender'))).toEqual([1, 1]);
    });

    it('splits the priority players and keeps every role within one', () => {
      const players = [
        ...roster({ defender: 2, midfielder: 2 }, 0, true),
        ...roster({ defender: 2, midfielder: 2, attacker: 2 }),
      ].map((p, i) => ({ ...p, name: `${p.name}-${i}` }));
      for (let run = 0; run < 30; run++) {
        const teams = sortTeams(players, 2);
        expect(teams.map((t) => t.players.length)).toEqual([5, 5]);
        expect(teams.map((t) => t.players.filter((p) => p.priority).length)).toEqual([2, 2]);
        for (const role of ['defender', 'midfielder', 'attacker'] as const) {
          expect(
            Math.abs(countRole(teams[0], role) - countRole(teams[1], role))
          ).toBeLessThanOrEqual(1);
        }
      }
    });

    it('counts the priority players toward the role balance', () => {
      const players = [
        makePlayer('P1', true, 'defender'),
        makePlayer('P2', true, 'defender'),
        ...roster({ defender: 2 }, 4),
      ];
      for (let run = 0; run < 30; run++) {
        const teams = sortTeams(players, 2);
        expect(teams.map((t) => countRole(t, 'defender'))).toEqual([2, 2]);
      }
    });

    it('keeps fixed team sizes with players per team', () => {
      const teams = sortTeams(roster({ defender: 3, midfielder: 3, attacker: 3 }, 1), 3, 4);
      expect(teams.map((t) => t.players.length)).toEqual([4, 4, 2]);
    });

    it('balances the roles inside each group of two teams, for 3 and 4 teams', () => {
      for (const teamCount of [3, 4]) {
        const teams = sortTeams(
          roster({ defender: teamCount * 2, midfielder: teamCount, attacker: teamCount }),
          teamCount
        );
        for (let first = 0; first + 1 < teamCount; first += 2) {
          for (const role of ['defender', 'midfielder', 'attacker'] as const) {
            expect(
              Math.abs(countRole(teams[first], role) - countRole(teams[first + 1], role))
            ).toBeLessThanOrEqual(1);
          }
        }
      }
    });

    it('keeps every role within one when the teams differ in size', () => {
      const players = roster({ defender: 3, midfielder: 3, attacker: 3 });
      for (let run = 0; run < 200; run++) {
        const teams = sortTeams(players, 2);
        expect(teams.map((t) => t.players.length)).toEqual([5, 4]);
        for (const role of ['defender', 'midfielder', 'attacker'] as const) {
          const counts = teams.map((t) => countRole(t, role));
          expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
        }
      }
    });

    it('does not always give the same teams', () => {
      const players = roster({ defender: 4, midfielder: 4, attacker: 4 });
      const results = new Set(
        Array.from({ length: 20 }, () =>
          JSON.stringify(sortTeams(players, 2).map((t) => t.players.map((p) => p.name).sort()))
        )
      );
      expect(results.size).toBeGreaterThan(1);
    });

    it('places every player once and keeps roles within one over many random rosters', () => {
      const random = seeded(7);
      const roles: (PlayerRole | undefined)[] = ['defender', 'midfielder', 'attacker', undefined];
      for (let run = 0; run < 300; run++) {
        const withPriority = run % 2 === 0;
        const teamCount = 2 + Math.floor(random() * 4);
        const perTeam = 1 + Math.floor(random() * 5);
        const players = Array.from({ length: teamCount * perTeam }, (_, i) =>
          makePlayer(
            `P${i}`,
            withPriority && random() < 0.25,
            roles[Math.floor(random() * roles.length)]
          )
        );
        const teams = sortTeams(players, teamCount, undefined, random);
        const ids = teams.flatMap((t) => t.players.map((p) => p.id));
        expect(new Set(ids).size).toBe(players.length);
        expect(teams.map((t) => t.players.length)).toEqual(getTeamSizes(players.length, teamCount));
        const stars = teams.slice(0, 2).map((t) => t.players.filter((p) => p.priority).length);
        const starCount = players.filter((p) => p.priority).length;
        if (starCount <= perTeam * 2) expect(Math.abs(stars[0] - stars[1])).toBeLessThanOrEqual(1);
        // Priority players are fixed in the first two teams, which can leave them short of a role.
        for (let first = 0; first + 1 < teamCount; first += 2) {
          if (withPriority && first === 0) continue;
          if (teams[first].players.length !== teams[first + 1].players.length) continue;
          for (const role of ['defender', 'midfielder', 'attacker'] as const) {
            expect(
              Math.abs(countRole(teams[first], role) - countRole(teams[first + 1], role))
            ).toBeLessThanOrEqual(1);
          }
        }
      }
    });
  });

  describe('with goalkeepers', () => {
    const names = (teams: ReturnType<typeof sortTeams>) =>
      teams.flatMap((t) => t.players.map((p) => p.name)).sort();

    it('leaves goalkeepers out of every team', () => {
      const players = [
        makePlayer('G1', false, 'goalkeeper'),
        makePlayer('G2', true, 'goalkeeper'),
        ...Array.from({ length: 6 }, (_, i) => makePlayer(`P${i}`)),
      ];
      const teams = sortTeams(players, 2);
      expect(names(teams)).toEqual(['P0', 'P1', 'P2', 'P3', 'P4', 'P5']);
      expect(teams.map((t) => t.players.length)).toEqual([3, 3]);
    });

    it('sizes the teams from the outfield players only', () => {
      const outfield = Array.from({ length: 7 }, (_, i) => makePlayer(`P${i}`));
      const withKeepers = [
        ...outfield,
        makePlayer('G1', false, 'goalkeeper'),
        makePlayer('G2', false, 'goalkeeper'),
      ];
      expect(sortTeams(withKeepers, 3).map((t) => t.players.length)).toEqual(getTeamSizes(7, 3));
      expect(sortTeams(withKeepers, 3, 3).map((t) => t.players.length)).toEqual([3, 3, 1]);
    });

    it('returns empty teams when everyone is a goalkeeper', () => {
      const teams = sortTeams(
        [makePlayer('G1', false, 'goalkeeper'), makePlayer('G2', false, 'goalkeeper')],
        2
      );
      expect(teams).toHaveLength(2);
      expect(teams.every((t) => t.players.length === 0)).toBe(true);
    });

    it('gives the same split with a fixed random whether or not goalkeepers are present', () => {
      const outfield = Array.from({ length: 6 }, (_, i) =>
        makePlayer(`P${i}`, i === 0, i % 2 ? 'defender' : 'attacker')
      );
      const keepers = [makePlayer('G1', false, 'goalkeeper'), makePlayer('G2', true, 'goalkeeper')];
      const seq = () => {
        let n = 0;
        return () => (n = (n * 7 + 3) % 11) / 11;
      };
      const plain = sortTeams(outfield, 2, undefined, seq());
      const mixed = sortTeams([...keepers, ...outfield], 2, undefined, seq());
      expect(mixed.map((t) => t.players.map((p) => p.name))).toEqual(
        plain.map((t) => t.players.map((p) => p.name))
      );
    });

    it('ignores the priority of a goalkeeper', () => {
      const players = [
        makePlayer('G1', true, 'goalkeeper'),
        makePlayer('P1', true),
        makePlayer('P2'),
        makePlayer('P3'),
      ];
      expect(names(sortTeams(players, 2))).toEqual(['P1', 'P2', 'P3']);
    });
  });

  describe('list order between matches', () => {
    const mulberry32 = (seed: number) => () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
    type Sorted = ReturnType<typeof sortTeams>;
    const list = (
      count: number,
      priority: number[] = [],
      role?: (place: number) => PlayerRole | undefined
    ) =>
      Array.from({ length: count }, (_, i) =>
        makePlayer(String(i + 1), priority.includes(i + 1), role?.(i + 1))
      );
    const byNumber = (a: string, b: string) => Number(a) - Number(b);
    const teamNames = (teams: Sorted, i: number) =>
      teams[i].players.map((p) => p.name).sort(byNumber);
    const groupNames = (teams: Sorted, group: number) =>
      teams
        .slice(group * 2, group * 2 + 2)
        .flatMap((t) => t.players.map((p) => p.name))
        .sort(byNumber);
    const range = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
    const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

    it('keeps the last two places of 12 players in Time 3 at 5 per team, on every draw', () => {
      const players = list(12, [1, 5]);
      for (const seed of SEEDS) {
        const teams = sortTeams(players, 3, 5, mulberry32(seed));
        expect(teams.map((t) => t.players.length)).toEqual([5, 5, 2]);
        expect(teamNames(teams, 2)).toEqual(['11', '12']);
        expect(groupNames(teams, 0)).toEqual(range(1, 10));
      }
    });

    it('keeps the last two places in Time 3 with the real random source', () => {
      const players = list(12, [1, 5]);
      for (let run = 0; run < 30; run++) {
        expect(teamNames(sortTeams(players, 3, 5), 2)).toEqual(['11', '12']);
      }
    });

    it('still mixes Time 1 and Time 2 between draws', () => {
      const players = list(12, [1, 5]);
      const splits = new Set(
        SEEDS.map((seed) => teamNames(sortTeams(players, 3, 5, mulberry32(seed)), 0).join())
      );
      expect(splits.size).toBeGreaterThan(5);
    });

    it('splits the priority players between Time 1 and Time 2', () => {
      const players = list(12, [1, 5]);
      for (const seed of SEEDS) {
        const teams = sortTeams(players, 3, 5, mulberry32(seed));
        expect(teams[0].players.filter((p) => p.priority)).toHaveLength(1);
        expect(teams[1].players.filter((p) => p.priority)).toHaveLength(1);
      }
    });

    it('splits 12 players in 4 teams of 3 into places 1 to 6 and 7 to 12', () => {
      const players = list(12, [1, 5]);
      for (const seed of SEEDS) {
        const teams = sortTeams(players, 4, 3, mulberry32(seed));
        expect(groupNames(teams, 0)).toEqual(range(1, 6));
        expect(groupNames(teams, 1)).toEqual(range(7, 12));
      }
    });

    it('takes a priority player from late in the list into the first match', () => {
      const players = list(12, [11]);
      for (const seed of SEEDS) {
        const teams = sortTeams(players, 4, 3, mulberry32(seed));
        expect(groupNames(teams, 0)).toEqual(['1', '2', '3', '4', '5', '11']);
        expect(groupNames(teams, 1)).toEqual(['10', '12', '6', '7', '8', '9'].sort(byNumber));
      }
    });

    it('gives the single last team of an odd team count the remaining places in list order', () => {
      const players = list(15);
      for (const seed of SEEDS) {
        const teams = sortTeams(players, 5, 3, mulberry32(seed));
        expect(teams[4].players.map((p) => p.name)).toEqual(['13', '14', '15']);
        expect(groupNames(teams, 1)).toEqual(range(7, 12));
      }
    });

    it('keeps the last team of 3 teams with an even split in the last places', () => {
      const players = list(9);
      for (const seed of SEEDS) {
        const teams = sortTeams(players, 3, undefined, mulberry32(seed));
        expect(teams.map((t) => t.players.length)).toEqual([3, 3, 3]);
        expect(teams[2].players.map((p) => p.name)).toEqual(['7', '8', '9']);
      }
    });

    it('shuffles everyone between the two teams when there are only 2', () => {
      const players = list(8);
      const splits = new Set(
        SEEDS.map((seed) => teamNames(sortTeams(players, 2, undefined, mulberry32(seed)), 0).join())
      );
      expect(splits.size).toBeGreaterThan(5);
    });

    it('sends priority players that do not fit the first match to Time 3 in list order', () => {
      const players = list(12, [1, 2, 3, 4, 5, 6, 7, 12]);
      for (const seed of SEEDS) {
        const teams = sortTeams(players, 4, 3, mulberry32(seed));
        expect(groupNames(teams, 0)).toEqual(range(1, 6));
        expect(teams[2].players.slice(0, 2).map((p) => p.name)).toEqual(['7', '12']);
        expect(groupNames(teams, 1)).toEqual(['10', '11', '12', '7', '8', '9'].sort(byNumber));
      }
    });

    it('fills Time 3 before Time 4 with overflow priority players, then the group takes the next places in the list', () => {
      const players = list(12, [1, 2, 3, 4, 5, 6, 7, 8]);
      for (const seed of SEEDS) {
        const teams = sortTeams(players, 4, 3, mulberry32(seed));
        expect(teams[2].players.slice(0, 2).map((p) => p.name)).toEqual(['7', '8']);
        expect(teams[2].players).toHaveLength(3);
        expect(teams[3].players).toHaveLength(3);
        expect(groupNames(teams, 1)).toEqual(range(7, 12));
      }
    });

    it('is deterministic between groups with no priority players and no roles', () => {
      const players = list(16);
      for (const seed of SEEDS) {
        const teams = sortTeams(players, 3, 6, mulberry32(seed));
        expect(teams.map((t) => t.players.length)).toEqual([6, 6, 4]);
        expect(groupNames(teams, 0)).toEqual(range(1, 12));
        expect(teamNames(teams, 2)).toEqual(range(13, 16));
      }
    });

    it('never moves a player from one group to another, whatever the team count and size', () => {
      for (const seed of SEEDS) {
        const random = mulberry32(seed);
        const teamCount = 2 + Math.floor(random() * 6);
        const perTeam = 2 + Math.floor(random() * 4);
        const count = (teamCount - 1) * perTeam + 1 + Math.floor(random() * perTeam);
        const players = list(count);
        const sizes = getTeamSizes(count, teamCount, perTeam);
        const sorted = sortTeams(players, teamCount, perTeam, mulberry32(seed + 1000));
        expect(sorted.map((t) => t.players.length)).toEqual(sizes);
        let next = 1;
        for (let g = 0; g * 2 < teamCount; g++) {
          const places = sizes.slice(g * 2, g * 2 + 2).reduce((a, b) => a + b, 0);
          expect(groupNames(sorted, g)).toEqual(range(next, next + places - 1));
          next += places;
        }
      }
    });

    it('keeps each role within one between the two teams of a group', () => {
      const roles: (PlayerRole | undefined)[] = ['defender', 'midfielder', 'attacker', undefined];
      for (const seed of SEEDS) {
        const random = mulberry32(seed);
        const teamCount = 2 + Math.floor(random() * 4);
        const perTeam = 2 + Math.floor(random() * 4);
        const players = list(
          teamCount * perTeam,
          [],
          () => roles[Math.floor(random() * roles.length)]
        );
        const teams = sortTeams(players, teamCount, perTeam, random);
        for (let g = 0; g * 2 + 1 < teamCount; g++) {
          const [a, b] = teams.slice(g * 2, g * 2 + 2);
          for (const role of ['defender', 'midfielder', 'attacker'] as const) {
            const count = (t: Sorted[number]) => t.players.filter((p) => p.role === role).length;
            expect(Math.abs(count(a) - count(b))).toBeLessThanOrEqual(1);
          }
        }
      }
    });

    it('lets players with no role take the places left in their own group', () => {
      const players = list(12, [], (place) => (place <= 6 ? 'defender' : undefined));
      for (const seed of SEEDS) {
        const teams = sortTeams(players, 4, 3, mulberry32(seed));
        expect(groupNames(teams, 0)).toEqual(range(1, 6));
        expect(teams[0].players.filter((p) => p.role === 'defender')).toHaveLength(3);
        expect(teams[1].players.filter((p) => p.role === 'defender')).toHaveLength(3);
      }
    });

    it('keeps the team sizes from getTeamSizes', () => {
      for (const [count, teamCount, perTeam] of [
        [16, 3, 6],
        [12, 3, 5],
        [13, 4, undefined],
        [9, 2, 6],
      ] as const) {
        const teams = sortTeams(list(count), teamCount, perTeam, mulberry32(count));
        expect(teams.map((t) => t.players.length)).toEqual(getTeamSizes(count, teamCount, perTeam));
      }
    });

    it('leaves goalkeepers out of the groups', () => {
      const players = [makePlayer('G', false, 'goalkeeper'), ...list(12, [1, 5])];
      for (const seed of SEEDS) {
        const teams = sortTeams(players, 3, 5, mulberry32(seed));
        expect(teams.map((t) => t.players.length)).toEqual([5, 5, 2]);
        expect(teamNames(teams, 2)).toEqual(['11', '12']);
        expect(teams.flatMap((t) => t.players).some((p) => p.name === 'G')).toBe(false);
      }
    });

    it('gives the same teams for the same random source', () => {
      const players = list(12, [1]);
      const a = sortTeams(players, 3, 5, mulberry32(42));
      const b = sortTeams(players, 3, 5, mulberry32(42));
      expect(a.map((t) => t.players.map((p) => p.name))).toEqual(
        b.map((t) => t.players.map((p) => p.name))
      );
    });

    it('does not change the list it was given', () => {
      const players = list(12, [1]);
      const before = players.map((p) => p.name);
      sortTeams(players, 3, 5, mulberry32(1));
      expect(players.map((p) => p.name)).toEqual(before);
    });

    it('puts a player moved from place 12 to place 1 in the first match', () => {
      const players = list(12);
      const moved = [players[11], ...players.slice(0, 11)];
      for (const seed of SEEDS) {
        const teams = sortTeams(moved, 3, 5, mulberry32(seed));
        expect(groupNames(teams, 0)).toContain('12');
        expect(teamNames(teams, 2)).toEqual(['10', '11']);
      }
    });
  });
});
