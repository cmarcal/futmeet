import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { PlayerStatistics } from './PlayerStatistics';

const players = [
  { id: '1', name: 'Ana', timestamp: new Date(0), priority: true, role: 'defender' as const },
  { id: '2', name: 'Bia', timestamp: new Date(0), priority: false },
];

describe('PlayerStatistics accessibility', () => {
  it('has no violations with players', async () => {
    const { container } = render(<PlayerStatistics players={players} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no violations when empty', async () => {
    const { container } = render(<PlayerStatistics players={[]} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
