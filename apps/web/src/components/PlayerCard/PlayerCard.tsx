import { memo } from 'react';
import { GripVertical, Star, X } from 'lucide-react';
import type { Player } from '../../types';
import styles from './PlayerCard.module.css';

export interface PlayerCardProps {
  player: Player;
  index: number;
  onTogglePriority?: (playerId: string) => void;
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
        {showActions && (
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
    );
  },
  (prev, next) =>
    prev.player.id === next.player.id &&
    prev.player.name === next.player.name &&
    prev.player.notes === next.player.notes &&
    prev.player.notes === next.player.notes &&
    prev.player.priority === next.player.priority &&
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
