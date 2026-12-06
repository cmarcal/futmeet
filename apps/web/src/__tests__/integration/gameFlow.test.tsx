import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { createQueryWrapper } from '../../test/queryWrapper';
import * as gamesApi from '../../api/games';
import * as roomsApi from '../../api/rooms';
import HomePage from '../../pages/Home/HomePage';
import GamePage from '../../pages/Game/GamePage';
import ResultsPage from '../../pages/Results/ResultsPage';
import WaitingRoomPage from '../../pages/WaitingRoom/WaitingRoomPage';
import type { Game, Player, Room } from '../../types';

vi.mock('../../api/games');
vi.mock('../../api/rooms');

const ROOM_ID = 'RoomRoomRoomRoomRoom1';
const GAME_ID = 'GameGameGameGameGame1';

let room: Room;
let game: Game;

const makePlayer = (name: string): Player => ({
  id: name,
  name,
  timestamp: new Date(0),
  priority: false,
});

const installFakeApi = () => {
  room = {
    id: ROOM_ID,
    players: [],
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    details: NO_DETAILS,
    gameId: null,
  };
  game = {
    id: GAME_ID,
    roomId: ROOM_ID,
    players: [],
    teamCount: 2,
    gameStatus: 'setup',
    teams: [],
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    details: NO_DETAILS,
  };

  vi.mocked(roomsApi.createRoom).mockResolvedValue(ROOM_ID);
  vi.mocked(roomsApi.getRoom).mockImplementation(async () => ({
    ...room,
    players: [...room.players],
  }));
  vi.mocked(roomsApi.addRoomPlayer).mockImplementation(async (_id, name) => {
    const player = makePlayer(name);
    room.players = [...room.players, player];
    return player;
  });
  vi.mocked(roomsApi.startGame).mockImplementation(async () => {
    game = { ...game, players: [...room.players] };
    return GAME_ID;
  });

  vi.mocked(gamesApi.createGame).mockResolvedValue(GAME_ID);
  vi.mocked(gamesApi.getGame).mockImplementation(async () => ({
    ...game,
    players: [...game.players],
  }));
  vi.mocked(gamesApi.sortTeams).mockImplementation(async () => {
    game = {
      ...game,
      gameStatus: 'complete',
      teams: game.players.map((p, i) => ({ id: `t${i}`, name: `Time ${i + 1}`, players: [p] })),
    };
    return game;
  });
};

const renderApp = (initialPath = '/') => {
  const Wrapper = createQueryWrapper();
  return render(
    <Wrapper>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/game/:gameId" element={<GamePage />} />
          <Route path="/results/:gameId" element={<ResultsPage />} />
          <Route path="/waiting-room/:roomId" element={<WaitingRoomPage />} />
        </Routes>
      </MemoryRouter>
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

describe('Game Flow Integration', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    installFakeApi();
  });

  it('opens a waiting room from Home, adds players, starts the game, sorts and shows results', async () => {
    const user = userEvent.setup();
    renderApp('/');

    await user.click(screen.getByRole('button', { name: 'Sala de Espera' }));
    const roomInput = await screen.findByPlaceholderText('Nome do jogador...');
    await user.type(roomInput, 'Alice');
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Alice')).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('Nome do jogador...'), 'Bob');
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Bob')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Criar partida com os jogadores da sala de espera' })
    );
    await user.click(screen.getByRole('button', { name: 'Criar partida' }));
    expect(await screen.findByRole('heading', { name: 'Jogadores' })).toBeInTheDocument();
    expect(await screen.findByText('Alice')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sortear Times' }));
    expect(await screen.findByRole('heading', { name: 'Resultado dos Times' })).toBeInTheDocument();
    expect(screen.getByText('2 jogadores sorteados em 2 times')).toBeInTheDocument();
  }, 30_000);

  it('starts a game from Home and lands on its page', async () => {
    const user = userEvent.setup();
    renderApp('/');

    await user.click(screen.getByRole('button', { name: 'Iniciar Partida' }));

    expect(await screen.findByRole('heading', { name: 'Jogadores' })).toBeInTheDocument();
    expect(gamesApi.getGame).toHaveBeenCalledWith(GAME_ID);
  });

  it('shows a not found state for an invalid room or game id', () => {
    renderApp('/waiting-room/invalid');
    expect(screen.getByRole('heading', { name: 'Sala não encontrada' })).toBeInTheDocument();
  });

  it('goes back from results to the game page', async () => {
    const user = userEvent.setup();
    renderApp(`/results/${GAME_ID}`);

    await user.click(await screen.findByRole('button', { name: 'Voltar ao Jogo' }));

    expect(await screen.findByRole('heading', { name: 'Jogadores' })).toBeInTheDocument();
  });
});
