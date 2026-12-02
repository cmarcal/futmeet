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
          <svg
            className={styles.whistle}
            data-testid="room-already-started-whistle"
            viewBox="420 560 1090 820"
            fill="currentColor"
            fillRule="evenodd"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M496 675 L568 737 L515 799 L443 735 Z" />
            <path d="M765 664 A299 299 0 0 0 466 963 A299 299 0 0 0 993 1153 L1355 1355 L1489 1200 L1118 877 L1075 893 L1060 880 L1058 822 L960 735 A299 299 0 0 0 765 664 Z M765 720 A243 243 0 1 1 765 1206 A243 243 0 1 1 765 720 Z" />
            <circle cx="765" cy="963" r="197" />
            <path d="M1043 577 L1087 580 L1073 817 Z" />
            <path d="M1216 637 L1249 667 L1093 845 Z" />
            <path d="M1355 814 L1363 858 L1127 858 Z" />
          </svg>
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
