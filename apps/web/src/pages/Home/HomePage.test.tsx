import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { createQueryWrapper } from '../../test/queryWrapper';
import { ApiError } from '../../api/client';
import * as authApi from '../../api/auth';
import * as flagsApi from '../../api/flags';
import * as gamesApi from '../../api/games';
import * as roomsApi from '../../api/rooms';
import { getApiErrorMessage } from '../../utils/apiErrors';
import HomePage from './HomePage';
import css from './HomePage.module.css?raw';

const leaguesPageLoads = vi.hoisted(() => ({ count: 0 }));

// The factory runs when the leagues page code is first fetched, which is what the prefetch test watches.
vi.mock('../Leagues/LeaguesPage', () => {
  leaguesPageLoads.count += 1;
  return { default: () => null };
});

const leaguePageLoads = vi.hoisted(() => ({ count: 0 }));

vi.mock('../League/LeaguePage', () => {
  leaguePageLoads.count += 1;
  return { default: () => null };
});

vi.mock('../../api/auth');
vi.mock('../../api/flags');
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

  it('should render the wordmark and the headline', () => {
    renderHomePage();

    expect(screen.getByText('FutMeet')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Organize suas peladas');
    expect(screen.getByText('peladas').className).toMatch(/headlineAccent/);
  });

  it('should use the lime accent on a dark green page', () => {
    expect(css).toMatch(/[.]page[.]page [{][^]*var[(]--color-home-bg-top[)]/);
    expect(css).toMatch(/[.]actionPrimary [{][^]*background-color: var[(]--color-home-accent[)]/);
    expect(css).toMatch(/[.]headlineAccent [{][^]*color: var[(]--color-home-accent[)]/);
    expect(css).toMatch(/[.]headline [{][^]*text-transform: uppercase/);
  });

  it('should describe each flow in one line', () => {
    renderHomePage();

    expect(screen.getByRole('button', { name: 'Iniciar Partida' })).toHaveAccessibleDescription(
      'Monte os times agora, direto no celular.'
    );
    expect(screen.getByRole('button', { name: 'Sala de Espera' })).toHaveAccessibleDescription(
      'Crie uma sala e compartilhe o link.'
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
  it('draws a decorative pitch pattern in the hero', () => {
    renderHomePage();

    const pitch = screen.getByTestId('home-pitch');
    expect(pitch).toHaveAttribute('aria-hidden', 'true');
    expect(pitch).toHaveAttribute('stroke', 'currentColor');
    expect(pitch.closest('header')).toBe(screen.getByRole('banner'));
    expect(css).toMatch(/[.]pitch [{][^]*var[(]--color-home-pitch-line[)]/);
  });

  it('shows a busy indicator on the card that is creating and announces it', async () => {
    vi.mocked(roomsApi.createRoom).mockReturnValue(new Promise(() => undefined));
    const user = userEvent.setup();
    renderHomePage();

    await user.click(screen.getByRole('button', { name: 'Sala de Espera' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Sala de Espera' })).toHaveAttribute(
        'aria-busy',
        'true'
      )
    );
    expect(screen.getByRole('button', { name: 'Sala de Espera' })).toHaveAttribute(
      'data-pending',
      'true'
    );
    expect(screen.getByRole('button', { name: 'Iniciar Partida' })).toHaveAttribute(
      'aria-busy',
      'false'
    );
    expect(screen.getByRole('status')).toHaveTextContent('Criando...');
    expect(document.querySelector('svg.lucide-loader-circle, svg.lucide-loader2')).not.toBeNull();
  });

  it('keeps the busy spinner still for reduced motion and the how-it-works block at the bottom', () => {
    expect(css).toMatch(/prefers-reduced-motion: reduce[)][^]*[.]spinner [{][^]*animation: none/);
    expect(css).toMatch(/[.]actions [{][^]*margin-top: auto/);
  });

  it('joins the three step circles with a dashed line', () => {
    expect(css).toMatch(/[.]step:not[(]:last-child[)]::after [{][^]*dashed/);
    expect(css).toMatch(/[.]stepIcon [{][^]*border: 2px solid var[(]--color-home-accent[)]/);
  });

  it('marks the primary card and keeps the secondary one distinct', () => {
    renderHomePage();

    expect(screen.getByRole('button', { name: 'Iniciar Partida' })).toHaveAttribute(
      'data-variant',
      'primary'
    );
    expect(screen.getByRole('button', { name: 'Sala de Espera' })).toHaveAttribute(
      'data-variant',
      'secondary'
    );
  });
  it('sizes the headline to fit a phone: 2.75rem on mobile, larger only from tablet', () => {
    expect(css).toMatch(
      /[.]headline [{][^]*font-size: 2[.]75rem[^]*@media [(]--tablet[)][^]*font-size: 4rem/
    );
    expect(css).not.toMatch(/[.]headline [{][^}]*max-width: 8ch/);
  });

  it('keeps the logo tile at 36px', () => {
    expect(css).toMatch(/[.]mark [{][^}]*width: 36px[^}]*height: 36px/);
  });

  it('sets the card title bold and the description regular and smaller', () => {
    expect(css).toMatch(/[.]actionTitle [{][^}]*font-weight: 800/);

    expect(css).toMatch(
      /[.]actionPrimary [.]actionDescription [{][^}]*var[(]--color-on-home-accent-muted[)]/
    );
  });

  it('keeps the action cards slim: 8px gap, 44px icon tile, 1rem title', () => {
    expect(css).toMatch(/[.]actions [{][^}]*gap: var[(]--spacing-sm[)]/);
    expect(css).toMatch(
      /[.]actionIcon [{][^}]*width: var[(]--size-touch[)][^}]*height: var[(]--size-touch[)]/
    );
    expect(css).toMatch(/[.]actionTitle [{][^}]*font-size: var[(]--font-size-body[)]/);
    expect(css).toMatch(/min-height: var[(]--size-touch-lg[)]/);
  });

  it('tints the secondary icon tile green', () => {
    expect(css).toMatch(
      /[.]actionSecondary [.]actionIcon [{][^}]*var[(]--color-home-accent-tint[)]/
    );
  });

  it('uses 48px step circles, a 12px section label and a gap around the dashed line', () => {
    expect(css).toMatch(/[.]stepIcon [{][^}]*width: 48px[^}]*height: 48px/);
    expect(css).toMatch(/[.]howTitle [{][^}]*font-size: var[(]--font-size-caption[)]/);
    expect(css).toMatch(/[.]step:not[(]:last-child[)]::after [{][^}]*left: calc[(]50% [+] 30px[)]/);
  });

  it('draws the center circle, the center dot and the left penalty box in the pitch', () => {
    renderHomePage();

    const pitch = screen.getByTestId('home-pitch');
    expect(pitch.querySelectorAll('circle')).toHaveLength(2);
    expect(pitch.querySelector('path[data-part="penalty-box"]')).not.toBeNull();
    expect(pitch.querySelector('path[data-part="halfway-line"]')).not.toBeNull();
  });
  describe('account controls (flag auth)', () => {
    const enable = (user: { id: string; name: string } | null) => {
      vi.mocked(flagsApi.fetchFlags).mockResolvedValue({ auth: true });
      vi.mocked(authApi.fetchMe).mockResolvedValue(user);
      vi.mocked(authApi.signInUrl).mockReturnValue('/api/v1/auth/start');
    };

    it('shows no sign-in control while the flag is off', async () => {
      vi.mocked(flagsApi.fetchFlags).mockResolvedValue({ auth: false });
      renderHomePage();
      await waitFor(() => expect(flagsApi.fetchFlags).toHaveBeenCalled());

      expect(screen.queryByRole('link', { name: 'Entrar com Google' })).not.toBeInTheDocument();
      expect(authApi.fetchMe).not.toHaveBeenCalled();
    });

    it('shows no sign-in control when /me fails', async () => {
      vi.mocked(flagsApi.fetchFlags).mockResolvedValue({ auth: true });
      vi.mocked(authApi.fetchMe).mockRejectedValue(new Error('down'));
      renderHomePage();
      await waitFor(() => expect(authApi.fetchMe).toHaveBeenCalled());

      expect(screen.queryByRole('link', { name: 'Entrar com Google' })).not.toBeInTheDocument();
    });

    it('offers sign-in only in the header when anonymous, with no footer', async () => {
      enable(null);
      renderHomePage();

      const link = await screen.findByRole('link', { name: 'Entrar com Google' });
      expect(link).toHaveAttribute('href', '/api/v1/auth/start');
      expect(screen.getAllByRole('link', { name: 'Entrar com Google' })).toHaveLength(1);
      expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
      expect(screen.getByText('FutMeet').compareDocumentPosition(link)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING
      );
    });

    it('shows the account only in the header when signed in, and signs out from its menu', async () => {
      enable({ id: 'u1', name: 'Ana Souza' });
      vi.mocked(authApi.logout).mockResolvedValue(undefined);
      renderHomePage();

      const trigger = await screen.findByRole('button', { name: 'Conta de Ana Souza' });
      expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
      expect(screen.queryByText(/Conectado como/)).not.toBeInTheDocument();

      vi.mocked(authApi.fetchMe).mockResolvedValue(null);
      const user = userEvent.setup();
      await user.click(trigger);
      await user.click(screen.getByRole('menuitem', { name: 'Sair' }));

      expect(authApi.logout).toHaveBeenCalledTimes(1);
      await waitFor(() =>
        expect(screen.getAllByRole('link', { name: 'Entrar com Google' })).toHaveLength(1)
      );
    });
  });

  describe('league card (flag league)', () => {
    const setup = (flags: Record<string, boolean>, user: { id: string; name: string } | null) => {
      vi.mocked(flagsApi.fetchFlags).mockResolvedValue(flags);
      vi.mocked(authApi.fetchMe).mockResolvedValue(user);
      vi.mocked(authApi.signInUrl).mockReturnValue('/api/v1/auth/start');
    };
    const ana = { id: 'u1', name: 'Ana Souza' };
    const card = () => screen.queryByRole('button', { name: 'Iniciar Liga' });

    it('fetches the leagues page code once the card shows, so the next screen opens at once', async () => {
      setup({ auth: true, league: true }, ana);
      renderHomePage();
      await screen.findByRole('button', { name: 'Iniciar Liga' });
      await waitFor(() => expect(leaguesPageLoads.count).toBeGreaterThan(0));
      await waitFor(() => expect(leaguePageLoads.count).toBeGreaterThan(0));
    });

    it('is hidden while the league flag is off', async () => {
      setup({ auth: true, league: false }, ana);
      renderHomePage();
      await screen.findByRole('button', { name: 'Conta de Ana Souza' });
      expect(card()).not.toBeInTheDocument();
    });

    it('is hidden for a signed-out visitor when the auth flag is off', async () => {
      setup({ league: true }, null);
      renderHomePage();
      await waitFor(() => expect(flagsApi.fetchFlags).toHaveBeenCalled());
      expect(card()).not.toBeInTheDocument();
      expect(authApi.fetchMe).not.toHaveBeenCalled();
    });

    it('is hidden when /me fails', async () => {
      vi.mocked(flagsApi.fetchFlags).mockResolvedValue({ auth: true, league: true });
      vi.mocked(authApi.fetchMe).mockRejectedValue(new Error('down'));
      renderHomePage();
      await waitFor(() => expect(authApi.fetchMe).toHaveBeenCalled());
      expect(card()).not.toBeInTheDocument();
    });

    it('describes the league and sits after the two other cards', async () => {
      setup({ auth: true, league: true }, ana);
      renderHomePage();
      const league = await screen.findByRole('button', { name: 'Iniciar Liga' });
      expect(league).toHaveAccessibleDescription('Pelada de toda semana, com histórico.');
      const room = screen.getByRole('button', { name: 'Sala de Espera' });
      expect(room.compareDocumentPosition(league)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('opens the sign-in sheet for a signed-out visitor', async () => {
      setup({ auth: true, league: true }, null);
      const user = userEvent.setup();
      renderHomePage();
      await user.click(await screen.findByRole('button', { name: 'Iniciar Liga' }));
      const dialog = screen.getByRole('dialog', { name: 'Crie a liga do seu grupo' });
      expect(within(dialog).getByRole('link', { name: 'Entrar com Google' })).toHaveAttribute(
        'href',
        '/api/v1/auth/start'
      );
      expect(mockNavigate).not.toHaveBeenCalled();
      await user.click(within(dialog).getByRole('button', { name: 'Agora não' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('goes to /leagues when signed in', async () => {
      setup({ auth: true, league: true }, ana);
      const user = userEvent.setup();
      renderHomePage();
      await user.click(await screen.findByRole('button', { name: 'Iniciar Liga' }));
      expect(mockNavigate).toHaveBeenCalledWith('/leagues');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('spans both columns from tablet width', () => {
      expect(css).toMatch(/[.]actionWide [{][^]*@media \(--tablet\)[^]*grid-column: 1 \/ -1/);
    });
  });
});
