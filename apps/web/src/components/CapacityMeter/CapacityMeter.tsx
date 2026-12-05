import type { KeyboardEvent } from 'react';
import { Minus, Plus, Users } from 'lucide-react';
import { Button } from '../Button';
import styles from './CapacityMeter.module.css';

const MIN_MAX_PLAYERS = 2;
const MAX_MAX_PLAYERS = 100;

export interface CapacityMeterProps {
  /** Players on the list, waiting ones included. */
  playerCount: number;
  /** Vagas. Null means no limit. */
  maxPlayers: number | null;
  /** Called with the new vagas when the stepper moves. */
  onChange: (maxPlayers: number) => void;
  /** Called when there is no limit and the person wants to set one. */
  onSetLimit: () => void;
  disabled?: boolean;
  /** Drop the card chrome when a parent card already draws it. */
  embedded?: boolean;
}

export const CapacityMeter = ({
  playerCount,
  maxPlayers,
  onChange,
  onSetLimit,
  disabled = false,
  embedded = false,
}: CapacityMeterProps) => {
  if (maxPlayers === null) {
    return (
      <section
        className={styles.meter}
        aria-label="Vagas da partida"
        data-embedded={embedded ? 'true' : 'false'}
      >
        <div className={styles.head}>
          <Users size={18} aria-hidden="true" />
          <span className={styles.label}>Sem limite</span>
          <Button
            variant="secondary"
            size="compact"
            onClick={onSetLimit}
            aria-label="Definir vagas"
          >
            Definir vagas
          </Button>
        </div>
      </section>
    );
  }

  const filled = Math.min(playerCount, maxPlayers);
  const isFull = playerCount >= maxPlayers;

  const change = (next: number) => {
    if (disabled || next < MIN_MAX_PLAYERS || next > MAX_MAX_PLAYERS || next === maxPlayers) return;
    onChange(next);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const targets: Record<string, number> = {
      ArrowUp: maxPlayers + 1,
      ArrowRight: maxPlayers + 1,
      ArrowDown: maxPlayers - 1,
      ArrowLeft: maxPlayers - 1,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    change(target);
  };

  return (
    <section
      className={styles.meter}
      aria-label="Vagas da partida"
      data-embedded={embedded ? 'true' : 'false'}
    >
      <div className={styles.head}>
        <Users size={18} aria-hidden="true" />
        <span className={styles.count} data-full={isFull ? 'true' : 'false'}>
          {filled} / {maxPlayers}
        </span>
        <span id="capacity-meter-label" className={styles.label}>
          na lista
        </span>
        <div className={styles.stepper}>
          <button
            type="button"
            className={styles.button}
            aria-label="Diminuir vagas"
            tabIndex={0}
            disabled={disabled || maxPlayers <= MIN_MAX_PLAYERS}
            onClick={() => change(maxPlayers - 1)}
            onKeyDown={handleKeyDown}
          >
            <Minus size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.button}
            aria-label="Aumentar vagas"
            tabIndex={0}
            disabled={disabled || maxPlayers >= MAX_MAX_PLAYERS}
            onClick={() => change(maxPlayers + 1)}
            onKeyDown={handleKeyDown}
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      <progress
        className={styles.bar}
        max={maxPlayers}
        value={filled}
        aria-labelledby="capacity-meter-label"
        aria-valuetext={`${filled} de ${maxPlayers} vagas na lista`}
        data-full={isFull ? 'true' : 'false'}
      />
    </section>
  );
};
