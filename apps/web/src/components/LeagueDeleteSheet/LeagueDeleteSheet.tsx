import { SheetHandle } from '../SheetHandle';
import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '../Button';
// The sheet shell is the sign-in sheet's, so both share one CSS chunk.
import sheet from '../LeagueSignInSheet/LeagueSignInSheet.module.css';
import styles from './LeagueDeleteSheet.module.css';

export interface LeagueDeleteSheetProps {
  open: boolean;
  leagueName: string;
  playerCount: number;
  roundCount: number;
  isPending: boolean;
  /** Shown inside the sheet when the deletion failed. */
  errorMessage: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

const FOCUSABLE = 'button:not([disabled])';

const DeleteSheetContent = ({
  leagueName,
  playerCount,
  roundCount,
  isPending,
  errorMessage,
  onConfirm,
  onClose,
}: Omit<LeagueDeleteSheetProps, 'open'>) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => opener?.focus();
  }, []);

  const handleClose = () => {
    if (isPending) return;
    onClose();
  };

  const handleConfirm = () => {
    if (isPending) return;
    onConfirm();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      handleClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    const first = items?.[0];
    const last = items?.[items.length - 1];
    if (!first || !last) {
      event.preventDefault();
      return;
    }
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
    <div className={sheet.root} data-surface="pitch" onKeyDown={handleKeyDown} role="presentation">
      <div className={sheet.scrim} aria-hidden="true" onClick={handleClose} />
      <div
        ref={panelRef}
        className={sheet.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="league-delete-title"
        aria-describedby="league-delete-description"
      >
        <SheetHandle onClose={onClose} />
        <h2 id="league-delete-title" className={sheet.title}>
          Excluir &quot;{leagueName}&quot;?
        </h2>
        <p id="league-delete-description" className={sheet.description}>
          Esta ação é permanente e não pode ser desfeita.
        </p>
        <p className={styles.group}>Some junto</p>
        <ul className={sheet.points}>
          <li>{playerCount === 1 ? 'O jogador da liga' : `Os ${playerCount} jogadores da liga`}</li>
          {roundCount > 0 && (
            <li>
              {roundCount === 1
                ? 'A rodada e o histórico'
                : `As ${roundCount} rodadas e o histórico`}
            </li>
          )}
          <li>As notas e as médias</li>
        </ul>
        {roundCount > 0 && (
          <>
            <p className={styles.group}>Continua existindo</p>
            <ul className={sheet.points}>
              <li>As salas das rodadas passadas (quem tem o link ainda abre)</li>
            </ul>
          </>
        )}
        {errorMessage && (
          <p className={styles.error} role="alert">
            {errorMessage}
          </p>
        )}
        <div className={sheet.actions}>
          <Button
            ref={cancelRef}
            variant="primary"
            size="medium"
            onClick={handleClose}
            disabled={isPending}
            aria-label="Cancelar"
            className={sheet.button}
          >
            Cancelar
          </Button>
          <Button
            variant="danger"
            size="medium"
            onClick={handleConfirm}
            disabled={isPending}
            aria-label="Excluir liga"
            className={sheet.button}
          >
            <Trash2 size={18} aria-hidden="true" />
            {isPending ? 'Excluindo…' : 'Excluir liga'}
          </Button>
        </div>
      </div>
    </div>
  );
};

/** Bottom sheet that asks the owner to confirm deleting a league, and says what goes with it. */
export const LeagueDeleteSheet = ({ open, ...rest }: LeagueDeleteSheetProps) => {
  if (!open) return null;
  return <DeleteSheetContent {...rest} />;
};
