import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { TeamCard } from './TeamCard';
import type { Team } from '../../types';

const team: Team = {
  id: '1',
  name: 'Time 1',
  players: [
    { id: 'p1', name: 'Ana', priority: true, timestamp: new Date('2024-01-01') },
    { id: 'p2', name: 'Bruno', priority: false, timestamp: new Date('2024-01-01') },
  ],
};

describe('TeamCard accessibility', () => {
  it('has no violations with players', async () => {
    const { container } = render(<TeamCard team={team} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no violations when empty', async () => {
    const { container } = render(<TeamCard team={{ ...team, players: [] }} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
