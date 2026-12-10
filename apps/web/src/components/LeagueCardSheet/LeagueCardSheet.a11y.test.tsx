import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { LeagueCardSheet } from './LeagueCardSheet';

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

describe('LeagueCardSheet accessibility', () => {
  it('has no violations', async () => {
    const { baseElement } = render(
      <LeagueCardSheet
        open
        onClose={() => undefined}
        card={{
          leagueName: 'Pelada de quinta',
          roundNumber: 12,
          date: '10/12/2026',
          winners: [{ name: 'Diego', valueTenths: 90, goals: 3, assists: 0 }],
          topScorers: ['Diego'],
          topAssisters: [],
        }}
      />
    );
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});
