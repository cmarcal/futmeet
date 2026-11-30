import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { TeamList } from './TeamList';
import type { Team } from '../../types';

const teams: Team[] = [
  {
    id: '1',
    name: 'Time 1',
    players: [{ id: 'p1', name: 'Ana', priority: true, timestamp: new Date('2024-01-01') }],
  },
  { id: '2', name: 'Time 2', players: [] },
];

describe('TeamList accessibility', () => {
  it('has no violations with teams', async () => {
    const { container } = render(<TeamList teams={teams} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no violations when empty', async () => {
    const { container } = render(<TeamList teams={[]} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
