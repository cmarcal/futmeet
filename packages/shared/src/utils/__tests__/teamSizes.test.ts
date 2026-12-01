import { describe, it, expect } from 'vitest';
import { getTeamSizes } from '../teamSizes.js';

describe('getTeamSizes', () => {
  it('returns no sizes when there are fewer than 2 teams', () => {
    expect(getTeamSizes(10, 1, 6)).toEqual([]);
    expect(getTeamSizes(10, 0)).toEqual([]);
  });

  it('fills teams one after another and leaves the rest to the last team', () => {
    expect(getTeamSizes(16, 3, 6)).toEqual([6, 6, 4]);
    expect(getTeamSizes(13, 3, 6)).toEqual([6, 6, 1]);
  });

  it('gives every team the full size when the players divide evenly', () => {
    expect(getTeamSizes(12, 2, 6)).toEqual([6, 6]);
    expect(getTeamSizes(18, 3, 6)).toEqual([6, 6, 6]);
  });

  it('splits as evenly as possible without a team size', () => {
    expect(getTeamSizes(16, 3)).toEqual([6, 5, 5]);
    expect(getTeamSizes(10, 2)).toEqual([5, 5]);
  });

  it('splits evenly when the team size does not need exactly the team count', () => {
    expect(getTeamSizes(5, 2, 6)).toEqual([3, 2]);
    expect(getTeamSizes(16, 4, 6)).toEqual([4, 4, 4, 4]);
  });

  it('ignores a team size below 1', () => {
    expect(getTeamSizes(16, 3, 0)).toEqual([6, 5, 5]);
  });

  it('handles no players', () => {
    expect(getTeamSizes(0, 3, 6)).toEqual([0, 0, 0]);
  });
});

describe('getTeamSizes and sortTeams', () => {
  it('agree for every player count, team count and team size', async () => {
    const { sortTeams } = await import('../teamSorter.js');
    for (let perTeam = 1; perTeam <= 15; perTeam += 2) {
      for (let teams = 2; teams <= 10; teams++) {
        for (let count = 0; count <= 40; count += 3) {
          const players = Array.from({ length: count }, (_, i) => ({
            id: `p${i}`,
            name: `P${i}`,
            priority: i % 4 === 0,
            timestamp: new Date(0),
          }));
          const sizes = getTeamSizes(count, teams, perTeam);
          expect(sortTeams(players, teams, perTeam).map((t) => t.players.length)).toEqual(sizes);
        }
      }
    }
  });
});
