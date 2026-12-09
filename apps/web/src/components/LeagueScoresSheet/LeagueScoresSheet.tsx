import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Button } from '../Button';
import { Input } from '../Input';
import { Badge } from '../Badge';
import type { ScoreChange } from '../../api/leagues';
import { formatTenths, isScoreInProgress, joinNames, parseScore } from '../../utils/leagueScores';
// The sheet shell is the sign-in sheet's, so both share one CSS chunk.
import sheet from '../LeagueSignInSheet/LeagueSignInSheet.module.css';
import styles from './LeagueScoresSheet.module.css';

export interface ScoreRow {
  playerId: string;
  name: string;
  /** The grade saved so far, in tenths, or null. */
  valueTenths: number | null;
  /** False for a player who is no longer a regular: shown, not editable. */
  editable: boolean;
}

export interface LeagueScoresSheetProps {
  open: boolean;
  roundNumber: number;
  rows: readonly ScoreRow[];
  /** Rotating players who played the round and have no grade; named in a note under the fields. */
  rotatingNames?: readonly string[];
  /** An older round: the grades are shown, never edited, and the only action is to close. */
  readOnly?: boolean;
  isPending: boolean;
  /** Shown inside the sheet when saving failed. */
  errorMessage: string | null;
  /** Only the grades that changed; a cleared field is sent as null. */
  onSave: (changes: ScoreChange[]) => void;
  onClose: () => void;
}

const FOCUSABLE = 'input:not([disabled]), button:not([disabled])';

const initialText = (row: ScoreRow): string =>
  row.valueTenths === null ? '' : formatTenths(row.valueTenths);

const ScoresSheetContent = ({
  roundNumber,
  rows,
  rotatingNames = [],
  readOnly = false,
  isPending,
  errorMessage,
  onSave,
  onClose,
}: Omit<LeagueScoresSheetProps, 'open'>) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((row) => [row.playerId, initialText(row)]))
  );

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    return () => opener?.focus();
  }, []);

  const handleClose = () => {
    if (isPending) return;
    onClose();
  };

  const handleChange = (playerId: string, text: string) => {
    setTexts((current) => ({ ...current, [playerId]: text }));
  };

  // Checked as the owner types, from the typed text alone: nothing waits for the request.
  const textOf = (row: ScoreRow): string => texts[row.playerId] ?? '';
  const editableRows = rows.filter((row) => row.editable);
  const blocked = !readOnly && editableRows.some((row) => !parseScore(textOf(row)).ok);
  const invalidIds = new Set(
    editableRows
      .filter((row) => !parseScore(textOf(row)).ok && !isScoreInProgress(textOf(row)))
      .map((row) => row.playerId)
  );

  const handleSave = () => {
    if (isPending || blocked) return;
    const changes: ScoreChange[] = [];
    for (const row of editableRows) {
      const parsed = parseScore(textOf(row));
      if (parsed.ok && parsed.tenths !== row.valueTenths) {
        changes.push({ playerId: row.playerId, valueTenths: parsed.tenths });
      }
    }
    if (changes.length === 0) {
      onClose();
      return;
    }
    onSave(changes);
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

  const invalidNames = rows.filter((row) => invalidIds.has(row.playerId)).map((row) => row.name);

  return (
    <div className={sheet.root} onKeyDown={handleKeyDown} role="presentation">
      <div className={sheet.scrim} aria-hidden="true" onClick={handleClose} />
      <div
        ref={panelRef}
        className={sheet.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="league-scores-title"
        aria-describedby="league-scores-description"
      >
        <div className={sheet.handle} aria-hidden="true" />
        <h2 id="league-scores-title" className={sheet.title}>
          Notas da rodada {roundNumber}
        </h2>
        {readOnly && (
          <Badge variant="priority" className={styles.tag}>
            Rodada encerrada · só leitura
          </Badge>
        )}
        <p id="league-scores-description" className={sheet.description}>
          {readOnly
            ? 'As notas desta rodada já foram fechadas e não podem mais ser alteradas.'
            : 'Uma nota de 0 a 10 para cada fixo que jogou. Pode usar uma casa decimal, como 7,5. Deixe em branco quem não for avaliado.'}
        </p>
        <ul className={styles.rows} aria-label="Notas dos jogadores">
          {rows.map((row) => (
            <li key={row.playerId} className={styles.row}>
              <span className={styles.name}>{row.name}</span>
              {row.editable ? (
                <div className={styles.field}>
                  <Input
                    className={styles.input}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="sem nota"
                    aria-label={`Nota de ${row.name}`}
                    value={texts[row.playerId] ?? ''}
                    error={invalidIds.has(row.playerId)}
                    disabled={isPending || readOnly}
                    onChange={(event) => handleChange(row.playerId, event.target.value)}
                  />
                </div>
              ) : (
                <span className={styles.readonly}>
                  {row.valueTenths === null ? '' : formatTenths(row.valueTenths)}
                </span>
              )}
            </li>
          ))}
        </ul>
        {rotatingNames.length > 0 && (
          <p className={sheet.description}>
            {joinNames(rotatingNames)}{' '}
            {rotatingNames.length === 1 ? 'jogou como rotativo' : 'jogaram como rotativos'}, sem
            nota.
          </p>
        )}
        {invalidNames.length > 0 && (
          <p className={styles.error} role="alert">
            Use um número de 0 a 10, com no máximo uma casa decimal. Confira{' '}
            {joinNames(invalidNames)}.
          </p>
        )}
        {errorMessage && (
          <p className={styles.error} role="alert">
            {errorMessage}
          </p>
        )}
        <div className={sheet.actions}>
          {!readOnly && (
            <Button
              variant="primary"
              size="medium"
              onClick={handleSave}
              disabled={isPending || blocked}
              aria-label="Salvar notas"
              className={sheet.button}
            >
              {isPending ? 'Salvando...' : 'Salvar notas'}
            </Button>
          )}
          <Button
            variant="secondary"
            size="medium"
            onClick={handleClose}
            disabled={isPending}
            aria-label={readOnly ? 'Fechar' : 'Cancelar'}
            className={sheet.button}
          >
            {readOnly ? 'Fechar' : 'Cancelar'}
          </Button>
        </div>
      </div>
    </div>
  );
};

/** Bottom sheet where the owner types one grade per regular player of a round. */
export const LeagueScoresSheet = ({ open, ...rest }: LeagueScoresSheetProps) => {
  if (!open) return null;
  return <ScoresSheetContent {...rest} />;
};
