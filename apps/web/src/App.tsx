import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoadingSpinner } from './components/LoadingSpinner';
import { PageNotFound } from './components/PageNotFound';
import { ScrollToTop } from './components/ScrollToTop';

const HomePage = lazy(() => import('./pages/Home/HomePage'));
const GamePage = lazy(() => import('./pages/Game/GamePage'));
const ResultsPage = lazy(() => import('./pages/Results/ResultsPage'));
const LeaguesPage = lazy(() => import('./pages/Leagues/LeaguesPage'));
const LeaguePage = lazy(() => import('./pages/League/LeaguePage'));
const LeagueAveragesPage = lazy(() => import('./pages/LeagueAverages/LeagueAveragesPage'));
const LeagueScoresPage = lazy(() => import('./pages/LeagueScores/LeagueScoresPage'));
const SharedLeaguePage = lazy(() => import('./pages/SharedLeague/SharedLeaguePage'));
const WaitingRoomPage = lazy(() => import('./pages/WaitingRoom/WaitingRoomPage'));

const App = () => {
  return (
    <ErrorBoundary>
      <ScrollToTop />
      <Suspense fallback={<LoadingSpinner />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/game/:gameId" element={<GamePage />} />
          <Route path="/results/:gameId" element={<ResultsPage />} />
          <Route path="/waiting-room/:roomId" element={<WaitingRoomPage />} />
          <Route path="/leagues" element={<LeaguesPage />} />
          <Route path="/leagues/:leagueId" element={<LeaguePage />} />
          <Route path="/leagues/:leagueId/averages" element={<LeagueAveragesPage />} />
          <Route path="/leagues/:leagueId/rounds/:roundId/scores" element={<LeagueScoresPage />} />
          <Route path="/shared/:token" element={<SharedLeaguePage />} />
          <Route path="*" element={<PageNotFound />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
};

export default App;
