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
import css from './LeaguePage.module.css?raw';

vi.mock('../../api/auth');
vi.mock('../../api/flags');
vi.mock('../../api/leagues');

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

const api = vi.mocked(leaguesApi);

const details = {
  placeName: 'Arena Sul',
  mapUrl: 'https://maps.example/arena',
  playTime: '20:00',
  costPerPlayerCents: 2500,
  maxPlayers: 14,
};
const noDetails = {
  placeName: null,
  mapUrl: null,
  playTime: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};

const league = (overrides: Partial<LeagueDetail> = {}): LeagueDetail => ({
  id: 'l1',
  name: 'Pelada de quinta',
  createdAt: '2026-12-01T10:00:00Z',
  details,
  players: [
    { id: 'p1', name: 'Lucas S.', kind: 'regular', role: 'goalkeeper', position: 0 },
    { id: 'p2', name: 'Ana', kind: 'regular', role: null, position: 1 },
    { id: 'p3', name: 'Fabio', kind: 'rotating', role: 'attacker', position: 2 },
    { id: 'p4', name: 'Gui', kind: 'rotating', role: null, position: 3 },
  ],
  ...overrides,
});

const rounds = [
  { id: 'r2', number: 2, roomId: 'roomtwo', createdAt: '2026-12-08T20:00:00Z' },
  { id: 'r1', number: 1, roomId: 'roomone', createdAt: '2026-12-01T20:00:00Z' },
];

const allow = (
  flags: Record<string, boolean> = { auth: true, league: true },
  user: { id: string; name: string } | null = { id: 'u1', name: 'Ana Souza' }
) => {
  vi.mocked(flagsApi.fetchFlags).mockResolvedValue(flags);
  vi.mocked(authApi.fetchMe).mockResolvedValue(user);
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

beforeEach(() => {
  vi.clearAllMocks();
  allow();
  api.fetchLeague.mockResolvedValue(league());
  api.fetchLeagueRounds.mockResolvedValue(rounds);
});

const ready = () => screen.findByRole('heading', { level: 1, name: 'Pelada de quinta' });

// The players panel is closed on load: opens it the way the owner does.
const readyWithPlayers = async () => {
  await ready();
  await userEvent.click(screen.getByRole('button', { name: /^Jogadores/ }));
};

describe('LeaguePage gating', () => {
  it.each([
    ['the flag is off', { auth: true, league: false }, { id: 'u1', name: 'Ana' }],
    ['accounts are unavailable', { auth: false, league: true }, { id: 'u1', name: 'Ana' }],
    ['the visitor is signed out', { auth: true, league: true }, null],
  ])('shows not found and makes no league request when %s', async (_label, flags, user) => {
    allow(flags, user);
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
    expect(api.fetchLeague).not.toHaveBeenCalled();
    expect(api.fetchLeagueRounds).not.toHaveBeenCalled();
  });
});

describe('LeaguePage loading and errors', () => {
  it('keeps the page structure and shows a skeleton only where the league is needed', async () => {
    api.fetchLeague.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(await screen.findByRole('link', { name: 'Voltar para Minhas ligas' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Página inicial' })).toBeVisible();
    expect(screen.getByText(/Só quem é fixo recebe nota/)).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Carregando');
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('shows not found for an unknown league', async () => {
    api.fetchLeague.mockRejectedValue(new ApiError(404, 'LEAGUE_NOT_FOUND', 'x'));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
  });

  it('shows an error with a retry for other failures', async () => {
    const user = userEvent.setup();
    api.fetchLeague.mockRejectedValueOnce(new ApiError(500, 'X', 'down'));
    renderPage();
    expect(await screen.findByRole('alert')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await ready()).toBeVisible();
  });
});

describe('LeaguePage content', () => {
  it('shows the header, the details and the links', async () => {
    renderPage();
    await ready();
    expect(
      screen.getByText('Só quem é fixo recebe nota. Quem joga de vez em quando fica como rotativo.')
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Voltar para Minhas ligas' })).toHaveAttribute(
      'href',
      '/leagues'
    );
    const summary = screen.getByRole('region', { name: 'Resumo da liga' });
    expect(within(summary).getByText('Arena Sul')).toBeVisible();
    expect(within(summary).getByText('20:00')).toBeVisible();
    expect(within(summary).getByText('R$ 25')).toBeVisible();
    expect(within(summary).getByText('14 vagas')).toBeVisible();
    expect(within(summary).getByRole('link', { name: /mapa/ })).toHaveAttribute(
      'href',
      'https://maps.example/arena'
    );
  });

  it('shows a placeholder when there are no details', async () => {
    api.fetchLeague.mockResolvedValue(league({ details: noDetails }));
    renderPage();
    await ready();
    expect(screen.getByText('Sem detalhes ainda.')).toBeVisible();
  });

  it('goes home from the home button', async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(screen.getByRole('button', { name: 'Página inicial' }));
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('splits the players into Fixos and Rotativos', async () => {
    renderPage();
    await readyWithPlayers();
    const listAfter = (name: string) =>
      within(screen.getByRole('heading', { name }).nextElementSibling as HTMLElement);
    expect(listAfter('Fixos').getAllByRole('listitem')).toHaveLength(2);
    expect(listAfter('Fixos').getByText('Lucas S.')).toBeVisible();
    expect(listAfter('Rotativos').getByText('Fabio')).toBeVisible();
    expect(listAfter('Rotativos').getByText('Gui')).toBeVisible();
  });

  it('shows empty texts for no players and no rounds', async () => {
    api.fetchLeague.mockResolvedValue(league({ players: [] }));
    api.fetchLeagueRounds.mockResolvedValue([]);
    renderPage();
    await readyWithPlayers();
    expect(screen.getByText('Nenhum fixo ainda.')).toBeVisible();
    expect(screen.getByText('Nenhum rotativo ainda.')).toBeVisible();
    expect(screen.getByText('Nenhuma rodada ainda.')).toBeVisible();
  });

  it('lists the rounds with a link to the newest round only', async () => {
    renderPage();
    await ready();
    expect(await screen.findByText('Rodada de 08/12')).toBeVisible();
    expect(screen.getByText('Rodada de 01/12')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Abrir sala da rodada 2' })).toHaveAttribute(
      'href',
      '/waiting-room/roomtwo'
    );
    expect(screen.queryByRole('link', { name: 'Abrir sala da rodada 1' })).not.toBeInTheDocument();
  });

  it('says so when the rounds cannot load', async () => {
    api.fetchLeagueRounds.mockRejectedValue(new ApiError(500, 'X', 'down'));
    renderPage();
    await ready();
    expect(await screen.findByText('Não foi possível carregar as rodadas.')).toBeVisible();
  });
});

describe('LeaguePage details form', () => {
  it('prefills the form and saves every field, with reais as cents', async () => {
    const user = userEvent.setup();
    api.updateLeague.mockResolvedValue(league());
    renderPage();
    await ready();
    await user.click(screen.getByRole('button', { name: 'Editar detalhes' }));
    expect(screen.getByLabelText('Valor por jogador (R$)')).toHaveValue('25');
    expect(screen.getByLabelText('Local')).toHaveValue('Arena Sul');
    const cost = screen.getByLabelText('Valor por jogador (R$)');
    await user.clear(cost);
    await user.type(cost, '12,50');
    await user.click(screen.getByRole('button', { name: 'Salvar detalhes' }));
    await waitFor(() =>
      expect(api.updateLeague).toHaveBeenCalledWith('l1', {
        details: { ...details, costPerPlayerCents: 1250 },
      })
    );
    await waitFor(() => expect(screen.queryByLabelText('Local')).not.toBeInTheDocument());
  });

  it('shows a field error and sends nothing', async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(screen.getByRole('button', { name: 'Editar detalhes' }));
    const cost = screen.getByLabelText('Valor por jogador (R$)');
    await user.clear(cost);
    await user.type(cost, 'abc');
    await user.click(screen.getByRole('button', { name: 'Salvar detalhes' }));
    expect(await screen.findByText(/Valor inválido/)).toBeVisible();
    expect(api.updateLeague).not.toHaveBeenCalled();
  });

  it('clears every detail with null', async () => {
    const user = userEvent.setup();
    api.updateLeague.mockResolvedValue(league({ details: noDetails }));
    renderPage();
    await ready();
    await user.click(screen.getByRole('button', { name: 'Editar detalhes' }));
    await user.click(screen.getByRole('button', { name: 'Limpar detalhes' }));
    await waitFor(() =>
      expect(api.updateLeague).toHaveBeenCalledWith('l1', { details: noDetails })
    );
  });

  it('edits the details with an icon-only button and shows them side by side', async () => {
    renderPage();
    await ready();
    const toggle = screen.getByRole('button', { name: 'Editar detalhes' });
    expect(toggle).toHaveTextContent('');
    expect(toggle.querySelector('svg')).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Detalhes da partida' }).querySelector('ul')
    ).toHaveAttribute('data-inline', 'true');
  });

  it('fills the edit button while the form is open and draws the form as a card', async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    const toggle = screen.getByRole('button', { name: 'Editar detalhes' });
    const closedClass = toggle.className;
    await user.click(toggle);
    expect(toggle.className).not.toBe(closedClass);
    expect(screen.getByRole('form', { name: 'Detalhes da liga' })).toHaveClass(/editor/);
    expect(css).toMatch(/\.editor \{[^}]*border: 1px solid[^}]*border-radius/);
    await user.click(toggle);
    expect(toggle.className).toBe(closedClass);
  });

  it('shows a save error and toggles the form closed', async () => {
    const user = userEvent.setup();
    api.updateLeague.mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE', 'x'));
    renderPage();
    await ready();
    const toggle = screen.getByRole('button', { name: 'Editar detalhes' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('button', { name: 'Salvar detalhes' }));
    expect(await screen.findByRole('alert')).toBeVisible();
    await user.click(toggle);
    expect(screen.queryByLabelText('Local')).not.toBeInTheDocument();
  });
});

describe('LeaguePage players accordion', () => {
  const toggle = () => screen.getByRole('button', { name: /^Jogadores/ });

  it('starts closed, with the counts in the header', async () => {
    renderPage();
    await ready();
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(toggle()).toHaveTextContent('2 fixos · 2 rotativos');
    expect(screen.queryByRole('textbox', { name: 'Nome do jogador' })).not.toBeInTheDocument();
    expect(screen.getByText('Lucas S.')).not.toBeVisible();
  });

  it('opens and closes with the keyboard, and the button controls the panel', async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    toggle().focus();
    await user.keyboard('{Enter}');
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    const panel = document.getElementById(toggle().getAttribute('aria-controls') as string)!;
    expect(panel).toBeVisible();
    expect(within(panel).getByText('Lucas S.')).toBeVisible();
    await user.keyboard(' ');
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(panel).not.toBeVisible();
  });

  it.each([
    [[{ kind: 'regular' }], '1 fixo'],
    [[{ kind: 'rotating' }], '1 rotativo'],
    [[{ kind: 'regular' }, { kind: 'regular' }, { kind: 'rotating' }], '2 fixos · 1 rotativo'],
    [[], 'Nenhum jogador ainda'],
  ])('handles singular, plural and zero in the counts', async (kinds, text) => {
    api.fetchLeague.mockResolvedValue(
      league({
        players: kinds.map((item, index) => ({
          id: `x${index}`,
          name: `J${index}`,
          kind: item.kind as 'regular' | 'rotating',
          role: null,
          position: index,
        })),
      })
    );
    renderPage();
    await ready();
    expect(toggle()).toHaveTextContent(text);
  });
});

describe('LeaguePage players', () => {
  it('adds a fixo with Enter and clears the input', async () => {
    const user = userEvent.setup();
    api.addLeaguePlayer.mockResolvedValue(league());
    renderPage();
    await readyWithPlayers();
    const input = screen.getByRole('textbox', { name: 'Nome do jogador' });
    await user.type(input, '  Bia {Enter}');
    await waitFor(() =>
      expect(api.addLeaguePlayer).toHaveBeenCalledWith('l1', { name: 'Bia', kind: 'regular' })
    );
    await waitFor(() => expect(input).toHaveValue(''));
  });

  it('adds a rotativo with its button', async () => {
    const user = userEvent.setup();
    api.addLeaguePlayer.mockResolvedValue(league());
    renderPage();
    await readyWithPlayers();
    await user.type(screen.getByRole('textbox', { name: 'Nome do jogador' }), 'Caio');
    await user.click(screen.getByRole('button', { name: 'Adicionar como rotativo' }));
    await waitFor(() =>
      expect(api.addLeaguePlayer).toHaveBeenCalledWith('l1', { name: 'Caio', kind: 'rotating' })
    );
  });

  it('adds a fixo with its button', async () => {
    const user = userEvent.setup();
    api.addLeaguePlayer.mockResolvedValue(league());
    renderPage();
    await readyWithPlayers();
    await user.type(screen.getByRole('textbox', { name: 'Nome do jogador' }), 'Caio');
    await user.click(screen.getByRole('button', { name: 'Adicionar como fixo' }));
    await waitFor(() =>
      expect(api.addLeaguePlayer).toHaveBeenCalledWith('l1', { name: 'Caio', kind: 'regular' })
    );
  });

  it('asks for a name when the input is empty', async () => {
    const user = userEvent.setup();
    renderPage();
    await readyWithPlayers();
    await user.click(screen.getByRole('button', { name: 'Adicionar como rotativo' }));
    expect(await screen.findByText('Digite o nome do jogador.')).toBeVisible();
    expect(api.addLeaguePlayer).not.toHaveBeenCalled();
  });

  it.each([
    [
      new ApiError(409, 'LEAGUE_PLAYER_NAME_TAKEN', 'x'),
      'Já existe um jogador com esse nome. Use "Lucas S." para diferenciar.',
    ],
    [new ApiError(409, 'LEAGUE_FULL', 'x'), 'A liga já tem o máximo de jogadores.'],
    [new ApiError(400, 'LEAGUE_FULL', 'x'), 'A liga já tem o máximo de jogadores.'],
  ])('maps %o to its message and keeps the name', async (error, message) => {
    const user = userEvent.setup();
    api.addLeaguePlayer.mockRejectedValue(error);
    renderPage();
    await readyWithPlayers();
    const input = screen.getByRole('textbox', { name: 'Nome do jogador' });
    await user.type(input, 'ana{Enter}');
    expect(await screen.findByText(message)).toHaveAttribute('role', 'alert');
    expect(input).toHaveValue('ana');
  });

  it('changes the position through the picker', async () => {
    const user = userEvent.setup();
    api.updateLeaguePlayer.mockResolvedValue(league());
    renderPage();
    await readyWithPlayers();
    await user.click(screen.getByRole('button', { name: 'Definir posição de Ana' }));
    await user.click(screen.getByRole('radio', { name: 'Meio' }));
    await waitFor(() =>
      expect(api.updateLeaguePlayer).toHaveBeenCalledWith('l1', 'p2', { role: 'midfielder' })
    );
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });

  it('sends null when the position is cleared', async () => {
    const user = userEvent.setup();
    api.updateLeaguePlayer.mockResolvedValue(league());
    renderPage();
    await readyWithPlayers();
    await user.click(screen.getByRole('button', { name: 'Posição de Lucas S.: Goleiro. Alterar' }));
    await user.click(screen.getByRole('radio', { name: 'Nenhuma' }));
    await waitFor(() =>
      expect(api.updateLeaguePlayer).toHaveBeenCalledWith('l1', 'p1', { role: null })
    );
  });

  it('keeps one picker open at a time', async () => {
    const user = userEvent.setup();
    renderPage();
    await readyWithPlayers();
    await user.click(screen.getByRole('button', { name: 'Definir posição de Ana' }));
    await user.click(screen.getByRole('button', { name: 'Definir posição de Gui' }));
    expect(screen.getAllByRole('radiogroup')).toHaveLength(1);
  });

  it('swaps the kind both ways', async () => {
    const user = userEvent.setup();
    api.updateLeaguePlayer.mockResolvedValue(league());
    renderPage();
    await readyWithPlayers();
    await user.click(screen.getByRole('button', { name: 'Tornar Ana rotativo' }));
    await waitFor(() =>
      expect(api.updateLeaguePlayer).toHaveBeenCalledWith('l1', 'p2', { kind: 'rotating' })
    );
    await user.click(screen.getByRole('button', { name: 'Tornar Fabio fixo' }));
    await waitFor(() =>
      expect(api.updateLeaguePlayer).toHaveBeenCalledWith('l1', 'p3', { kind: 'regular' })
    );
  });

  it('removes a player and refreshes the league', async () => {
    const user = userEvent.setup();
    api.removeLeaguePlayer.mockResolvedValue(undefined);
    api.fetchLeague
      .mockResolvedValueOnce(league())
      .mockResolvedValueOnce(league({ players: league().players.slice(1) }));
    renderPage();
    await readyWithPlayers();
    await user.click(screen.getByRole('button', { name: 'Remover Lucas S.' }));
    await waitFor(() => expect(api.removeLeaguePlayer).toHaveBeenCalledWith('l1', 'p1'));
    await waitFor(() => expect(screen.queryByText('Lucas S.')).not.toBeInTheDocument());
  });

  it('shows an error when a player write fails', async () => {
    const user = userEvent.setup();
    api.removeLeaguePlayer.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'x'));
    renderPage();
    await readyWithPlayers();
    await user.click(screen.getByRole('button', { name: 'Remover Ana' }));
    expect(await screen.findByRole('alert')).toBeVisible();
  });
});

describe('LeaguePage new round', () => {
  it('opens the sheet with the rotating players only', async () => {
    const user = userEvent.setup();
    renderPage();
    await readyWithPlayers();
    await user.click(screen.getByRole('button', { name: 'Nova rodada' }));
    const dialog = screen.getByRole('dialog', { name: 'Nova rodada' });
    expect(
      within(dialog)
        .getAllByRole('checkbox')
        .map((box) => box.parentElement?.textContent)
    ).toEqual(['Fabio', 'Gui']);
  });

  it('sends the chosen ids and opens the room', async () => {
    const user = userEvent.setup();
    api.createRound.mockResolvedValue(rounds[0]!);
    renderPage();
    await readyWithPlayers();
    await user.click(screen.getByRole('button', { name: 'Nova rodada' }));
    await user.click(screen.getByRole('checkbox', { name: 'Gui' }));
    await user.click(screen.getByRole('button', { name: 'Abrir sala da rodada' }));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/waiting-room/roomtwo'));
    expect(api.createRound).toHaveBeenCalledWith('l1', { rotatingPlayerIds: ['p4'] });
  });

  it('shows the pending state', async () => {
    const user = userEvent.setup();
    api.createRound.mockReturnValue(new Promise(() => {}));
    renderPage();
    await readyWithPlayers();
    await user.click(screen.getByRole('button', { name: 'Nova rodada' }));
    await user.click(screen.getByRole('button', { name: 'Abrir sala da rodada' }));
    expect(await screen.findByRole('button', { name: 'Abrir sala da rodada' })).toBeDisabled();
    expect(screen.getByText('Abrindo...')).toBeVisible();
  });

  it('shows LEAGUE_EMPTY_ROUND inside the sheet', async () => {
    const user = userEvent.setup();
    api.createRound.mockRejectedValue(new ApiError(400, 'LEAGUE_EMPTY_ROUND', 'x'));
    renderPage();
    await readyWithPlayers();
    await user.click(screen.getByRole('button', { name: 'Nova rodada' }));
    await user.click(screen.getByRole('button', { name: 'Abrir sala da rodada' }));
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Ninguém entraria na sala. Marque um rotativo ou adicione fixos.'
    );
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('shows a generic error inside the sheet', async () => {
    const user = userEvent.setup();
    api.createRound.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'x'));
    renderPage();
    await readyWithPlayers();
    await user.click(screen.getByRole('button', { name: 'Nova rodada' }));
    await user.click(screen.getByRole('button', { name: 'Abrir sala da rodada' }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toBeVisible();
  });

  it('closes with Cancelar and with Escape, and forgets the last error', async () => {
    const user = userEvent.setup();
    api.createRound.mockRejectedValue(new ApiError(400, 'LEAGUE_EMPTY_ROUND', 'x'));
    renderPage();
    await readyWithPlayers();
    await user.click(screen.getByRole('button', { name: 'Nova rodada' }));
    await user.click(screen.getByRole('button', { name: 'Abrir sala da rodada' }));
    await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Nova rodada' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('LeaguePage styles', () => {
  it('uses tokens only: no raw colors or pixel font sizes', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/font-size:\s*\d/);
  });

  it('does not compose from another module, which would drop its media @import', () => {
    expect(css).not.toContain('composes:');
  });
});
