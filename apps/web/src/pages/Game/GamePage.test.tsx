import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '../../components/Toast';
import { QueryClient } from '@tanstack/react-query';
import { shouldRetry } from '../../lib/queryClient';
import { createQueryWrapper } from '../../test/queryWrapper';
import { ApiError } from '../../api/client';
import * as gamesApi from '../../api/games';
import GamePage from './GamePage';
import css from './GamePage.module.css?raw';
import type { Game, Player, PlayerRole } from '../../types';

vi.mock('../../api/games');

const rule = (sheet: string, name: string) =>
  sheet.slice(sheet.indexOf(`.${name} {`)).split(/\r?\n\}/)[0];

const VALID_GAME_ID = 'V1StGXR8_Z5jdHi6B-myT';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const makePlayer = (name: string, priority = false, role?: PlayerRole): Player => ({
  id: name,
  name,
  timestamp: new Date(0),
  priority,
  role,
});

const Maybe = ({ on, children }: { on: boolean; children: ReactNode }) =>
  on ? <ToastProvider>{children}</ToastProvider> : <>{children}</>;

let game: Game;

const renderGamePage = (gameId = VALID_GAME_ID, withToasts = false) => {
  const Wrapper = createQueryWrapper();
  return render(
    <Wrapper>
      <Maybe on={withToasts}>
        <MemoryRouter initialEntries={[`/game/${gameId}`]}>
          <Routes>
            <Route path="/game/:gameId" element={<GamePage />} />
            <Route path="/" element={<div>Home</div>} />
          </Routes>
        </MemoryRouter>
      </Maybe>
    </Wrapper>
  );
};

const NO_DETAILS = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};

describe('GamePage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.localStorage.clear();
    game = {
      id: VALID_GAME_ID,
      roomId: null,
      players: [],
      teamCount: 2,
      gameStatus: 'setup',
      teams: [],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      details: NO_DETAILS,
    };
    vi.mocked(gamesApi.getGame).mockImplementation(async () => ({
      ...game,
      players: [...game.players],
    }));
    vi.mocked(gamesApi.addGamePlayer).mockImplementation(async (_id, name, role) => {
      const player = makePlayer(name, false, role);
      game.players = [...game.players, player];
      return player;
    });
    vi.mocked(gamesApi.setGamePlayerRole).mockImplementation(async (_id, playerId, role) => {
      game.players = game.players.map((p) =>
        p.id === playerId ? { ...p, role: role ?? undefined } : p
      );
      return game.players.find((p) => p.id === playerId) as Player;
    });
  });

  it('should show a loading state first', () => {
    vi.mocked(gamesApi.getGame).mockReturnValue(new Promise(() => undefined));
    renderGamePage();

    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('should render page title, sections and a disabled sort button', async () => {
    renderGamePage();

    expect(await screen.findByRole('heading', { name: 'Jogadores' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Adicionar jogadores e definir times' })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lista de Jogadores' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sortear Times' })).toBeDisabled();
  });

  it('should render inside the pitch theme with a visible subtitle', async () => {
    const { container } = renderGamePage();

    const subtitle = await screen.findByRole('heading', {
      name: 'Adicionar jogadores e definir times',
    });
    expect(container.querySelector('[data-surface="pitch"]')).toContainElement(subtitle);
    expect(subtitle.className).toMatch(/subtitle/);
    expect(rule(css, 'subtitle')).not.toMatch(/clip/);
    expect(rule(css, 'subtitle')).toContain('font-weight: var(--font-weight-regular)');
  });

  it('should say under the sort button that the list order decides who plays first', async () => {
    renderGamePage();

    const button = await screen.findByRole('button', { name: 'Sortear Times' });
    const hint = screen.getByText('A ordem da lista define quem joga primeiro.');
    expect(button.parentElement).toContainElement(hint);
    expect(hint.className).toMatch(/sortHint/);
    expect(rule(css, 'sortHint')).toContain('var(--color-text-muted)');
  });

  it('should pin the sort button to the bottom on phones with a fade behind it', async () => {
    renderGamePage();

    await screen.findByRole('button', { name: 'Sortear Times' });
    const bar = rule(css, 'actionBar');
    expect(bar).toMatch(/position: sticky/);
    expect(bar).toMatch(/bottom: 0/);
    expect(bar).toContain('var(--pitch-fade)');
  });

  it('should show an error state when the request fails', async () => {
    vi.mocked(gamesApi.getGame).mockRejectedValue(new ApiError(500, 'INTERNAL', 'boom'));
    renderGamePage();

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('should show a not found state when the game does not exist', async () => {
    vi.mocked(gamesApi.getGame).mockRejectedValue(new ApiError(404, 'GAME_NOT_FOUND', 'nope'));
    renderGamePage();

    expect(await screen.findByRole('heading', { name: 'Jogo não encontrado' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Voltar ao início/ })).toBeInTheDocument();
    expect(screen.getByTestId('game-not-found-art')).toBeInTheDocument();
  });

  it('should show the not found state after a single request, without retrying', async () => {
    vi.mocked(gamesApi.getGame).mockRejectedValue(new ApiError(404, 'GAME_NOT_FOUND', 'nope'));
    const client = new QueryClient({
      defaultOptions: { queries: { retry: shouldRetry, retryDelay: 1000 } },
    });
    const Wrapper = createQueryWrapper(client);
    render(
      <Wrapper>
        <MemoryRouter initialEntries={[`/game/${VALID_GAME_ID}`]}>
          <Routes>
            <Route path="/game/:gameId" element={<GamePage />} />
          </Routes>
        </MemoryRouter>
      </Wrapper>
    );

    expect(
      await screen.findByRole('heading', { name: 'Jogo não encontrado' }, { timeout: 500 })
    ).toBeInTheDocument();
    expect(gamesApi.getGame).toHaveBeenCalledTimes(1);
  });

  it('should end on the dark not found screen, with no skeleton left, for a valid id the API 404s', async () => {
    vi.mocked(gamesApi.getGame).mockRejectedValue(new ApiError(404, 'GAME_NOT_FOUND', 'nope'));
    renderGamePage();

    expect(await screen.findByTestId('game-not-found-art')).toBeInTheDocument();
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
    expect(gamesApi.getGame).toHaveBeenCalledWith(VALID_GAME_ID);
  });

  it('should show a not found state when gameId is invalid without calling the API', () => {
    renderGamePage('invalid-id');

    expect(screen.getByRole('heading', { name: 'Jogo não encontrado' })).toBeInTheDocument();
    expect(screen.getByTestId('game-not-found-art')).toBeInTheDocument();
    expect(gamesApi.getGame).not.toHaveBeenCalled();
  });

  it('should add a player through the API and show it', async () => {
    const user = userEvent.setup();
    renderGamePage();

    await user.type(await screen.findByPlaceholderText('Digite o nome do jogador...'), 'Alice');
    await user.keyboard('{Enter}');

    expect(await screen.findByText('Alice')).toBeInTheDocument();
    expect(gamesApi.addGamePlayer).toHaveBeenCalledWith(VALID_GAME_ID, 'Alice', undefined);
  });

  it('should reject a name over 50 characters before calling the API', async () => {
    const user = userEvent.setup();
    renderGamePage();

    await user.type(
      await screen.findByPlaceholderText('Digite o nome do jogador...'),
      'a'.repeat(51)
    );
    await user.keyboard('{Enter}');

    expect(await screen.findByText(/50/)).toBeInTheDocument();
    expect(gamesApi.addGamePlayer).not.toHaveBeenCalled();
  });

  it('should keep the order the server returns', async () => {
    game.players = [makePlayer('Zed'), makePlayer('Amy'), makePlayer('Mia')];
    renderGamePage();

    await screen.findByText('Zed');
    const text = document.body.textContent ?? '';
    expect(text.indexOf('Zed')).toBeLessThan(text.indexOf('Amy'));
    expect(text.indexOf('Amy')).toBeLessThan(text.indexOf('Mia'));
  });

  it('should show the move hint above the list', async () => {
    game.players = [makePlayer('Zed'), makePlayer('Amy')];
    renderGamePage();

    expect(
      await screen.findByText('Toque no cartão para mover. Segure e arraste para reordenar.')
    ).toBeInTheDocument();
  });

  it('should move a player through the sheet with the game order legend and undo it', async () => {
    game.players = [makePlayer('Zed'), makePlayer('Amy'), makePlayer('Mia')];
    vi.mocked(gamesApi.reorderGamePlayers).mockImplementation(async (_id, from, to) => {
      const players = [...game.players];
      const [moved] = players.splice(from, 1);
      players.splice(to, 0, moved);
      game.players = players;
      return { ...game, players };
    });
    const user = userEvent.setup();
    renderGamePage(VALID_GAME_ID, true);

    await user.click(await screen.findByRole('button', { name: 'Mover Mia, posição 3 de 3' }));
    expect(
      screen.getByText('A posição define a ordem da lista antes do sorteio.')
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Primeiro' }));

    await waitFor(() =>
      expect(gamesApi.reorderGamePlayers).toHaveBeenCalledWith(VALID_GAME_ID, 2, 0)
    );
    expect(await screen.findByText('Mia agora é a 1ª')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() =>
      expect(gamesApi.reorderGamePlayers).toHaveBeenLastCalledWith(VALID_GAME_ID, 0, 2)
    );
  });

  it('should sort through the API and navigate to results', async () => {
    game.players = [makePlayer('Alice'), makePlayer('Bob')];
    vi.mocked(gamesApi.sortTeams).mockResolvedValue({ ...game, gameStatus: 'complete' });
    const user = userEvent.setup();
    renderGamePage();

    await user.click(await screen.findByRole('button', { name: 'Sortear Times' }));

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith(`/results/${VALID_GAME_ID}`));
    expect(gamesApi.sortTeams).toHaveBeenCalledWith(VALID_GAME_ID, 6);
  });

  it('should sort with the players per team chosen in the stepper', async () => {
    game.players = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => makePlayer(n));
    game.teamCount = 3;
    window.localStorage.setItem(`futmeet:players-per-team:${VALID_GAME_ID}`, '3');
    vi.mocked(gamesApi.sortTeams).mockResolvedValue({ ...game, gameStatus: 'complete' });
    const user = userEvent.setup();
    renderGamePage();

    await user.click(await screen.findByRole('button', { name: 'Sortear Times' }));

    await waitFor(() => expect(gamesApi.sortTeams).toHaveBeenCalledWith(VALID_GAME_ID, 3));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith(`/results/${VALID_GAME_ID}`));
  });

  it('should disable sort when there are fewer players than teams', async () => {
    game.players = [makePlayer('Alice')];
    renderGamePage();

    expect(await screen.findByRole('button', { name: 'Sortear Times' })).toBeDisabled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('should disable sort while the team count update is still pending', async () => {
    game.players = Array.from({ length: 13 }, (_, i) => makePlayer(`P${i}`));
    vi.mocked(gamesApi.setTeamCount).mockReturnValue(new Promise(() => undefined));
    renderGamePage();

    await waitFor(() => expect(gamesApi.setTeamCount).toHaveBeenCalledWith(VALID_GAME_ID, 3));
    expect(screen.getByRole('button', { name: 'Sortear Times' })).toBeDisabled();
  });

  it('should disable inputs and the sort button while sorting', async () => {
    game.players = [makePlayer('Alice'), makePlayer('Bob')];
    vi.mocked(gamesApi.sortTeams).mockReturnValue(new Promise(() => undefined));
    const user = userEvent.setup();
    renderGamePage();

    await user.click(await screen.findByRole('button', { name: 'Sortear Times' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Sortear Times' })).toBeDisabled()
    );
    expect(screen.getByPlaceholderText('Digite o nome do jogador...')).toBeDisabled();
  });

  it('should show an alert and not navigate when sorting fails', async () => {
    game.players = [makePlayer('Alice'), makePlayer('Bob')];
    vi.mocked(gamesApi.sortTeams).mockRejectedValue(new ApiError(500, 'INTERNAL', 'boom'));
    const user = userEvent.setup();
    renderGamePage();

    await user.click(await screen.findByRole('button', { name: 'Sortear Times' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('should create a game and navigate to it when New Game is clicked', async () => {
    vi.mocked(gamesApi.createGame).mockResolvedValue('freshGameId');
    const user = userEvent.setup();
    renderGamePage();

    await user.click(await screen.findByRole('button', { name: 'Mais opções' }));
    await user.click(screen.getByRole('menuitem', { name: 'Nova Partida' }));

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/game/freshGameId'));
  });

  it('should navigate home when Voltar ao início is clicked', async () => {
    const user = userEvent.setup();
    renderGamePage();

    await user.click(await screen.findByRole('button', { name: 'Mais opções' }));
    await user.click(screen.getByRole('menuitem', { name: 'Voltar ao início' }));

    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('should show an alert when creating a new game fails', async () => {
    vi.mocked(gamesApi.createGame).mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'down'));
    const user = userEvent.setup();
    renderGamePage();

    await user.click(await screen.findByRole('button', { name: 'Mais opções' }));
    await user.click(screen.getByRole('menuitem', { name: 'Nova Partida' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('should keep Nova Partida out of the main controls until the menu opens', async () => {
    renderGamePage();

    await screen.findByRole('heading', { name: 'Jogadores' });
    expect(screen.queryByRole('menuitem', { name: 'Nova Partida' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nova Partida' })).not.toBeInTheDocument();
  });

  it('should show how many players each team gets and announce it', async () => {
    game.players = ['A', 'B', 'C', 'D', 'E', 'F'].map((n) => makePlayer(n));
    game.teamCount = 3;
    window.localStorage.setItem(`futmeet:players-per-team:${VALID_GAME_ID}`, '2');
    renderGamePage();

    const status = (await screen.findByText('Total: 6 jogadores · 3 times')).closest(
      '[role="status"]'
    );
    expect(status).toHaveAttribute('role', 'status');
    expect(status).toHaveTextContent('3 times de 2');
    expect(screen.getByRole('spinbutton', { name: 'Jogadores por time' })).toHaveAttribute(
      'aria-valuenow',
      '2'
    );
  });

  it('should hint when the teams do not divide evenly', async () => {
    game.players = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => makePlayer(n));
    game.teamCount = 3;
    window.localStorage.setItem(`futmeet:players-per-team:${VALID_GAME_ID}`, '3');
    renderGamePage();

    expect(await screen.findByText('Total: 7 jogadores · 3 times')).toBeInTheDocument();
    expect(screen.getByText('2 times de 3 e 1 de 1')).toBeInTheDocument();
  });

  it('should default to half of the vagas per team and send the derived team count once', async () => {
    game.players = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => makePlayer(n));
    game.teamCount = 2;
    game.details = { ...NO_DETAILS, maxPlayers: 7 };
    vi.mocked(gamesApi.setTeamCount).mockImplementation(async (_id, count) => {
      game.teamCount = count;
      return { ...game };
    });
    renderGamePage();

    expect(await screen.findByText('Total: 7 jogadores · 3 times')).toBeInTheDocument();
    expect(screen.getByText(/2 times de 3 e 1 de 1/)).toBeInTheDocument();
    expect(screen.queryByText(/Times desiguais/)).not.toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Jogadores por time' })).toHaveAttribute(
      'aria-valuenow',
      '3'
    );
    await waitFor(() => expect(gamesApi.setTeamCount).toHaveBeenCalledTimes(1));
    expect(gamesApi.setTeamCount).toHaveBeenCalledWith(VALID_GAME_ID, 3);
  });

  it('should keep 6 per team when the game has no vagas', async () => {
    game.players = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => makePlayer(n));
    game.teamCount = 2;
    renderGamePage();

    expect(await screen.findByText('Total: 7 jogadores · 2 times')).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Jogadores por time' })).toHaveAttribute(
      'aria-valuenow',
      '6'
    );
  });

  it('should let a stored choice win over the vagas default', async () => {
    game.players = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => makePlayer(n));
    game.teamCount = 2;
    game.details = { ...NO_DETAILS, maxPlayers: 9 };
    window.localStorage.setItem(`futmeet:players-per-team:${VALID_GAME_ID}`, '4');
    renderGamePage();

    await screen.findByText('Total: 7 jogadores · 2 times');
    expect(screen.getByRole('spinbutton', { name: 'Jogadores por time' })).toHaveAttribute(
      'aria-valuenow',
      '4'
    );
  });
  it('should cap a stored choice at half the vagas and disable the plus button', async () => {
    game.players = Array.from({ length: 15 }, (_, i) => makePlayer(`P${i}`));
    game.teamCount = 2;
    game.details = { ...NO_DETAILS, maxPlayers: 15 };
    window.localStorage.setItem(`futmeet:players-per-team:${VALID_GAME_ID}`, '15');
    vi.mocked(gamesApi.setTeamCount).mockImplementation(async (_id, count) => {
      game.teamCount = count;
      return { ...game };
    });
    renderGamePage();

    const stepper = await screen.findByRole('spinbutton', { name: 'Jogadores por time' });
    expect(stepper).toHaveAttribute('aria-valuenow', '7');
    expect(stepper).toHaveAttribute('aria-valuemax', '7');
    expect(screen.getByRole('button', { name: 'Aumentar jogadores por time' })).toBeDisabled();
    expect(await screen.findByText('Total: 15 jogadores · 3 times')).toBeInTheDocument();
    expect(screen.getByText('2 times de 7 e 1 de 1')).toBeInTheDocument();
    expect(screen.queryByText(/Times desiguais/)).not.toBeInTheDocument();
    await waitFor(() => expect(gamesApi.setTeamCount).toHaveBeenCalledTimes(1));
    expect(gamesApi.setTeamCount).toHaveBeenCalledWith(VALID_GAME_ID, 3);
    expect(window.localStorage.getItem(`futmeet:players-per-team:${VALID_GAME_ID}`)).toBe('15');
  });

  it('should show the vagas chip and free spots when the game has vagas', async () => {
    game.players = ['A', 'B', 'C'].map((n) => makePlayer(n));
    game.details = { ...NO_DETAILS, maxPlayers: 5 };
    renderGamePage();

    const chip = await screen.findByLabelText('Vagas: 3 de 5');
    expect(chip).toHaveTextContent('3 / 5');
    expect(chip).toHaveTextContent('2 livres');
  });

  it('should use the singular for one free spot', async () => {
    game.players = ['A', 'B'].map((n) => makePlayer(n));
    game.details = { ...NO_DETAILS, maxPlayers: 3 };
    renderGamePage();

    expect(await screen.findByLabelText('Vagas: 2 de 3')).toHaveTextContent('1 livre');
  });

  it('should show no free label when the game is over the limit', async () => {
    game.players = ['A', 'B', 'C'].map((n) => makePlayer(n));
    game.details = { ...NO_DETAILS, maxPlayers: 2 };
    renderGamePage();

    const chip = await screen.findByLabelText('Vagas: 3 de 2');
    expect(chip).toHaveTextContent('3 / 2');
    expect(chip).not.toHaveTextContent('Completo');
    expect(chip).not.toHaveTextContent('livre');
  });

  it('should not say Completo below the limit', async () => {
    game.players = ['A', 'B'].map((n) => makePlayer(n));
    game.details = { ...NO_DETAILS, maxPlayers: 3 };
    renderGamePage();

    expect(await screen.findByLabelText('Vagas: 2 de 3')).not.toHaveTextContent('Completo');
  });

  it('should show no chip when the game has no vagas', async () => {
    game.players = ['A', 'B'].map((n) => makePlayer(n));
    renderGamePage();

    await screen.findByText('Total: 2 jogadores · 2 times');
    expect(screen.queryByLabelText(/^Vagas:/)).not.toBeInTheDocument();
  });

  it('should block adding a player at the limit and say why', async () => {
    const user = userEvent.setup();
    game.players = ['A', 'B'].map((n) => makePlayer(n));
    game.details = { ...NO_DETAILS, maxPlayers: 2 };
    renderGamePage();

    const chip = await screen.findByLabelText('Vagas: 2 de 2');
    expect(chip).not.toHaveTextContent('livre');
    expect(chip).toHaveTextContent('Completo');
    expect(chip).toHaveAttribute('data-full', 'true');
    await user.type(screen.getByPlaceholderText('Digite o nome do jogador...'), 'Marcos');
    await user.keyboard('{Enter}');

    expect(
      await screen.findByText('Vagas completas (2 / 2). Marcos não foi adicionado.')
    ).toBeInTheDocument();
    expect(gamesApi.addGamePlayer).not.toHaveBeenCalled();
    expect(screen.queryByText('Marcos')).not.toBeInTheDocument();
  });

  it('should free a spot when a player is removed and clear the limit message', async () => {
    const user = userEvent.setup();
    game.players = ['A', 'B'].map((n) => makePlayer(n));
    game.details = { ...NO_DETAILS, maxPlayers: 2 };
    vi.mocked(gamesApi.removeGamePlayer).mockImplementation(async (_id, playerId) => {
      game.players = game.players.filter((p) => p.id !== playerId);
    });
    renderGamePage(VALID_GAME_ID, true);

    await user.type(await screen.findByPlaceholderText('Digite o nome do jogador...'), 'Marcos');
    await user.keyboard('{Enter}');
    await screen.findByText('Vagas completas (2 / 2). Marcos não foi adicionado.');

    await user.click(screen.getAllByRole('button', { name: /remover/i })[0]);

    expect(await screen.findByLabelText('Vagas: 1 de 2')).toHaveTextContent('1 livre');
    expect(screen.queryByText(/Vagas completas/)).not.toBeInTheDocument();
  });

  it('should not warn when 12 players are split 7 and 5', async () => {
    game.players = Array.from({ length: 12 }, (_, i) => makePlayer(`P${i}`));
    window.localStorage.setItem(`futmeet:players-per-team:${VALID_GAME_ID}`, '7');
    renderGamePage();

    await screen.findByText('Total: 12 jogadores · 2 times');
    expect(screen.queryByText(/Times desiguais/)).not.toBeInTheDocument();
  });

  it('should show an even split for 12 players at 6 per team', async () => {
    game.players = Array.from({ length: 12 }, (_, i) => makePlayer(`P${i}`));
    window.localStorage.setItem(`futmeet:players-per-team:${VALID_GAME_ID}`, '6');
    renderGamePage();

    await screen.findByText('Total: 12 jogadores · 2 times');
    expect(screen.queryByText(/Times desiguais/)).not.toBeInTheDocument();
  });

  it('should say how many players are missing and keep sort disabled', async () => {
    game.players = [makePlayer('Alice')];
    renderGamePage();

    expect(await screen.findByText('Total: 1 jogador · 2 times')).toBeInTheDocument();
    expect(screen.getByText('Faltam 1 jogador para sortear')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sortear Times' })).toBeDisabled();
  });

  it('should default to 6 players per team and keep the stored team count when it matches', async () => {
    game.players = Array.from({ length: 12 }, (_, i) => makePlayer(`P${i}`));
    renderGamePage();

    expect(await screen.findByText('Total: 12 jogadores · 2 times')).toBeInTheDocument();
    expect(screen.getByText('2 times de 6')).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Jogadores por time' })).toHaveAttribute(
      'aria-valuenow',
      '6'
    );
    expect(gamesApi.setTeamCount).not.toHaveBeenCalled();
  });

  it('should apply the derived team count once when the loaded game differs', async () => {
    game.players = Array.from({ length: 13 }, (_, i) => makePlayer(`P${i}`));
    vi.mocked(gamesApi.setTeamCount).mockImplementation(async (_id, count) => {
      game.teamCount = count;
      return { ...game };
    });
    renderGamePage();

    await waitFor(() => expect(gamesApi.setTeamCount).toHaveBeenCalledWith(VALID_GAME_ID, 3));
    expect(await screen.findByText('Total: 13 jogadores · 3 times')).toBeInTheDocument();
    expect(screen.getByText('2 times de 6 e 1 de 1')).toBeInTheDocument();
    expect(gamesApi.setTeamCount).toHaveBeenCalledTimes(1);
  });

  it('should send the derived team count when players per team changes and remember it', async () => {
    game.players = Array.from({ length: 12 }, (_, i) => makePlayer(`P${i}`));
    vi.mocked(gamesApi.setTeamCount).mockImplementation(async (_id, count) => {
      game.teamCount = count;
      return { ...game };
    });
    const user = userEvent.setup();
    renderGamePage();

    await user.click(await screen.findByRole('button', { name: 'Diminuir jogadores por time' }));

    await waitFor(() => expect(gamesApi.setTeamCount).toHaveBeenCalledWith(VALID_GAME_ID, 3));
    expect(await screen.findByText('Total: 12 jogadores · 3 times')).toBeInTheDocument();
    expect(screen.getByText('2 times de 5 e 1 de 2')).toBeInTheDocument();
    expect(window.localStorage.getItem(`futmeet:players-per-team:${VALID_GAME_ID}`)).toBe('5');
  });

  it('should show only the player count in the list header, with no priority chip', async () => {
    game.players = [makePlayer('Alice', true), makePlayer('Bob')];
    renderGamePage();

    expect(await screen.findByText('2 jogadores')).toBeInTheDocument();
    expect(screen.queryByLabelText(/com prioridade/)).not.toBeInTheDocument();
  });

  it('should leave goalkeepers out of the total and show their own chip', async () => {
    game.players = [
      makePlayer('Alice'),
      makePlayer('Bob'),
      makePlayer('Gil', false, 'goalkeeper'),
      makePlayer('Gui', false, 'goalkeeper'),
    ];
    renderGamePage();

    expect(await screen.findByText('2 jogadores')).toBeInTheDocument();
    expect(screen.getByText('2 goleiros')).toBeInTheDocument();
    expect(screen.getByText('Total: 2 jogadores · 2 times')).toBeInTheDocument();
  });

  it('should use the singular for one goalkeeper and hide the chip at zero', async () => {
    game.players = [makePlayer('Alice'), makePlayer('Gil', false, 'goalkeeper')];
    renderGamePage();

    expect(await screen.findByText('1 goleiro')).toBeInTheDocument();
    expect(screen.queryByText(/goleiros/)).not.toBeInTheDocument();
  });

  it('should not show a goalkeeper chip when there are none', async () => {
    game.players = [makePlayer('Alice'), makePlayer('Bob')];
    renderGamePage();

    expect(await screen.findByText('2 jogadores')).toBeInTheDocument();
    expect(screen.queryByText(/goleiro/)).not.toBeInTheDocument();
  });

  it('should keep sort disabled when only goalkeepers and one other player are in the game', async () => {
    game.players = [
      makePlayer('Alice'),
      makePlayer('Gil', false, 'goalkeeper'),
      makePlayer('Gui', false, 'goalkeeper'),
    ];
    renderGamePage();

    expect(await screen.findByText('Faltam 1 jogador para sortear')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sortear Times' })).toBeDisabled();
  });

  it('should let everyone be a goalkeeper without enabling sort', async () => {
    game.players = [makePlayer('Gil', false, 'goalkeeper'), makePlayer('Gui', false, 'goalkeeper')];
    renderGamePage();

    expect(await screen.findByText('0 jogadores')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sortear Times' })).toBeDisabled();
  });

  it('should offer Undo after removing a player and re-add it at the end', async () => {
    game.players = [makePlayer('Alice'), makePlayer('Bob')];
    vi.mocked(gamesApi.removeGamePlayer).mockImplementation(async (_id, playerId) => {
      game.players = game.players.filter((p) => p.id !== playerId);
    });
    const user = userEvent.setup();
    renderGamePage(VALID_GAME_ID, true);

    await screen.findByText('Alice');
    await user.click(screen.getByRole('button', { name: 'Remover Alice' }));

    expect(await screen.findByText('Alice removido')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Bob')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() =>
      expect(gamesApi.addGamePlayer).toHaveBeenCalledWith(VALID_GAME_ID, 'Alice', undefined)
    );
    expect(gamesApi.toggleGamePriority).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText('Alice')).toBeInTheDocument());
    expect(screen.queryByText('Alice removido')).not.toBeInTheDocument();
  });

  it('should restore priority when Undo re-adds a priority player', async () => {
    game.players = [makePlayer('Alice', true), makePlayer('Bob')];
    vi.mocked(gamesApi.removeGamePlayer).mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderGamePage(VALID_GAME_ID, true);

    await screen.findByText('Alice');
    await user.click(screen.getByRole('button', { name: 'Remover Alice' }));
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }));

    await waitFor(() =>
      expect(gamesApi.toggleGamePriority).toHaveBeenCalledWith(VALID_GAME_ID, 'Alice')
    );
  });

  it('paints the whole document with the pitch base color, not only the page box', () => {
    const block = css.slice(css.indexOf(':global(body:has('));
    expect(block).toContain("[data-surface='pitch']");
    expect(block.split('}')[0]).toContain('background-color: var(--pitch-base)');
  });

  it('keeps the Sortear action in the controls column next to the players per team stepper', async () => {
    renderGamePage();

    const sort = await screen.findByRole('button', { name: /Sortear Times/ });
    const settings = screen.getByRole('spinbutton');
    expect(sort.closest('[class*="aside"]')).toBe(settings.closest('[class*="aside"]'));
    expect(sort.closest('[class*="aside"]')).not.toBeNull();
  });

  it('lays out two columns from tablet width and pins the action only on phones', () => {
    expect(css).toMatch(/\.container \{[^]*@media \(--tablet\)[^]*display: grid/);
    expect(css).toMatch(
      /\.actionBar \{[^]*position: sticky[^]*@media \(--tablet\)[^]*position: static/
    );
    expect(css).toContain('(max-height: 480px)');
    expect(css).not.toContain('left: 50%');
  });

  it('keeps the Sortear bar a 48px button, small icon, fade instead of a border, full-bleed fade', async () => {
    renderGamePage();

    const sort = await screen.findByRole('button', { name: 'Sortear Times' });
    expect(sort.className).toContain('medium');
    expect(sort.className).not.toContain('large');
    expect(sort.querySelector('svg')).toHaveAttribute('width', '18');
    expect(rule(css, 'actionBar')).not.toContain('border-top');
    expect(rule(css, 'actionBar')).toContain('margin-inline: calc(-1 * var(--page-gutter))');
    expect(rule(css, 'sortButton')).toContain('min-height: var(--size-touch-lg)');
  });
});

describe('GamePage match details', () => {
  beforeEach(() => {
    game = {
      id: VALID_GAME_ID,
      roomId: null,
      players: [],
      teamCount: 2,
      gameStatus: 'setup',
      teams: [],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      details: NO_DETAILS,
    };
    vi.mocked(gamesApi.getGame).mockImplementation(async () => ({ ...game }));
  });

  it('shows the details of the room the game came from', async () => {
    game = {
      ...game,
      players: [makePlayer('Ana'), makePlayer('Bia')],
      details: {
        date: '2026-12-05',
        time: '19:30',
        placeName: 'Quadra do Parque',
        mapUrl: 'https://maps.example.com/q',
        costPerPlayerCents: 1200,
        maxPlayers: null,
      },
    };
    renderGamePage();

    expect(await screen.findByText('sábado, 5 de dezembro de 2026 às 19:30')).toBeInTheDocument();
    expect(screen.getByText('Quadra do Parque')).toBeInTheDocument();
    expect(screen.getByText('R$ 12 por jogador')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir Quadra do Parque no mapa' })).toHaveAttribute(
      'href',
      'https://maps.example.com/q'
    );
    expect(screen.queryByRole('button', { name: /detalhes/i })).not.toBeInTheDocument();
  });

  it('shows nothing extra when the game has no details', async () => {
    renderGamePage();

    await screen.findByRole('heading', { name: 'Jogadores' });
    expect(screen.queryByRole('region', { name: 'Detalhes da partida' })).not.toBeInTheDocument();
  });
});

describe('GamePage positions', () => {
  it('should add a player with the chosen position', async () => {
    const user = userEvent.setup();
    renderGamePage();

    await user.click(await screen.findByRole('radio', { name: 'Ataque' }));
    await user.type(screen.getByPlaceholderText('Digite o nome do jogador...'), 'Alice{Enter}');

    expect(await screen.findByText('Alice')).toBeInTheDocument();
    expect(gamesApi.addGamePlayer).toHaveBeenCalledWith(VALID_GAME_ID, 'Alice', 'attacker');
    expect(screen.getByRole('button', { name: /Posição de Alice: Ataque/ })).toBeInTheDocument();
  });

  it('should change the position of a player on its card', async () => {
    const user = userEvent.setup();
    game.players = [makePlayer('Alice')];
    renderGamePage();

    await user.click(await screen.findByRole('button', { name: 'Definir posição de Alice' }));
    const picker = document.getElementById('role-picker-Alice') as HTMLElement;
    await user.click(within(picker).getByRole('radio', { name: 'Defesa' }));

    expect(gamesApi.setGamePlayerRole).toHaveBeenCalledWith(VALID_GAME_ID, 'Alice', 'defender');
    expect(
      await screen.findByRole('button', { name: /Posição de Alice: Defesa/ })
    ).toBeInTheDocument();
  });

  it('should show a failed position change in the alert', async () => {
    const user = userEvent.setup();
    game.players = [makePlayer('Alice')];
    vi.mocked(gamesApi.setGamePlayerRole).mockRejectedValue(new Error('boom'));
    renderGamePage();

    await user.click(await screen.findByRole('button', { name: 'Definir posição de Alice' }));
    const picker = document.getElementById('role-picker-Alice') as HTMLElement;
    await user.click(within(picker).getByRole('radio', { name: 'Defesa' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
