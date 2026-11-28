import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { createQueryWrapper } from '../../test/queryWrapper';
import { ApiError } from '../../api/client';
import * as gamesApi from '../../api/games';
import * as roomsApi from '../../api/rooms';
import HomePage from './HomePage';

vi.mock('../../api/games');
vi.mock('../../api/rooms');

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const renderHomePage = () => {
  const Wrapper = createQueryWrapper();
  return render(
    <Wrapper>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </Wrapper>
  );
};

describe('HomePage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('should render title and subtitle', () => {
    renderHomePage();

    expect(screen.getByRole('heading', { name: 'FutMeet' })).toBeInTheDocument();
    expect(screen.getByText('Organize suas peladas')).toBeInTheDocument();
  });

  it('should render both entry buttons', () => {
    renderHomePage();

    expect(screen.getByRole('button', { name: 'Iniciar Partida' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sala de Espera' })).toBeInTheDocument();
  });

  it('should create a game and navigate to it when Start Game is clicked', async () => {
    vi.mocked(gamesApi.createGame).mockResolvedValue('serverGameId');
    const user = userEvent.setup();
    renderHomePage();

    await user.click(screen.getByRole('button', { name: 'Iniciar Partida' }));

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/game/serverGameId'));
    expect(gamesApi.createGame).toHaveBeenCalledTimes(1);
  });

  it('should create a room and navigate to it when Sala de Espera is clicked', async () => {
    vi.mocked(roomsApi.createRoom).mockResolvedValue('serverRoomId');
    const user = userEvent.setup();
    renderHomePage();

    await user.click(screen.getByRole('button', { name: 'Sala de Espera' }));

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/waiting-room/serverRoomId'));
    expect(roomsApi.createRoom).toHaveBeenCalledTimes(1);
  });

  it('should disable both buttons while a request is pending', async () => {
    vi.mocked(gamesApi.createGame).mockReturnValue(new Promise(() => undefined));
    const user = userEvent.setup();
    renderHomePage();

    await user.click(screen.getByRole('button', { name: 'Iniciar Partida' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Iniciar Partida' })).toBeDisabled()
    );
    expect(screen.getByRole('button', { name: 'Sala de Espera' })).toBeDisabled();
  });

  it('should show an alert and not navigate when creating a game fails', async () => {
    vi.mocked(gamesApi.createGame).mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'down'));
    const user = userEvent.setup();
    renderHomePage();

    await user.click(screen.getByRole('button', { name: 'Iniciar Partida' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Iniciar Partida' })).toBeEnabled();
  });

  it('should show an alert and not navigate when creating a room fails', async () => {
    vi.mocked(roomsApi.createRoom).mockRejectedValue(new ApiError(500, 'INTERNAL', 'boom'));
    const user = userEvent.setup();
    renderHomePage();

    await user.click(screen.getByRole('button', { name: 'Sala de Espera' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
