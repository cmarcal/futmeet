import { useNavigate, useParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { Layout } from '../../components/Layout';
import { Button } from '../../components/Button';
import { TeamList } from '../../components/TeamList';
import { PageState } from '../../components/PageState';
import { GameNotFound } from '../../components/GameNotFound';
import { Alert } from '../../components/Alert';
import { ShareBar } from '../../components/ShareBar';
import { useToast } from '../../components/Toast';
import { formatResultText } from '../../utils/shareResult';
import { useGame } from '../../hooks/useGame';
import { useCreateGame } from '../../hooks/api/gameHooks';
import { readPlayersPerTeam } from '../../hooks/usePlayersPerTeam';
import { getApiErrorMessage, isNotFoundError } from '../../utils/apiErrors';
import { isValidGameId } from '../../utils/gameId';
import styles from './ResultsPage.module.css';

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
  const { teams, players, isLoading, error, actionError, gameStatus, sortTeams } = useGame(gameId);
  const { showToast } = useToast();
  const createGame = useCreateGame();

  const handleNewGame = () => {
    createGame.mutate(undefined, { onSuccess: (newGameId) => navigate(`/game/${newGameId}`) });
  };

  const handleResort = () => {
    sortTeams(readPlayersPerTeam(gameId)).then(
      () => showToast({ message: 'Times sorteados de novo' }),
      () => undefined
    );
  };

  const handleBackToGame = () => {
    navigate(`/game/${gameId}`);
  };

  const isSorting = gameStatus === 'sorting';
  const shownError = actionError ?? createGame.error;

  if (error && isNotFoundError(error)) {
    return <GameNotFound />;
  }

  if (isLoading || error) {
    return <PageState isLoading={isLoading} error={error} />;
  }

  return (
    <Layout width="wide">
      <div className={styles.container}>
        {shownError && <Alert variant="error">{getApiErrorMessage(shownError)}</Alert>}
        <header className={styles.header}>
          <h1 className={styles.title}>Resultado dos Times</h1>
          <p className={styles.subtitle}>
            {players.length} jogador{players.length === 1 ? '' : 'es'} sorteados em {teams.length}{' '}
            time
            {teams.length === 1 ? '' : 's'}
          </p>
        </header>

        <ShareBar text={formatResultText(teams)} />

        <div role="status" aria-live="polite" aria-atomic="true" className={styles.srOnly}>
          {teams.length > 0
            ? `${teams.length} ${teams.length === 1 ? 'time' : 'times'} pronto${teams.length === 1 ? '' : 's'}`
            : 'Sorteando times...'}
        </div>

        <section className={styles.teamsSection}>
          <TeamList teams={teams} />
        </section>

        <div className={styles.actions}>
          <Button
            variant="secondary"
            onClick={handleResort}
            disabled={isSorting || teams.length === 0}
            className={styles.button}
          >
            <RefreshCw size={18} aria-hidden="true" />
            {isSorting ? 'Sorteando...' : 'Sortear de novo'}
          </Button>
          <Button variant="secondary" onClick={handleBackToGame} className={styles.button}>
            Voltar ao Jogo
          </Button>
        </div>
        <button
          type="button"
          className={styles.newGame}
          onClick={handleNewGame}
          disabled={createGame.isPending}
        >
          Nova Partida
        </button>
      </div>
    </Layout>
  );
};

export default ResultsPage;
