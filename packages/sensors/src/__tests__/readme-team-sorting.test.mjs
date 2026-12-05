import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path) =>
  readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

describe('README team sorting rule', () => {
  const readme = read('README.md');
  const howItWorks = read('docs/how-it-works.md');

  it('says priority players are shuffled between the first two teams, then go to Time 3', () => {
    expect(readme).toContain('Priority players are shuffled between the first two teams');
    expect(readme).toContain('the ones higher in the list get in');
    expect(readme).toContain('the rest go to Time 3');
  });

  it('says the list order decides the match group', () => {
    expect(readme).toContain('The list order decides the match group');
    expect(readme).not.toMatch(/The other players take the places left/);
    expect(howItWorks).toContain('the list order decides the group of every player');
    expect(howItWorks).toContain('never moves a player to another group');
    expect(howItWorks).not.toMatch(/the order of the list only decides/);
  });

  it('does not describe the old rule of spreading priority players over the teams', () => {
    expect(readme).not.toMatch(/spread across the teams/i);
    expect(howItWorks).not.toMatch(/spread across the teams/i);
    expect(readme).not.toMatch(/fill the first teams/i);
    expect(howItWorks).not.toMatch(/take the first teams/i);
  });

  it('links to the team sorting section that explains the rule', () => {
    expect(readme).toContain('docs/how-it-works.md#team-sorting');
    expect(howItWorks).toContain('## Team sorting');
    expect(howItWorks).toContain('dealt alternately to the first two teams');
    expect(howItWorks).toContain('the ones higher in the list get in');
    expect(howItWorks).toContain('go to `Time 3`, then `Time 4`, in list order');
  });
});
