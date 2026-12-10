import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { SharedLeagueStats } from '@futmeet/shared/types';
import { createQueryWrapper } from '../../test/queryWrapper';
import { ApiError } from '../../api/client';
import * as flagsApi from '../../api/flags';
import * as leaguesApi from '../../api/leagues';
import SharedLeaguePage from './SharedLeaguePage';

vi.mock('../../api/flags');
vi.mock('../../api/leagues');
vi.mock('../../api/auth');

const api = vi.mocked(leaguesApi);

const stats: SharedLeagueStats = {
  league: { name: 'Pelada de quinta' },
  roundsHeld: 4,
  averages: [
    { name: 'Ana', averageTenths: 90, rounds: 2 },
    { name: 'Lucas S.', averageTenths: 85, rounds: 1 },
  ],
  stats: [
    { name: 'Lucas S.', goals: 5, assists: 0, goalRounds: 2, assistRounds: 2, played: 3 },
    { name: 'Ana', goals: 5, assists: 3, goalRounds: 4, assistRounds: 4, played: 4 },
  ],
  bestOfWeek: { roundNumber: 4, names: ['Ana', 'Lucas S.'], valueTenths: 90 },
};

const ON = { league: true, 'league-scores': true };

const renderPage = (flags: Record<string, boolean> = ON, path = '/shared/tok') => {
  vi.mocked(flagsApi.fetchFlags).mockResolvedValue(flags);
  const Wrapper = createQueryWrapper();
  return render(
    <Wrapper>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/shared/:token" element={<SharedLeaguePage />} />
        </Routes>
      </MemoryRouter>
    </Wrapper>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchSharedLeague.mockResolvedValue(stats);
});

describe('SharedLeaguePage', () => {
  it('shows the league name, the best of the newest round and the rankings, without signing in', async () => {
    renderPage();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pelada de quinta' })
    ).toBeVisible();
    expect(screen.getByText('Melhor da rodada 4: Ana e Lucas S., nota 9,0')).toBeVisible();
    const list = screen.getByRole('list', { name: 'Notas dos jogadores' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['1Ana2 rodadas avaliadas9,0', '2Lucas S.1 rodada avaliada8,5']);
    expect(api.fetchSharedLeague).toHaveBeenCalledWith('tok');
    expect(api.fetchLeague).not.toHaveBeenCalled();
    expect(api.fetchLeagueHistory).not.toHaveBeenCalled();
  });

  it('shows the other rankings by player name', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('tab', { name: 'Artilharia' }));
    const list = screen.getByRole('list', { name: 'Artilharia dos jogadores' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['1Lucas S.2 rodadas com gols anotados5', '1Ana4 rodadas com gols anotados5']);
    await user.click(screen.getByRole('tab', { name: 'Presença' }));
    expect(screen.getByText('4 de 4 rodadas')).toBeVisible();
  });

  it('leaves the best-of-the-week line out when no round has grades', async () => {
    api.fetchSharedLeague.mockResolvedValue({ ...stats, bestOfWeek: null });
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Pelada de quinta' });
    expect(screen.queryByText(/Melhor da rodada/)).not.toBeInTheDocument();
  });

  it('links back to the home page, not to the owner area', async () => {
    renderPage();
    const back = await screen.findByRole('link', { name: 'Voltar para FutMeet' });
    expect(back).toHaveAttribute('href', '/');
    expect(screen.queryByRole('button', { name: /link/i })).not.toBeInTheDocument();
  });

  it('shows a skeleton while the stats load', async () => {
    api.fetchSharedLeague.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(await screen.findByRole('status')).toHaveTextContent('Carregando');
  });

  it('shows not found for an unknown or revoked token', async () => {
    api.fetchSharedLeague.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Not found'));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
  });

  it('says so when the stats cannot load for another reason', async () => {
    api.fetchSharedLeague.mockRejectedValue(new ApiError(500, 'X', 'down'));
    renderPage();
    expect(await screen.findByText('Não foi possível carregar as estatísticas.')).toBeVisible();
  });

  it.each([
    ['league is off', { league: false, 'league-scores': true }],
    ['league-scores is off', { league: true, 'league-scores': false }],
    ['both are missing', {}],
  ])('shows not found and makes no request when %s', async (_name, flags) => {
    renderPage(flags);
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
    expect(api.fetchSharedLeague).not.toHaveBeenCalled();
  });
});
