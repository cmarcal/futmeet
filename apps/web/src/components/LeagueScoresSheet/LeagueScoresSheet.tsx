import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Button } from '../Button';
import { Input } from '../Input';
import { Badge } from '../Badge';
import type { ScoreChange } from '../../api/leagues';
import {
  formatTenths,
  isScoreInProgress,
  joinNames,
  parseCount,
  parseScore,
} from '../../utils/leagueScores';
// The sheet shell is the sign-in sheet's, so both share one CSS chunk.
import sheet from '../LeagueSignInSheet/LeagueSignInSheet.module.css';
import styles from './LeagueScoresSheet.module.css';

export interface ScoreRow {
  playerId: string;
  name: string;
  /** The grade saved so far, in tenths, or null. */
  valueTenths: number | null;
  /** Goals saved so far; null when not recorded. */
  goals: number | null;
  /** Assists saved so far; null when not recorded. */
  assists: number | null;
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
  /** Only the rows that changed, each with its whole state; a cleared grade is sent as null. */
  onSave: (changes: ScoreChange[]) => void;
  onClose: () => void;
}

const FOCUSABLE = 'input:not([disabled]), button:not([disabled])';

const initialText = (row: ScoreRow): string =>
  row.valueTenths === null ? '' : formatTenths(row.valueTenths);

const countText = (count: number | null): string => (count === null ? '' : String(count));

interface RowTexts {
  grade: string;
  goals: string;
  assists: string;
}

type RowField = keyof RowTexts;

const initialTexts = (row: ScoreRow): RowTexts => ({
  grade: initialText(row),
  goals: countText(row.goals),
  assists: countText(row.assists),
});

type RowState =
  | { ok: false; gradeInvalid: boolean; goalsInvalid: boolean; assistsInvalid: boolean }
  | { ok: true; tenths: number | null; goals: number | null; assists: number | null };

/** Reads one row from what was typed. Goals or assists need a grade: the row is stored only with one. */
const readRow = (texts: RowTexts): RowState => {
  const grade = parseScore(texts.grade);
  const goals = parseCount(texts.goals);
  const assists = parseCount(texts.assists);
  if (grade.ok && goals.ok && assists.ok) {
    const orphan = grade.tenths === null && (goals.count !== null || assists.count !== null);
    if (!orphan) {
      return { ok: true, tenths: grade.tenths, goals: goals.count, assists: assists.count };
    }
    return { ok: false, gradeInvalid: true, goalsInvalid: false, assistsInvalid: false };
  }
  return {
    ok: false,
    gradeInvalid: !grade.ok,
    goalsInvalid: !goals.ok,
    assistsInvalid: !assists.ok,
  };
};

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
  const [texts, setTexts] = useState<Record<string, RowTexts>>(() =>
    Object.fromEntries(rows.map((row) => [row.playerId, initialTexts(row)]))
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

  const handleChange = (playerId: string, field: RowField, text: string) => {
    setTexts((current) => ({
      ...current,
      [playerId]: {
        ...(current[playerId] ?? { grade: '', goals: '', assists: '' }),
        [field]: text,
      },
    }));
  };

  // Checked as the owner types, from the typed text alone: nothing waits for the request.
  const textsOf = (row: ScoreRow): RowTexts =>
    texts[row.playerId] ?? { grade: '', goals: '', assists: '' };
  const editableRows = rows.filter((row) => row.editable);
  const blocked = !readOnly && editableRows.some((row) => !readRow(textsOf(row)).ok);
  // A grade still being typed ("7,") is not wrong yet, so it is not flagged.
  const flagged = (row: ScoreRow) => {
    const state = readRow(textsOf(row));
    if (state.ok) return { grade: false, goals: false, assists: false };
    return {
      grade: state.gradeInvalid && !isScoreInProgress(textsOf(row).grade),
      goals: state.goalsInvalid,
      assists: state.assistsInvalid,
    };
  };
  const invalidIds = new Set(
    editableRows
      .filter((row) => Object.values(flagged(row)).some(Boolean))
      .map((row) => row.playerId)
  );

  const handleSave = () => {
    if (isPending || blocked) return;
    const changes: ScoreChange[] = [];
    for (const row of editableRows) {
      const state = readRow(textsOf(row));
      if (!state.ok) continue;
      const changed =
        state.tenths !== row.valueTenths ||
        state.goals !== row.goals ||
        state.assists !== row.assists;
      if (changed) {
        changes.push({
          playerId: row.playerId,
          valueTenths: state.tenths,
          goals: state.goals,
          assists: state.assists,
        });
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
            : 'Uma nota de 0 a 10 para cada fixo que jogou. Pode usar uma casa decimal, como 7,5. Deixe em branco quem não for avaliado. Gols e assistências são opcionais e só valem para quem tem nota.'}
        </p>
        <div className={styles.head} aria-hidden="true">
          <span className={styles.name} />
          <span className={styles.gradeCol}>Nota</span>
          <span className={styles.statCol}>Gols</span>
          <span className={styles.statCol}>Assist.</span>
        </div>
        <ul className={styles.rows} aria-label="Notas dos jogadores">
          {rows.map((row) => {
            const rowTexts = textsOf(row);
            const bad = flagged(row);
            return (
              <li key={row.playerId} className={styles.row}>
                <span className={styles.name}>{row.name}</span>
                {row.editable ? (
                  <>
                    <div className={styles.gradeCol}>
                      <Input
                        className={styles.input}
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="sem nota"
                        aria-label={`Nota de ${row.name}`}
                        value={rowTexts.grade}
                        error={bad.grade}
                        disabled={isPending || readOnly}
                        onChange={(event) =>
                          handleChange(row.playerId, 'grade', event.target.value)
                        }
                      />
                    </div>
                    <div className={styles.statCol}>
                      <Input
                        className={styles.input}
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="–"
                        aria-label={`Gols de ${row.name}`}
                        value={rowTexts.goals}
                        error={bad.goals}
                        disabled={isPending || readOnly}
                        onChange={(event) =>
                          handleChange(row.playerId, 'goals', event.target.value)
                        }
                      />
                    </div>
                    <div className={styles.statCol}>
                      <Input
                        className={styles.input}
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="–"
                        aria-label={`Assistências de ${row.name}`}
                        value={rowTexts.assists}
                        error={bad.assists}
                        disabled={isPending || readOnly}
                        onChange={(event) =>
                          handleChange(row.playerId, 'assists', event.target.value)
                        }
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <span className={styles.readonly}>
                      {row.valueTenths === null ? '' : formatTenths(row.valueTenths)}
                    </span>
                    <span className={styles.readonlyStat}>{countText(row.goals)}</span>
                    <span className={styles.readonlyStat}>{countText(row.assists)}</span>
                  </>
                )}
              </li>
            );
          })}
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
            Use uma nota de 0 a 10, com no máximo uma casa decimal, e gols e assistências de 0 a 99
            (gols e assistências precisam de nota). Confira {joinNames(invalidNames)}.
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
