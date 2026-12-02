import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, House } from 'lucide-react';
import { Layout } from '../../components/Layout';
import { Button } from '../../components/Button';
import { PlayerInput } from '../../components/PlayerInput';
import { PlayerList } from '../../components/PlayerList';
import { PlayerStatistics } from '../../components/PlayerStatistics';
import { ShareSection } from '../../components/ShareSection';
import { Alert } from '../../components/Alert';
import { RoomAlreadyStarted } from '../../components/RoomAlreadyStarted';
import { PageState, NotFoundState } from '../../components/PageState';
import { getApiErrorMessage } from '../../utils/apiErrors';
import { useWaitingRoom } from '../../hooks/useWaitingRoom';
import { isValidGameId } from '../../utils/gameId';
import { buildWhatsAppUrl } from '../../utils/shareResult';
import styles from './WaitingRoomPage.module.css';

const WaitingRoomPage = () => {
  const { roomId } = useParams<{ roomId: string }>();

  if (!roomId || !isValidGameId(roomId)) {
    return <NotFoundState subject="room" />;
  }

  return <WaitingRoomContent roomId={roomId} />;
};

interface WaitingRoomContentProps {
  roomId: string;
}

const WaitingRoomContent = ({ roomId }: WaitingRoomContentProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    players,
    isLoading,
    error,
    actionError,
    isStarting,
    isRoomStarted,
    startedGameId,
    addPlayer,
    removePlayer,
    togglePriority,
    reorderPlayers,
    clearWaitingRoom,
    startGame,
  } = useWaitingRoom(roomId);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const canStart = players.length >= 2;

  const handleAddPlayer = (name: string) => {
    addPlayer(name);
  };

  const handleStartGame = async () => {
    if (!canStart || isStarting) return;
    const gameId = await startGame().catch(() => null);
    if (gameId) navigate(`/game/${gameId}`);
  };

  const handleShareWhatsApp = async () => {
    const url = globalThis.location.href;
    const playerLabel = players.length === 1 ? 'confirmado' : 'confirmados';

    const lines: string[] = ['FutMeet - Sala de Espera', ''];
    if (players.length > 0) {
      players.forEach((p, i) => {
        lines.push(`${i + 1}. ${p.name}${p.priority ? ' (prioridade)' : ''}`);
      });
      lines.push('', `${players.length} ${playerLabel}`, '');
    }
    lines.push('Adicione seu nome e confirme sua presença:', url);

    const shareText = lines.join('\n');

    const isMobile = /Android|iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent ?? '');
    if (isMobile && globalThis.navigator?.share) {
      const shared = await globalThis.navigator
        .share({ text: shareText })
        .then(() => true)
        .catch(() => false);
      if (shared) return;
    }

    globalThis.open(buildWhatsAppUrl(shareText), '_blank', 'noopener,noreferrer');
  };

  const handleClearRequest = () => {
    setShowClearConfirm(true);
  };

  const handleClearConfirm = () => {
    clearWaitingRoom();
    setShowClearConfirm(false);
  };

  const handleClearCancel = () => {
    setShowClearConfirm(false);
  };

  const handleBack = () => {
    navigate('/');
  };

  const handleGoBack = () => {
    const canGoBack = location.key !== 'default';
    if (canGoBack) navigate(-1);
    else navigate('/');
  };

  if (isLoading || error) {
    return <PageState isLoading={isLoading} error={error} subject="room" />;
  }

  if (isRoomStarted) {
    // After a rejected action the game id arrives with the next room read.
    if (!startedGameId) return <PageState isLoading error={null} subject="room" />;
    return <RoomAlreadyStarted gameId={startedGameId} />;
  }

  return (
    <div className={styles.page} data-surface="pitch">
      <Layout width="narrow" className={styles.layout}>
        <div className={styles.container}>
          {actionError && <Alert variant="error">{getApiErrorMessage(actionError)}</Alert>}
          <nav className={styles.topBar} aria-label="Navegação">
            <button
              type="button"
              className={styles.backLink}
              onClick={handleGoBack}
              aria-label="Voltar"
            >
              <ArrowLeft size={20} aria-hidden="true" />
              <span>Voltar</span>
            </button>
            <Button
              variant="secondary"
              size="compact"
              onClick={handleBack}
              className={styles.homeButton}
              aria-label="Voltar para página inicial"
            >
              <House size={16} aria-hidden="true" />
              <span>Início</span>
            </Button>
          </nav>

          <header className={styles.header}>
            <h1 className={styles.title}>Sala de Espera</h1>
            <p className={styles.subtitle}>Adicione jogadores antes do dia do jogo</p>
          </header>

          <section className={styles.addPlayerSection} aria-label="Adicionar jogador">
            <PlayerInput onSubmit={handleAddPlayer} placeholder="Nome do jogador..." />
          </section>

          <ShareSection onShareWhatsApp={handleShareWhatsApp} />

          {showClearConfirm && (
            <Alert variant="warning" className={styles.clearConfirmAlert}>
              <div className={styles.clearConfirmContent}>
                <span>Remover todos os jogadores da lista?</span>
                <div className={styles.clearConfirmActions}>
                  <Button variant="secondary" size="small" onClick={handleClearCancel}>
                    Cancelar
                  </Button>
                  <Button variant="primary" size="small" onClick={handleClearConfirm}>
                    Remover todos
                  </Button>
                </div>
              </div>
            </Alert>
          )}

          <output aria-live="polite" aria-atomic="true" className={styles.srOnly}>
            {players.length} {players.length === 1 ? 'jogador' : 'jogadores'} na sala de espera
          </output>

          <section className={styles.playerListSection} aria-label="Lista de jogadores">
            <h2 className={styles.srOnly}>Lista de Jogadores</h2>
            <div className={styles.sectionHeader}>
              <PlayerStatistics players={players} />
              {players.length > 0 && (
                <button
                  type="button"
                  className={styles.clearButton}
                  onClick={handleClearRequest}
                  aria-label="Limpar lista de jogadores"
                >
                  Limpar lista
                </button>
              )}
            </div>
            <PlayerList
              players={players}
              onTogglePriority={togglePriority}
              onRemove={removePlayer}
              onReorder={reorderPlayers}
              showActions
              emptyMessage="Nenhum jogador ainda"
              emptySubMessage="Digite um nome acima e aperte Enter."
            />
          </section>

          <section className={styles.actionsSection} aria-label="Ações">
            <p
              id="start-game-hint"
              className={styles.startHint}
              data-ready={canStart ? 'true' : 'false'}
            >
              {canStart ? `${players.length} jogadores prontos` : 'Mínimo de 2 jogadores'}
            </p>
            <Button
              variant="primary"
              size="medium"
              onClick={handleStartGame}
              disabled={!canStart || isStarting}
              className={styles.startGameButton}
              aria-label="Criar partida com os jogadores da sala de espera"
              aria-describedby="start-game-hint"
            >
              Criar Partida
            </Button>
          </section>
        </div>
      </Layout>
    </div>
  );
};

export default WaitingRoomPage;
