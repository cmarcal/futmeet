import { memo, useState } from 'react';
import { GripVertical, Star, User, X } from 'lucide-react';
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
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragEnd?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDragLeave?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
  onTouchStart?: (e: React.TouchEvent) => void;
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
    draggable = false,
    onDragStart,
    onDragEnd,
    onDragOver,
    onDragLeave,
    onDrop,
    onTouchStart,
    onMove,
    isDragging = false,
  }: PlayerCardProps) => {
    const [localPickerOpen, setLocalPickerOpen] = useState(false);
    const canSetRole = showActions && !!onSetRole;
    const pickerOpen = canSetRole && (rolePickerOpen ?? localPickerOpen);
    const roleMeta = player.role ? ROLE_META[player.role] : null;
    const pickerId = `role-picker-${player.id}`;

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

    const handleButtonMouseDown = (e: React.MouseEvent) => {
      e.stopPropagation();
    };

    const handleHandleKeyDown = (e: React.KeyboardEvent) => {
      if (!onMove) return;
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      onMove(e.key === 'ArrowUp' ? -1 : 1);
    };

    const handleCardDragStart = (e: React.DragEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'BUTTON' || target.closest('button')) {
        e.preventDefault();
        return;
      }
      onDragStart?.(e);
    };

    return (
      <div
        className={`${styles.card} ${isDragging ? styles.cardDragging : ''}`}
        data-priority={player.priority}
        draggable={draggable}
        onDragStart={handleCardDragStart}
        onDragEnd={onDragEnd}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        <div className={styles.row}>
          {showActions && onMove && (
            <button
              type="button"
              className={styles.reorderHandle}
              aria-label="Arrastar para reordenar jogador"
              aria-keyshortcuts="ArrowUp ArrowDown"
              data-drag-handle="true"
              tabIndex={0}
              draggable={false}
              onMouseDown={handleButtonMouseDown}
              onTouchStart={onTouchStart}
              onKeyDown={handleHandleKeyDown}
            >
              <GripVertical size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
          <div className={styles.badge}>
            <span className={styles.badgeNumber}>{index + 1}</span>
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
          {showActions && (
            <div className={styles.actions}>
              {canSetRole && (
                <button
                  type="button"
                  onClick={handleToggleRolePicker}
                  onMouseDown={handleButtonMouseDown}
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
                  onMouseDown={handleButtonMouseDown}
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
                  onMouseDown={handleButtonMouseDown}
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
          <div id={pickerId} className={styles.picker} data-open={pickerOpen} inert={!pickerOpen}>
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
    prev.showActions === next.showActions &&
    prev.draggable === next.draggable &&
    prev.isDragging === next.isDragging &&
    prev.onTogglePriority === next.onTogglePriority &&
    prev.onRemove === next.onRemove &&
    prev.onDragStart === next.onDragStart &&
    prev.onDragEnd === next.onDragEnd &&
    prev.onDragOver === next.onDragOver &&
    prev.onDragLeave === next.onDragLeave &&
    prev.onDrop === next.onDrop &&
    prev.onTouchStart === next.onTouchStart &&
    prev.onMove === next.onMove
);
