import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

vi.mock('./pages/Home/HomePage', () => ({ default: () => <div>Home page</div> }));
vi.mock('./pages/Game/GamePage', () => ({ default: () => <div>Game page</div> }));
vi.mock('./pages/Results/ResultsPage', () => ({ default: () => <div>Results page</div> }));
vi.mock('./pages/Leagues/LeaguesPage', () => ({ default: () => <div>Leagues page</div> }));
vi.mock('./pages/League/LeaguePage', () => ({ default: () => <div>League page</div> }));
vi.mock('./pages/LeagueAverages/LeagueAveragesPage', () => ({
  default: () => <div>League averages page</div>,
}));
vi.mock('./pages/LeagueScores/LeagueScoresPage', () => ({
  default: () => <div>League scores page</div>,
}));
vi.mock('./pages/SharedLeague/SharedLeaguePage', () => ({
  default: () => <div>Shared league page</div>,
}));
vi.mock('./pages/WaitingRoom/WaitingRoomPage', () => ({
  default: () => <div>Waiting room page</div>,
}));

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );

describe('App routes', () => {
  it('renders the home page at /', async () => {
    renderAt('/');
    expect(await screen.findByText('Home page')).toBeInTheDocument();
  });

  it('renders the game page at /game/:gameId', async () => {
    renderAt('/game/abc');
    expect(await screen.findByText('Game page')).toBeInTheDocument();
  });

  it('renders the results page at /results/:gameId', async () => {
    renderAt('/results/abc');
    expect(await screen.findByText('Results page')).toBeInTheDocument();
  });

  it('renders the waiting room page at /waiting-room/:roomId', async () => {
    renderAt('/waiting-room/abc');
    expect(await screen.findByText('Waiting room page')).toBeInTheDocument();
  });

  it('renders the leagues page at /leagues', async () => {
    renderAt('/leagues');
    expect(await screen.findByText('Leagues page')).toBeInTheDocument();
  });

  it('renders the league page at /leagues/:leagueId', async () => {
    renderAt('/leagues/abc');
    expect(await screen.findByText('League page')).toBeInTheDocument();
  });

  it('renders the averages page at /leagues/:leagueId/averages', async () => {
    renderAt('/leagues/abc/averages');
    expect(await screen.findByText('League averages page')).toBeInTheDocument();
  });

  it('renders the scores page at /leagues/:leagueId/rounds/:roundId/scores', async () => {
    renderAt('/leagues/abc/rounds/r1/scores');
    expect(await screen.findByText('League scores page')).toBeInTheDocument();
  });

  it('starts every page at the top', async () => {
    vi.mocked(window.scrollTo).mockClear();
    renderAt('/leagues/abc/rounds/r1/scores');
    await screen.findByText('League scores page');
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('renders the shared stats page at /shared/:token', async () => {
    renderAt('/shared/abc');
    expect(await screen.findByText('Shared league page')).toBeInTheDocument();
  });

  it('shows the not found page for an unknown path', async () => {
    renderAt('/does-not-exist');
    expect(
      await screen.findByRole('heading', { name: 'Página não encontrada' })
    ).toBeInTheDocument();
    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.queryByText('Home page')).not.toBeInTheDocument();
  });

  it('shows the not found page for an unknown nested path', async () => {
    renderAt('/game/abc/extra');
    expect(
      await screen.findByRole('heading', { name: 'Página não encontrada' })
    ).toBeInTheDocument();
  });
});
