import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { createQueryWrapper } from '../../test/queryWrapper';
import { ApiError } from '../../api/client';
import * as gamesApi from '../../api/games';
import * as roomsApi from '../../api/rooms';
import { getApiErrorMessage } from '../../utils/apiErrors';
import HomePage from './HomePage';
import css from './HomePage.module.css?raw';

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

  it('should describe each flow in one line', () => {
    renderHomePage();

    expect(screen.getByRole('button', { name: 'Iniciar Partida' })).toHaveAccessibleDescription(
      'Monte os times agora, direto no celular.'
    );
    expect(screen.getByRole('button', { name: 'Sala de Espera' })).toHaveAccessibleDescription(
      'Crie uma sala e compartilhe o link com o grupo.'
    );
  });

  it('should not use the hourglass emoji', () => {
    renderHomePage();

    expect(document.body.textContent).not.toContain('⏳');
  });

  it('should explain how it works in three ordered steps', () => {
    renderHomePage();

    expect(screen.getByRole('heading', { level: 2, name: 'Como funciona' })).toBeInTheDocument();
    expect(screen.getByRole('list')).toHaveAttribute('role', 'list');
    const steps = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(steps).toHaveLength(3);
    expect(steps[0]).toHaveTextContent('Adicione os jogadores');
    expect(steps[1]).toHaveTextContent('Marque a prioridade');
    expect(steps[2]).toHaveTextContent('Sorteie os times');
  });

  it('should keep the skip link and main landmark', () => {
    renderHomePage();

    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /pular/i })).toBeInTheDocument();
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

  it('should clear a failed game error when a room attempt starts', async () => {
    vi.mocked(gamesApi.createGame).mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'down'));
    vi.mocked(roomsApi.createRoom).mockReturnValue(new Promise(() => undefined));
    const user = userEvent.setup();
    renderHomePage();

    await user.click(screen.getByRole('button', { name: 'Iniciar Partida' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sala de Espera' }));

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('should clear a failed room error when a game attempt starts', async () => {
    vi.mocked(roomsApi.createRoom).mockRejectedValue(new ApiError(500, 'INTERNAL', 'boom'));
    vi.mocked(gamesApi.createGame).mockReturnValue(new Promise(() => undefined));
    const user = userEvent.setup();
    renderHomePage();

    await user.click(screen.getByRole('button', { name: 'Sala de Espera' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Iniciar Partida' }));

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('should show only the latest error when both actions fail in turn', async () => {
    vi.mocked(gamesApi.createGame).mockRejectedValue(new ApiError(404, 'GAME_NOT_FOUND', 'game'));
    vi.mocked(roomsApi.createRoom).mockRejectedValue(new ApiError(404, 'ROOM_NOT_FOUND', 'room'));
    const user = userEvent.setup();
    renderHomePage();

    await user.click(screen.getByRole('button', { name: 'Iniciar Partida' }));
    await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: 'Sala de Espera' }));

    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(1));
    expect(screen.getByRole('alert').textContent).toBe(
      getApiErrorMessage(new ApiError(404, 'ROOM_NOT_FOUND', 'room'))
    );
  });

  it('should show an alert and not navigate when creating a room fails', async () => {
    vi.mocked(roomsApi.createRoom).mockRejectedValue(new ApiError(500, 'INTERNAL', 'boom'));
    const user = userEvent.setup();
    renderHomePage();

    await user.click(screen.getByRole('button', { name: 'Sala de Espera' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('puts the two action cards side by side from tablet width', () => {
    expect(css).toMatch(/\.actions \{[^]*@media \(--tablet\)[^]*repeat\(2, 1fr\)/);
  });
});
