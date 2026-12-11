import { SheetHandle } from '../SheetHandle';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { CirclePlay } from 'lucide-react';
import { Button } from '../Button';
// The sheet shell is the sign-in sheet's, so both share one CSS chunk.
import sheet from '../LeagueSignInSheet/LeagueSignInSheet.module.css';
import styles from './LeagueRoundSheet.module.css';

export interface LeagueRoundSheetProps {
  open: boolean;
  /** Rotating players, who are the only ones the host picks for a round. */
  rotatingPlayers: readonly { id: string; name: string }[];
  isPending: boolean;
  /** Shown inside the sheet when opening the room failed. */
  errorMessage: string | null;
  onConfirm: (rotatingPlayerIds: string[]) => void;
  onClose: () => void;
}

const FOCUSABLE = 'input:not([disabled]), button:not([disabled])';

const RoundSheetContent = ({
  rotatingPlayers,
  isPending,
  errorMessage,
  onConfirm,
  onClose,
}: Omit<LeagueRoundSheetProps, 'open'>) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());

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
    onConfirm(rotatingPlayers.filter((player) => chosen.has(player.id)).map((player) => player.id));
  };

  const handleToggle = (playerId: string) => {
    setChosen((current) => {
      const next = new Set(current);
      if (!next.delete(playerId)) next.add(playerId);
      return next;
    });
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
    <div className={sheet.root} onKeyDown={handleKeyDown} role="presentation">
      <div className={sheet.scrim} aria-hidden="true" onClick={handleClose} />
      <div
        ref={panelRef}
        className={sheet.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="league-round-title"
        aria-describedby="league-round-description"
      >
        <SheetHandle onClose={onClose} />
        <h2 id="league-round-title" className={sheet.title}>
          Nova rodada
        </h2>
        <p id="league-round-description" className={sheet.description}>
          Os fixos entram sozinhos. Marque quem do rotativo joga hoje.
        </p>
        {rotatingPlayers.length === 0 ? (
          <p className={sheet.description}>Sem rotativos: só os fixos entram.</p>
        ) : (
          <ul className={styles.checks} aria-label="Rotativos que jogam hoje">
            {rotatingPlayers.map((player) => (
              <li key={player.id}>
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={chosen.has(player.id)}
                    disabled={isPending}
                    onChange={() => handleToggle(player.id)}
                    tabIndex={0}
                  />
                  <span>{player.name}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <p className={styles.note}>
          Abre uma sala de espera comum. Quem recebe o link entra como sempre.
        </p>
        {errorMessage && (
          <p className={styles.error} role="alert">
            {errorMessage}
          </p>
        )}
        <div className={sheet.actions}>
          <Button
            variant="primary"
            size="medium"
            onClick={handleConfirm}
            disabled={isPending}
            aria-label="Abrir sala da rodada"
            className={sheet.button}
          >
            <CirclePlay size={18} aria-hidden="true" />
            {isPending ? 'Abrindo...' : 'Abrir sala da rodada'}
          </Button>
          <Button
            ref={cancelRef}
            variant="secondary"
            size="medium"
            onClick={handleClose}
            disabled={isPending}
            aria-label="Cancelar"
            className={sheet.button}
          >
            Cancelar
          </Button>
        </div>
      </div>
    </div>
  );
};

/** Bottom sheet that opens the next round of a league: the host marks which rotating players join. */
export const LeagueRoundSheet = ({ open, ...rest }: LeagueRoundSheetProps) => {
  if (!open) return null;
  return <RoundSheetContent {...rest} />;
};
