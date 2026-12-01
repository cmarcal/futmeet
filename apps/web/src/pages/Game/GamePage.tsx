import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Shuffle, Star } from 'lucide-react';
import { Layout } from '../../components/Layout';
import { Button } from '../../components/Button';
import { PlayerInput } from '../../components/PlayerInput';
import { PlayerList } from '../../components/PlayerList';
import { PlayersPerTeamStepper } from '../../components/PlayersPerTeamStepper';
import { GameMenu } from '../../components/GameMenu';
import { Alert } from '../../components/Alert';
import { PageState, NotFoundState } from '../../components/PageState';
import { useGame } from '../../hooks/useGame';
import { usePlayersPerTeam } from '../../hooks/usePlayersPerTeam';
import { useCreateGame } from '../../hooks/api/gameHooks';
import { getApiErrorMessage } from '../../utils/apiErrors';
import { isValidGameId } from '../../utils/gameId';
import {
  MAX_PLAYERS_PER_TEAM,
  MIN_PLAYERS_PER_TEAM,
  describeTeamSplit,
} from '../../utils/teamSplit';
import styles from './GamePage.module.css';

const LEAVE_MS = 180;

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const GamePage = () => {
  const { gameId } = useParams<{ gameId: string }>();

  if (!gameId || !isValidGameId(gameId)) {
    return <NotFoundState subject="game" />;
  }

  return <GamePageContent gameId={gameId} />;
};

interface GamePageContentProps {
  gameId: string;
}

const GamePageContent = ({ gameId }: GamePageContentProps) => {
  const navigate = useNavigate();
  const {
    players,
    teamCount,
    gameStatus,
    isLoading,
    error,
    actionError,
    addPlayer,
    removePlayer,
    togglePriority,
    reorderPlayers,
    isSettingTeamCount,
    setTeamCount,
    sortTeams,
  } = useGame(gameId);
  const createGame = useCreateGame();
  const { playersPerTeam, setPlayersPerTeam } = usePlayersPerTeam({
    gameId,
    playerCount: players.length,
    teamCount,
    setTeamCount,
    enabled: !isLoading && !error && gameStatus !== 'sorting',
  });
  const [leaving, setLeaving] = useState(false);

  const handleAddPlayer = (name: string) => {
    addPlayer(name);
  };

  const handleViewResults = async () => {
    if (players.length < teamCount) {
      return;
    }
    const sorted = await sortTeams(playersPerTeam).then(
      () => true,
      () => false
    );
    if (!sorted) return;
    if (!prefersReducedMotion()) {
      setLeaving(true);
      await wait(LEAVE_MS);
    }
    navigate(`/results/${gameId}`);
  };

  const handleNewGame = () => {
    createGame.mutate(undefined, { onSuccess: (newGameId) => navigate(`/game/${newGameId}`) });
  };

  const split = describeTeamSplit(players.length, teamCount, playersPerTeam);
  const priorityCount = players.filter((p) => p.priority).length;
  // The API sorts with the stored team count, so wait for a pending team count update.
  const canSort = split.ready && gameStatus !== 'sorting' && !isSettingTeamCount;
  const shownError = actionError ?? createGame.error;
  const containerClasses = [styles.container, leaving ? styles.leaving : '']
    .filter(Boolean)
    .join(' ');

  if (isLoading || error) {
    return <PageState isLoading={isLoading} error={error} />;
  }

  return (
    <div data-theme="pitch" className={styles.page}>
      <Layout width="wide" className={styles.layout}>
        <div className={containerClasses}>
          {shownError && <Alert variant="error">{getApiErrorMessage(shownError)}</Alert>}
          <header className={styles.header}>
            <div className={styles.heading}>
              <h1 className={styles.title}>Jogadores</h1>
              <h2 id="game-controls-title" className={styles.subtitle}>
                Adicionar jogadores e definir times
              </h2>
            </div>
            <GameMenu onNewGame={handleNewGame} pending={createGame.isPending} />
          </header>

          <div className={styles.aside}>
            <section className={styles.controlCard} aria-labelledby="game-controls-title">
              <PlayerInput
                onSubmit={handleAddPlayer}
                disabled={gameStatus === 'sorting'}
                placeholder="Digite o nome do jogador..."
              />
              <PlayersPerTeamStepper
                value={playersPerTeam}
                onChange={setPlayersPerTeam}
                min={MIN_PLAYERS_PER_TEAM}
                max={MAX_PLAYERS_PER_TEAM}
                disabled={gameStatus === 'sorting'}
              />
              <p
                role="status"
                aria-live="polite"
                aria-atomic="true"
                className={[styles.split, split.ready ? '' : styles.splitPending]
                  .filter(Boolean)
                  .join(' ')}
              >
                {split.summary}
              </p>
            </section>

            <div className={styles.actionBar}>
              <Button
                variant="primary"
                size="medium"
                onClick={handleViewResults}
                disabled={!canSort}
                className={styles.sortButton}
              >
                <Shuffle size={18} aria-hidden="true" />
                Sortear Times
              </Button>
            </div>
          </div>

          <section className={styles.playerListSection}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>Lista de Jogadores</h2>
              <p className={styles.summaryLine}>
                <span>
                  {players.length} {players.length === 1 ? 'jogador' : 'jogadores'}
                </span>
                {priorityCount > 0 && (
                  <span
                    className={styles.priorityChip}
                    role="img"
                    aria-label={`${priorityCount} com prioridade`}
                  >
                    <Star size={14} aria-hidden="true" />
                    {priorityCount}
                  </span>
                )}
              </p>
            </div>
            <PlayerList
              players={players}
              onTogglePriority={togglePriority}
              onRemove={removePlayer}
              onReorder={reorderPlayers}
              showActions={gameStatus !== 'sorting'}
              emptyMessage="Nenhum jogador ainda"
            />
          </section>
        </div>
      </Layout>
    </div>
  );
};

export default GamePage;
