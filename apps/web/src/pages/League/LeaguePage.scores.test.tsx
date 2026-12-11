import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { LeagueDetail, LeagueHistory } from '@futmeet/shared/types';
import { createQueryWrapper } from '../../test/queryWrapper';
import { ApiError } from '../../api/client';
import * as authApi from '../../api/auth';
import * as flagsApi from '../../api/flags';
import * as leaguesApi from '../../api/leagues';
import LeaguePage from './LeaguePage';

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
  flags: Record<string, boolean> = { auth: true, league: true, 'league-scores': true }
) => {
  vi.mocked(flagsApi.fetchFlags).mockResolvedValue(flags);
  vi.mocked(authApi.fetchMe).mockResolvedValue({ id: 'u1', name: 'Ana Souza' });
  const Wrapper = createQueryWrapper();
  const view = render(
    <Wrapper>
      <MemoryRouter initialEntries={['/leagues/l1']}>
        <Routes>
          <Route path="/leagues/:leagueId" element={<LeaguePage />} />
        </Routes>
      </MemoryRouter>
    </Wrapper>
  );
  await screen.findByRole('heading', { level: 1, name: 'Pelada de quinta' });
  await screen.findAllByText(/Rodada de/);
  return view;
};

// A graded round has no room link, so the card is found by its notes button.
const roundCard = (number: number) =>
  screen
    .getByRole('button', { name: new RegExp(`^(Lançar|Editar|Ver) notas da rodada ${number}$`) })
    .closest('li') as HTMLElement;

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchLeague.mockResolvedValue(league);
  api.fetchLeagueRounds.mockResolvedValue(rounds);
  api.fetchLeagueHistory.mockResolvedValue(history);
  api.fetchLeagueShare.mockResolvedValue({ token: null });
});

describe('LeaguePage room links', () => {
  it('offers the room only for the newest round, and not once it has grades', async () => {
    await renderPage();
    // Round 2 is the newest and has no grades; round 1 is older and graded.
    expect(screen.getByRole('link', { name: 'Abrir sala da rodada 2' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Abrir sala da rodada 1' })).not.toBeInTheDocument();
  });

  it('hides the room link of the newest round once it has grades', async () => {
    api.fetchLeagueHistory.mockResolvedValue({
      ...history,
      rounds: history.rounds.map((round) =>
        round.id === 'r2'
          ? {
              ...round,
              scores: [{ playerId: 'p1', valueTenths: 80, goals: null, assists: null }],
              bestOfWeek: null,
            }
          : round
      ),
    });
    await renderPage();
    expect(screen.queryByRole('link', { name: 'Abrir sala da rodada 2' })).not.toBeInTheDocument();
  });

  it('hides an older round even when it has no grades', async () => {
    api.fetchLeagueHistory.mockResolvedValue({
      ...history,
      rounds: history.rounds.map((round) => ({ ...round, scores: [], bestOfWeek: null })),
    });
    await renderPage();
    expect(screen.getByRole('link', { name: 'Abrir sala da rodada 2' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Abrir sala da rodada 1' })).not.toBeInTheDocument();
  });

  it('still offers the newest round while league-scores is off', async () => {
    await renderPage({ auth: true, league: true, 'league-scores': false });
    expect(screen.getByRole('link', { name: 'Abrir sala da rodada 2' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Abrir sala da rodada 1' })).not.toBeInTheDocument();
  });
});

describe('LeaguePage scores with the flag off', () => {
  it.each([
    ['league-scores is off', { auth: true, league: true, 'league-scores': false }],
    ['league-scores is missing', { auth: true, league: true }],
  ])('makes no history request and shows no scores UI when %s', async (_label, flags) => {
    await renderPage(flags);
    expect(api.fetchLeagueHistory).not.toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: 'Médias dos jogadores' })).not.toBeInTheDocument();
    expect(screen.queryByText('Lançar notas')).not.toBeInTheDocument();
    expect(screen.queryByText('Ver notas')).not.toBeInTheDocument();
    expect(screen.queryByText('Lançar notas')).not.toBeInTheDocument();
    expect(screen.queryByText('Sem notas ainda.')).not.toBeInTheDocument();
    expect(screen.getAllByText(/^Rodada de/)).toHaveLength(2);
  });
});

describe('LeaguePage scores with the flag on', () => {
  it('shows a row to the averages page with the leader, and no list on the page', async () => {
    await renderPage();
    const row = await screen.findByRole('link', { name: 'Médias dos jogadores' });
    expect(row).toHaveAttribute('href', '/leagues/l1/averages');
    expect(row).toHaveTextContent('Líder: Ana · 9,0');
    expect(screen.queryByRole('heading', { name: 'Médias' })).not.toBeInTheDocument();
    expect(screen.queryByText('2 rodadas avaliadas')).not.toBeInTheDocument();
  });

  it('says there are no grades yet when there are no averages', async () => {
    api.fetchLeagueHistory.mockResolvedValue({ rounds: history.rounds, averages: [], stats: [] });
    await renderPage();
    const row = await screen.findByRole('link', { name: 'Médias dos jogadores' });
    expect(row).toHaveTextContent('Sem notas ainda');
  });

  it('keeps the averages row and the rounds when the history cannot load', async () => {
    api.fetchLeagueHistory.mockRejectedValue(new ApiError(500, 'X', 'down'));
    await renderPage();
    expect(await screen.findByRole('link', { name: 'Médias dos jogadores' })).toHaveTextContent(
      'Sem notas ainda'
    );
    expect(screen.getAllByText(/^Rodada de/)).toHaveLength(2);
    expect(screen.queryByText('Lançar notas')).not.toBeInTheDocument();
  });

  it('shows the best of the week, listing every player of a tie', async () => {
    await renderPage();
    await screen.findByText('Lançar notas');
    expect(roundCard(1)).toHaveTextContent('Melhor da semana: Lucas S. e Ana nota 9,0');
  });

  it('shows one winner without the "e"', async () => {
    api.fetchLeagueHistory.mockResolvedValue({
      ...history,
      rounds: [
        history.rounds[0]!,
        {
          ...history.rounds[1]!,
          bestOfWeek: { playerIds: ['p3'], valueTenths: 75 },
        },
      ],
    });
    await renderPage();
    await screen.findByText('Lançar notas');
    expect(roundCard(1)).toHaveTextContent('Melhor da semana: Bruno nota 7,5');
  });

  it('offers Lançar notas on the newest round and only Ver notas on an older graded one', async () => {
    await renderPage();
    const open = await screen.findByRole('button', { name: 'Lançar notas da rodada 2' });
    expect(roundCard(2)).toHaveTextContent('Sem notas ainda.');
    expect(open).toHaveTextContent('Lançar notas');
    expect(screen.getByRole('button', { name: 'Ver notas da rodada 1' })).toHaveTextContent(
      'Ver notas'
    );
    expect(
      screen.queryByRole('button', { name: 'Editar notas da rodada 1' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Lançar notas da rodada 1' })
    ).not.toBeInTheDocument();
  });

  it('offers Editar notas on the newest round once it has grades, and Ver notas on the older one', async () => {
    api.fetchLeagueHistory.mockResolvedValue({
      ...history,
      rounds: history.rounds.map((round) =>
        round.id === 'r2'
          ? {
              ...round,
              scores: [{ playerId: 'p1', valueTenths: 80, goals: null, assists: null }],
              bestOfWeek: { playerIds: ['p1'], valueTenths: 80 },
            }
          : round
      ),
    });
    await renderPage();
    expect(await screen.findByRole('button', { name: 'Editar notas da rodada 2' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Ver notas da rodada 1' })).toBeVisible();
  });

  it('says "Sem notas." and offers no button for an older round without grades', async () => {
    api.fetchLeagueHistory.mockResolvedValue({
      ...history,
      rounds: history.rounds.map((round) =>
        round.id === 'r1' ? { ...round, scores: [], bestOfWeek: null } : round
      ),
    });
    await renderPage();
    await screen.findByRole('button', { name: 'Lançar notas da rodada 2' });
    const older = screen.getByText('Rodada de 01/12').closest('li') as HTMLElement;
    expect(older).toHaveTextContent('Sem notas.');
    expect(within(older).queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('LeaguePage scores sheet', () => {
  const openRound = async (
    user: ReturnType<typeof userEvent.setup>,
    number: number,
    label: string
  ) => {
    await user.click(
      await screen.findByRole('button', { name: `${label} notas da rodada ${number}` })
    );
    return screen.findByRole('dialog', { name: `Notas da rodada ${number}` });
  };

  it('opens an older round read-only, with every grade disabled and only Fechar', async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openRound(user, 1, 'Ver');
    expect(within(dialog).getByText('Rodada encerrada · só leitura')).toBeVisible();
    for (const box of within(dialog).getAllByRole('textbox')) expect(box).toBeDisabled();
    expect(within(dialog).queryByRole('button', { name: 'Salvar notas' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.saveRoundScores).not.toHaveBeenCalled();
  });

  it('prefills the goals and assists saved for a round', async () => {
    const user = userEvent.setup();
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
    await renderPage();
    const dialog = await openRound(user, 1, 'Ver');
    expect(within(dialog).getByRole('textbox', { name: 'Gols de Lucas S.' })).toHaveValue('3');
    expect(within(dialog).getByRole('textbox', { name: 'Assistências de Lucas S.' })).toHaveValue(
      '1'
    );
    expect(within(dialog).getByRole('textbox', { name: 'Gols de Ana' })).toHaveValue('');
  });

  it('sends goals and assists with the grade', async () => {
    const user = userEvent.setup();
    api.saveRoundScores.mockResolvedValue(history.rounds[0]!);
    await renderPage();
    const dialog = await openRound(user, 2, 'Lançar');
    await user.type(within(dialog).getByRole('textbox', { name: 'Nota de Lucas S.' }), '8');
    await user.type(within(dialog).getByRole('textbox', { name: 'Gols de Lucas S.' }), '2');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar notas' }));
    await waitFor(() =>
      expect(api.saveRoundScores).toHaveBeenCalledWith('l1', 'r2', [
        { playerId: 'p1', valueTenths: 80, goals: 2, assists: null },
      ])
    );
  });

  it('offers the owner the read-only stats link while league-scores is on', async () => {
    await renderPage();
    expect(await screen.findByRole('heading', { name: 'Link para os jogadores' })).toBeVisible();
    expect(api.fetchLeagueShare).toHaveBeenCalledWith('l1');
  });

  it('offers no stats link and asks for none while league-scores is off', async () => {
    await renderPage({ auth: true, league: true, 'league-scores': false });
    await screen.findByRole('heading', { name: 'Rodadas' });
    expect(
      screen.queryByRole('heading', { name: 'Link para os jogadores' })
    ).not.toBeInTheDocument();
    expect(api.fetchLeagueShare).not.toHaveBeenCalled();
  });

  it('puts the read-only link in the card sheet once the owner has turned it on', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    api.fetchLeagueShare.mockResolvedValue({ token: 'tok' });
    const user = userEvent.setup();
    await renderPage();
    await user.click((await screen.findAllByRole('button', { name: /Compartilhar craque/ }))[0]!);
    expect(await screen.findByRole('button', { name: 'Copiar link da liga' })).toBeVisible();
  });

  it('puts the share and view-grades buttons of a past round on the same row', async () => {
    await renderPage();
    const share = (
      await screen.findAllByRole('button', { name: /Compartilhar craque da rodada/ })
    )[0]!;
    const row = share.parentElement as HTMLElement;
    expect(row).toContainElement(
      screen.getAllByRole('button', { name: /Ver notas da rodada/ })[0]!
    );
    expect(share).toHaveTextContent('Compartilhar');
    expect(share).not.toHaveTextContent('Card do craque');
  });

  it('offers no league link in the card sheet while sharing is off', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const user = userEvent.setup();
    await renderPage();
    await user.click((await screen.findAllByRole('button', { name: /Compartilhar craque/ }))[0]!);
    await screen.findByRole('dialog', { name: 'Craque da semana' });
    expect(screen.queryByRole('button', { name: 'Copiar link da liga' })).not.toBeInTheDocument();
  });

  it('offers the card only for rounds that have grades', async () => {
    await renderPage();
    expect(
      await screen.findByRole('button', { name: 'Compartilhar craque da rodada 1' })
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Compartilhar craque da rodada 2' })
    ).not.toBeInTheDocument();
  });

  it('opens the card of the round with the player of the week, and closes it', async () => {
    const user = userEvent.setup();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Compartilhar craque da rodada 1' })
    );
    const dialog = await screen.findByRole('dialog', { name: 'Craque da semana' });
    expect(within(dialog).getByRole('img')).toHaveAccessibleName(
      /Craque da semana, rodada 1 da Pelada de quinta: Lucas S\., nota 9,0 e Ana, nota 9,0|Lucas S\., nota 9,0; Ana, nota 9,0/
    );
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lists the regular players, prefilled, plus a rotating one who has a grade', async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openRound(user, 1, 'Ver');
    expect(within(dialog).getByRole('textbox', { name: 'Nota de Lucas S.' })).toHaveValue('9,0');
    expect(within(dialog).getByRole('textbox', { name: 'Nota de Bruno' })).toHaveValue('7,0');
    expect(
      within(dialog).queryByRole('textbox', { name: 'Nota de Fabio' })
    ).not.toBeInTheDocument();
    expect(within(dialog).getByText('6,0')).toBeInTheDocument();
  });

  it('does not list a rotating player who has no grade', async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openRound(user, 2, 'Lançar');
    expect(within(dialog).queryByText('Fabio')).not.toBeInTheDocument();
    expect(within(dialog).getAllByRole('textbox', { name: /^Nota de / })).toHaveLength(3);
  });

  it('saves only what changed and closes on success', async () => {
    const user = userEvent.setup();
    api.saveRoundScores.mockResolvedValue({
      ...history.rounds[0]!,
      scores: [{ playerId: 'p1', valueTenths: 75, goals: null, assists: null }],
      bestOfWeek: { playerIds: ['p1'], valueTenths: 75 },
    });
    await renderPage();
    const dialog = await openRound(user, 2, 'Lançar');
    await user.type(within(dialog).getByRole('textbox', { name: 'Nota de Lucas S.' }), '7,5');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar notas' }));
    await waitFor(() =>
      expect(api.saveRoundScores).toHaveBeenCalledWith('l1', 'r2', [
        { playerId: 'p1', valueTenths: 75, goals: null, assists: null },
      ])
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('blocks invalid input before any request', async () => {
    const user = userEvent.setup();
    await renderPage();
    const dialog = await openRound(user, 2, 'Lançar');
    await user.type(within(dialog).getByRole('textbox', { name: 'Nota de Ana' }), '11');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar notas' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Confira Ana.');
    expect(api.saveRoundScores).not.toHaveBeenCalled();
  });

  it('shows a server error inside the sheet and keeps it open', async () => {
    const user = userEvent.setup();
    api.saveRoundScores.mockRejectedValue(new ApiError(500, 'X', 'down'));
    await renderPage();
    const dialog = await openRound(user, 2, 'Lançar');
    await user.type(within(dialog).getByRole('textbox', { name: 'Nota de Ana' }), '8');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar notas' }));
    expect(await within(dialog).findByRole('alert')).toBeVisible();
    expect(screen.getByRole('dialog')).toBeVisible();
  });

  it('explains a player that is not eligible', async () => {
    const user = userEvent.setup();
    api.saveRoundScores.mockRejectedValue(
      new ApiError(400, 'LEAGUE_SCORE_PLAYER_NOT_ELIGIBLE', 'x')
    );
    await renderPage();
    const dialog = await openRound(user, 2, 'Lançar');
    await user.type(within(dialog).getByRole('textbox', { name: 'Nota de Ana' }), '8');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar notas' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('não é fixo nesta rodada');
  });

  it('shows the pending state while saving', async () => {
    const user = userEvent.setup();
    api.saveRoundScores.mockReturnValue(new Promise(() => {}));
    await renderPage();
    const dialog = await openRound(user, 2, 'Lançar');
    await user.type(within(dialog).getByRole('textbox', { name: 'Nota de Ana' }), '8');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar notas' }));
    expect(await within(dialog).findByRole('button', { name: 'Salvar notas' })).toHaveTextContent(
      'Salvando...'
    );
  });

  it('closes with Cancelar and forgets the last error on reopening', async () => {
    const user = userEvent.setup();
    api.saveRoundScores.mockRejectedValue(new ApiError(500, 'X', 'down'));
    await renderPage();
    let dialog = await openRound(user, 2, 'Lançar');
    await user.type(within(dialog).getByRole('textbox', { name: 'Nota de Ana' }), '8');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar notas' }));
    await within(dialog).findByRole('alert');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    dialog = await openRound(user, 2, 'Lançar');
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('LeaguePage scores accessibility', () => {
  it('has no violations with the averages row and the rounds', async () => {
    const { container } = await renderPage();
    await screen.findByText('Lançar notas');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no violations with the sheet open and an invalid field', async () => {
    const user = userEvent.setup();
    const { baseElement } = await renderPage();
    await user.click(await screen.findByRole('button', { name: 'Lançar notas da rodada 2' }));
    await user.type(screen.getByRole('textbox', { name: 'Nota de Ana' }), '12');
    await user.click(screen.getByRole('button', { name: 'Salvar notas' }));
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});
