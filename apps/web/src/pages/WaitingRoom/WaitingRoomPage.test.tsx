import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '../../components/Toast';
import { QueryClient } from '@tanstack/react-query';
import { createQueryWrapper } from '../../test/queryWrapper';
import { shouldRetry } from '../../lib/queryClient';
import { ApiError } from '../../api/client';
import * as roomsApi from '../../api/rooms';
import WaitingRoomPage from './WaitingRoomPage';
import css from './WaitingRoomPage.module.css?raw';
import type { Player, PlayerRole, Room } from '../../types';

vi.mock('../../api/rooms');

const VALID_ROOM_ID = 'V1StGXR8_Z5jdHi6B-myT';
const rule = (sheet: string, name: string) =>
  sheet.slice(sheet.indexOf(`.${name} {`)).split(/\r?\n\}/)[0];

const START_LABEL = 'Criar partida com os jogadores da sala de espera';

const mockNavigate = vi.fn();
const mockOpen = vi.fn();
const mockShare = vi.fn();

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

let room: Room;

beforeEach(() => {
  vi.resetAllMocks();
  room = {
    id: VALID_ROOM_ID,
    players: [],
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    details: NO_DETAILS,
    gameId: null,
  };
  vi.mocked(roomsApi.getRoom).mockImplementation(async () => ({
    ...room,
    players: [...room.players],
  }));
  vi.mocked(roomsApi.addRoomPlayer).mockImplementation(async (_id, name, role) => {
    const player = makePlayer(name, false, role);
    room.players = [...room.players, player];
    return player;
  });
  vi.mocked(roomsApi.removeRoomPlayer).mockResolvedValue(undefined);
  vi.mocked(roomsApi.toggleRoomPriority).mockResolvedValue(makePlayer('x'));
  vi.mocked(roomsApi.setRoomPlayerRole).mockImplementation(async (_id, playerId, role) => {
    room.players = room.players.map((p) =>
      p.id === playerId ? { ...p, role: role ?? undefined } : p
    );
    return room.players.find((p) => p.id === playerId) as Player;
  });
  Object.defineProperty(globalThis, 'open', { value: mockOpen, writable: true });
  Object.defineProperty(globalThis.navigator, 'share', {
    value: mockShare,
    writable: true,
    configurable: true,
  });
});

const renderWaitingRoomPage = (roomId = VALID_ROOM_ID, withToasts = false, hasHistory = false) => {
  const path = `/waiting-room/${roomId}`;
  const Wrapper = createQueryWrapper();
  return render(
    <Wrapper>
      <Maybe on={withToasts}>
        <MemoryRouter
          initialEntries={hasHistory ? ['/', path] : [path]}
          initialIndex={hasHistory ? 1 : 0}
        >
          <Routes>
            <Route path="/waiting-room/:roomId" element={<WaitingRoomPage />} />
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

describe('WaitingRoomPage', () => {
  it('should render on the pitch surface with a pinned bar', async () => {
    const { container } = renderWaitingRoomPage();

    await screen.findByRole('heading', { name: 'Sala de Espera' });
    expect(container.querySelector('[data-surface="pitch"]')).toBeInTheDocument();
    expect(rule(css, 'page')).toContain('flex: 1');
    expect(rule(css, 'actionsSection')).toContain('position: fixed');
  });

  it('shows a house icon in the Início pill and pads the top row', async () => {
    renderWaitingRoomPage();

    const home = await screen.findByRole('button', { name: 'Voltar para página inicial' });
    expect(home.querySelector('svg')).not.toBeNull();
    expect(rule(css, 'container')).toContain('padding-top: var(--spacing-xl)');
  });

  it('uses 24px side gutters on the column and the bar', () => {
    expect(rule(css, 'container')).toContain('padding-inline: var(--spacing-sm)');
    expect(rule(css, 'actionsSection')).toContain(
      'max(var(--spacing-lg), env(safe-area-inset-right))'
    );
  });

  it('draws the pitch circle and halfway line', () => {
    expect(css).toMatch(/&::before \{[^}]*border: 1px solid var\(--color-pitch-line\)/);
    expect(css).toMatch(/&::after \{[^}]*height: 1px/);
  });

  it('should mark the start hint ready only with enough players', async () => {
    room.players = [makePlayer('Ana'), makePlayer('Bia')];
    renderWaitingRoomPage();

    const hint = await screen.findByText('2 jogadores prontos');
    expect(hint).toHaveAttribute('data-ready', 'true');
  });

  it('should not count goalkeepers toward the two-player minimum', async () => {
    room.players = [
      makePlayer('Ana'),
      makePlayer('Gil', false, 'goalkeeper'),
      makePlayer('Gui', false, 'goalkeeper'),
    ];
    renderWaitingRoomPage();

    const start = await screen.findByRole('button', { name: START_LABEL });
    expect(start).toBeDisabled();
    expect(start).toHaveAccessibleDescription('Mínimo de 2 jogadores');
    expect(screen.getByText('3 jogadores')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Goleiro: 2' })).toBeInTheDocument();
  });

  it('should enable start with two other players and goalkeepers, and count the goalkeeper in the ready line', async () => {
    room.players = [makePlayer('Ana'), makePlayer('Bia'), makePlayer('Gil', false, 'goalkeeper')];
    renderWaitingRoomPage();

    const start = await screen.findByRole('button', { name: START_LABEL });
    expect(start).toBeEnabled();
    expect(start).toHaveAccessibleDescription('3 jogadores prontos');
    expect(screen.getByText('3 jogadores')).toBeInTheDocument();
  });

  it('should not mark the start hint ready below two players', async () => {
    renderWaitingRoomPage();

    const hint = await screen.findByText('Mínimo de 2 jogadores');
    expect(hint).toHaveAttribute('data-ready', 'false');
  });

  it('should show a loading state first', () => {
    vi.mocked(roomsApi.getRoom).mockReturnValue(new Promise(() => undefined));
    renderWaitingRoomPage();

    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('should render title, sections and a disabled start button', async () => {
    renderWaitingRoomPage();

    expect(await screen.findByRole('heading', { name: 'Sala de Espera' })).toBeInTheDocument();
    expect(screen.getByText('Adicione jogadores antes do dia do jogo')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Nome do jogador' })).toBeInTheDocument();
    expect(screen.getByText('Digite um nome acima e aperte Enter.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copiar link da sala' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Compartilhar sala de espera via WhatsApp' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: START_LABEL })).toBeDisabled();
  });

  it('should show an error state when the request fails', async () => {
    vi.mocked(roomsApi.getRoom).mockRejectedValue(new ApiError(500, 'INTERNAL', 'boom'));
    renderWaitingRoomPage();

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('should show a not found state when the room does not exist', async () => {
    vi.mocked(roomsApi.getRoom).mockRejectedValue(new ApiError(404, 'ROOM_NOT_FOUND', 'nope'));
    renderWaitingRoomPage();

    expect(await screen.findByRole('heading', { name: 'Sala não encontrada' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Voltar ao início/ })).toBeInTheDocument();
  });

  it('should show the not found state after a single request, without retrying', async () => {
    vi.mocked(roomsApi.getRoom).mockRejectedValue(new ApiError(404, 'ROOM_NOT_FOUND', 'nope'));
    const client = new QueryClient({
      defaultOptions: { queries: { retry: shouldRetry, retryDelay: 1000 } },
    });
    const Wrapper = createQueryWrapper(client);
    render(
      <Wrapper>
        <MemoryRouter initialEntries={[`/waiting-room/${VALID_ROOM_ID}`]}>
          <Routes>
            <Route path="/waiting-room/:roomId" element={<WaitingRoomPage />} />
          </Routes>
        </MemoryRouter>
      </Wrapper>
    );

    expect(
      await screen.findByRole('heading', { name: 'Sala não encontrada' }, { timeout: 500 })
    ).toBeInTheDocument();
    expect(roomsApi.getRoom).toHaveBeenCalledTimes(1);
  });

  it('should show a not found state when roomId is invalid without calling the API', () => {
    renderWaitingRoomPage('invalid-id');

    expect(screen.getByRole('heading', { name: 'Sala não encontrada' })).toBeInTheDocument();
    expect(roomsApi.getRoom).not.toHaveBeenCalled();
  });

  it('should render players from the query in server order', async () => {
    room.players = [makePlayer('Zed'), makePlayer('Amy')];
    renderWaitingRoomPage();

    await screen.findByText('Zed');
    const text = document.body.textContent ?? '';
    expect(text.indexOf('Zed')).toBeLessThan(text.indexOf('Amy'));
  });

  it('should add a player through the API and show it', async () => {
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.type(await screen.findByPlaceholderText('Nome do jogador...'), 'Alice');
    await user.keyboard('{Enter}');

    expect(await screen.findByText('Alice')).toBeInTheDocument();
    expect(roomsApi.addRoomPlayer).toHaveBeenCalledWith(VALID_ROOM_ID, 'Alice', undefined);
  });

  it('should reject a name over 50 characters before calling the API', async () => {
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.type(await screen.findByPlaceholderText('Nome do jogador...'), 'a'.repeat(51));
    await user.keyboard('{Enter}');

    expect(await screen.findByText(/50/)).toBeInTheDocument();
    expect(roomsApi.addRoomPlayer).not.toHaveBeenCalled();
  });

  it('should remove a player through the API', async () => {
    room.players = [makePlayer('Alice'), makePlayer('Bob')];
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await screen.findByText('Alice');
    await user.click(screen.getByRole('button', { name: 'Remover Alice' }));
    await waitFor(() =>
      expect(roomsApi.removeRoomPlayer).toHaveBeenCalledWith(VALID_ROOM_ID, 'Alice')
    );
    expect(roomsApi.toggleRoomPriority).not.toHaveBeenCalled();
  });

  it('offers the priority star on every player and toggles it through the API', async () => {
    room.players = [makePlayer('Alice'), makePlayer('Bob')];
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await screen.findByText('Alice');
    const stars = screen.getAllByRole('button', { name: 'Marcar como prioridade' });
    expect(stars).toHaveLength(2);

    await user.click(stars[0]!);
    await waitFor(() =>
      expect(roomsApi.toggleRoomPriority).toHaveBeenCalledWith(VALID_ROOM_ID, 'Alice')
    );
  });

  it('offers the priority star on the waiting list too', async () => {
    room.details = { ...room.details, maxPlayers: 2 };
    room.players = [makePlayer('Alice'), makePlayer('Bob'), makePlayer('Carol')];
    renderWaitingRoomPage();

    await screen.findByText('Carol');
    expect(screen.getAllByRole('button', { name: 'Marcar como prioridade' })).toHaveLength(3);
  });

  it('has no clear list button, with or without players', async () => {
    room.players = [makePlayer('Alice'), makePlayer('Bob')];
    renderWaitingRoomPage();

    expect(await screen.findByText('2 jogadores')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /limpar lista/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Limpar lista')).not.toBeInTheDocument();
  });

  it('should navigate to home when Início is clicked', async () => {
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: 'Voltar para página inicial' }));

    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('should open the confirmation sheet without starting the game', async () => {
    room.players = [makePlayer('Alice'), makePlayer('Bob')];
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: START_LABEL }));

    const dialog = screen.getByRole('dialog', { name: 'Começar nova partida?' });
    expect(within(dialog).getByText('2 jogadores')).toBeInTheDocument();
    expect(roomsApi.startGame).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('should close the sheet on Cancelar and keep the room as it was', async () => {
    room.players = [makePlayer('Alice'), makePlayer('Bob')];
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: START_LABEL }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(roomsApi.startGame).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
  });

  it('should start the game once on confirm and navigate to the new game id', async () => {
    room.players = [makePlayer('Alice'), makePlayer('Bob')];
    vi.mocked(roomsApi.startGame).mockResolvedValue('newGameId');
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: START_LABEL }));
    await user.click(screen.getByRole('button', { name: 'Criar partida' }));

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/game/newGameId'));
    expect(roomsApi.startGame).toHaveBeenCalledTimes(1);
    expect(roomsApi.startGame).toHaveBeenCalledWith(VALID_ROOM_ID);
  });

  it('should create only one match on a double tap of confirm', async () => {
    room.players = [makePlayer('Alice'), makePlayer('Bob')];
    vi.mocked(roomsApi.startGame).mockResolvedValue('newGameId');
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: START_LABEL }));
    const confirm = screen.getByRole('button', { name: 'Criar partida' });
    await user.dblClick(confirm);

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledTimes(1));
    expect(roomsApi.startGame).toHaveBeenCalledTimes(1);
  });

  it('should not open the sheet with fewer than 2 players', async () => {
    room.players = [makePlayer('Alice')];
    const user = userEvent.setup();
    renderWaitingRoomPage();

    const button = await screen.findByRole('button', { name: START_LABEL });
    expect(button).toBeDisabled();
    await user.click(button);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(roomsApi.startGame).not.toHaveBeenCalled();
  });

  it('should close the sheet, show an alert and stay when starting fails', async () => {
    room.players = [makePlayer('Alice'), makePlayer('Bob')];
    vi.mocked(roomsApi.startGame).mockRejectedValue(new ApiError(500, 'INTERNAL', 'boom'));
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: START_LABEL }));
    await user.click(screen.getByRole('button', { name: 'Criar partida' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });

  it('should share the current location through WhatsApp on desktop', async () => {
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(
      await screen.findByRole('button', { name: 'Compartilhar sala de espera via WhatsApp' })
    );

    expect(mockOpen).toHaveBeenCalledWith(
      expect.stringContaining('https://wa.me/?text='),
      '_blank',
      'noopener,noreferrer'
    );
  });

  it('should offer Undo after removing a player and re-add it at the end', async () => {
    room.players = [makePlayer('Alice'), makePlayer('Bob')];
    vi.mocked(roomsApi.removeRoomPlayer).mockImplementation(async (_id, playerId) => {
      room.players = room.players.filter((p) => p.id !== playerId);
    });
    const user = userEvent.setup();
    renderWaitingRoomPage(VALID_ROOM_ID, true);

    await screen.findByText('Alice');
    await user.click(screen.getByRole('button', { name: 'Remover Alice' }));

    expect(await screen.findByText('Alice removido')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Bob')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() =>
      expect(roomsApi.addRoomPlayer).toHaveBeenCalledWith(VALID_ROOM_ID, 'Alice', undefined)
    );
    expect(roomsApi.toggleRoomPriority).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText('Alice')).toBeInTheDocument());
    expect(screen.queryByText('Alice removido')).not.toBeInTheDocument();
  });

  it('should restore priority when Undo re-adds a priority player', async () => {
    room.players = [makePlayer('Alice', true), makePlayer('Bob')];
    vi.mocked(roomsApi.removeRoomPlayer).mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderWaitingRoomPage(VALID_ROOM_ID, true);

    await screen.findByText('Alice');
    await user.click(screen.getByRole('button', { name: 'Remover Alice' }));
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }));

    await waitFor(() =>
      expect(roomsApi.toggleRoomPriority).toHaveBeenCalledWith(VALID_ROOM_ID, 'Alice')
    );
  });

  it('should explain next to the start button why it is disabled and clear it with 2 players', async () => {
    room.players = [makePlayer('Alice')];
    renderWaitingRoomPage();

    const start = await screen.findByRole('button', { name: START_LABEL });
    expect(start).toBeDisabled();
    expect(start).toHaveAccessibleDescription('Mínimo de 2 jogadores');
    expect(screen.getByText('1 jogador')).toBeInTheDocument();
  });

  it('should enable the start button and count the priority players with 2 players', async () => {
    room.players = [makePlayer('Alice', true), makePlayer('Bob')];
    renderWaitingRoomPage();

    const start = await screen.findByRole('button', { name: START_LABEL });
    expect(start).toBeEnabled();
    expect(start).toHaveAccessibleDescription('2 jogadores prontos');
    expect(screen.getByText('2 jogadores')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Prioridade: 1' })).toBeInTheDocument();
  });

  it('should add several names with Enter only, keeping focus in the input', async () => {
    const user = userEvent.setup();
    renderWaitingRoomPage();

    const input = await screen.findByRole('textbox', { name: 'Nome do jogador' });
    await user.type(input, 'Ana{Enter}Bia{Enter}Caio{Enter}');

    await waitFor(() => {
      expect(roomsApi.addRoomPlayer).toHaveBeenCalledTimes(3);
    });
    expect(input).toHaveFocus();
  });

  const sharedTexts = async (players: Player[]) => {
    room.players = players;
    const writeText = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    renderWaitingRoomPage(VALID_ROOM_ID, true);

    await user.click(await screen.findByRole('button', { name: 'Copiar link da sala' }));
    await user.click(
      screen.getByRole('button', { name: 'Compartilhar sala de espera via WhatsApp' })
    );

    const copied = writeText.mock.calls[0][0] as string;
    const whatsappUrl = mockOpen.mock.calls[0][0] as string;
    return { copied, shared: decodeURIComponent(whatsappUrl.replace('https://wa.me/?text=', '')) };
  };

  it('should copy the invite text and confirm it', async () => {
    const { copied } = await sharedTexts([makePlayer('Ana')]);

    expect(copied).toContain('FutMeet - Sala de Espera');
    expect(await screen.findByText('Convite copiado')).toBeInTheDocument();
  });

  it('copies exactly the text WhatsApp shares for an empty list', async () => {
    const { copied, shared } = await sharedTexts([]);

    expect(copied).toBe(shared);
    expect(copied).toContain('Adicione seu nome e confirme sua presença:');
  });

  it('copies exactly the text WhatsApp shares with priority players', async () => {
    const { copied, shared } = await sharedTexts([makePlayer('Ana', true), makePlayer('Bia')]);

    expect(copied).toBe(shared);
    expect(copied).toContain('1. Ana (prioridade)');
    expect(copied).toContain('2 confirmados');
  });

  it('puts the match details under the title in the copied and shared invite', async () => {
    room.details = {
      date: '2026-12-08',
      time: '19:00',
      placeName: 'Quadra do Parque',
      mapUrl: null,
      costPerPlayerCents: 1200,
      maxPlayers: null,
    };
    const { copied, shared } = await sharedTexts([makePlayer('Ana')]);

    expect(copied).toBe(shared);
    expect(copied.split('\n').slice(0, 4)).toEqual([
      'FutMeet - Sala de Espera',
      '⚽ terça-feira, 8 de dezembro, 19:00',
      '📍 Quadra do Parque',
      '💰 R$ 12 por jogador',
    ]);
  });

  it('keeps the old invite text when the room has no details', async () => {
    const { copied } = await sharedTexts([makePlayer('Ana')]);

    expect(copied.split('\n').slice(0, 3)).toEqual(['FutMeet - Sala de Espera', '', '1. Ana']);
  });

  it('has no clear button styles left', () => {
    expect(css).not.toContain('.clearButton');
    expect(css).not.toContain('.clearConfirm');
  });

  it('centers the pinned action bar under the narrow column and frees it in short landscape', () => {
    expect(css).toContain('max-width: var(--content-max-width-narrow)');
    expect(css).toMatch(/\(max-height: 480px\)[^]*position: static/);
    expect(css).toContain('env(safe-area-inset-bottom)');
    expect(css).not.toContain('left: 50%');
  });

  it('keeps the Criar Partida bar slim: 44px button, soft border, no oversized padding', async () => {
    renderWaitingRoomPage();
    const button = await screen.findByRole('button', { name: START_LABEL });
    expect(button.className).toContain('medium');
    expect(button.className).not.toContain('large');
    expect(rule(css, 'actionsSection')).toContain(
      'border-top: 1px solid var(--color-border-subtle)'
    );
    expect(rule(css, 'startGameButton')).toContain('font-size: var(--font-size-body-sm)');
    expect(rule(css, 'startGameButton')).not.toContain('min-height');
  });

  it('shows a Voltar link and a small Início pill in the top row', async () => {
    renderWaitingRoomPage();

    const nav = await screen.findByRole('navigation', { name: 'Navegação' });
    expect(within(nav).getByRole('button', { name: 'Voltar' })).toHaveTextContent('Voltar');
    expect(
      within(nav).getByRole('button', { name: 'Voltar para página inicial' })
    ).toHaveTextContent('Início');
    expect(rule(css, 'homeButton')).toContain('border-radius: var(--radius-full)');
  });

  it('goes home with Voltar when there is no history to go back to', async () => {
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: 'Voltar' }));

    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('goes back one step with Voltar when the router has history', async () => {
    const user = userEvent.setup();
    renderWaitingRoomPage(VALID_ROOM_ID, false, true);

    await user.click(await screen.findByRole('button', { name: 'Voltar' }));

    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });

  it('shows the invite row with Copiar and WhatsApp next to the Convidar label', async () => {
    renderWaitingRoomPage(VALID_ROOM_ID, true);

    const invite = await screen.findByRole('region', { name: 'Compartilhar sala' });
    expect(within(invite).getByText('Convidar')).toBeInTheDocument();
    expect(within(invite).getByText('Copiar')).toBeInTheDocument();
    expect(within(invite).getByText('WhatsApp')).toBeInTheDocument();
  });

  it('shows the empty state only while the list is empty', async () => {
    const user = userEvent.setup();
    renderWaitingRoomPage();

    expect(await screen.findByText('Nenhum jogador ainda')).toBeInTheDocument();
    expect(screen.getByText('0 jogadores')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Nome do jogador' }), 'Ana{Enter}');

    await waitFor(() => expect(screen.queryByText('Nenhum jogador ainda')).not.toBeInTheDocument());
    expect(screen.getByText('1 jogador')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /limpar lista/i })).not.toBeInTheDocument();
  });

  it('uses a large title, a column that fills the page and a pill start button', () => {
    expect(rule(css, 'title')).toContain('font-size: var(--font-size-display)');
    expect(rule(css, 'container')).toContain('flex: 1');
    expect(rule(css, 'playerListSection')).toContain('flex: 1');
    expect(rule(css, 'playerListSection')).toContain('gap: var(--spacing-sm)');
    expect(rule(css, 'waitlistSection')).toContain('gap: var(--spacing-sm)');
    expect(rule(css, 'startGameButton')).toContain('border-radius: var(--radius-full)');
  });
});

describe('WaitingRoomPage when the room was already started', () => {
  const GAME_ID = 'abcdefghijklmnopqrstu';
  const started = new ApiError(409, 'ROOM_ALREADY_STARTED', 'started');

  const startRoom = () => {
    room = { ...room, gameId: GAME_ID };
  };

  it('shows the screen instead of the list when the room already has a game', async () => {
    room.players = [makePlayer('Alice')];
    startRoom();
    renderWaitingRoomPage();

    expect(await screen.findByRole('heading', { name: 'Partida já iniciada' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Sala de Espera' })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('leads to the game and to the start page', async () => {
    startRoom();
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: 'Ir para o jogo' }));
    expect(mockNavigate).toHaveBeenCalledWith(`/game/${GAME_ID}`);
    await user.click(screen.getByRole('button', { name: 'Voltar ao início' }));
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  const rejectedActions: [string, () => Promise<void>][] = [
    [
      'adding a player',
      async () => {
        vi.mocked(roomsApi.addRoomPlayer).mockRejectedValue(started);
        await userEvent.type(
          screen.getByRole('textbox', { name: 'Nome do jogador' }),
          'Ana{Enter}'
        );
      },
    ],
    [
      'removing a player',
      async () => {
        vi.mocked(roomsApi.removeRoomPlayer).mockRejectedValue(started);
        await userEvent.click(screen.getByRole('button', { name: 'Remover Alice' }));
      },
    ],
  ];

  it.each(rejectedActions)('switches to the screen when %s is rejected', async (_name, act) => {
    room.players = [makePlayer('Alice')];
    renderWaitingRoomPage();
    await screen.findByText('Alice');

    // The room is started by someone else after this page loaded.
    startRoom();
    await act();

    expect(await screen.findByRole('heading', { name: 'Partida já iniciada' })).toBeVisible();
    expect(screen.queryByText('Algo deu errado. Atualize a página.')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ir para o jogo' }));
    expect(mockNavigate).toHaveBeenCalledWith(`/game/${GAME_ID}`);
  });
});

describe('WaitingRoomPage match details', () => {
  const DETAILS = {
    date: '2026-12-05',
    time: '19:30',
    placeName: 'Quadra do Parque',
    mapUrl: 'https://maps.example.com/q',
    costPerPlayerCents: 1200,
    maxPlayers: null,
  };

  it('offers to add details and shows no summary when the room has none', async () => {
    renderWaitingRoomPage();

    expect(
      await screen.findByRole('button', { name: 'Adicionar detalhes da partida' })
    ).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('form', { name: 'Detalhes da partida' })).not.toBeInTheDocument();
    expect(screen.queryByText('Ver no mapa')).not.toBeInTheDocument();
  });

  it('opens the form, saves, shows the summary and closes the form', async () => {
    const user = userEvent.setup();
    vi.mocked(roomsApi.updateRoomDetails).mockImplementation(async (_id, body) => {
      room = { ...room, details: body };
      return body;
    });
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: 'Adicionar detalhes da partida' }));
    expect(screen.getByRole('button', { name: 'Adicionar detalhes da partida' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    await user.type(screen.getByLabelText('Local'), 'Quadra do Parque');
    await user.type(screen.getByLabelText('Valor por jogador (R$)'), '12');
    await user.click(screen.getByRole('button', { name: 'Salvar detalhes da partida' }));

    await waitFor(() =>
      expect(roomsApi.updateRoomDetails).toHaveBeenCalledWith(VALID_ROOM_ID, {
        date: null,
        time: null,
        placeName: 'Quadra do Parque',
        mapUrl: null,
        costPerPlayerCents: 1200,
        maxPlayers: null,
      })
    );
    expect(await screen.findByText('R$ 12 por jogador')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('form', { name: 'Detalhes da partida' })).not.toBeInTheDocument()
    );
    expect(screen.getByRole('button', { name: 'Editar detalhes da partida' })).toBeInTheDocument();
  });

  it('shows saved details, with the price per player', async () => {
    room = { ...room, details: DETAILS, players: [makePlayer('Ana'), makePlayer('Bia')] };
    renderWaitingRoomPage();

    expect(await screen.findByText('sábado, 5 de dezembro de 2026 às 19:30')).toBeInTheDocument();
    expect(screen.getByText('Quadra do Parque')).toBeInTheDocument();
    expect(screen.getByText('R$ 12 por jogador')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir Quadra do Parque no mapa' })).toHaveAttribute(
      'rel',
      'noopener noreferrer'
    );
  });

  it('starts the form from the saved details when editing', async () => {
    room = { ...room, details: DETAILS };
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: 'Editar detalhes da partida' }));
    expect(screen.getByLabelText('Local')).toHaveValue('Quadra do Parque');
    expect(screen.getByLabelText('Valor por jogador (R$)')).toHaveValue('12');
  });

  it('keeps the form open and shows the error when the save fails', async () => {
    const user = userEvent.setup();
    vi.mocked(roomsApi.updateRoomDetails).mockRejectedValue(
      new ApiError(400, 'VALIDATION_ERROR', 'bad')
    );
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: 'Adicionar detalhes da partida' }));
    await user.type(screen.getByLabelText('Local'), 'Quadra');
    await user.click(screen.getByRole('button', { name: 'Salvar detalhes da partida' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Detalhes da partida' })).toBeInTheDocument();
  });

  it('closes the form when the toggle is pressed again', async () => {
    const user = userEvent.setup();
    renderWaitingRoomPage();

    const toggle = await screen.findByRole('button', { name: 'Adicionar detalhes da partida' });
    await user.click(toggle);
    await user.click(toggle);
    expect(screen.queryByRole('form', { name: 'Detalhes da partida' })).not.toBeInTheDocument();
  });
});

describe('WaitingRoomPage vagas', () => {
  const names = (count: number) => Array.from({ length: count }, (_, index) => `P${index + 1}`);
  const withPlayers = (count: number, maxPlayers: number | null) => {
    room = {
      ...room,
      players: names(count).map((name) => makePlayer(name)),
      details: { ...NO_DETAILS, maxPlayers },
    };
  };
  const waitlist = () => screen.queryByRole('list', { name: 'Lista de espera' });

  it('shows no vagas meter and no waitlist without vagas', async () => {
    withPlayers(14, null);
    renderWaitingRoomPage();

    expect(await screen.findByText('P14')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Vagas da partida' })).not.toBeInTheDocument();
    expect(screen.queryByText('Sem limite')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Definir vagas' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Lista de espera' })).not.toBeInTheDocument();
    expect(screen.getByText('P14')).toBeInTheDocument();
  });

  it('shows the bar and no waitlist under the cap', async () => {
    withPlayers(8, 12);
    renderWaitingRoomPage();

    expect(await screen.findByText('8 / 12')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', '8');
    expect(screen.queryByRole('heading', { name: 'Lista de espera' })).not.toBeInTheDocument();
  });

  const listCount = () => screen.getByText(/^[0-9]+ jogadores?$/, { selector: 'p' });

  it('counts everyone in the stats row without vagas', async () => {
    withPlayers(5, null);
    renderWaitingRoomPage();

    await screen.findByText('P5');
    expect(listCount()).toHaveTextContent('5 jogadores');
  });

  it('counts everyone in the stats row under the cap', async () => {
    withPlayers(2, 3);
    renderWaitingRoomPage();

    await screen.findByText('P2');
    expect(listCount()).toHaveTextContent('2 jogadores');
  });

  it('counts only the players in the list when the room is exactly full', async () => {
    withPlayers(3, 3);
    renderWaitingRoomPage();

    await screen.findByText('3 / 3');
    expect(listCount()).toHaveTextContent('3 jogadores');
  });

  it('leaves the waitlist out of the stats row count', async () => {
    withPlayers(5, 3);
    renderWaitingRoomPage();

    await screen.findByText('3 / 3');
    expect(listCount()).toHaveTextContent('3 jogadores');
    expect(screen.queryByText('5 jogadores')).not.toBeInTheDocument();
  });

  it('uses the singular when one player is in the list and others wait', async () => {
    withPlayers(3, 1);
    renderWaitingRoomPage();

    await screen.findByText('1 / 1');
    expect(await screen.findByText('1 jogador', { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByText('3 jogadores', { selector: 'p' })).not.toBeInTheDocument();
  });

  it('puts players past the cap in a numbered waiting list', async () => {
    withPlayers(14, 12);
    renderWaitingRoomPage();

    expect(await screen.findByText('12 / 12')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lista de espera' })).toBeInTheDocument();
    expect(
      screen.getByText('Sala cheia. Quem entra agora fica na lista de espera.')
    ).toBeInTheDocument();
    const rows = within(waitlist() as HTMLElement).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText('P13')).toBeInTheDocument();
    expect(within(rows[0]).getByText('13')).toBeInTheDocument();
    expect(within(rows[1]).getByText('P14')).toBeInTheDocument();
    expect(within(rows[1]).getByText('14')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Jogadores' })).queryByText('P13')).toBeNull();
  });

  it('moves the first waiting player up when a confirmed one is removed', async () => {
    withPlayers(3, 2);
    vi.mocked(roomsApi.removeRoomPlayer).mockImplementation(async (_id, playerId) => {
      room.players = room.players.filter((p) => p.id !== playerId);
    });
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await screen.findByText('P3');
    expect(within(waitlist() as HTMLElement).getByText('P3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remover P1' }));

    await waitFor(() => expect(waitlist()).toBeNull());
    expect(within(screen.getByRole('list', { name: 'Jogadores' })).getByText('P3')).toBeVisible();
  });

  it('shows no drag handle icon, but a move area and a priority star on every card', async () => {
    withPlayers(14, 12);
    const { container } = renderWaitingRoomPage();

    await screen.findByText('P14');
    expect(container.querySelector('[draggable="true"]')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Marcar como prioridade' })).toHaveLength(14);
    expect(screen.queryByLabelText('Arrastar para reordenar jogador')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Mover P/ })).toHaveLength(14);
    expect(screen.getByRole('button', { name: 'Mover P14, posição 14 de 14' })).toBeInTheDocument();
  });

  it('shows the move hint once, above the confirmed list', async () => {
    withPlayers(14, 12);
    renderWaitingRoomPage();

    await screen.findByText('P14');
    expect(
      screen.getAllByText('Toque no cartão para mover. Segure e arraste para reordenar.')
    ).toHaveLength(1);
  });

  it('moves the last player to the first position through the sheet and sends the indices', async () => {
    withPlayers(9, 6);
    vi.mocked(roomsApi.reorderRoomPlayers).mockImplementation(async (_id, from, to) => {
      const players = [...room.players];
      const [moved] = players.splice(from, 1);
      players.splice(to, 0, moved);
      room.players = players;
      return { ...room, players };
    });
    const user = userEvent.setup();
    renderWaitingRoomPage(VALID_ROOM_ID, true);

    await user.click(await screen.findByRole('button', { name: 'Mover P9, posição 9 de 9' }));
    expect(
      screen.getByText('Posições acima de 6 vagas ficam na lista de espera.')
    ).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Ir para a posição' }), '1{Enter}');

    await waitFor(() =>
      expect(roomsApi.reorderRoomPlayers).toHaveBeenCalledWith(VALID_ROOM_ID, 8, 0)
    );
    const confirmed = within(screen.getByRole('list', { name: 'Jogadores' }));
    await waitFor(() => expect(confirmed.getAllByRole('listitem')[0]).toHaveTextContent('P9'));
    expect(within(waitlist() as HTMLElement).queryByText('P9')).not.toBeInTheDocument();
    expect(await screen.findByText('P9 agora é a 1ª')).toBeInTheDocument();
  });

  it('warns in the toast when a player is moved into the waitlist, and Undo restores the order', async () => {
    withPlayers(9, 6);
    vi.mocked(roomsApi.reorderRoomPlayers).mockImplementation(async (_id, from, to) => {
      const players = [...room.players];
      const [moved] = players.splice(from, 1);
      players.splice(to, 0, moved);
      room.players = players;
      return { ...room, players };
    });
    const user = userEvent.setup();
    renderWaitingRoomPage(VALID_ROOM_ID, true);

    await user.click(await screen.findByRole('button', { name: 'Mover P1, posição 1 de 9' }));
    await user.type(screen.getByRole('textbox', { name: 'Ir para a posição' }), '8');
    expect(screen.getByText('Posição 8: fica na lista de espera.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mover' }));
    expect(await screen.findByText('P1 agora é a 8ª (lista de espera)')).toBeInTheDocument();
    await waitFor(() =>
      expect(within(waitlist() as HTMLElement).getByText('P1')).toBeInTheDocument()
    );

    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() =>
      expect(roomsApi.reorderRoomPlayers).toHaveBeenLastCalledWith(VALID_ROOM_ID, 7, 0)
    );
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'Jogadores' })).getAllByRole('listitem')[0]
      ).toHaveTextContent('P1')
    );
  }, 15_000);

  it('keeps every row when vagas is lowered below the row count', async () => {
    withPlayers(5, 2);
    renderWaitingRoomPage();

    await screen.findByText('2 / 2');
    const confirmed = within(screen.getByRole('list', { name: 'Jogadores' }));
    expect(confirmed.getAllByRole('listitem')).toHaveLength(2);
    expect(within(waitlist() as HTMLElement).getAllByRole('listitem')).toHaveLength(3);
  });

  it('counts only the confirmed players in the start hint', async () => {
    withPlayers(14, 12);
    renderWaitingRoomPage();

    const start = await screen.findByRole('button', { name: START_LABEL });
    expect(start).toBeEnabled();
    expect(start).toHaveAccessibleDescription('12 jogadores prontos');
  });

  it('saves vagas one higher through the stepper and promotes a waiting player', async () => {
    withPlayers(3, 2);
    vi.mocked(roomsApi.updateRoomDetails).mockImplementation(async (_id, body) => {
      room = { ...room, details: body };
      return body;
    });
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: 'Aumentar vagas' }));

    await waitFor(() =>
      expect(roomsApi.updateRoomDetails).toHaveBeenCalledWith(VALID_ROOM_ID, {
        ...NO_DETAILS,
        maxPlayers: 3,
      })
    );
    expect(await screen.findByText('3 / 3')).toBeInTheDocument();
    await waitFor(() => expect(waitlist()).toBeNull());
  });

  it('returns everyone to the list when vagas is cleared in the form', async () => {
    withPlayers(4, 2);
    vi.mocked(roomsApi.updateRoomDetails).mockImplementation(async (_id, body) => {
      room = { ...room, details: body };
      return body;
    });
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: 'Editar detalhes da partida' }));
    await user.clear(screen.getByLabelText('Vagas'));
    await user.click(screen.getByRole('button', { name: 'Salvar detalhes da partida' }));

    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Vagas da partida' })).not.toBeInTheDocument()
    );
    expect(waitlist()).toBeNull();
  });

  it('keeps two players with the same name as separate rows', async () => {
    room = {
      ...room,
      players: [
        { ...makePlayer('Ana'), id: 'a1' },
        { ...makePlayer('Ana'), id: 'a2' },
        { ...makePlayer('Ana'), id: 'a3' },
      ],
      details: { ...NO_DETAILS, maxPlayers: 2 },
    };
    renderWaitingRoomPage();

    await screen.findByText('2 / 2');
    expect(within(waitlist() as HTMLElement).getAllByText('Ana')).toHaveLength(1);
    expect(
      within(screen.getByRole('list', { name: 'Jogadores' })).getAllByText('Ana')
    ).toHaveLength(2);
  });

  it('shows the error when the stepper save is rejected', async () => {
    withPlayers(3, 2);
    vi.mocked(roomsApi.updateRoomDetails).mockRejectedValue(
      new ApiError(400, 'VALIDATION_ERROR', 'bad')
    );
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: 'Aumentar vagas' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
  });

  it('handles 100 players with vagas 2', async () => {
    withPlayers(100, 2);
    renderWaitingRoomPage();

    await screen.findByText('2 / 2');
    expect(within(waitlist() as HTMLElement).getAllByRole('listitem')).toHaveLength(98);
  }, 15_000);
});

describe('WaitingRoomPage positions', () => {
  it('should add a player with the chosen position and update the counts', async () => {
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('radio', { name: 'Defesa' }));
    await user.type(screen.getByPlaceholderText('Nome do jogador...'), 'Alice{Enter}');

    expect(await screen.findByText('Alice')).toBeInTheDocument();
    expect(roomsApi.addRoomPlayer).toHaveBeenCalledWith(VALID_ROOM_ID, 'Alice', 'defender');
    expect(await screen.findByRole('img', { name: 'Defesa: 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Posição de Alice: Defesa/ })).toBeInTheDocument();
  });

  it('should show the Posição row with the opcional caption', async () => {
    renderWaitingRoomPage();
    expect(await screen.findByText('Posição')).toBeVisible();
    expect(screen.getByText('opcional')).toBeVisible();
  });

  it('should change the position of a player on its card and update the counts', async () => {
    const user = userEvent.setup();
    room.players = [makePlayer('Alice'), makePlayer('Bob', false, 'attacker')];
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: 'Definir posição de Alice' }));
    const picker = document.getElementById('role-picker-Alice') as HTMLElement;
    await user.click(within(picker).getByRole('radio', { name: 'Meio' }));

    expect(roomsApi.setRoomPlayerRole).toHaveBeenCalledWith(VALID_ROOM_ID, 'Alice', 'midfielder');
    expect(await screen.findByRole('img', { name: 'Meio: 1' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Ataque: 1' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Sem posição: 0' })).toBeInTheDocument();
  });

  it('should clear the position with Nenhuma', async () => {
    const user = userEvent.setup();
    room.players = [makePlayer('Alice', false, 'attacker')];
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: /Posição de Alice: Ataque/ }));
    const picker = document.getElementById('role-picker-Alice') as HTMLElement;
    await user.click(within(picker).getByRole('radio', { name: 'Nenhuma' }));

    expect(roomsApi.setRoomPlayerRole).toHaveBeenCalledWith(VALID_ROOM_ID, 'Alice', null);
    expect(await screen.findByRole('img', { name: 'Sem posição: 1' })).toBeInTheDocument();
  });

  it('should use the wider gap between the sections of the page', () => {
    expect(rule(css, 'container')).toMatch(
      /gap: calc\(var\(--spacing-md\) \+ var\(--spacing-xs\)\)/
    );
  });
});

describe('WaitingRoomPage match card', () => {
  const DETAILS = {
    date: '2026-12-05',
    time: '19:30',
    placeName: 'Quadra do Parque',
    mapUrl: null,
    costPerPlayerCents: 1200,
    maxPlayers: 12,
  };
  const cardOf = (element: HTMLElement) => element.closest<HTMLElement>('[class*="card"]');

  it('puts the details and the vagas meter in one card', async () => {
    room = { ...room, players: [makePlayer('Ana')], details: DETAILS };
    renderWaitingRoomPage();

    const edit = await screen.findByRole('button', { name: 'Editar detalhes da partida' });
    const card = cardOf(edit);
    expect(card).not.toBeNull();
    expect(card).toContainElement(screen.getByText('Quadra do Parque'));
    expect(card).toContainElement(screen.getByRole('region', { name: 'Vagas da partida' }));
    expect(card).toContainElement(screen.getByRole('button', { name: 'Aumentar vagas' }));
  });

  it('drops the vagas line from the summary while the meter shows the vagas', async () => {
    room = { ...room, players: [makePlayer('Ana')], details: DETAILS };
    renderWaitingRoomPage();

    expect(await screen.findByText('1 / 12')).toBeInTheDocument();
    expect(screen.queryByText('12 vagas')).not.toBeInTheDocument();
  });

  it('shows only the Adicionar detalhes button, with no card, when there are no details', async () => {
    renderWaitingRoomPage();

    const add = await screen.findByRole('button', { name: 'Adicionar detalhes da partida' });
    expect(cardOf(add)).toBeNull();
    expect(screen.queryByRole('region', { name: 'Vagas da partida' })).not.toBeInTheDocument();
  });

  it('shows the card when vagas is the only detail', async () => {
    room = { ...room, details: { ...NO_DETAILS, maxPlayers: 3 } };
    renderWaitingRoomPage();

    const edit = await screen.findByRole('button', { name: 'Editar detalhes da partida' });
    expect(cardOf(edit)).toContainElement(screen.getByRole('region', { name: 'Vagas da partida' }));
  });

  it('adds the card after the first detail is saved and drops it when every detail is cleared', async () => {
    vi.mocked(roomsApi.updateRoomDetails).mockImplementation(async (_id, body) => {
      room = { ...room, details: body };
      return body;
    });
    const user = userEvent.setup();
    renderWaitingRoomPage();

    await user.click(await screen.findByRole('button', { name: 'Adicionar detalhes da partida' }));
    await user.type(screen.getByLabelText('Local'), 'Quadra do Parque');
    await user.click(screen.getByRole('button', { name: 'Salvar detalhes da partida' }));
    const edit = await screen.findByRole('button', { name: 'Editar detalhes da partida' });
    expect(cardOf(edit)).not.toBeNull();

    await user.click(edit);
    await user.clear(screen.getByLabelText('Local'));
    await user.click(screen.getByRole('button', { name: 'Salvar detalhes da partida' }));
    const add = await screen.findByRole('button', { name: 'Adicionar detalhes da partida' });
    expect(cardOf(add)).toBeNull();
  });

  it('opens the form below the card, outside it', async () => {
    room = { ...room, details: DETAILS };
    const user = userEvent.setup();
    renderWaitingRoomPage();

    const edit = await screen.findByRole('button', { name: 'Editar detalhes da partida' });
    await user.click(edit);
    expect(edit).toHaveAttribute('aria-expanded', 'true');
    expect(edit).toHaveAttribute('aria-controls', 'room-details-form');
    const form = screen.getByRole('form', { name: 'Detalhes da partida' });
    expect(cardOf(edit)).not.toContainElement(form);
  });

  it('opens the form from the lone button with the same wiring', async () => {
    const user = userEvent.setup();
    renderWaitingRoomPage();

    const add = await screen.findByRole('button', { name: 'Adicionar detalhes da partida' });
    await user.click(add);
    expect(add).toHaveAttribute('aria-expanded', 'true');
    expect(add).toHaveAttribute('aria-controls', 'room-details-form');
    expect(screen.getByRole('form', { name: 'Detalhes da partida' })).toBeInTheDocument();
  });
});
