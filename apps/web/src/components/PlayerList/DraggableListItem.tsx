import { PlayerCard } from '../PlayerCard';
import type { Player, PlayerRole } from '../../types';
import styles from './PlayerList.module.css';

export interface DraggableListItemProps {
  player: Player;
  index: number;
  /** Players in the whole list, for the card's position label. */
  total?: number;
  isDragging: boolean;
  isDragOver: boolean;
  isShifting: boolean;
  shiftAmount: number;
  /** Vertical distance the dragged card follows the pointer; null when it is not the dragged one. */
  dragOffset: number | null;
  draggedIndex: number | null;
  dragOverIndex: number | null;
  onTogglePriority?: (playerId: string) => void;
  onSetRole?: (playerId: string, role: PlayerRole | null) => void;
  rolePickerOpen?: boolean;
  onRolePickerOpenChange?: (playerId: string, open: boolean) => void;
  onRemove?: (playerId: string) => void;
  showActions: boolean;
  onOpenMove?: () => void;
  onMove?: (direction: -1 | 1) => void;
  onItemRef: (el: HTMLLIElement | null) => void;
}

export const DraggableListItem = ({
  player,
  index,
  total,
  isDragging,
  isDragOver,
  isShifting,
  shiftAmount,
  dragOffset,
  draggedIndex,
  dragOverIndex,
  onTogglePriority,
  onSetRole,
  rolePickerOpen,
  onRolePickerOpenChange,
  onRemove,
  showActions,
  onOpenMove,
  onMove,
  onItemRef,
}: DraggableListItemProps) => {
  const transform =
    dragOffset !== null
      ? `translateY(${dragOffset}px)`
      : isShifting
        ? `translateY(${shiftAmount}px)`
        : undefined;

  return (
    <li
      ref={onItemRef}
      data-player-id={player.id}
      className={`${styles.listItem} ${isDragging ? styles.dragging : ''} ${isDragOver ? styles.dragOver : ''} ${isShifting ? styles.shifting : ''}`}
      style={{
        transform,
        zIndex: isDragging ? 1000 : isShifting ? 1 : undefined,
        transition: dragOffset !== null ? 'none' : undefined,
      }}
    >
      {isDragOver && !isDragging && draggedIndex !== null && (
        <div
          className={styles.dropPlaceholder}
          aria-hidden="true"
          style={{
            top:
              draggedIndex !== null && dragOverIndex !== null && draggedIndex < dragOverIndex
                ? '100%'
                : '0',
            transform: 'translateY(-2px)',
          }}
        />
      )}
      <PlayerCard
        player={player}
        index={index}
        total={total}
        onTogglePriority={onTogglePriority}
        onSetRole={onSetRole}
        rolePickerOpen={rolePickerOpen}
        onRolePickerOpenChange={onRolePickerOpenChange}
        onRemove={onRemove}
        showActions={showActions}
        onOpenMove={onOpenMove}
        onMove={onMove}
        isDragging={isDragging}
      />
    </li>
  );
};
