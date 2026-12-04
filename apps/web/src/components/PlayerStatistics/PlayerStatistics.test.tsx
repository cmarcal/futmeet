import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PlayerStatistics } from './PlayerStatistics';
import css from './PlayerStatistics.module.css?raw';
import type { Player, PlayerRole } from '../../types';

const makePlayer = (name: string, priority = false, role?: PlayerRole): Player => ({
  id: name,
  name,
  timestamp: new Date(0),
  priority,
  role,
});

describe('PlayerStatistics', () => {
  it('should show the total on the left', () => {
    const players = ['A', 'B', 'C'].map((n) => makePlayer(n));
    render(<PlayerStatistics players={players} />);
    expect(screen.getByText('3 jogadores')).toBeInTheDocument();
  });

  it('should use the singular for one player', () => {
    render(<PlayerStatistics players={[makePlayer('A')]} />);
    expect(screen.getByText('1 jogador')).toBeInTheDocument();
  });

  it('should still render the total and zero counts when the list is empty', () => {
    render(<PlayerStatistics players={[]} />);
    expect(screen.getByText('0 jogadores')).toBeInTheDocument();
    for (const label of ['Prioridade', 'Goleiro', 'Defesa', 'Meio', 'Ataque', 'Sem posição']) {
      expect(screen.getByRole('img', { name: `${label}: 0` })).toBeInTheDocument();
    }
  });

  it('should count every position and the players without one', () => {
    const players = [
      makePlayer('A', false, 'defender'),
      makePlayer('B', false, 'defender'),
      makePlayer('C', false, 'defender'),
      makePlayer('D', false, 'midfielder'),
      makePlayer('E', false, 'attacker'),
      makePlayer('F'),
    ];
    render(<PlayerStatistics players={players} />);
    expect(screen.getByRole('img', { name: 'Defesa: 3' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Meio: 1' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Ataque: 1' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Sem posição: 1' })).toBeInTheDocument();
  });

  it('should leave goalkeepers out of the total and count them in their own chip', () => {
    const players = [
      makePlayer('G1', false, 'goalkeeper'),
      makePlayer('G2', false, 'goalkeeper'),
      makePlayer('A'),
      makePlayer('B', false, 'defender'),
    ];
    render(<PlayerStatistics players={players} />);
    expect(screen.getByText('2 jogadores')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Goleiro: 2' })).toHaveAttribute('data-empty', 'false');
  });

  it('should read 0 jogadores when everyone is a goalkeeper', () => {
    render(<PlayerStatistics players={[makePlayer('G1', false, 'goalkeeper')]} />);
    expect(screen.getByText('0 jogadores')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Goleiro: 1' })).toBeInTheDocument();
  });

  it('should count the priority players', () => {
    const players = [makePlayer('A', true, 'attacker'), makePlayer('B', true), makePlayer('C')];
    render(<PlayerStatistics players={players} />);
    expect(screen.getByRole('img', { name: 'Prioridade: 2' })).toBeInTheDocument();
  });

  it('should list the chips in order: priority, Goleiro, Defesa, Meio, Ataque, sem posição', () => {
    render(<PlayerStatistics players={[makePlayer('A')]} />);
    expect(screen.getAllByRole('img').map((chip) => chip.getAttribute('aria-label'))).toEqual([
      'Prioridade: 0',
      'Goleiro: 0',
      'Defesa: 0',
      'Meio: 0',
      'Ataque: 0',
      'Sem posição: 1',
    ]);
  });

  it('should mark zero counts as empty', () => {
    render(<PlayerStatistics players={[makePlayer('A', false, 'defender')]} />);
    expect(screen.getByRole('img', { name: 'Defesa: 1' })).toHaveAttribute('data-empty', 'false');
    expect(screen.getByRole('img', { name: 'Meio: 0' })).toHaveAttribute('data-empty', 'true');
  });

  describe('styles', () => {
    it('should keep the total as an uppercase, spaced caption', () => {
      expect(css).toContain('text-transform: uppercase');
      expect(css).toContain('letter-spacing');
    });

    it('should lay the total and the chips out on one line with a divider on top', () => {
      expect(css).toMatch(/justify-content:\s*space-between/);
      expect(css).toMatch(/border-top:\s*1px solid/);
      expect(css).toMatch(/padding-top:\s*var\(--spacing-md\)/);
      expect(css).toMatch(/margin-bottom:\s*var\(--spacing-smd\)/);
    });

    it('should use the priority ink for the priority chip only', () => {
      expect(css.match(/--color-priority-ink/g)).toHaveLength(1);
      const priorityRule = css.slice(css.indexOf('.chipPriority'));
      expect(priorityRule).toContain('--color-priority-ink');
    });
  });
});
