import { useNavigate } from 'react-router-dom';
import { House, Trophy } from 'lucide-react';
import { Button } from '../Button';
import { SkipLink } from '../SkipLink';
import { ERROR_MESSAGES } from '../../utils/errorMessages';
import styles from './PageNotFound.module.css';

/** Pitch panel: the ball lies above the touchline, outside the field. */
const PitchIllustration = () => (
  <svg
    className={styles.pitch}
    data-illustration
    viewBox="0 0 300 150"
    aria-hidden="true"
    focusable="false"
  >
    <rect className={styles.pitchPanel} x="0" y="0" width="300" height="150" rx="24" />
    <path className={styles.pitchLine} d="M0 95 H300 M150 95 V150" />
    <path className={styles.pitchLine} d="M128 95 A22 22 0 0 0 150 117" />
    <circle className={styles.mark} cx="58" cy="65" r="11" />
    <path className={styles.mark} d="M54 61 L62 69 M62 61 L54 69" />
    <path className={styles.pass} d="M85 72 Q140 30 188 70" />
    <circle className={styles.ball} cx="238" cy="62" r="20" />
    <path className={styles.ballPatch} d="M238 52 L247 59 L244 70 L232 70 L229 59 Z" />
  </svg>
);

export const PageNotFound = () => {
  const navigate = useNavigate();

  const handleGoHome = () => {
    navigate('/');
  };

  return (
    <div className={styles.page}>
      <SkipLink />
      <main id="main-content" className={styles.main}>
        <header className={styles.brand}>
          <span className={styles.logo} aria-hidden="true">
            <Trophy size={20} />
          </span>
          <span className={styles.brandName}>FutMeet</span>
        </header>
        <section className={styles.content}>
          <PitchIllustration />
          <p className={styles.code} aria-hidden="true">
            404
          </p>
          <h1 className={styles.title}>Página não encontrada</h1>
          <p className={styles.message}>{ERROR_MESSAGES.PAGE_NOT_FOUND}</p>
        </section>
        <Button className={styles.action} onClick={handleGoHome}>
          <House size={20} aria-hidden="true" /> Voltar ao início
        </Button>
      </main>
    </div>
  );
};
