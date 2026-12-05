import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Shuffle } from 'lucide-react';
import { Layout } from '../../components/Layout';
import { Button } from '../../components/Button';
import { PlayerInput } from '../../components/PlayerInput';
import { PlayerList } from '../../components/PlayerList';
import { PlayersPerTeamStepper } from '../../components/PlayersPerTeamStepper';
import { GameMenu } from '../../components/GameMenu';
import { RoomDetailsSummary } from '../../components/RoomDetailsSummary';
import { Alert } from '../../components/Alert';
import { PageState } from '../../components/PageState';
import { GameNotFound } from '../../components/GameNotFound';
import { GoalkeeperGloveIcon } from '../../components/GoalkeeperGloveIcon';
import type { PlayerRole } from '../../types';
import { useGame } from '../../hooks/useGame';
import { usePlayersPerTeam } from '../../hooks/usePlayersPerTeam';
import { useCreateGame } from '../../hooks/api/gameHooks';
import { getApiErrorMessage, isNotFoundError } from '../../utils/apiErrors';
import { isValidGameId } from '../../utils/gameId';
import { splitGoalkeepers } from '../../utils/roles';
import {
  MAX_PLAYERS_PER_TEAM,
  MIN_PLAYERS_PER_TEAM,
  capacityFullMessage,
  describeCapacity,
  describeTeamSplit,
  describeUnevenSplit,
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
    return <GameNotFound />;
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
    details,
    gameStatus,
    isLoading,
    error,
    actionError,
    addPlayer,
    removePlayer,
    togglePriority,
    setRole,
    reorderPlayers,
    isSettingTeamCount,
    setTeamCount,
    sortTeams,
  } = useGame(gameId);
  const createGame = useCreateGame();
  // Goalkeepers are never shuffled and do not count toward the teams.
  const { goalkeepers, outfield } = splitGoalkeepers(players);
  const { playersPerTeam, setPlayersPerTeam } = usePlayersPerTeam({
    gameId,
    playerCount: outfield.length,
    teamCount,
    maxPlayers: details.maxPlayers,
    setTeamCount,
    enabled: !isLoading && !error && gameStatus !== 'sorting',
  });
  const [leaving, setLeaving] = useState(false);
  const [limitMessage, setLimitMessage] = useState<string | null>(null);
  const maxPlayers = details.maxPlayers;

  const handleAddPlayer = (name: string, role?: PlayerRole) => {
    if (maxPlayers !== null && players.length >= maxPlayers) {
      setLimitMessage(capacityFullMessage(name, maxPlayers));
      return;
    }
    setLimitMessage(null);
    addPlayer(name, role);
  };

  const handleRemovePlayer = (playerId: string) => {
    setLimitMessage(null);
    removePlayer(playerId);
  };

  const handleViewResults = async () => {
    if (outfield.length < teamCount) {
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

  const handleGoHome = () => navigate('/');

  const handleNewGame = () => {
    createGame.mutate(undefined, { onSuccess: (newGameId) => navigate(`/game/${newGameId}`) });
  };

  const split = describeTeamSplit(outfield.length, teamCount, playersPerTeam);
  const unevenHint = describeUnevenSplit(outfield.length, teamCount, playersPerTeam);
  const capacity = describeCapacity(players.length, maxPlayers);
  // The API sorts with the stored team count, so wait for a pending team count update.
  const canSort = split.ready && gameStatus !== 'sorting' && !isSettingTeamCount;
  const shownError = actionError ?? createGame.error;
  const containerClasses = [styles.container, leaving ? styles.leaving : '']
    .filter(Boolean)
    .join(' ');

  if (error && isNotFoundError(error)) {
    return <GameNotFound />;
  }

  if (isLoading || error) {
    return <PageState isLoading={isLoading} error={error} />;
  }

  return (
    <div data-surface="pitch" className={styles.page}>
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
            <GameMenu
              onNewGame={handleNewGame}
              onGoHome={handleGoHome}
              pending={createGame.isPending}
            />
          </header>

          {limitMessage && <Alert variant="warning">{limitMessage}</Alert>}

          <div className={styles.details}>
            <RoomDetailsSummary details={details} />
          </div>

          <div className={styles.aside}>
            <section className={styles.controlCard} aria-labelledby="game-controls-title">
              {capacity && (
                <p
                  className={styles.capacity}
                  data-full={capacity.full ? 'true' : 'false'}
                  aria-label={`Vagas: ${players.length} de ${maxPlayers}`}
                >
                  <span className={styles.capacityCount}>{capacity.label}</span>
                  {capacity.free && <span className={styles.capacityFree}>{capacity.free}</span>}
                </p>
              )}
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
                <span className={styles.splitTotal}>{split.total}</span>
                <span className={styles.splitDetail}>{split.detail}</span>
              </p>
              {unevenHint && (
                <p className={styles.unevenHint} role="status">
                  {unevenHint}
                </p>
              )}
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
              <p className={styles.sortHint}>A ordem da lista define quem joga primeiro.</p>
            </div>
          </div>

          <section className={styles.playerListSection}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>Lista de Jogadores</h2>
              <p className={styles.summaryLine}>
                <span>
                  {outfield.length} {outfield.length === 1 ? 'jogador' : 'jogadores'}
                </span>
                {goalkeepers.length > 0 && (
                  <>
                    <GoalkeeperGloveIcon size={14} strokeWidth={1.75} />
                    <span>
                      {goalkeepers.length} {goalkeepers.length === 1 ? 'goleiro' : 'goleiros'}
                    </span>
                  </>
                )}
              </p>
            </div>
            <PlayerList
              players={players}
              onTogglePriority={togglePriority}
              onSetRole={setRole}
              onRemove={handleRemovePlayer}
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
