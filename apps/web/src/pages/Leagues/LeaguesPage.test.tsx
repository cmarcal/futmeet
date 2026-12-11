import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { createQueryWrapper } from '../../test/queryWrapper';
import { ApiError } from '../../api/client';
import * as authApi from '../../api/auth';
import * as flagsApi from '../../api/flags';
import * as leaguesApi from '../../api/leagues';
import LeaguesPage from './LeaguesPage';
import css from './LeaguesPage.module.css?raw';

vi.mock('../../api/auth');
vi.mock('../../api/flags');
vi.mock('../../api/leagues');

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

const ana = { id: 'u1', name: 'Ana Souza' };
const quinta = {
  id: 'l1',
  name: 'Pelada de quinta',
  createdAt: '2026-12-01T10:00:00Z',
  playerCount: 6,
  placeName: 'Arena Sul',
};
const solo = {
  id: 'l2',
  name: 'Sábado',
  createdAt: '2026-12-02T10:00:00Z',
  playerCount: 1,
  placeName: null,
};
const detail = {
  id: 'l3',
  name: 'Nova',
  createdAt: '2026-12-03T10:00:00Z',
  players: [],
  details: {
    placeName: null,
    mapUrl: null,
    playTime: null,
    costPerPlayerCents: null,
    maxPlayers: null,
  },
};

const allow = (
  flags: Record<string, boolean> = { auth: true, league: true },
  user: typeof ana | null = ana
) => {
  vi.mocked(flagsApi.fetchFlags).mockResolvedValue(flags);
  vi.mocked(authApi.fetchMe).mockResolvedValue(user);
};

const renderPage = (state: unknown = null) => {
  const Wrapper = createQueryWrapper();
  return render(
    <Wrapper>
      <MemoryRouter initialEntries={[{ pathname: '/leagues', state }]}>
        <LeaguesPage />
      </MemoryRouter>
    </Wrapper>
  );
};

const addPlayers = async (user: ReturnType<typeof userEvent.setup>, names: string[]) => {
  const input = await screen.findByLabelText('Nome do jogador');
  for (const name of names) await user.type(input, `${name}{Enter}`);
};

const fill = async (name: string, players: string[] = []) => {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Nome da liga'), name);
  await addPlayers(user, players);
  return user;
};

const submit = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Criar liga' }));

const emptyList = () => vi.mocked(leaguesApi.fetchLeagues).mockResolvedValue([]);
const sentBody = () => vi.mocked(leaguesApi.createLeague).mock.calls[0]?.[0];

beforeEach(() => {
  vi.resetAllMocks();
  mockNavigate.mockReset();
});

describe('LeaguesPage gate', () => {
  it('shows a skeleton while the flags load', () => {
    vi.mocked(flagsApi.fetchFlags).mockReturnValue(new Promise(() => undefined));
    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Carregando');
  });

  it('keeps the page structure while the flags load', () => {
    vi.mocked(flagsApi.fetchFlags).mockReturnValue(new Promise(() => undefined));
    renderPage();
    expect(screen.getByRole('heading', { name: 'Minhas ligas', level: 1 })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Voltar para o início' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Página inicial' })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Nova liga' })).not.toBeInTheDocument();
  });

  it('shows the not-found page when flag league is off', async () => {
    allow({ auth: true, league: false });
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
    expect(leaguesApi.fetchLeagues).not.toHaveBeenCalled();
  });

  it('shows the not-found page when flag auth is off', async () => {
    allow({ league: true });
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
    expect(authApi.fetchMe).not.toHaveBeenCalled();
  });

  it('shows the not-found page for a signed-out visitor', async () => {
    allow({ auth: true, league: true }, null);
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
    expect(leaguesApi.fetchLeagues).not.toHaveBeenCalled();
  });

  it('shows the not-found page when /me fails', async () => {
    vi.mocked(flagsApi.fetchFlags).mockResolvedValue({ auth: true, league: true });
    vi.mocked(authApi.fetchMe).mockRejectedValue(new Error('down'));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
  });
});

describe('LeaguesPage list', () => {
  it('uses the pitch surface with the heading, subtitle and top bar', async () => {
    allow();
    emptyList();
    const { container } = renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Minhas ligas' })).toBeVisible();
    expect(container.querySelector('[data-surface="pitch"]')).not.toBeNull();
    expect(screen.getByText('Jogadores fixos e histórico do seu grupo')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Voltar para o início' })).toHaveAttribute('href', '/');
  });

  it('goes home from the home button', async () => {
    allow();
    emptyList();
    renderPage();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Página inicial' }));
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('shows a loading skeleton for the list', async () => {
    allow();
    vi.mocked(leaguesApi.fetchLeagues).mockReturnValue(new Promise(() => undefined));
    renderPage();
    expect(await screen.findByText('Carregando')).toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    allow();
    emptyList();
    renderPage();
    expect(await screen.findByText('Você ainda não tem ligas.')).toBeVisible();
  });

  it('lists each league as a link with its count and place', async () => {
    allow();
    vi.mocked(leaguesApi.fetchLeagues).mockResolvedValue([quinta, solo]);
    renderPage();
    const first = await screen.findByRole('link', {
      name: 'Pelada de quinta, 6 jogadores · Arena Sul',
    });
    expect(first).toHaveAttribute('href', '/leagues/l1');
    expect(first).toHaveTextContent('6 jogadores · Arena Sul');
    const second = screen.getByRole('link', { name: 'Sábado, 1 jogador' });
    expect(second).toHaveAttribute('href', '/leagues/l2');
    expect(second).not.toHaveTextContent('·');
  });

  it('shows an error with retry and loads again', async () => {
    allow();
    vi.mocked(leaguesApi.fetchLeagues)
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'x'))
      .mockResolvedValueOnce([quinta]);
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Ocorreu um erro de conexão');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('link', { name: /Pelada de quinta/ })).toBeVisible();
  });
});

describe('LeaguesPage new league button', () => {
  const newLeague = () => screen.getByRole('button', { name: 'Nova liga' });

  it('keeps the form closed behind a button above the list when there are leagues', async () => {
    allow();
    vi.mocked(leaguesApi.fetchLeagues).mockResolvedValue([quinta, solo]);
    renderPage();
    const list = await screen.findByRole('list', { name: 'Minhas ligas' });
    expect(newLeague()).toHaveAttribute('aria-expanded', 'false');
    expect(newLeague()).toHaveAttribute('aria-controls', 'new-league-panel');
    expect(screen.queryByLabelText('Nome da liga')).not.toBeInTheDocument();
    expect(
      newLeague().compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('opens the form above the list and closes it again', async () => {
    allow();
    vi.mocked(leaguesApi.fetchLeagues).mockResolvedValue([quinta]);
    renderPage();
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Minhas ligas' });
    await user.click(newLeague());
    expect(newLeague()).toHaveAttribute('aria-expanded', 'true');
    const field = screen.getByLabelText('Nome da liga');
    expect(field.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(newLeague());
    expect(screen.queryByLabelText('Nome da liga')).not.toBeInTheDocument();
  });

  it('opens the form by itself for an owner with no league yet', async () => {
    allow();
    emptyList();
    renderPage();
    expect(await screen.findByLabelText('Nome da liga')).toBeVisible();
    expect(newLeague()).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('LeaguesPage create form', () => {
  it('creates a league, clears the form and shows it in the list', async () => {
    allow();
    vi.mocked(leaguesApi.fetchLeagues).mockResolvedValueOnce([]).mockResolvedValueOnce([quinta]);
    vi.mocked(leaguesApi.createLeague).mockResolvedValue(detail);
    renderPage();
    const user = await fill('  Pelada de quinta ', ['Ana', ' Bruno ']);
    await submit(user);

    expect(await screen.findByRole('link', { name: /Pelada de quinta/ })).toBeVisible();
    expect(sentBody()).toEqual({ name: 'Pelada de quinta', players: ['Ana', 'Bruno'] });
    expect(screen.getByRole('status')).toHaveTextContent('Liga criada.');
    expect(screen.queryByLabelText('Nome da liga')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Nova liga' }));
    expect(screen.getByLabelText('Nome da liga')).toHaveValue('');
    expect(screen.getByText('Jogadores fixos (0)')).toBeVisible();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('omits players and details when none were given', async () => {
    allow();
    emptyList();
    vi.mocked(leaguesApi.createLeague).mockResolvedValue(detail);
    renderPage();
    await submit(await fill('Nova'));
    await waitFor(() => expect(leaguesApi.createLeague).toHaveBeenCalled());
    expect(sentBody()).toEqual({ name: 'Nova' });
  });

  it('asks for a name', async () => {
    allow();
    emptyList();
    renderPage();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Criar liga' }));
    expect(await screen.findByText('Dê um nome à liga.')).toBeVisible();
    expect(screen.getByLabelText('Nome da liga')).toBeInvalid();
    expect(leaguesApi.createLeague).not.toHaveBeenCalled();
  });

  it('shows the duplicate-name message on a server 409', async () => {
    allow();
    emptyList();
    vi.mocked(leaguesApi.createLeague).mockRejectedValue(
      new ApiError(409, 'LEAGUE_PLAYER_NAME_TAKEN', 'dup')
    );
    renderPage();
    await submit(await fill('Nova', ['Ana']));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Já existe um jogador com esse nome. Use um sobrenome ou inicial para diferenciar.'
    );
    expect(screen.getByLabelText('Nome da liga')).toHaveValue('Nova');
  });

  it('shows the validation text on a server 400', async () => {
    allow();
    emptyList();
    vi.mocked(leaguesApi.createLeague).mockRejectedValue(
      new ApiError(400, 'VALIDATION_ERROR', 'bad')
    );
    renderPage();
    await submit(await fill('Nova'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Verifique o nome da liga e os nomes dos jogadores.'
    );
  });

  it('shows the generic message for another server error', async () => {
    allow();
    emptyList();
    vi.mocked(leaguesApi.createLeague).mockRejectedValue(new ApiError(500, 'X', 'boom'));
    renderPage();
    await submit(await fill('Nova'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo deu errado');
  });

  it('disables the submit button while creating', async () => {
    allow();
    emptyList();
    vi.mocked(leaguesApi.createLeague).mockReturnValue(new Promise(() => undefined));
    renderPage();
    await submit(await fill('Nova'));
    expect(await screen.findByRole('button', { name: 'Criar liga' })).toBeDisabled();
  });
});

describe('LeaguesPage fixed players', () => {
  it('adds players one by one with Enter and the button, with a count', async () => {
    allow();
    emptyList();
    renderPage();
    const user = userEvent.setup();
    const input = await screen.findByLabelText('Nome do jogador');
    await user.type(input, 'Ana{Enter}');
    expect(input).toHaveFocus();
    await user.type(input, 'Bruno');
    await user.click(screen.getByRole('button', { name: 'Adicionar jogador' }));
    expect(screen.getByText('Jogadores fixos (2)')).toBeVisible();
    const list = screen.getByRole('list', { name: /Jogadores fixos/ });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['Ana', 'Bruno']);
  });

  it('hides the position selector', async () => {
    allow();
    emptyList();
    renderPage();
    await screen.findByLabelText('Nome do jogador');
    expect(screen.queryByText('Posição')).not.toBeInTheDocument();
  });

  it('asks for a player name when the input is empty', async () => {
    allow();
    emptyList();
    renderPage();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Adicionar jogador' }));
    expect(await screen.findByText('Digite o nome do jogador.')).toBeVisible();
  });

  it('removes a player', async () => {
    allow();
    emptyList();
    renderPage();
    const user = userEvent.setup();
    await addPlayers(user, ['Ana', 'Bruno']);
    await user.click(screen.getByRole('button', { name: 'Remover Ana' }));
    expect(screen.getByText('Jogadores fixos (1)')).toBeVisible();
    expect(screen.queryByText('Ana')).not.toBeInTheDocument();
    expect(screen.getByText('Bruno')).toBeVisible();
  });

  it('catches a duplicate player ignoring case and keeps the list', async () => {
    allow();
    emptyList();
    renderPage();
    await addPlayers(userEvent.setup(), ['Ana', 'ana']);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '"ana" já foi adicionado. Use "Lucas S." para diferenciar.'
    );
    expect(screen.getByText('Jogadores fixos (1)')).toBeVisible();
  });

  it('stops at 30 players', async () => {
    allow();
    emptyList();
    renderPage();
    const names = Array.from({ length: 31 }, (_, index) => `J${index}`);
    await addPlayers(userEvent.setup(), names);
    expect(await screen.findByText('No máximo 30 jogadores fixos.')).toBeVisible();
    expect(screen.getByText('Jogadores fixos (30)')).toBeVisible();
  });
});

describe('LeaguesPage details', () => {
  const toggle = () => screen.getByRole('button', { name: 'Detalhes da liga, opcional' });

  it('starts collapsed with the optional hint and expands on click', async () => {
    allow();
    emptyList();
    renderPage();
    const user = userEvent.setup();
    await screen.findByLabelText('Nome da liga');
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(toggle()).toHaveTextContent('opcional');
    expect(screen.queryByLabelText('Local')).not.toBeInTheDocument();

    await user.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    for (const label of [
      'Horário',
      'Valor por jogador (R$)',
      'Local',
      'Endereço ou link do mapa',
      'Máximo de jogadores',
    ]) {
      expect(screen.getByLabelText(label)).toBeVisible();
    }
    expect(
      screen.getByText(
        'Cada rodada nova já abre a sala com esses dados. A data você escolhe na sala.'
      )
    ).toBeVisible();

    await user.click(toggle());
    expect(screen.queryByLabelText('Local')).not.toBeInTheDocument();
  });

  it('sends the filled details with the value converted to cents', async () => {
    allow();
    emptyList();
    vi.mocked(leaguesApi.createLeague).mockResolvedValue(detail);
    renderPage();
    const user = await fill('Quinta', ['Ana']);
    await user.click(toggle());
    await user.type(screen.getByLabelText('Horário'), '20:30');
    await user.type(screen.getByLabelText('Valor por jogador (R$)'), '12,50');
    await user.type(screen.getByLabelText('Local'), 'Arena Sul');
    await user.type(screen.getByLabelText('Máximo de jogadores'), '14');
    await submit(user);
    await waitFor(() => expect(leaguesApi.createLeague).toHaveBeenCalled());
    expect(sentBody()).toEqual({
      name: 'Quinta',
      players: ['Ana'],
      details: {
        playTime: '20:30',
        costPerPlayerCents: 1250,
        placeName: 'Arena Sul',
        maxPlayers: 14,
      },
    });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Nova liga' })).toHaveAttribute(
        'aria-expanded',
        'false'
      )
    );
    expect(screen.queryByLabelText('Local')).not.toBeInTheDocument();
  });

  it('keeps details that were typed while the section is collapsed again', async () => {
    allow();
    emptyList();
    vi.mocked(leaguesApi.createLeague).mockResolvedValue(detail);
    renderPage();
    const user = await fill('Quinta');
    await user.click(toggle());
    await user.type(screen.getByLabelText('Local'), 'Arena');
    await user.click(toggle());
    await submit(user);
    await waitFor(() => expect(leaguesApi.createLeague).toHaveBeenCalled());
    expect(sentBody()).toEqual({ name: 'Quinta', details: { placeName: 'Arena' } });
  });

  it('reports an invalid value and does not send', async () => {
    allow();
    emptyList();
    renderPage();
    const user = await fill('Quinta');
    await user.click(toggle());
    await user.type(screen.getByLabelText('Valor por jogador (R$)'), '12,345');
    await user.type(screen.getByLabelText('Máximo de jogadores'), '1');
    await submit(user);
    expect(await screen.findByText(/Valor inválido/)).toBeVisible();
    expect(screen.getByText(/de 2 a 100/)).toBeVisible();
    expect(screen.getByLabelText('Valor por jogador (R$)')).toBeInvalid();
    expect(leaguesApi.createLeague).not.toHaveBeenCalled();
  });

  it('puts time and value side by side and uses tokens only', () => {
    expect(css).toMatch(/[.]row [{][^}]*grid-template-columns: 1fr 1fr/);
    expect(css).toMatch(/[.]page [{][^}]*var[(]--color-background-glow[)]/);
    expect(css).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });
});

describe('LeaguesPage deleted notice', () => {
  beforeEach(() => {
    allow();
    vi.mocked(leaguesApi.fetchLeagues).mockResolvedValue([]);
  });

  it('shows the deleted league once and clears it from the navigation state', async () => {
    renderPage({ deleted: 'Pelada de quinta' });
    expect(await screen.findByText('Liga "Pelada de quinta" excluída.')).toHaveAttribute(
      'role',
      'status'
    );
    expect(mockNavigate).toHaveBeenCalledWith('/leagues', { replace: true, state: null });
  });

  it('shows no notice and keeps the history alone without a deleted league', async () => {
    renderPage();
    await screen.findByText('Você ainda não tem ligas.');
    expect(screen.queryByText(/excluída/)).not.toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('ignores a state that is not a name', async () => {
    renderPage({ deleted: 5 });
    await screen.findByText('Você ainda não tem ligas.');
    expect(screen.queryByText(/excluída/)).not.toBeInTheDocument();
  });
});
