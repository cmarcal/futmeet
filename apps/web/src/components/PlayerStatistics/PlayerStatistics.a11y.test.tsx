import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { PlayerStatistics } from './PlayerStatistics';
import type { Player } from '../../types';

const players: Player[] = [
  { id: '1', name: 'Ana', priority: true, timestamp: new Date('2024-01-01') },
  { id: '2', name: 'Bia', priority: false, timestamp: new Date('2024-01-01') },
];

describe('PlayerStatistics accessibility', () => {
  it('should have no violations', async () => {
    const { container } = render(<PlayerStatistics players={players} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
