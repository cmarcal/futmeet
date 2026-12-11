import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { LeagueDetail } from '@futmeet/shared/types';
import { createQueryWrapper } from '../../test/queryWrapper';
import { ApiError } from '../../api/client';
import * as authApi from '../../api/auth';
import * as flagsApi from '../../api/flags';
import * as leaguesApi from '../../api/leagues';
import LeaguePage from './LeaguePage';

vi.mock('../../api/auth');
vi.mock('../../api/flags');
vi.mock('../../api/leagues');

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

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
    { id: 'p1', name: 'Lucas', kind: 'regular', role: null, position: 0 },
    { id: 'p2', name: 'Ana', kind: 'regular', role: null, position: 1 },
  ],
};

const renderPage = () => {
  const Wrapper = createQueryWrapper();
  return render(
    <Wrapper>
      <MemoryRouter initialEntries={['/leagues/l1']}>
        <Routes>
          <Route path="/leagues/:leagueId" element={<LeaguePage />} />
        </Routes>
      </MemoryRouter>
    </Wrapper>
  );
};

const openSheet = async (user: ReturnType<typeof userEvent.setup>) => {
  await screen.findByRole('heading', { level: 1, name: 'Pelada de quinta' });
  await user.click(screen.getByRole('button', { name: 'Excluir liga' }));
  return screen.getByRole('dialog');
};

const confirm = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir liga' }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(flagsApi.fetchFlags).mockResolvedValue({ auth: true, league: true });
  vi.mocked(authApi.fetchMe).mockResolvedValue({ id: 'u1', name: 'Ana Souza' });
  api.fetchLeague.mockResolvedValue(league);
  api.fetchLeagueRounds.mockResolvedValue([
    { id: 'r1', number: 1, roomId: 'roomone', createdAt: '2026-12-01T20:00:00Z' },
  ]);
});

describe('LeaguePage delete', () => {
  it('shows the danger zone at the end without an owner label', async () => {
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Pelada de quinta' });
    expect(screen.getByRole('button', { name: 'Excluir liga' })).toBeVisible();
    expect(screen.queryByText('Só você, o dono, vê este botão.')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the sheet with the counts of the league', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openSheet(user);
    expect(dialog).toHaveAccessibleName('Excluir "Pelada de quinta"?');
    expect(within(dialog).getByText('Os 2 jogadores da liga')).toBeVisible();
    expect(within(dialog).getByText('A rodada e o histórico')).toBeVisible();
  });

  it('closes with Cancelar without deleting', async () => {
    const user = userEvent.setup();
    renderPage();
    await openSheet(user);
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.deleteLeague).not.toHaveBeenCalled();
  });

  it('deletes and goes to the list with the deleted name in the state', async () => {
    const user = userEvent.setup();
    api.deleteLeague.mockResolvedValue(undefined);
    renderPage();
    await openSheet(user);
    await confirm(user);
    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('/leagues', {
        state: { deleted: 'Pelada de quinta' },
      })
    );
    expect(api.deleteLeague).toHaveBeenCalledWith('l1');
  });

  it('treats a 404 as already deleted', async () => {
    const user = userEvent.setup();
    api.deleteLeague.mockRejectedValue(new ApiError(404, 'LEAGUE_NOT_FOUND', 'gone'));
    renderPage();
    await openSheet(user);
    await confirm(user);
    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('/leagues', {
        state: { deleted: 'Pelada de quinta' },
      })
    );
  });

  it('keeps the sheet open and shows the error when it fails', async () => {
    const user = userEvent.setup();
    api.deleteLeague.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'x'));
    renderPage();
    await openSheet(user);
    await confirm(user);
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByRole('alert')).toBeVisible();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('disables both buttons while pending', async () => {
    const user = userEvent.setup();
    api.deleteLeague.mockReturnValue(new Promise(() => {}));
    renderPage();
    await openSheet(user);
    await confirm(user);
    const dialog = screen.getByRole('dialog');
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled()
    );
    expect(within(dialog).getByRole('button', { name: 'Excluir liga' })).toBeDisabled();
    expect(within(dialog).getByText('Excluindo…')).toBeVisible();
  });

  it('forgets the last error when the sheet opens again', async () => {
    const user = userEvent.setup();
    api.deleteLeague.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'x'));
    renderPage();
    await openSheet(user);
    await confirm(user);
    await within(screen.getByRole('dialog')).findByRole('alert');
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await user.click(screen.getByRole('button', { name: 'Excluir liga' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
