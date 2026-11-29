import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import styles from './TeamSettings.module.css';

export interface TeamSettingsProps {
  teamCount: number;
  onTeamCountChange: (count: number) => void;
  minTeams?: number;
  maxTeams?: number;
  disabled?: boolean;
}

export const TeamSettings = ({
  teamCount,
  onTeamCountChange,
  minTeams = 2,
  maxTeams = 10,
  disabled = false,
}: TeamSettingsProps) => {
  const refs = useRef(new Map<number, HTMLButtonElement>());
  const counts = Array.from({ length: maxTeams - minTeams + 1 }, (_, i) => minTeams + i);

  useEffect(() => {
    refs.current.get(teamCount)?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [teamCount]);

  const select = (count: number, moveFocus: boolean) => {
    if (count < minTeams || count > maxTeams) return;
    if (count !== teamCount) onTeamCountChange(count);
    if (moveFocus) refs.current.get(count)?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, count: number) => {
    const targets: Record<string, number> = {
      ArrowRight: count + 1,
      ArrowDown: count + 1,
      ArrowLeft: count - 1,
      ArrowUp: count - 1,
      Home: minTeams,
      End: maxTeams,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    select(target, true);
  };

  return (
    <div className={styles.container}>
      <span id="team-count-label" className={styles.label}>
        Número de times
      </span>
      <div role="radiogroup" aria-labelledby="team-count-label" className={styles.segments}>
        {counts.map((count) => {
          const checked = count === teamCount;
          return (
            <button
              key={count}
              ref={(node) => {
                if (node) refs.current.set(count, node);
                else refs.current.delete(count);
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={`${count} times`}
              tabIndex={checked ? 0 : -1}
              disabled={disabled}
              className={[styles.segment, checked ? styles.selected : ''].filter(Boolean).join(' ')}
              onClick={() => select(count, false)}
              onKeyDown={(event) => handleKeyDown(event, count)}
            >
              {count}
            </button>
          );
        })}
      </div>
    </div>
  );
};
