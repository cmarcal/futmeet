import type { KeyboardEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import styles from './PlayersPerTeamStepper.module.css';

export interface PlayersPerTeamStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
}

export const PlayersPerTeamStepper = ({
  value,
  onChange,
  min = 1,
  max = 15,
  disabled = false,
}: PlayersPerTeamStepperProps) => {
  const change = (next: number) => {
    if (disabled || next < min || next > max || next === value) return;
    onChange(next);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const targets: Record<string, number> = {
      ArrowUp: value + 1,
      ArrowRight: value + 1,
      ArrowDown: value - 1,
      ArrowLeft: value - 1,
      Home: min,
      End: max,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    change(target);
  };

  return (
    <div className={styles.container}>
      <span id="players-per-team-label" className={styles.label}>
        Jogadores por time
      </span>
      <div className={styles.stepper}>
        <button
          type="button"
          className={styles.button}
          aria-label="Diminuir jogadores por time"
          tabIndex={-1}
          disabled={disabled || value <= min}
          onClick={() => change(value - 1)}
          onKeyDown={handleKeyDown}
        >
          <Minus size={20} aria-hidden="true" />
        </button>
        <div
          role="spinbutton"
          aria-labelledby="players-per-team-label"
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={`${value} ${value === 1 ? 'jogador' : 'jogadores'} por time`}
          aria-disabled={disabled}
          tabIndex={disabled ? -1 : 0}
          className={styles.value}
          onKeyDown={handleKeyDown}
        >
          {value}
        </div>
        <button
          type="button"
          className={styles.button}
          aria-label="Aumentar jogadores por time"
          tabIndex={-1}
          disabled={disabled || value >= max}
          onClick={() => change(value + 1)}
          onKeyDown={handleKeyDown}
        >
          <Plus size={20} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
