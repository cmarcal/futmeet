import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createQueryWrapper } from '../../test/queryWrapper';
import { ApiError } from '../../api/client';
import * as gamesApi from '../../api/games';
import ResultsPage from './ResultsPage';
import type { Game, Player } from '../../types';

vi.mock('../../api/games');

const VALID_GAME_ID = 'V1StGXR8_Z5jdHi6B-myT';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const makePlayer = (name: string): Player => ({
  id: name,
  name,
  timestamp: new Date(0),
  priority: false,
});

const sortedGame: Game = {
  id: VALID_GAME_ID,
  roomId: null,
  players: [makePlayer('Alice'), makePlayer('Bob')],
  teamCount: 2,
  gameStatus: 'complete',
  teams: [
    { id: 't1', name: 'Time 1', players: [makePlayer('Alice')] },
    { id: 't2', name: 'Time 2', players: [makePlayer('Bob')] },
  ],
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

const renderResultsPage = (gameId = VALID_GAME_ID) => {
  const Wrapper = createQueryWrapper();
  return render(
    <Wrapper>
      <MemoryRouter initialEntries={[`/results/${gameId}`]}>
        <Routes>
          <Route path="/results/:gameId" element={<ResultsPage />} />
          <Route path="/" element={<div>Home</div>} />
        </Routes>
      </MemoryRouter>
    </Wrapper>
  );
};

describe('ResultsPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(gamesApi.getGame).mockResolvedValue(sortedGame);
  });

  it('should show a loading state first', () => {
    vi.mocked(gamesApi.getGame).mockReturnValue(new Promise(() => undefined));
    renderResultsPage();

    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('should render the teams from the query', async () => {
    renderResultsPage();

    expect(await screen.findByRole('heading', { name: 'Resultado dos Times' })).toBeInTheDocument();
    expect(screen.getByText('2 jogadores sorteados em 2 times')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(gamesApi.getGame).toHaveBeenCalledWith(VALID_GAME_ID);
  });

  it('should show an error state when the request fails', async () => {
    vi.mocked(gamesApi.getGame).mockRejectedValue(new ApiError(500, 'INTERNAL', 'boom'));
    renderResultsPage();

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('should show a not found state when the game does not exist', async () => {
    vi.mocked(gamesApi.getGame).mockRejectedValue(new ApiError(404, 'GAME_NOT_FOUND', 'nope'));
    renderResultsPage();

    expect(await screen.findByRole('heading', { name: 'Jogo não encontrado' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Voltar ao início/ })).toBeInTheDocument();
  });

  it('should show a not found state when gameId is invalid without calling the API', () => {
    renderResultsPage('invalid-id');

    expect(screen.getByRole('heading', { name: 'Jogo não encontrado' })).toBeInTheDocument();
    expect(gamesApi.getGame).not.toHaveBeenCalled();
  });

  it('should create a game and navigate to it when New Game is clicked', async () => {
    vi.mocked(gamesApi.createGame).mockResolvedValue('freshGameId');
    const user = userEvent.setup();
    renderResultsPage();

    await user.click(await screen.findByRole('button', { name: 'Nova Partida' }));

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/game/freshGameId'));
  });

  it('should show an alert when creating a new game fails', async () => {
    vi.mocked(gamesApi.createGame).mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'down'));
    const user = userEvent.setup();
    renderResultsPage();

    await user.click(await screen.findByRole('button', { name: 'Nova Partida' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('should navigate to /game/:gameId when Back to Game is clicked', async () => {
    const user = userEvent.setup();
    renderResultsPage();

    await user.click(await screen.findByRole('button', { name: 'Voltar ao Jogo' }));

    expect(mockNavigate).toHaveBeenCalledWith(`/game/${VALID_GAME_ID}`);
  });
});
