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
    <defs>
      <clipPath id="not-found-panel-clip">
        <rect x="0" y="0" width="300" height="150" rx="24" />
      </clipPath>
      <clipPath id="not-found-ball-clip">
        <circle cx="0" cy="0" r="20" />
      </clipPath>
    </defs>
    <g clipPath="url(#not-found-panel-clip)">
      <rect className={styles.pitchPanel} x="0" y="0" width="300" height="150" />
      <rect data-pitch-lower className={styles.pitchLower} x="0" y="95" width="300" height="55" />
    </g>
    <path className={styles.pitchLine} d="M0 95 H300 M210 95 V150" />
    <path className={styles.pitchLine} d="M182 95 A28 28 0 0 0 210 123" />
    <circle className={styles.mark} cx="70" cy="65" r="11" />
    <path className={styles.mark} d="M66 61 L74 69 M74 61 L66 69" />
    <path className={styles.pass} d="M109 72 Q172 22 234 60" />
    <g transform="translate(258 55.5)">
      <circle className={styles.ball} cx="0" cy="0" r="20" />
      <g clipPath="url(#not-found-ball-clip)">
        <path data-ball-seam className={styles.ballSeam} d="M0.0 -8.0 L0.0 -21.0" />
        <path data-ball-seam className={styles.ballSeam} d="M7.6 -2.5 L20.0 -6.5" />
        <path data-ball-seam className={styles.ballSeam} d="M4.7 6.5 L12.3 17.0" />
        <path data-ball-seam className={styles.ballSeam} d="M-4.7 6.5 L-12.3 17.0" />
        <path data-ball-seam className={styles.ballSeam} d="M-7.6 -2.5 L-20.0 -6.5" />
        <circle data-ball-rim className={styles.ballPatch} cx="12.3" cy="-17.0" r="3.5" />
        <circle data-ball-rim className={styles.ballPatch} cx="20.0" cy="6.5" r="3.5" />
        <circle data-ball-rim className={styles.ballPatch} cx="0.0" cy="21.0" r="3.5" />
        <circle data-ball-rim className={styles.ballPatch} cx="-20.0" cy="6.5" r="3.5" />
        <circle data-ball-rim className={styles.ballPatch} cx="-12.3" cy="-17.0" r="3.5" />
      </g>
      <polygon
        data-ball-panel
        className={styles.ballPatch}
        points="0.0,-8.0 7.6,-2.5 4.7,6.5 -4.7,6.5 -7.6,-2.5"
      />
    </g>
  </svg>
);

export const PageNotFound = () => {
  const navigate = useNavigate();

  const handleGoHome = () => {
    navigate('/');
  };

  return (
    <div className={styles.page}>
      <div className={styles.decoration} data-field-decoration aria-hidden="true" />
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
