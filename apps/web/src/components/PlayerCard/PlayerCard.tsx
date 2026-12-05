import { memo, useState } from 'react';
import { Star, User, X } from 'lucide-react';
import type { Player, PlayerRole } from '../../types';
import { ROLE_META } from '../../utils/roles';
import { RoleSelector } from '../RoleSelector';
import styles from './PlayerCard.module.css';

export interface PlayerCardProps {
  player: Player;
  index: number;
  onTogglePriority?: (playerId: string) => void;
  onSetRole?: (playerId: string, role: PlayerRole | null) => void;
  /** Controlled open state of the position picker. Without it the card keeps its own. */
  rolePickerOpen?: boolean;
  onRolePickerOpenChange?: (playerId: string, open: boolean) => void;
  onRemove?: (playerId: string) => void;
  showActions?: boolean;
  /** Players in the whole list, for the "position X of Y" label. */
  total?: number;
  /** Opens the move sheet. Without it the card has no tappable area. */
  onOpenMove?: () => void;
  /** Arrow keys on the focused card move the player one place. */
  onMove?: (direction: -1 | 1) => void;
  isDragging?: boolean;
}

export const PlayerCard = memo(
  ({
    player,
    index,
    onTogglePriority,
    onSetRole,
    rolePickerOpen,
    onRolePickerOpenChange,
    onRemove,
    showActions = true,
    total,
    onOpenMove,
    onMove,
    isDragging = false,
  }: PlayerCardProps) => {
    const [localPickerOpen, setLocalPickerOpen] = useState(false);
    const canSetRole = showActions && !!onSetRole;
    const pickerOpen = canSetRole && (rolePickerOpen ?? localPickerOpen);
    const roleMeta = player.role ? ROLE_META[player.role] : null;
    const pickerId = `role-picker-${player.id}`;
    const position = index + 1;
    const moveLabel = `Mover ${player.name}, posição ${position}${total ? ` de ${total}` : ''}`;

    const setPickerOpen = (open: boolean) => {
      setLocalPickerOpen(open);
      onRolePickerOpenChange?.(player.id, open);
    };

    const handleToggleRolePicker = (e: React.MouseEvent) => {
      e.stopPropagation();
      setPickerOpen(!pickerOpen);
    };

    const handleRoleButtonKeyDown = (e: React.KeyboardEvent) => {
      if (e.key !== 'Escape' || !pickerOpen) return;
      e.stopPropagation();
      setPickerOpen(false);
    };

    const handleRoleChange = (role: PlayerRole | null) => {
      onSetRole?.(player.id, role);
      setPickerOpen(false);
    };

    const handleTogglePriority = (e: React.MouseEvent) => {
      e.stopPropagation();
      onTogglePriority?.(player.id);
    };

    // Single removal entry point: the undo feedback (issue 124) wraps this call.
    const handleRemove = (e: React.MouseEvent) => {
      e.stopPropagation();
      onRemove?.(player.id);
    };

    const handleMainKeyDown = (e: React.KeyboardEvent) => {
      if (!onMove) return;
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      onMove(e.key === 'ArrowUp' ? -1 : 1);
    };

    const info = (
      <>
        <div className={styles.badge}>
          <span className={styles.badgeNumber}>{position}</span>
        </div>
        <div className={styles.content}>
          <div className={styles.nameRow}>
            {player.priority && (
              <span className={styles.priorityBadge}>
                <Star size={12} fill="currentColor" aria-hidden="true" />
                <span className={styles.srOnly}>Prioridade</span>
              </span>
            )}
            <span className={styles.name} title={player.name}>
              {player.name}
            </span>
          </div>
          {player.notes && <span className={styles.notes}>{player.notes}</span>}
        </div>
      </>
    );

    return (
      <div
        className={`${styles.card} ${isDragging ? styles.cardDragging : ''}`}
        data-priority={player.priority}
      >
        <div className={styles.row}>
          {showActions && onOpenMove ? (
            <button
              type="button"
              className={styles.main}
              aria-label={moveLabel}
              aria-haspopup="dialog"
              aria-keyshortcuts={onMove ? 'ArrowUp ArrowDown' : undefined}
              data-move-trigger="true"
              tabIndex={0}
              onClick={onOpenMove}
              onKeyDown={handleMainKeyDown}
            >
              {info}
            </button>
          ) : (
            <div className={styles.main}>{info}</div>
          )}
          {showActions && (
            <div className={styles.actions} data-no-drag="true">
              {canSetRole && (
                <button
                  type="button"
                  onClick={handleToggleRolePicker}
                  onKeyDown={handleRoleButtonKeyDown}
                  className={`${styles.roleButton} ${roleMeta ? styles.roleButtonSet : styles.roleButtonEmpty}`}
                  aria-label={
                    roleMeta
                      ? `Posição de ${player.name}: ${roleMeta.label}. Alterar`
                      : `Definir posição de ${player.name}`
                  }
                  aria-expanded={pickerOpen}
                  aria-controls={pickerId}
                  tabIndex={0}
                >
                  {roleMeta ? (
                    <>
                      <roleMeta.Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span className={styles.roleTag}>{roleMeta.short}</span>
                    </>
                  ) : (
                    <User size={16} strokeWidth={1.75} aria-hidden="true" />
                  )}
                </button>
              )}
              {onTogglePriority && (
                <button
                  type="button"
                  onClick={handleTogglePriority}
                  className={`${styles.priorityButton} ${player.priority ? styles.priorityButtonActive : ''}`}
                  aria-label={player.priority ? 'Remover prioridade' : 'Marcar como prioridade'}
                  aria-pressed={player.priority}
                >
                  <Star
                    size={18}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    fill={player.priority ? 'currentColor' : 'none'}
                  />
                </button>
              )}
              {onRemove && (
                <button
                  type="button"
                  onClick={handleRemove}
                  className={styles.removeButton}
                  aria-label={`Remover ${player.name}`}
                >
                  <X size={18} strokeWidth={1.75} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
        {canSetRole && (
          <div
            id={pickerId}
            className={styles.picker}
            data-open={pickerOpen}
            data-no-drag="true"
            inert={!pickerOpen}
          >
            <div className={styles.pickerInner}>
              <div className={styles.pickerContent}>
                <RoleSelector
                  variant="picker"
                  value={player.role ?? null}
                  onChange={handleRoleChange}
                  ariaLabel={`Posição de ${player.name}`}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  },
  (prev, next) =>
    prev.player.id === next.player.id &&
    prev.player.name === next.player.name &&
    prev.player.notes === next.player.notes &&
    prev.player.priority === next.player.priority &&
    prev.player.role === next.player.role &&
    prev.onSetRole === next.onSetRole &&
    prev.rolePickerOpen === next.rolePickerOpen &&
    prev.onRolePickerOpenChange === next.onRolePickerOpenChange &&
    prev.index === next.index &&
    prev.total === next.total &&
    prev.showActions === next.showActions &&
    prev.isDragging === next.isDragging &&
    prev.onTogglePriority === next.onTogglePriority &&
    prev.onRemove === next.onRemove &&
    prev.onOpenMove === next.onOpenMove &&
    prev.onMove === next.onMove
);
