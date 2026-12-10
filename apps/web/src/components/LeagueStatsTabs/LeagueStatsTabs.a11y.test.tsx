import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { LeagueStatsTabs } from './LeagueStatsTabs';

const props = {
  averages: [{ playerId: 'p1', averageTenths: 85, rounds: 1 }],
  stats: [{ playerId: 'p1', goals: 4, assists: 2, goalRounds: 2, assistRounds: 2, played: 2 }],
  roundsHeld: 2,
  nameOf: () => 'Lucas S.',
};

describe('LeagueStatsTabs accessibility', () => {
  it('has no violations on the first tab', async () => {
    const { container } = render(<LeagueStatsTabs {...props} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no violations on another tab', async () => {
    const { container } = render(<LeagueStatsTabs {...props} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Presença' }));
    expect(await axe(container)).toHaveNoViolations();
  });
});
