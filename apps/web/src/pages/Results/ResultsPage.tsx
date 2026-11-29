import { useNavigate, useParams } from 'react-router-dom';
import { Layout } from '../../components/Layout';
import { Button } from '../../components/Button';
import { TeamList } from '../../components/TeamList';
import { PageState, NotFoundState } from '../../components/PageState';
import { Alert } from '../../components/Alert';
import { useGame } from '../../hooks/useGame';
import { useCreateGame } from '../../hooks/api/gameHooks';
import { getApiErrorMessage } from '../../utils/apiErrors';
import { isValidGameId } from '../../utils/gameId';
import styles from './ResultsPage.module.css';

const ResultsPage = () => {
  const { gameId } = useParams<{ gameId: string }>();

  if (!gameId || !isValidGameId(gameId)) {
    return <NotFoundState subject="game" />;
  }

  return <ResultsPageContent gameId={gameId} />;
};

interface ResultsPageContentProps {
  gameId: string;
}

const ResultsPageContent = ({ gameId }: ResultsPageContentProps) => {
  const navigate = useNavigate();
  const { teams, players, isLoading, error } = useGame(gameId);
  const createGame = useCreateGame();

  const handleNewGame = () => {
    createGame.mutate(undefined, { onSuccess: (newGameId) => navigate(`/game/${newGameId}`) });
  };

  const handleBackToGame = () => {
    navigate(`/game/${gameId}`);
  };

  if (isLoading || error) {
    return <PageState isLoading={isLoading} error={error} />;
  }

  return (
    <Layout>
      <div className={styles.container}>
        {createGame.error && <Alert variant="error">{getApiErrorMessage(createGame.error)}</Alert>}
        <header className={styles.header}>
          <h1 className={styles.title}>Resultado dos Times</h1>
          <p className={styles.subtitle}>
            {players.length} jogador{players.length === 1 ? '' : 'es'} sorteados em {teams.length}{' '}
            time
            {teams.length === 1 ? '' : 's'}
          </p>
        </header>

        <div role="status" aria-live="polite" aria-atomic="true" className={styles.srOnly}>
          {teams.length > 0
            ? `${teams.length} ${teams.length === 1 ? 'time' : 'times'} pronto${teams.length === 1 ? '' : 's'}`
            : 'Sorteando times...'}
        </div>

        <section className={styles.teamsSection}>
          <TeamList teams={teams} showPlayerActions={false} />
        </section>

        <div className={styles.actions}>
          <Button
            variant="primary"
            size="small"
            onClick={handleNewGame}
            disabled={createGame.isPending}
            className={styles.button}
          >
            Nova Partida
          </Button>
          <Button
            variant="secondary"
            size="small"
            onClick={handleBackToGame}
            className={styles.button}
          >
            Voltar ao Jogo
          </Button>
        </div>
      </div>
    </Layout>
  );
};

export default ResultsPage;
