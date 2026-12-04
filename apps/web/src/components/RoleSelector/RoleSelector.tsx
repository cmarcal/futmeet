import { useRef } from 'react';
import { Ban } from 'lucide-react';
import type { PlayerRole } from '../../types';
import { ROLES, ROLE_META, type RoleIcon } from '../../utils/roles';
import styles from './RoleSelector.module.css';

export interface RoleSelectorProps {
  value: PlayerRole | null;
  onChange: (role: PlayerRole | null) => void;
  /** Id of the element that names the group. */
  labelledBy?: string;
  ariaLabel?: string;
  /** `compact`: four pills in one row; tapping the selected one clears it. `picker`: five options. */
  variant: 'compact' | 'picker';
  disabled?: boolean;
}

interface Option {
  role: PlayerRole | null;
  label: string;
  /** Three-letter tag, shown instead of the label in the compact row, which has no icons, so four pills fit at 320px. */
  short?: string;
  Icon: RoleIcon | typeof Ban;
}

const ROLE_OPTIONS: Option[] = ROLES.map((role) => ({ role, ...ROLE_META[role] }));
const PICKER_OPTIONS: Option[] = [...ROLE_OPTIONS, { role: null, label: 'Nenhuma', Icon: Ban }];

export const RoleSelector = ({
  value,
  onChange,
  labelledBy,
  ariaLabel,
  variant,
  disabled = false,
}: RoleSelectorProps) => {
  const options = variant === 'compact' ? ROLE_OPTIONS : PICKER_OPTIONS;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const handleSelect = (role: PlayerRole | null) => {
    // The compact row has no "none" pill: tapping the selected role clears it.
    onChange(variant === 'compact' && role === value ? null : role);
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const next = (index + step + options.length) % options.length;
    buttons.current[next]?.focus();
  };

  const isChecked = (option: Option): boolean => option.role === value;
  const checkedIndex = options.findIndex(isChecked);
  // One tab stop for the group: the selected option, or the first one when nothing is selected.
  const tabStop = checkedIndex === -1 ? 0 : checkedIndex;

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : ariaLabel}
      className={`${styles.group} ${variant === 'compact' ? styles.compact : styles.picker}`}
    >
      {options.map((option, index) => {
        const checked = isChecked(option);
        return (
          <button
            key={option.role ?? 'none'}
            ref={(node) => {
              buttons.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={option.label}
            tabIndex={index === tabStop ? 0 : -1}
            disabled={disabled}
            className={`${styles.option} ${checked ? styles.optionChecked : ''}`}
            onClick={() => handleSelect(option.role)}
            onKeyDown={(e) => handleKeyDown(e, index)}
          >
            {variant === 'picker' && (
              <option.Icon
                size={option.role === null ? 14 : 16}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            )}
            <span className={styles.optionLabel}>
              {variant === 'compact' ? (option.short ?? option.label) : option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
};
