import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { LeagueDetail, LeagueHistory } from '@futmeet/shared/types';
import { createQueryWrapper } from '../../test/queryWrapper';
import { ApiError } from '../../api/client';
import * as authApi from '../../api/auth';
import * as flagsApi from '../../api/flags';
import * as leaguesApi from '../../api/leagues';
import LeagueAveragesPage from './LeagueAveragesPage';

vi.mock('../../api/auth');
vi.mock('../../api/flags');
vi.mock('../../api/leagues');

const api = vi.mocked(leaguesApi);

const league: LeagueDetail = {
  id: 'l1',
  name: 'Pelada de quinta',
  createdAt: '2026-12-01T10:00:00Z',
  details: {
    placeName: null,
    mapUrl: null,
    playTime: null,
    costPerPlayerCents: null,
    maxPlayers: null,
  },
  players: [
    { id: 'p1', name: 'Lucas S.', kind: 'regular', role: null, position: 0 },
    { id: 'p2', name: 'Ana', kind: 'regular', role: null, position: 1 },
    { id: 'p3', name: 'Bruno', kind: 'regular', role: null, position: 2 },
  ],
};

const round = (number: number) => ({
  id: `r${number}`,
  number,
  roomId: `room${number}`,
  createdAt: '2026-12-01T10:00:00Z',
  playerIds: [],
  scores: [],
  bestOfWeek: null,
});

// Four rounds held. Lucas scored 5 in 2 recorded rounds, Ana 5 in 4, Bruno never recorded a goal.
const history: LeagueHistory = {
  rounds: [round(4), round(3), round(2), round(1)],
  averages: [
    { playerId: 'p2', averageTenths: 90, rounds: 2 },
    { playerId: 'p1', averageTenths: 85, rounds: 1 },
    { playerId: 'p3', averageTenths: 70, rounds: 1 },
  ],
  stats: [
    { playerId: 'p1', goals: 5, assists: 0, goalRounds: 2, assistRounds: 2, played: 3 },
    { playerId: 'p2', goals: 5, assists: 3, goalRounds: 4, assistRounds: 4, played: 4 },
    { playerId: 'p3', goals: 0, assists: 1, goalRounds: 0, assistRounds: 1, played: 1 },
  ],
};

const ALL_ON = { auth: true, league: true, 'league-scores': true };

const renderPage = (
  flags: Record<string, boolean> = ALL_ON,
  user: object | null = { id: 'u1', name: 'Ana' }
) => {
  vi.mocked(flagsApi.fetchFlags).mockResolvedValue(flags);
  vi.mocked(authApi.fetchMe).mockResolvedValue(user as never);
  const Wrapper = createQueryWrapper();
  return render(
    <Wrapper>
      <MemoryRouter initialEntries={['/leagues/l1/averages']}>
        <Routes>
          <Route path="/leagues/:leagueId/averages" element={<LeagueAveragesPage />} />
        </Routes>
      </MemoryRouter>
    </Wrapper>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchLeague.mockResolvedValue(league);
  api.fetchLeagueHistory.mockResolvedValue(history);
});

describe('LeagueAveragesPage', () => {
  it('ranks the averages with the first row first and counts the rounds', async () => {
    renderPage();
    const list = await screen.findByRole('list', { name: 'Notas dos jogadores' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual([
      '1Ana2 rodadas avaliadas9,0',
      '2Lucas S.1 rodada avaliada8,5',
      '3Bruno1 rodada avaliada7,0',
    ]);
    expect(screen.getByRole('heading', { level: 1, name: 'Estatísticas' })).toBeVisible();
  });

  const openTab = async (name: string) => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('tab', { name }));
    return user;
  };

  const rows = (listName: string) =>
    within(screen.getByRole('list', { name: listName }))
      .getAllByRole('listitem')
      .map((item) => item.textContent);

  it('opens on the grades tab with the other four tabs available', async () => {
    renderPage();
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((tab) => tab.getAttribute('aria-label'))).toEqual([
      'Notas',
      'Artilharia',
      'Assistências',
      'Gols por jogo',
      'Presença',
    ]);
    expect(screen.getByRole('tab', { name: 'Notas' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Notas');
  });

  it('ranks the top scorers, tied players sharing the position', async () => {
    await openTab('Artilharia');
    expect(rows('Artilharia dos jogadores')).toEqual([
      '1Lucas S.2 rodadas com gols anotados5',
      '1Ana4 rodadas com gols anotados5',
    ]);
  });

  it('ranks the top assisters', async () => {
    await openTab('Assistências');
    expect(rows('Assistências dos jogadores')).toEqual([
      '1Ana4 rodadas com assistências anotadas3',
      '2Bruno1 rodada com assistências anotadas1',
    ]);
  });

  it('ranks goals per game over the rounds where goals were recorded only', async () => {
    await openTab('Gols por jogo');
    expect(rows('Gols por jogo dos jogadores')).toEqual([
      '1Lucas S.5 gols em 2 rodadas2,5',
      '2Ana5 gols em 4 rodadas1,3',
    ]);
  });

  it('ranks attendance against the rounds held', async () => {
    await openTab('Presença');
    expect(rows('Presença dos jogadores')).toEqual([
      '1Ana4 de 4 rodadas100%',
      '2Lucas S.3 de 4 rodadas75%',
      '3Bruno1 de 4 rodadas25%',
    ]);
  });

  it('says when a tab has nothing to rank yet', async () => {
    api.fetchLeagueHistory.mockResolvedValue({
      rounds: [round(1)],
      averages: history.averages,
      stats: [{ playerId: 'p1', goals: 0, assists: 0, goalRounds: 0, assistRounds: 0, played: 1 }],
    });
    const user = await openTab('Artilharia');
    expect(screen.getByText('Ninguém marcou gol ainda.')).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'Assistências' }));
    expect(screen.getByText('Ninguém deu assistência ainda.')).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'Gols por jogo' }));
    expect(screen.getByText('Aparece depois da primeira rodada com gols anotados.')).toBeVisible();
  });

  it('moves between tabs with the arrow keys and wraps around', async () => {
    const user = userEvent.setup();
    renderPage();
    const first = await screen.findByRole('tab', { name: 'Notas' });
    first.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Artilharia' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Artilharia' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Presença' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Notas' })).toHaveAttribute('tabindex', '-1');
  });

  it('links back to the league and home', async () => {
    renderPage();
    const back = await screen.findByRole('link', { name: 'Voltar para Pelada de quinta' });
    expect(back).toHaveAttribute('href', '/leagues/l1');
    expect(screen.getByRole('button', { name: 'Página inicial' })).toBeVisible();
  });

  it('shows a skeleton, not a spinner, while the history loads', async () => {
    api.fetchLeagueHistory.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(await screen.findByRole('status')).toHaveTextContent('Carregando');
    expect(screen.getByRole('link', { name: /^Voltar para/ })).toBeVisible();
  });

  it('says when there are no averages yet', async () => {
    api.fetchLeagueHistory.mockResolvedValue({ rounds: [], averages: [], stats: [] });
    renderPage();
    expect(
      await screen.findByText('As médias aparecem depois da primeira rodada com notas.')
    ).toBeVisible();
  });

  it('says so when the history cannot load', async () => {
    api.fetchLeagueHistory.mockRejectedValue(new ApiError(500, 'X', 'down'));
    renderPage();
    expect(await screen.findByText('Não foi possível carregar as notas.')).toBeVisible();
  });

  it.each([
    ['league-scores is off', { auth: true, league: true, 'league-scores': false }, { id: 'u1' }],
    ['league-scores is missing', { auth: true, league: true }, { id: 'u1' }],
    ['league is off', { auth: true, league: false, 'league-scores': true }, { id: 'u1' }],
    ['the visitor is signed out', ALL_ON, null],
  ])('shows not found and makes no request when %s', async (_label, flags, user) => {
    renderPage(flags, user);
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
    expect(api.fetchLeague).not.toHaveBeenCalled();
    expect(api.fetchLeagueHistory).not.toHaveBeenCalled();
  });

  it('shows not found for an unknown league', async () => {
    api.fetchLeague.mockRejectedValue(new ApiError(404, 'LEAGUE_NOT_FOUND', 'x'));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
  });
});
