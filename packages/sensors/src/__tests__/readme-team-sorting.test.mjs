import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path) =>
  readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

describe('README team sorting rule', () => {
  const readme = read('README.md');
  const howItWorks = read('docs/how-it-works.md');

  it('says priority players fill the first teams', () => {
    expect(readme).toContain('Priority players fill the first teams');
  });

  it('does not describe the old rule of spreading priority players over the teams', () => {
    expect(readme).not.toMatch(/spread across the teams/i);
    expect(howItWorks).not.toMatch(/spread across the teams/i);
  });

  it('links to the team sorting section that explains the rule', () => {
    expect(readme).toContain('docs/how-it-works.md#team-sorting');
    expect(howItWorks).toContain('## Team sorting');
    expect(howItWorks).toContain('the starred players take the first teams');
  });
});
