import { useNavigate } from 'react-router-dom';
import { House, Play, Trophy } from 'lucide-react';
import { SkipLink } from '../SkipLink';
import { ERROR_MESSAGES } from '../../utils/errorMessages';
import styles from './RoomAlreadyStarted.module.css';

interface RoomAlreadyStartedProps {
  gameId: string;
}

export const RoomAlreadyStarted = ({ gameId }: RoomAlreadyStartedProps) => {
  const navigate = useNavigate();

  const handleGoToGame = () => {
    navigate(`/game/${gameId}`);
  };

  const handleGoHome = () => {
    navigate('/');
  };

  const handleSpaceKey =
    (action: () => void) => (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key !== ' ') return;
      event.preventDefault();
      action();
    };

  return (
    <div className={styles.screen}>
      <SkipLink />
      <span className={styles.decorLine} aria-hidden="true" />
      <span className={styles.decorCircle} aria-hidden="true" />
      <div className={styles.brand}>
        <span className={styles.brandMark} aria-hidden="true">
          <Trophy size={20} />
        </span>
        <span className={styles.brandName}>FutMeet</span>
      </div>
      <main id="main-content" className={styles.content}>
        <div className={styles.art} data-testid="room-already-started-art" aria-hidden="true">
          <span className={styles.halfwayLine} />
          <span className={styles.centerCircle} />
          <span className={styles.yellowCard} />
        </div>
        <div className={styles.copy} role="status">
          <h1 className={styles.title}>Partida já iniciada</h1>
          <p className={styles.message}>{ERROR_MESSAGES.ROOM_ALREADY_STARTED}</p>
        </div>
      </main>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.action}
          tabIndex={0}
          aria-label="Ir para o jogo"
          onClick={handleGoToGame}
          onKeyDown={handleSpaceKey(handleGoToGame)}
        >
          <Play size={20} aria-hidden="true" /> Ir para o jogo
        </button>
        <button
          type="button"
          className={styles.secondary}
          tabIndex={0}
          aria-label="Voltar ao início"
          onClick={handleGoHome}
          onKeyDown={handleSpaceKey(handleGoHome)}
        >
          <House size={20} aria-hidden="true" /> Voltar ao início
        </button>
      </div>
    </div>
  );
};
