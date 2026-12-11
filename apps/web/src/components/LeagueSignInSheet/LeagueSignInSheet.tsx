import { SheetHandle } from '../SheetHandle';
import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { Check, Users } from 'lucide-react';
import { Button } from '../Button';
import styles from './LeagueSignInSheet.module.css';

export interface LeagueSignInSheetProps {
  open: boolean;
  /** Where "Entrar com Google" leads. */
  signInHref: string;
  onClose: () => void;
}

const POINTS = [
  'Fixos e rotativos, só com nomes. Sem convites.',
  'Histórico das rodadas e, em breve, notas e médias dos jogadores.',
  'Quem só joga continua entrando pelo link, sem conta.',
];

/** Bottom sheet that asks a signed-out visitor to sign in before creating a league. */
export const LeagueSignInSheet = ({ open, signInHref, onClose }: LeagueSignInSheetProps) => {
  const signInRef = useRef<HTMLAnchorElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    signInRef.current?.focus();
    return () => opener?.focus();
  }, [open]);

  if (!open) return null;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const first = signInRef.current;
    const last = closeRef.current;
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
      return;
    }
    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className={styles.root} data-surface="pitch" onKeyDown={handleKeyDown} role="presentation">
      <div className={styles.scrim} aria-hidden="true" onClick={onClose} />
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="league-sheet-title"
        aria-describedby="league-sheet-description"
      >
        <SheetHandle onClose={onClose} />
        <div className={styles.icon} aria-hidden="true">
          <Users size={28} />
        </div>
        <h2 id="league-sheet-title" className={styles.title}>
          Crie a liga do seu grupo
        </h2>
        <p id="league-sheet-description" className={styles.description}>
          Uma liga guarda os jogadores fixos da sua pelada e o histórico das partidas, semana após
          semana. Cada rodada abre uma sala de espera comum.
        </p>
        <ul className={styles.points}>
          {POINTS.map((point) => (
            <li key={point} className={styles.point}>
              <Check size={16} className={styles.check} aria-hidden="true" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
        <div className={styles.actions}>
          <a
            ref={signInRef}
            href={signInHref}
            className={styles.signIn}
            aria-label="Entrar com Google"
            tabIndex={0}
          >
            Entrar com Google
          </a>
          <Button
            ref={closeRef}
            variant="secondary"
            size="medium"
            onClick={onClose}
            aria-label="Agora não"
            className={styles.button}
          >
            Agora não
          </Button>
        </div>
      </div>
    </div>
  );
};
