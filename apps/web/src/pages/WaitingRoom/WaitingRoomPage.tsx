import { useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarPlus, House, Pencil } from 'lucide-react';
import { Layout } from '../../components/Layout';
import { Button } from '../../components/Button';
import { PlayerInput } from '../../components/PlayerInput';
import { MatchCard } from '../../components/MatchCard';
import { CapacityMeter } from '../../components/CapacityMeter';
import { PlayerList } from '../../components/PlayerList';
import { PlayerStatistics } from '../../components/PlayerStatistics';
import { ShareSection } from '../../components/ShareSection';
import { RoomDetailsForm } from '../../components/RoomDetailsForm';
import { RoomDetailsSummary, hasRoomDetails } from '../../components/RoomDetailsSummary';
import { ConfirmStartSheet } from '../../components/ConfirmStartSheet';
import { Alert } from '../../components/Alert';
import { RoomAlreadyStarted } from '../../components/RoomAlreadyStarted';
import { PageState, NotFoundState } from '../../components/PageState';
import type { RoomDetailsBody } from '@futmeet/shared/schemas';
import { splitByCapacity } from '@futmeet/shared/utils';
import type { PlayerRole } from '../../types';
import { getApiErrorMessage } from '../../utils/apiErrors';
import { useWaitingRoom } from '../../hooks/useWaitingRoom';
import { isValidGameId } from '../../utils/gameId';
import { splitGoalkeepers } from '../../utils/roles';
import { buildWhatsAppUrl, formatWaitingRoomText } from '../../utils/shareResult';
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
    details,
    isSavingDetails,
    detailsError,
    saveDetails,
    isRoomStarted,
    startedGameId,
    addPlayer,
    removePlayer,
    setRole,
    togglePriority,
    reorderPlayers,
    startGame,
  } = useWaitingRoom(roomId);
  const { confirmed, waiting } = splitByCapacity(players, details.maxPlayers);
  // Goalkeepers are not part of the teams, so only the other players count toward the minimum.
  const { outfield } = splitGoalkeepers(players);
  const { outfield: confirmedOutfield } = splitGoalkeepers(confirmed);
  const canStart = confirmedOutfield.length >= 2;
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const startInFlight = useRef(false);
  const [isConfirmingStart, setIsConfirmingStart] = useState(false);
  const detailsSet = hasRoomDetails(details);

  const handleToggleDetails = () => setIsEditingDetails((open) => !open);

  const handleSaveDetails = async (body: RoomDetailsBody) => {
    const saved = await saveDetails(body);
    if (saved) setIsEditingDetails(false);
  };

  const handleChangeMaxPlayers = (maxPlayers: number) => {
    void saveDetails({ ...details, maxPlayers });
  };

  const handleAddPlayer = (name: string, role?: PlayerRole) => {
    addPlayer(name, role);
  };

  const handleOpenStartConfirm = () => {
    if (!canStart || isStarting) return;
    setIsConfirmingStart(true);
  };

  const handleCancelStart = () => setIsConfirmingStart(false);

  const handleConfirmStart = async () => {
    if (!canStart || isStarting || startInFlight.current) return;
    startInFlight.current = true;
    const gameId = await startGame().catch(() => null);
    if (gameId) {
      navigate(`/game/${gameId}`);
      return;
    }
    startInFlight.current = false;
    setIsConfirmingStart(false);
  };

  const buildShareText = () => formatWaitingRoomText(players, globalThis.location.href, details);

  const handleShareWhatsApp = async () => {
    const shareText = buildShareText();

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

  const detailsToggle = (
    <Button
      variant="secondary"
      size="compact"
      onClick={handleToggleDetails}
      className={styles.detailsToggle}
      aria-expanded={isEditingDetails}
      aria-controls="room-details-form"
      aria-label={detailsSet ? 'Editar detalhes da partida' : 'Adicionar detalhes da partida'}
    >
      {detailsSet ? (
        <Pencil size={16} aria-hidden="true" />
      ) : (
        <CalendarPlus size={16} aria-hidden="true" />
      )}
      <span>{detailsSet ? 'Editar detalhes' : 'Adicionar detalhes'}</span>
    </Button>
  );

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
            <PlayerInput
              onSubmit={handleAddPlayer}
              placeholder="Nome do jogador..."
              submitLabel="Entrar na lista"
            />
          </section>

          <section className={styles.detailsSection} aria-label="Detalhes da partida">
            {detailsSet ? (
              <MatchCard>
                <div className={styles.detailsPart}>
                  <RoomDetailsSummary
                    details={details}
                    embedded
                    hideMaxPlayers={details.maxPlayers !== null}
                  />
                  {detailsToggle}
                </div>
                {details.maxPlayers !== null && (
                  <CapacityMeter
                    playerCount={players.length}
                    maxPlayers={details.maxPlayers}
                    onChange={handleChangeMaxPlayers}
                    disabled={isSavingDetails}
                    embedded
                  />
                )}
              </MatchCard>
            ) : (
              detailsToggle
            )}
            {isEditingDetails && (
              <div id="room-details-form">
                <RoomDetailsForm
                  details={details}
                  onSave={handleSaveDetails}
                  isSaving={isSavingDetails}
                  error={detailsError}
                />
              </div>
            )}
          </section>
          {detailsError && !isEditingDetails && (
            <Alert variant="error">{getApiErrorMessage(detailsError)}</Alert>
          )}

          <ShareSection getShareText={buildShareText} onShareWhatsApp={handleShareWhatsApp} />

          <output aria-live="polite" aria-atomic="true" className={styles.srOnly}>
            {outfield.length} {outfield.length === 1 ? 'jogador' : 'jogadores'} na sala de espera
          </output>

          <section className={styles.playerListSection} aria-label="Lista de jogadores">
            <h2 className={styles.srOnly}>Lista de Jogadores</h2>
            <div className={styles.sectionHeader}>
              <PlayerStatistics players={confirmed} />
            </div>
            <PlayerList
              players={confirmed}
              onSetRole={setRole}
              onTogglePriority={togglePriority}
              onRemove={removePlayer}
              onReorder={reorderPlayers}
              totalCount={players.length}
              capacity={details.maxPlayers}
              showHint
              showActions
              emptyMessage="Nenhum jogador ainda"
              emptySubMessage="Digite um nome acima e aperte Enter."
            />
          </section>

          {waiting.length > 0 && (
            <section className={styles.waitlistSection} aria-labelledby="waitlist-title">
              <h2 id="waitlist-title" className={styles.waitlistTitle}>
                Lista de espera
              </h2>
              <p className={styles.waitlistHint}>
                Sala cheia. Quem entra agora fica na lista de espera.
              </p>
              <PlayerList
                players={waiting}
                onSetRole={setRole}
                onTogglePriority={togglePriority}
                onRemove={removePlayer}
                onReorder={reorderPlayers}
                totalCount={players.length}
                capacity={details.maxPlayers}
                showActions
                listLabel="Lista de espera"
                startIndex={confirmed.length}
              />
            </section>
          )}

          <section className={styles.actionsSection} aria-label="Ações">
            <p
              id="start-game-hint"
              className={styles.startHint}
              data-ready={canStart ? 'true' : 'false'}
            >
              {canStart ? `${confirmed.length} jogadores prontos` : 'Mínimo de 2 jogadores'}
            </p>
            <Button
              variant="primary"
              size="medium"
              onClick={handleOpenStartConfirm}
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
      <ConfirmStartSheet
        open={isConfirmingStart}
        playerCount={confirmed.length}
        isStarting={isStarting}
        onConfirm={handleConfirmStart}
        onCancel={handleCancelStart}
      />
    </div>
  );
};

export default WaitingRoomPage;
