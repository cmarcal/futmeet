import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PlayerStatistics } from './PlayerStatistics';
import css from './PlayerStatistics.module.css?raw';
import type { Player } from '../../types';

const makePlayer = (name: string, priority = false): Player => ({
  id: name,
  name,
  timestamp: new Date(0),
  priority,
});

describe('PlayerStatistics', () => {
  it('should summarize players and priorities in one line', () => {
    const players = ['A', 'B', 'C', 'D', 'E']
      .map((n) => makePlayer(n))
      .concat(makePlayer('F', true));
    render(<PlayerStatistics players={players} />);
    expect(screen.getByText('6 jogadores, 1 prioridade')).toBeInTheDocument();
  });

  it('should use the singular for one player and pluralize priorities', () => {
    const { rerender } = render(<PlayerStatistics players={[makePlayer('A')]} />);
    expect(screen.getByText('1 jogador')).toBeInTheDocument();

    rerender(<PlayerStatistics players={[makePlayer('A', true), makePlayer('B', true)]} />);
    expect(screen.getByText('2 jogadores, 2 prioridades')).toBeInTheDocument();
  });

  it('should omit the priority part when nobody has priority', () => {
    render(<PlayerStatistics players={[makePlayer('A'), makePlayer('B')]} />);
    expect(screen.getByText('2 jogadores')).toBeInTheDocument();
    expect(screen.queryByText(/prioridade/)).not.toBeInTheDocument();
  });

  it('should still render a line when the list is empty', () => {
    render(<PlayerStatistics players={[]} />);
    expect(screen.getByText('0 jogadores')).toBeInTheDocument();
  });

  it('should show an uppercase, spaced caption without a star icon', () => {
    const { container } = render(<PlayerStatistics players={[makePlayer('A', true)]} />);
    expect(container.querySelector('svg')).toBeNull();
    expect(css).toContain('text-transform: uppercase');
    expect(css).toContain('letter-spacing');
  });
});
