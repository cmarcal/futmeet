import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createQueryWrapper } from '../../test/queryWrapper';
import { ApiError } from '../../api/client';
import * as gamesApi from '../../api/games';
import * as authApi from '../../api/auth';
import * as flagsApi from '../../api/flags';
import * as leaguesApi from '../../api/leagues';
import ResultsPage from './ResultsPage';
import { ToastProvider } from '../../components/Toast';
import * as clipboard from '../../utils/clipboard';
import type { Game, Player } from '../../types';
import css from './ResultsPage.module.css?raw';

vi.mock('../../api/games');
vi.mock('../../api/auth');
vi.mock('../../api/flags');
vi.mock('../../api/leagues');

const VALID_GAME_ID = 'V1StGXR8_Z5jdHi6B-myT';
const NO_DETAILS = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};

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
  details: NO_DETAILS,
};

const RESULT_TEXT = [
  '*Time 1* (1)',
  '1. Alice',
  '',
  '*Time 2* (1)',
  '1. Bob',
  '',
  `Resultado: ${globalThis.location.href}`,
].join('\n');

const renderResultsPage = (gameId = VALID_GAME_ID) => {
  const Wrapper = createQueryWrapper();
  return render(
    <Wrapper>
      <ToastProvider>
        <MemoryRouter initialEntries={[`/results/${gameId}`]}>
          <Routes>
            <Route path="/results/:gameId" element={<ResultsPage />} />
            <Route path="/" element={<div>Home</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </Wrapper>
  );
};

describe('ResultsPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.localStorage.clear();
    vi.mocked(gamesApi.getGame).mockResolvedValue(sortedGame);
  });

  it('should show a loading state first', () => {
    vi.mocked(gamesApi.getGame).mockReturnValue(new Promise(() => undefined));
    renderResultsPage();

    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
  });

  it('should render the teams from the query', async () => {
    renderResultsPage();

    expect(await screen.findByRole('heading', { name: 'Resultado dos Times' })).toBeInTheDocument();
    expect(screen.getByText('2 jogadores sorteados em 2 times')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(gamesApi.getGame).toHaveBeenCalledWith(VALID_GAME_ID);
  });

  describe('with goalkeepers', () => {
    const withKeepers: Game = {
      ...sortedGame,
      players: [
        ...sortedGame.players,
        { ...makePlayer('Gil'), role: 'goalkeeper' },
        { ...makePlayer('Gui'), role: 'goalkeeper' },
      ],
    };

    it('should list them in a Goleiros block outside the teams and count only the others', async () => {
      vi.mocked(gamesApi.getGame).mockResolvedValue(withKeepers);
      renderResultsPage();

      const block = (await screen.findByRole('heading', { name: 'Goleiros' })).closest('article')!;
      expect(block).toHaveTextContent('Gil');
      expect(block).toHaveTextContent('Gui');
      expect(screen.getByText('2 jogadores sorteados em 2 times')).toBeInTheDocument();
    });

    it('should not show a Goleiros block without goalkeepers', async () => {
      renderResultsPage();

      await screen.findByRole('heading', { name: 'Resultado dos Times' });
      expect(screen.queryByRole('heading', { name: 'Goleiros' })).not.toBeInTheDocument();
    });

    it('should add the goalkeepers to the shared text', async () => {
      vi.mocked(gamesApi.getGame).mockResolvedValue(withKeepers);
      renderResultsPage();

      const link = await screen.findByRole('link', { name: /whatsapp/i });
      const text = decodeURIComponent((link.getAttribute('href') ?? '').split('?text=')[1] ?? '');
      expect(text).toContain('*Goleiros* (2)\n1. Gil\n2. Gui');
    });
  });

  it('should show the match details above the teams', async () => {
    vi.mocked(gamesApi.getGame).mockResolvedValue({
      ...sortedGame,
      details: {
        date: '2026-12-05',
        time: null,
        placeName: 'Quadra do Parque',
        mapUrl: null,
        costPerPlayerCents: 1200,
        maxPlayers: null,
      },
    });
    renderResultsPage();

    expect(await screen.findByRole('region', { name: 'Detalhes da partida' })).toBeInTheDocument();
    expect(screen.getByText('sábado, 5 de dezembro de 2026')).toBeInTheDocument();
    expect(screen.getByText('Quadra do Parque')).toBeInTheDocument();
    expect(screen.getByText('R$ 12 por jogador')).toBeInTheDocument();
  });

  it('should not render a details section when the game has none', async () => {
    renderResultsPage();

    await screen.findByRole('heading', { name: 'Resultado dos Times' });
    expect(screen.queryByRole('region', { name: 'Detalhes da partida' })).not.toBeInTheDocument();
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
    expect(screen.getByTestId('game-not-found-art')).toBeInTheDocument();
  });

  it('should end on the dark not found screen, with no skeleton left, for a valid id the API 404s', async () => {
    vi.mocked(gamesApi.getGame).mockRejectedValue(new ApiError(404, 'GAME_NOT_FOUND', 'nope'));
    renderResultsPage();

    expect(await screen.findByTestId('game-not-found-art')).toBeInTheDocument();
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
    expect(gamesApi.getGame).toHaveBeenCalledWith(VALID_GAME_ID);
  });

  it('should show a not found state when gameId is invalid without calling the API', () => {
    renderResultsPage('invalid-id');

    expect(screen.getByRole('heading', { name: 'Jogo não encontrado' })).toBeInTheDocument();
    expect(screen.getByTestId('game-not-found-art')).toBeInTheDocument();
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

  it('shows the share actions with the formatted result', async () => {
    renderResultsPage();

    const link = await screen.findByRole('link', { name: /whatsapp/i });
    expect(link).toHaveAttribute('href', `https://wa.me/?text=${encodeURIComponent(RESULT_TEXT)}`);
  });

  it('copies the result and confirms it', async () => {
    const copy = vi.spyOn(clipboard, 'copyText').mockResolvedValue(true);
    renderResultsPage();

    await userEvent.click(await screen.findByRole('button', { name: /copiar resultado/i }));

    expect(copy).toHaveBeenCalledWith(RESULT_TEXT);
    expect(await screen.findByText('Resultado copiado')).toBeInTheDocument();
  });

  it('puts the match details header and the result link in the shared text', async () => {
    vi.mocked(gamesApi.getGame).mockResolvedValue({
      ...sortedGame,
      details: { ...NO_DETAILS, date: '2026-12-08', time: '19:00', placeName: 'Quadra do Parque' },
    });
    const copy = vi.spyOn(clipboard, 'copyText').mockResolvedValue(true);
    renderResultsPage();

    await userEvent.click(await screen.findByRole('button', { name: /copiar resultado/i }));

    const text = copy.mock.calls[0][0];
    expect(text.split('\n')[0]).toBe(
      '⚽ Times de terça-feira, 8 de dezembro, 19:00 · Quadra do Parque'
    );
    expect(text).toContain(`Resultado: ${globalThis.location.href}`);
  });

  it('has no header when the game has no details', async () => {
    const copy = vi.spyOn(clipboard, 'copyText').mockResolvedValue(true);
    renderResultsPage();

    await userEvent.click(await screen.findByRole('button', { name: /copiar resultado/i }));

    expect(copy.mock.calls[0][0]).not.toContain('⚽');
  });

  it('sorts again with the same players and stays on the page', async () => {
    vi.mocked(gamesApi.sortTeams).mockResolvedValue(undefined as never);
    renderResultsPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Sortear de novo' }));

    await waitFor(() => expect(gamesApi.sortTeams).toHaveBeenCalledWith(VALID_GAME_ID, 6));
    expect(await screen.findByText('Times sorteados de novo')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('sorts again with the players per team chosen on the game page', async () => {
    window.localStorage.setItem(`futmeet:players-per-team:${VALID_GAME_ID}`, '4');
    vi.mocked(gamesApi.sortTeams).mockResolvedValue(undefined as never);
    renderResultsPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Sortear de novo' }));

    await waitFor(() => expect(gamesApi.sortTeams).toHaveBeenCalledWith(VALID_GAME_ID, 4));
  });

  it('sorts again with the default from the vagas when nothing is stored', async () => {
    vi.mocked(gamesApi.getGame).mockResolvedValue({
      ...sortedGame,
      details: { ...NO_DETAILS, maxPlayers: 7 },
    });
    vi.mocked(gamesApi.sortTeams).mockResolvedValue(undefined as never);
    renderResultsPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Sortear de novo' }));

    await waitFor(() => expect(gamesApi.sortTeams).toHaveBeenCalledWith(VALID_GAME_ID, 3));
  });

  it('shows an alert when sorting again fails', async () => {
    vi.mocked(gamesApi.sortTeams).mockRejectedValue(new ApiError(500, 'INTERNAL', 'boom'));
    renderResultsPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Sortear de novo' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('leaves the column width and gutters to Layout', () => {
    expect(css).not.toContain('max-width: var(--content-max-width');
    expect(css).not.toMatch(/\n {2}padding: var\(--spacing-(md|lg|xl)\);/);
  });

  it('uses the dark results page theme', async () => {
    const { container } = renderResultsPage();
    await screen.findByRole('heading', { name: 'Resultado dos Times' });

    expect(container.querySelector('[class*="page"]')).toBeInTheDocument();
    expect(css).toContain('var(--results-page-bg)');
    expect(css).toContain('var(--results-accent)');
  });

  it('lets the dark background grow with the content inside the flex root', () => {
    expect(css).toMatch(/\.page\.page \{\s*flex-shrink: 0;/);
  });

  it('puts the share actions before the teams and the page actions after them', async () => {
    renderResultsPage();
    const copy = await screen.findByRole('button', { name: /copiar resultado/i });
    const team = screen.getByText('Alice');
    const resort = screen.getByRole('button', { name: 'Sortear de novo' });
    const back = screen.getByRole('button', { name: 'Voltar ao Jogo' });
    const newGame = screen.getByRole('button', { name: 'Nova Partida' });

    const before = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(copy, team)).toBe(true);
    expect(before(team, resort)).toBe(true);
    expect(before(resort, back)).toBe(true);
    expect(before(back, newGame)).toBe(true);
  });

  it('shows Sorteando while sorting and disables the button', async () => {
    vi.mocked(gamesApi.sortTeams).mockReturnValue(new Promise(() => undefined));
    renderResultsPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Sortear de novo' }));

    expect(await screen.findByRole('button', { name: 'Sorteando...' })).toBeDisabled();
  });

  it('does not reserve room for a pinned share bar', () => {
    expect(css).not.toContain('--action-bar-clearance');
  });

  it('paints the whole document dark while mounted and restores it on unmount', async () => {
    const { unmount } = renderResultsPage();
    await screen.findByRole('heading', { name: 'Resultado dos Times' });

    expect(document.body.className).toContain('documentBody');
    expect(document.documentElement.className).toContain('documentRoot');

    unmount();

    expect(document.body.className).not.toContain('documentBody');
    expect(document.documentElement.className).not.toContain('documentRoot');
  });

  it('lets the document grow with the content and themes the body', () => {
    expect(css).toMatch(/\.documentRoot,\s*\.documentBody \{\s*height: auto;/);
    expect(css).toMatch(/\.documentBody \{\s*background-color: var\(--results-page-bg\)/);
  });

  it('keeps the page title on one line at phone width', () => {
    const title = css.slice(css.indexOf('.title {'), css.indexOf('.subtitle'));
    expect(title).toMatch(/^\.title \{\s*font-size: var\(--font-size-title\)/);
  });

  it('draws the pitch lines behind the content', () => {
    expect(css).toContain('.page::before');
    expect(css).toContain('var(--results-pitch-line)');
    expect(css).toContain('pointer-events: none');
  });
});

describe('ResultsPage navigation', () => {
  const withRoom = { ...sortedGame, roomId: 'R'.repeat(21) };

  beforeEach(() => {
    vi.resetAllMocks();
    window.localStorage.clear();
    vi.mocked(gamesApi.getGame).mockResolvedValue(withRoom);
    vi.mocked(flagsApi.fetchFlags).mockResolvedValue({ auth: true, league: true });
    vi.mocked(authApi.fetchMe).mockResolvedValue({ id: 'u1', name: 'Ana' } as never);
    vi.mocked(leaguesApi.fetchLeagueOfRoom).mockResolvedValue({ leagueId: 'L'.repeat(21) });
  });

  it('always shows the home button, which goes to the home page', async () => {
    vi.mocked(flagsApi.fetchFlags).mockResolvedValue({});
    renderResultsPage();

    const home = await screen.findByRole('button', { name: 'Página inicial' });
    await userEvent.click(home);

    expect(mockNavigate).toHaveBeenCalledWith('/');
    expect(screen.queryByRole('link', { name: 'Voltar para a liga' })).not.toBeInTheDocument();
    expect(leaguesApi.fetchLeagueOfRoom).not.toHaveBeenCalled();
  });

  it('links back to the league when the room opened a round of it', async () => {
    renderResultsPage();

    const link = await screen.findByRole('link', { name: 'Voltar para a liga' });

    expect(link).toHaveAttribute('href', `/leagues/${'L'.repeat(21)}`);
    expect(leaguesApi.fetchLeagueOfRoom).toHaveBeenCalledWith('R'.repeat(21));
    expect(screen.getByRole('button', { name: 'Página inicial' })).toBeInTheDocument();
  });

  it('shows no league link when the lookup finds none', async () => {
    vi.mocked(leaguesApi.fetchLeagueOfRoom).mockResolvedValue(null);
    renderResultsPage();

    await screen.findByRole('button', { name: 'Página inicial' });
    await waitFor(() => expect(leaguesApi.fetchLeagueOfRoom).toHaveBeenCalled());

    expect(screen.queryByRole('link', { name: 'Voltar para a liga' })).not.toBeInTheDocument();
  });

  it('does not look up a league for a game without a room or for a signed-out visitor', async () => {
    vi.mocked(gamesApi.getGame).mockResolvedValue(sortedGame);
    const { unmount } = renderResultsPage();
    await screen.findByRole('button', { name: 'Página inicial' });
    expect(leaguesApi.fetchLeagueOfRoom).not.toHaveBeenCalled();
    unmount();

    vi.mocked(gamesApi.getGame).mockResolvedValue(withRoom);
    vi.mocked(authApi.fetchMe).mockRejectedValue(new ApiError(401, 'UNAUTHORIZED', 'x'));
    renderResultsPage();
    await screen.findByRole('button', { name: 'Página inicial' });
    expect(leaguesApi.fetchLeagueOfRoom).not.toHaveBeenCalled();
  });
});
