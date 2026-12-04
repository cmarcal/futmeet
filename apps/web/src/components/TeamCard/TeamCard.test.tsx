import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { TeamCard } from './TeamCard';
import css from './TeamCard.module.css?raw';
import type { PlayerRole, Team } from '../../types';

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

describe('TeamCard', () => {
  it('should render team name', () => {
    const team = createTeam('1', 'Team 1', 0);
    render(<TeamCard team={team} />);
    expect(screen.getByText('Team 1')).toBeInTheDocument();
  });

  it('should display player count', () => {
    const team = createTeam('1', 'Team 1', 3);
    render(<TeamCard team={team} />);
    expect(screen.getByText(/3 jogadores/i)).toBeInTheDocument();
  });

  it('should display singular "player" for one player', () => {
    const team = createTeam('1', 'Team 1', 1);
    render(<TeamCard team={team} />);
    expect(screen.getByText(/1 jogador$/i)).toBeInTheDocument();
  });

  it('should show empty message when no players', () => {
    const team = createTeam('1', 'Team 1', 0);
    render(<TeamCard team={team} />);
    expect(screen.getByText('Nenhum jogador atribuído')).toBeInTheDocument();
  });

  it('should render players list when players exist', () => {
    const team = createTeam('1', 'Team 1', 2);
    render(<TeamCard team={team} />);
    expect(screen.getByText('Player 1')).toBeInTheDocument();
    expect(screen.getByText('Player 2')).toBeInTheDocument();
  });

  it('should render as article element', () => {
    const team = createTeam('1', 'Team 1', 0);
    const { container } = render(<TeamCard team={team} />);
    expect(container.querySelector('article')).toBeInTheDocument();
  });

  it('should render header element', () => {
    const team = createTeam('1', 'Team 1', 0);
    const { container } = render(<TeamCard team={team} />);
    expect(container.querySelector('header')).toBeInTheDocument();
  });

  it('should render section element for players', () => {
    const team = createTeam('1', 'Team 1', 0);
    const { container } = render(<TeamCard team={team} />);
    expect(container.querySelector('section')).toBeInTheDocument();
  });

  const colorOf = (colorIndex?: number) => {
    const { container } = render(
      <TeamCard team={createTeam('7f3a-4b21', 'Time', 0)} colorIndex={colorIndex} />
    );
    return container.querySelector('article')?.style.getPropertyValue('--team-color');
  };

  it('uses the first palette color when no index is given', () => {
    expect(colorOf()).toBe('var(--results-team-1)');
  });

  it('picks the color from the position, not from the team id', () => {
    expect(colorOf(0)).toBe('var(--results-team-1)');
    expect(colorOf(1)).toBe('var(--results-team-2)');
    expect(colorOf(2)).toBe('var(--results-team-3)');
  });

  it('wraps around the palette after 8 teams', () => {
    expect(colorOf(7)).toBe('var(--results-team-8)');
    expect(colorOf(8)).toBe('var(--results-team-1)');
    expect(colorOf(9)).toBe('var(--results-team-2)');
  });

  it('lists players in order with their position', () => {
    render(<TeamCard team={createTeam('1', 'Team 1', 3)} />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('1Player 1');
    expect(items[2]).toHaveTextContent('3Player 3');
  });

  it('marks only priority players with the star badge', () => {
    const team = createTeam('1', 'Team 1', 2);
    team.players[1] = { ...team.players[1], priority: true };
    render(<TeamCard team={team} />);
    const items = screen.getAllByRole('listitem');
    expect(items[0]).not.toHaveTextContent('Prioridade');
    expect(items[1]).toHaveTextContent('Prioridade');
    expect(items[1]).toHaveAttribute('data-priority', 'true');
  });

  it('shows the priority pill with a visible label', () => {
    const team = createTeam('1', 'Team 1', 1);
    team.players[0] = { ...team.players[0], priority: true };
    render(<TeamCard team={team} />);
    expect(screen.getByText('Prioridade')).toBeVisible();
  });

  it('styles the priority pill and the card with the results tokens', () => {
    const block = css.slice(css.indexOf('.priorityBadge {'), css.indexOf('.emptyMessage'));
    expect(block).toContain('var(--results-priority-bg)');
    expect(block).toContain('var(--results-priority-ink)');
    expect(css).toContain('var(--results-card)');
    expect(css).toContain('var(--team-color, ');
  });

  it('sizes the team name from the heading step so it stays smaller than the page title', () => {
    const title = css.slice(css.indexOf('.title {'), css.indexOf('.count'));
    expect(title).toContain('font-size: var(--font-size-heading)');
  });
});

describe('TeamCard positions', () => {
  const teamWith = (roles: (PlayerRole | undefined)[]): Team => ({
    id: 't',
    name: 'Time 1',
    players: roles.map((role, i) => ({
      id: `p${i}`,
      name: `Player ${i + 1}`,
      timestamp: new Date(),
      priority: false,
      role,
    })),
  });

  it('should show the position mix of the team', () => {
    render(<TeamCard team={teamWith(['defender', 'defender', 'attacker', undefined])} />);
    const mix = screen.getByRole('list', { name: 'Posições do time' });
    expect(within(mix).getByLabelText('Defesa: 2')).toHaveTextContent('DEF 2');
    expect(within(mix).getByLabelText('Meio: 0')).toHaveTextContent('MEI 0');
    expect(within(mix).getByLabelText('Ataque: 1')).toHaveTextContent('ATA 1');
  });

  it('should not list goalkeepers in the mix, and still tag one found in a team', () => {
    render(<TeamCard team={teamWith(['goalkeeper', 'defender'])} />);
    const mix = screen.getByRole('list', { name: 'Posições do time' });
    expect(within(mix).queryByLabelText(/Goleiro/)).not.toBeInTheDocument();
    expect(within(mix).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByRole('img', { name: 'Goleiro' })).toHaveTextContent('GOL');
  });

  it('should hide the mix when nobody has a position', () => {
    render(<TeamCard team={teamWith([undefined, undefined])} />);
    expect(screen.queryByRole('list', { name: 'Posições do time' })).not.toBeInTheDocument();
  });

  it('should hide the mix for an empty team', () => {
    render(<TeamCard team={teamWith([])} />);
    expect(screen.queryByRole('list', { name: 'Posições do time' })).not.toBeInTheDocument();
  });

  it('should tag each player with the short position', () => {
    render(<TeamCard team={teamWith(['midfielder', 'attacker', 'defender'])} />);
    const rows = screen.getAllByRole('listitem').filter((li) => li.textContent?.includes('Player'));
    expect(within(rows[0]).getByRole('img', { name: 'Meio' })).toHaveTextContent('MEI');
    expect(within(rows[1]).getByRole('img', { name: 'Ataque' })).toHaveTextContent('ATA');
    expect(within(rows[2]).getByRole('img', { name: 'Defesa' })).toHaveTextContent('DEF');
  });

  it('should leave a player with no position without a visible tag', () => {
    render(<TeamCard team={teamWith(['defender', undefined])} />);
    const rows = screen.getAllByRole('listitem').filter((li) => li.textContent?.includes('Player'));
    const none = within(rows[1]).getByText('Sem posição');
    expect(none.className).toContain('sr-only');
    expect(within(rows[1]).queryByRole('img')).not.toBeInTheDocument();
  });

  it('should keep the position tags muted, not yellow', () => {
    const rule = css.match(/\.roleTag\s*\{[^}]*\}/)?.[0] ?? '';
    expect(rule).toContain('--results-text-muted');
    expect(rule).not.toMatch(/priority/);
  });
});
