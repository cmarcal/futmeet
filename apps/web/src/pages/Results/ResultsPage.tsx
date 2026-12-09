import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, House, RefreshCw } from 'lucide-react';
import { Layout } from '../../components/Layout';
import { TeamList } from '../../components/TeamList';
import { GoalkeeperList } from '../../components/GoalkeeperList';
import { PageState } from '../../components/PageState';
import { GameNotFound } from '../../components/GameNotFound';
import { Alert } from '../../components/Alert';
import { ShareBar } from '../../components/ShareBar';
import { RoomDetailsSummary } from '../../components/RoomDetailsSummary';
import { useToast } from '../../components/Toast';
import { formatResultText } from '../../utils/shareResult';
import { splitGoalkeepers } from '../../utils/roles';
import { useGame } from '../../hooks/useGame';
import { useCreateGame } from '../../hooks/api/gameHooks';
import { useMeQuery } from '../../hooks/api/authHooks';
import { useLeagueOfRoom } from '../../hooks/api/leagueHooks';
import { useFlag } from '../../hooks/useFlag';
import { readPlayersPerTeam } from '../../hooks/usePlayersPerTeam';
import { getApiErrorMessage, isNotFoundError } from '../../utils/apiErrors';
import { isValidGameId } from '../../utils/gameId';
import styles from './ResultsPage.module.css';

/** Paints the whole document dark while the results are on screen, so the background
 * also covers the scrolled area below the first screen. */
const DarkDocument = () => {
  useEffect(() => {
    document.documentElement.classList.add(styles.documentRoot);
    document.body.classList.add(styles.documentBody);
    return () => {
      document.documentElement.classList.remove(styles.documentRoot);
      document.body.classList.remove(styles.documentBody);
    };
  }, []);

  return null;
};

const ResultsPage = () => {
  const { gameId } = useParams<{ gameId: string }>();

  if (!gameId || !isValidGameId(gameId)) {
    return <GameNotFound />;
  }

  return <ResultsPageContent gameId={gameId} />;
};

interface ResultsPageContentProps {
  gameId: string;
}

const ResultsPageContent = ({ gameId }: ResultsPageContentProps) => {
  const navigate = useNavigate();
  const { teams, players, details, roomId, isLoading, error, actionError, gameStatus, sortTeams } =
    useGame(gameId);
  const leagueOn = useFlag('league');
  const authOn = useFlag('auth');
  const me = useMeQuery(authOn);
  const leagueOfRoom = useLeagueOfRoom(roomId, leagueOn && me.isSuccess);
  const { showToast } = useToast();
  const createGame = useCreateGame();

  const handleNewGame = () => {
    createGame.mutate(undefined, { onSuccess: (newGameId) => navigate(`/game/${newGameId}`) });
  };

  const handleResort = () => {
    sortTeams(readPlayersPerTeam(gameId, details.maxPlayers)).then(
      () => showToast({ message: 'Times sorteados de novo' }),
      () => undefined
    );
  };

  const handleHome = () => {
    navigate('/');
  };

  const handleBackToGame = () => {
    navigate(`/game/${gameId}`);
  };

  const { goalkeepers, outfield } = splitGoalkeepers(players);
  const isSorting = gameStatus === 'sorting';
  const shownError = actionError ?? createGame.error;

  if (error && isNotFoundError(error)) {
    return <GameNotFound />;
  }

  if (isLoading || error) {
    return <PageState isLoading={isLoading} error={error} />;
  }

  return (
    <Layout width="wide" className={styles.page}>
      <DarkDocument />
      <div className={styles.container}>
        <nav className={styles.topBar} aria-label="Navegação">
          {leagueOfRoom.data && (
            <Link
              to={`/leagues/${leagueOfRoom.data.leagueId}`}
              className={styles.backLink}
              aria-label="Voltar para a liga"
              tabIndex={0}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Voltar para a liga</span>
            </Link>
          )}
          <button
            type="button"
            className={styles.homeButton}
            onClick={handleHome}
            aria-label="Página inicial"
            tabIndex={0}
          >
            <House size={16} aria-hidden="true" />
          </button>
        </nav>
        {shownError && <Alert variant="error">{getApiErrorMessage(shownError)}</Alert>}
        <header className={styles.header}>
          <h1 className={styles.title}>Resultado dos Times</h1>
          <p className={styles.subtitle}>
            {outfield.length} jogador{outfield.length === 1 ? '' : 'es'} sorteados em {teams.length}{' '}
            time
            {teams.length === 1 ? '' : 's'}
          </p>
        </header>

        <div data-surface="pitch" className={styles.details}>
          <RoomDetailsSummary details={details} />
        </div>

        <ShareBar text={formatResultText(teams, details, globalThis.location.href, goalkeepers)} />

        <p className={styles.status} role="status" aria-live="polite" aria-atomic="true">
          <Check size={16} aria-hidden="true" />
          {teams.length > 0
            ? `${teams.length} ${teams.length === 1 ? 'time' : 'times'} pronto${teams.length === 1 ? '' : 's'}`
            : 'Sorteando times...'}
        </p>

        <section className={styles.teamsSection}>
          <TeamList teams={teams}>
            <GoalkeeperList goalkeepers={goalkeepers} />
          </TeamList>
        </section>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.resort}
            onClick={handleResort}
            disabled={isSorting || teams.length === 0}
          >
            <RefreshCw size={20} aria-hidden="true" />
            {isSorting ? 'Sorteando...' : 'Sortear de novo'}
          </button>
          <button type="button" className={styles.secondary} onClick={handleBackToGame}>
            Voltar ao Jogo
          </button>
          <button
            type="button"
            className={styles.secondary}
            onClick={handleNewGame}
            disabled={createGame.isPending}
          >
            Nova Partida
          </button>
        </div>
      </div>
    </Layout>
  );
};

export default ResultsPage;
