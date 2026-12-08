import { ArrowLeftRight, User, X } from 'lucide-react';
import type { LeaguePlayer, PlayerRole } from '@futmeet/shared/types';
import { NO_ROLE_LABEL, ROLE_META } from '../../utils/roles';
import { RoleSelector } from '../RoleSelector';
import styles from './LeaguePlayerRow.module.css';

export interface LeaguePlayerRowProps {
  player: LeaguePlayer;
  /** Whether the position picker is open under the row. */
  pickerOpen: boolean;
  onPickerOpenChange: (playerId: string, open: boolean) => void;
  onSetRole: (playerId: string, role: PlayerRole | null) => void;
  onToggleKind: (player: LeaguePlayer) => void;
  onRemove: (playerId: string) => void;
}

/** A league player in two lines: name and kind, then position, swap kind and remove. */
export const LeaguePlayerRow = ({
  player,
  pickerOpen,
  onPickerOpenChange,
  onSetRole,
  onToggleKind,
  onRemove,
}: LeaguePlayerRowProps) => {
  const roleMeta = player.role ? ROLE_META[player.role] : null;
  const pickerId = `league-role-${player.id}`;
  const isRegular = player.kind === 'regular';
  const swapLabel = `Tornar ${player.name} ${isRegular ? 'rotativo' : 'fixo'}`;

  const handleTogglePicker = () => onPickerOpenChange(player.id, !pickerOpen);

  const handlePickerKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'Escape' || !pickerOpen) return;
    event.stopPropagation();
    onPickerOpenChange(player.id, false);
  };

  const handleRoleChange = (role: PlayerRole | null) => {
    onSetRole(player.id, role);
    onPickerOpenChange(player.id, false);
  };

  const handleSwap = () => onToggleKind(player);

  const handleRemove = () => onRemove(player.id);

  return (
    <li className={styles.row}>
      <div className={styles.top}>
        <span className={styles.name}>{player.name}</span>
        <span className={`${styles.tag} ${isRegular ? '' : styles.tagRotating}`}>
          {isRegular ? 'Fixo' : 'Rotativo'}
        </span>
      </div>
      <div className={styles.bottom}>
        <button
          type="button"
          className={`${styles.role} ${roleMeta ? '' : styles.roleEmpty}`}
          aria-label={
            roleMeta
              ? `Posição de ${player.name}: ${roleMeta.label}. Alterar`
              : `Definir posição de ${player.name}`
          }
          aria-expanded={pickerOpen}
          aria-controls={pickerId}
          tabIndex={0}
          onClick={handleTogglePicker}
          onKeyDown={handlePickerKeyDown}
        >
          {roleMeta ? (
            <>
              <roleMeta.Icon size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>{roleMeta.short}</span>
              <span>{roleMeta.label}</span>
            </>
          ) : (
            <>
              <User size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>{NO_ROLE_LABEL}</span>
            </>
          )}
        </button>
        <span className={styles.actions}>
          <button
            type="button"
            className={styles.icon}
            aria-label={swapLabel}
            title={swapLabel}
            tabIndex={0}
            onClick={handleSwap}
          >
            <ArrowLeftRight size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.icon}
            aria-label={`Remover ${player.name}`}
            title={`Remover ${player.name}`}
            tabIndex={0}
            onClick={handleRemove}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </span>
      </div>
      {pickerOpen && (
        <div id={pickerId} className={styles.picker}>
          <RoleSelector
            variant="picker"
            value={player.role}
            onChange={handleRoleChange}
            ariaLabel={`Posição de ${player.name}`}
          />
        </div>
      )}
    </li>
  );
};
