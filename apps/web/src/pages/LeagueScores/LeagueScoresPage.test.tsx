import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { LeagueDetail, LeagueHistory } from '@futmeet/shared/types';
import { createQueryWrapper } from '../../test/queryWrapper';
import { ApiError } from '../../api/client';
import * as authApi from '../../api/auth';
import * as flagsApi from '../../api/flags';
import * as leaguesApi from '../../api/leagues';
import LeaguePage from '../League/LeaguePage';
import LeagueScoresPage from './LeagueScoresPage';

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
    { id: 'p4', name: 'Fabio', kind: 'rotating', role: null, position: 3 },
  ],
};

const rounds = [
  { id: 'r2', number: 2, roomId: 'roomtwo', createdAt: '2026-12-08T20:00:00Z' },
  { id: 'r1', number: 1, roomId: 'roomone', createdAt: '2026-12-01T20:00:00Z' },
];

const history: LeagueHistory = {
  rounds: [
    { ...rounds[0]!, playerIds: ['p1', 'p2', 'p3', 'p4'], scores: [], bestOfWeek: null },
    {
      ...rounds[1]!,
      playerIds: ['p1', 'p2', 'p3', 'p4'],
      scores: [
        { playerId: 'p1', valueTenths: 90, goals: null, assists: null },
        { playerId: 'p2', valueTenths: 90, goals: null, assists: null },
        { playerId: 'p3', valueTenths: 70, goals: null, assists: null },
        { playerId: 'p4', valueTenths: 60, goals: null, assists: null },
      ],
      bestOfWeek: { playerIds: ['p1', 'p2'], valueTenths: 90 },
    },
  ],
  averages: [
    { playerId: 'p2', averageTenths: 90, rounds: 2 },
    { playerId: 'p1', averageTenths: 85, rounds: 1 },
    { playerId: 'p3', averageTenths: 70, rounds: 1 },
  ],
  stats: [],
};

const renderPage = async (
  flags: Record<string, boolean> = { auth: true, league: true, 'league-scores': true },
  path = '/leagues/l1'
) => {
  vi.mocked(flagsApi.fetchFlags).mockResolvedValue(flags);
  vi.mocked(authApi.fetchMe).mockResolvedValue({ id: 'u1', name: 'Ana Souza' });
  const Wrapper = createQueryWrapper();
  return render(
    <Wrapper>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/leagues/:leagueId" element={<LeaguePage />} />
          <Route path="/leagues/:leagueId/rounds/:roundId/scores" element={<LeagueScoresPage />} />
          <Route path="*" element={<p>rota desconhecida</p>} />
        </Routes>
      </MemoryRouter>
    </Wrapper>
  );
};

const scoresPage = async (number: number) => {
  await screen.findByRole('heading', { level: 1, name: `Notas da rodada ${number}` });
};

const OLDER = '/leagues/l1/rounds/r1/scores';
const NEWEST = '/leagues/l1/rounds/r2/scores';
const field = (label: string) => screen.getByRole('textbox', { name: label });

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchLeague.mockResolvedValue(league);
  api.fetchLeagueRounds.mockResolvedValue(rounds);
  api.fetchLeagueHistory.mockResolvedValue(history);
  api.fetchLeagueShare.mockResolvedValue({ token: null });
});
describe('LeagueScoresPage', () => {
  it('shows an older round read-only, with every grade disabled and only Fechar', async () => {
    const user = userEvent.setup();
    await renderPage(undefined, OLDER);
    await scoresPage(1);
    expect(screen.getByText('Rodada encerrada · só leitura')).toBeVisible();
    for (const box of screen.getAllByRole('textbox')) expect(box).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Salvar notas' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pelada de quinta' })
    ).toBeVisible();
    expect(api.saveRoundScores).not.toHaveBeenCalled();
  });

  it('prefills the goals and assists saved for a round', async () => {
    const older = history.rounds[1]!;
    api.fetchLeagueHistory.mockResolvedValue({
      ...history,
      rounds: [
        history.rounds[0]!,
        {
          ...older,
          scores: older.scores.map((score) =>
            score.playerId === 'p1' ? { ...score, goals: 3, assists: 1 } : score
          ),
        },
      ],
    });
    await renderPage(undefined, OLDER);
    await scoresPage(1);
    expect(field('Gols de Lucas S.')).toHaveValue('3');
    expect(field('Assistências de Lucas S.')).toHaveValue('1');
    expect(field('Gols de Ana')).toHaveValue('');
  });

  it('lists the regular players, prefilled, plus a rotating one who has a grade', async () => {
    await renderPage(undefined, OLDER);
    await scoresPage(1);
    expect(field('Nota de Lucas S.')).toHaveValue('9,0');
    expect(field('Nota de Bruno')).toHaveValue('7,0');
    expect(screen.queryByRole('textbox', { name: 'Nota de Fabio' })).not.toBeInTheDocument();
    expect(screen.getByText('6,0')).toBeInTheDocument();
  });

  it('does not list a rotating player who has no grade, and says so', async () => {
    await renderPage(undefined, NEWEST);
    await scoresPage(2);
    expect(screen.getAllByRole('textbox', { name: /^Nota de / })).toHaveLength(3);
    expect(screen.getByText('Fabio jogou como rotativo, sem nota.')).toBeVisible();
  });

  it('saves only what changed and goes back to the league on success', async () => {
    const user = userEvent.setup();
    api.saveRoundScores.mockResolvedValue({
      ...history.rounds[0]!,
      scores: [{ playerId: 'p1', valueTenths: 75, goals: null, assists: null }],
      bestOfWeek: { playerIds: ['p1'], valueTenths: 75 },
    });
    await renderPage(undefined, NEWEST);
    await scoresPage(2);
    await user.type(field('Nota de Lucas S.'), '7,5');
    await user.click(screen.getByRole('button', { name: 'Salvar notas' }));
    await waitFor(() =>
      expect(api.saveRoundScores).toHaveBeenCalledWith('l1', 'r2', [
        { playerId: 'p1', valueTenths: 75, goals: null, assists: null },
      ])
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pelada de quinta' })
    ).toBeVisible();
  });

  it('sends goals and assists with the grade', async () => {
    const user = userEvent.setup();
    api.saveRoundScores.mockResolvedValue(history.rounds[0]!);
    await renderPage(undefined, NEWEST);
    await scoresPage(2);
    await user.type(field('Nota de Lucas S.'), '8');
    await user.type(field('Gols de Lucas S.'), '2');
    await user.click(screen.getByRole('button', { name: 'Salvar notas' }));
    await waitFor(() =>
      expect(api.saveRoundScores).toHaveBeenCalledWith('l1', 'r2', [
        { playerId: 'p1', valueTenths: 80, goals: 2, assists: null },
      ])
    );
  });

  it('blocks invalid input before any request', async () => {
    const user = userEvent.setup();
    await renderPage(undefined, NEWEST);
    await scoresPage(2);
    await user.type(field('Nota de Ana'), '11');
    expect(screen.getByRole('alert')).toHaveTextContent('Confira Ana.');
    expect(screen.getByRole('button', { name: 'Salvar notas' })).toBeDisabled();
    expect(api.saveRoundScores).not.toHaveBeenCalled();
  });

  it('shows a server error and stays on the page', async () => {
    const user = userEvent.setup();
    api.saveRoundScores.mockRejectedValue(new ApiError(500, 'X', 'down'));
    await renderPage(undefined, NEWEST);
    await scoresPage(2);
    await user.type(field('Nota de Ana'), '8');
    await user.click(screen.getByRole('button', { name: 'Salvar notas' }));
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: 'Notas da rodada 2' })).toBeVisible();
  });

  it('explains a player that is not eligible', async () => {
    const user = userEvent.setup();
    api.saveRoundScores.mockRejectedValue(
      new ApiError(400, 'LEAGUE_SCORE_PLAYER_NOT_ELIGIBLE', 'x')
    );
    await renderPage(undefined, NEWEST);
    await scoresPage(2);
    await user.type(field('Nota de Ana'), '8');
    await user.click(screen.getByRole('button', { name: 'Salvar notas' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('não é fixo nesta rodada');
  });

  it('shows the pending state while saving', async () => {
    const user = userEvent.setup();
    api.saveRoundScores.mockReturnValue(new Promise(() => {}));
    await renderPage(undefined, NEWEST);
    await scoresPage(2);
    await user.type(field('Nota de Ana'), '8');
    await user.click(screen.getByRole('button', { name: 'Salvar notas' }));
    const save = await screen.findByRole('button', { name: 'Salvar notas' });
    await waitFor(() => expect(save).toHaveTextContent('Salvando...'));
    expect(save).toBeDisabled();
  });

  it('goes back to the league with Cancelar and sends nothing', async () => {
    const user = userEvent.setup();
    await renderPage(undefined, NEWEST);
    await scoresPage(2);
    await user.type(field('Nota de Ana'), '8');
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pelada de quinta' })
    ).toBeVisible();
    expect(api.saveRoundScores).not.toHaveBeenCalled();
  });

  it('links back to the league from the top bar', async () => {
    await renderPage(undefined, NEWEST);
    await scoresPage(2);
    expect(screen.getByRole('link', { name: 'Voltar para Pelada de quinta' })).toHaveAttribute(
      'href',
      '/leagues/l1'
    );
  });

  it('is reached from the league page and opens at the notes of that round', async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(await screen.findByRole('button', { name: 'Ver notas da rodada 1' }));
    await scoresPage(1);
  });

  it('shows the not-found page for a round that does not exist', async () => {
    await renderPage(undefined, '/leagues/l1/rounds/nope/scores');
    expect(await screen.findByText(/não encontrad/i)).toBeVisible();
  });

  it.each([
    ['league', { auth: true, league: false, 'league-scores': true }],
    ['league-scores', { auth: true, league: true, 'league-scores': false }],
  ])('shows the not-found page and asks for nothing while %s is off', async (_name, flags) => {
    await renderPage(flags, NEWEST);
    expect(await screen.findByText(/não encontrad/i)).toBeVisible();
    expect(api.fetchLeague).not.toHaveBeenCalled();
    expect(api.fetchLeagueHistory).not.toHaveBeenCalled();
  });

  it('shows an error when the league history cannot be loaded', async () => {
    api.fetchLeagueHistory.mockRejectedValue(new ApiError(500, 'X', 'down'));
    await renderPage(undefined, NEWEST);
    expect(await screen.findByText('Não foi possível carregar as notas.')).toBeVisible();
  });
});

describe('LeagueScoresPage accessibility', () => {
  it('has no violations with an invalid field', async () => {
    const user = userEvent.setup();
    const { container } = await renderPage(undefined, NEWEST);
    await scoresPage(2);
    await user.type(field('Nota de Ana'), '12');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no violations read-only', async () => {
    const { container } = await renderPage(undefined, OLDER);
    await scoresPage(1);
    expect(await axe(container)).toHaveNoViolations();
  });
});
