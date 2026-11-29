import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { PlayerList } from './PlayerList';
import type { Player } from '../../types';

const createPlayer = (id: string, name: string): Player => ({
  id,
  name,
  timestamp: new Date(),
  priority: false,
});

describe('PlayerList accessibility', () => {
  it('should have no violations with players', async () => {
    const players = [createPlayer('1', 'Ana'), createPlayer('2', 'Bruno')];
    const { container } = render(<PlayerList players={players} />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('should have no violations when empty', async () => {
    const { container } = render(<PlayerList players={[]} />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
