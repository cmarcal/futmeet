import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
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

const history: LeagueHistory = {
  rounds: [],
  averages: [
    { playerId: 'p2', averageTenths: 90, rounds: 2 },
    { playerId: 'p1', averageTenths: 85, rounds: 1 },
    { playerId: 'p3', averageTenths: 70, rounds: 1 },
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
    const list = await screen.findByRole('list', { name: 'Médias dos jogadores' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual([
      '1Ana2 rodadas avaliadas9,0',
      '2Lucas S.1 rodada avaliada8,5',
      '3Bruno1 rodada avaliada7,0',
    ]);
    expect(screen.getByRole('heading', { level: 1, name: 'Médias' })).toBeVisible();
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
    api.fetchLeagueHistory.mockResolvedValue({ rounds: [], averages: [] });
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
