import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { PlayerList } from './PlayerList';
import type { Player } from '../../types';

const players: Player[] = [
  { id: '1', name: 'Ana', priority: false, timestamp: new Date('2024-01-01') },
  { id: '2', name: 'Bia', priority: true, timestamp: new Date('2024-01-01') },
];

describe('PlayerList accessibility', () => {
  it('should have no violations with a reorderable list', async () => {
    const { container } = render(
      <PlayerList players={players} onReorder={() => {}} onRemove={() => {}} />
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('should expose a polite live region for reorder announcements', () => {
    const { getByRole } = render(<PlayerList players={players} onReorder={() => {}} />);
    expect(getByRole('status')).toHaveAttribute('aria-live', 'polite');
  });
});
