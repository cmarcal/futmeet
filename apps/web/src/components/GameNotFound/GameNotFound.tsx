import { useNavigate } from 'react-router-dom';
import { House, Trophy } from 'lucide-react';
import { SkipLink } from '../SkipLink';
import { ERROR_MESSAGES } from '../../utils/errorMessages';
import styles from './GameNotFound.module.css';

export const GameNotFound = () => {
  const navigate = useNavigate();

  const handleGoHome = () => {
    navigate('/');
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ') return;
    event.preventDefault();
    handleGoHome();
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
        <div className={styles.art} data-testid="game-not-found-art" aria-hidden="true">
          <span className={styles.halfwayLine} />
          <span className={styles.centerCircle} />
          <span className={styles.yellowCard} />
        </div>
        <div className={styles.copy} role="alert">
          <span className={styles.mark} aria-hidden="true">
            ?
          </span>
          <h1 className={styles.title}>Jogo não encontrado</h1>
          <p className={styles.message}>{ERROR_MESSAGES.GAME_NOT_FOUND}</p>
        </div>
      </main>
      <button
        type="button"
        className={styles.action}
        tabIndex={0}
        aria-label="Voltar ao início"
        onClick={handleGoHome}
        onKeyDown={handleKeyDown}
      >
        <House size={20} aria-hidden="true" /> Voltar ao início
      </button>
    </div>
  );
};
