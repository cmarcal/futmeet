import { PlayerCard } from '../PlayerCard';
import type { Player, PlayerRole } from '../../types';
import styles from './PlayerList.module.css';

export interface DraggableListItemProps {
  player: Player;
  index: number;
  isDragging: boolean;
  isDragOver: boolean;
  isShifting: boolean;
  shiftAmount: number;
  touchOffset: number | null;
  draggedIndex: number | null;
  dragOverIndex: number | null;
  onTogglePriority?: (playerId: string) => void;
  onSetRole?: (playerId: string, role: PlayerRole | null) => void;
  rolePickerOpen?: boolean;
  onRolePickerOpenChange?: (playerId: string, open: boolean) => void;
  onRemove?: (playerId: string) => void;
  showActions: boolean;
  draggable: boolean;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onTouchStart: (e: React.TouchEvent) => void;
  onMove?: (direction: -1 | 1) => void;
  onItemRef: (el: HTMLLIElement | null) => void;
}

export const DraggableListItem = ({
  player,
  index,
  isDragging,
  isDragOver,
  isShifting,
  shiftAmount,
  touchOffset,
  draggedIndex,
  dragOverIndex,
  onTogglePriority,
  onSetRole,
  rolePickerOpen,
  onRolePickerOpenChange,
  onRemove,
  showActions,
  draggable,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  onTouchStart,
  onMove,
  onItemRef,
}: DraggableListItemProps) => {
  const transform =
    touchOffset !== null
      ? `translateY(${touchOffset}px)`
      : isShifting
        ? `translateY(${shiftAmount}px)`
        : undefined;

  return (
    <li
      ref={onItemRef}
      className={`${styles.listItem} ${isDragging ? styles.dragging : ''} ${isDragOver ? styles.dragOver : ''} ${isShifting ? styles.shifting : ''}`}
      style={{
        transform,
        zIndex: isDragging ? 1000 : isShifting ? 1 : undefined,
        transition: touchOffset !== null ? 'none' : undefined,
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
        onTogglePriority={onTogglePriority}
        onSetRole={onSetRole}
        rolePickerOpen={rolePickerOpen}
        onRolePickerOpenChange={onRolePickerOpenChange}
        onRemove={onRemove}
        showActions={showActions}
        draggable={draggable}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onTouchStart={onTouchStart}
        onMove={onMove}
        isDragging={isDragging}
      />
    </li>
  );
};
