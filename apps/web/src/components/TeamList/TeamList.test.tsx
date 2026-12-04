import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TeamList } from './TeamList';
import type { Team } from '../../types';

const createTeam = (id: string, name: string, playerCount: number): Team => ({
  id,
  name,
  players: Array.from({ length: playerCount }, (_, i) => ({
    id: `player-${i}`,
    name: `Player ${i + 1}`,
    timestamp: new Date(),
    priority: false,
  })),
});

describe('TeamList', () => {
  it('should render empty message when no teams', () => {
    render(<TeamList teams={[]} />);
    expect(screen.getByText(/nenhum time disponível/i)).toBeInTheDocument();
  });

  it('should render custom empty message', () => {
    render(<TeamList teams={[]} emptyMessage="Custom message" />);
    expect(screen.getByText('Custom message')).toBeInTheDocument();
  });

  it('should render list of teams', () => {
    const teams = [createTeam('1', 'Team 1', 2), createTeam('2', 'Team 2', 2)];
    render(<TeamList teams={teams} />);
    expect(screen.getByText('Team 1')).toBeInTheDocument();
    expect(screen.getByText('Team 2')).toBeInTheDocument();
  });

  it('should render teams in div with role="list"', () => {
    const teams = [createTeam('1', 'Team 1', 0)];
    const { container } = render(<TeamList teams={teams} />);
    expect(container.querySelector('[role="list"]')).toBeInTheDocument();
  });

  it('should render one article per team', () => {
    const teams = [createTeam('1', 'Team 1', 1), createTeam('2', 'Team 2', 1)];
    const { container } = render(<TeamList teams={teams} />);
    expect(container.querySelectorAll('article')).toHaveLength(2);
  });

  describe('team colors', () => {
    const colorsFor = (count: number) => {
      const teams = Array.from({ length: count }, (_, i) =>
        createTeam(`5d2c-77e${i}`, `Time ${i + 1}`, 1)
      );
      const { container } = render(<TeamList teams={teams} />);
      return [...container.querySelectorAll('article')].map((el) =>
        el.style.getPropertyValue('--team-color')
      );
    };

    it('gives the first three teams three different colors', () => {
      expect(colorsFor(3)).toEqual([
        'var(--results-team-1)',
        'var(--results-team-2)',
        'var(--results-team-3)',
      ]);
    });

    it('wraps at the ninth team', () => {
      const colors = colorsFor(9);
      expect(colors[8]).toBe(colors[0]);
    });

    it('never gives two adjacent teams the same color', () => {
      const colors = colorsFor(20);
      colors.slice(1).forEach((color, i) => expect(color).not.toBe(colors[i]));
    });
  });

  it('should render children after the teams', () => {
    render(
      <TeamList teams={[createTeam('1', 'Team 1', 1)]}>
        <p>Extra card</p>
      </TeamList>
    );
    const items = screen.getAllByRole('list')[0]!.children;
    expect(items).toHaveLength(2);
    expect(items[1]).toHaveTextContent('Extra card');
  });

  it('should not add an item without children', () => {
    render(<TeamList teams={[createTeam('1', 'Team 1', 1)]} />);
    expect(screen.getAllByRole('list')[0]!.children).toHaveLength(1);
  });
});
