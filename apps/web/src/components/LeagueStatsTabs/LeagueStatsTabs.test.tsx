import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LeagueStatsTabs, type LeagueStatsTabsProps } from './LeagueStatsTabs';

const names: Record<string, string> = { p1: 'Lucas S.', p2: 'Ana', p3: 'Bruno' };

const props: LeagueStatsTabsProps = {
  averages: [
    { playerId: 'p2', averageTenths: 90, rounds: 2 },
    { playerId: 'p1', averageTenths: 85, rounds: 1 },
  ],
  stats: [
    { playerId: 'p1', goals: 5, assists: 0, goalRounds: 2, assistRounds: 2, played: 3 },
    { playerId: 'p2', goals: 5, assists: 3, goalRounds: 4, assistRounds: 4, played: 4 },
    { playerId: 'p3', goals: 0, assists: 1, goalRounds: 0, assistRounds: 1, played: 1 },
  ],
  roundsHeld: 4,
  nameOf: (id) => names[id],
};

const rows = (name: string) =>
  within(screen.getByRole('list', { name }))
    .getAllByRole('listitem')
    .map((item) => item.textContent);

describe('LeagueStatsTabs', () => {
  it('starts on the grades tab and lists the five tabs', () => {
    render(<LeagueStatsTabs {...props} />);
    // Short labels fit five to a row on a phone; the accessible names stay in full.
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Notas',
      'Gols',
      'Assist.',
      'Gols/jogo',
      'Presença',
    ]);
    expect(screen.getAllByRole('tab').map((tab) => tab.getAttribute('aria-label'))).toEqual([
      'Notas',
      'Artilharia',
      'Assistências',
      'Gols por jogo',
      'Presença',
    ]);
    expect(screen.getByRole('tab', { name: 'Notas' })).toHaveAttribute('aria-selected', 'true');
    expect(rows('Notas dos jogadores')).toEqual([
      '1Ana2 rodadas avaliadas9,0',
      '2Lucas S.1 rodada avaliada8,5',
    ]);
  });

  it.each([
    [
      'Artilharia',
      'Artilharia dos jogadores',
      ['1Lucas S.2 rodadas com gols anotados5', '1Ana4 rodadas com gols anotados5'],
    ],
    [
      'Assistências',
      'Assistências dos jogadores',
      ['1Ana4 rodadas com assistências anotadas3', '2Bruno1 rodada com assistências anotadas1'],
    ],
    [
      'Gols por jogo',
      'Gols por jogo dos jogadores',
      ['1Lucas S.5 gols em 2 rodadas2,5', '2Ana5 gols em 4 rodadas1,3'],
    ],
    [
      'Presença',
      'Presença dos jogadores',
      ['1Ana4 de 4 rodadas100%', '2Lucas S.3 de 4 rodadas75%', '3Bruno1 de 4 rodadas25%'],
    ],
  ])('shows the %s ranking', async (tab, list, expected) => {
    const user = userEvent.setup();
    render(<LeagueStatsTabs {...props} />);
    await user.click(screen.getByRole('tab', { name: tab }));
    expect(rows(list)).toEqual(expected);
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName(tab);
  });

  it('says what is missing on an empty tab', async () => {
    const user = userEvent.setup();
    render(<LeagueStatsTabs {...props} averages={[]} stats={[]} roundsHeld={0} />);
    expect(
      screen.getByText('As médias aparecem depois da primeira rodada com notas.')
    ).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'Presença' }));
    expect(screen.getByText('A presença aparece depois da primeira rodada.')).toBeVisible();
  });

  it('moves between tabs with the arrow keys, wrapping around, and keeps one tab in the tab order', async () => {
    const user = userEvent.setup();
    render(<LeagueStatsTabs {...props} />);
    screen.getByRole('tab', { name: 'Notas' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Artilharia' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Presença' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Presença' })).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tab', { name: 'Notas' })).toHaveAttribute('tabindex', '-1');
  });

  it('ignores other keys', async () => {
    const user = userEvent.setup();
    render(<LeagueStatsTabs {...props} />);
    screen.getByRole('tab', { name: 'Notas' }).focus();
    await user.keyboard('{ArrowDown}a');
    expect(screen.getByRole('tab', { name: 'Notas' })).toHaveAttribute('aria-selected', 'true');
  });

  it('leaves a name out when nameOf does not know the player', () => {
    render(<LeagueStatsTabs {...props} nameOf={() => undefined} />);
    expect(rows('Notas dos jogadores')[0]).toBe('12 rodadas avaliadas9,0');
  });
});
