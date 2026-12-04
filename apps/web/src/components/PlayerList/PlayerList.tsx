import { memo, useCallback, useState } from 'react';
import { Users } from 'lucide-react';
import { useDragAndDrop } from '../../hooks/useDragAndDrop';
import { DraggableListItem } from './DraggableListItem';
import type { Player, PlayerRole } from '../../types';
import styles from './PlayerList.module.css';

export interface PlayerListProps {
  players: Player[];
  onTogglePriority?: (playerId: string) => void;
  onSetRole?: (playerId: string, role: PlayerRole | null) => void;
  onRemove?: (playerId: string) => void;
  onReorder?: (fromIndex: number, toIndex: number) => void | Promise<boolean>;
  showActions?: boolean;
  emptyMessage?: string;
  emptySubMessage?: string;
  /** Accessible name of the list. */
  listLabel?: string;
  /** Rows before this list; the first row shows the number startIndex + 1. */
  startIndex?: number;
}

export const PlayerList = memo(
  ({
    players,
    onTogglePriority,
    onSetRole,
    onRemove,
    onReorder,
    showActions = true,
    emptyMessage = 'Nenhum jogador ainda',
    emptySubMessage = 'Adicione o primeiro jogador para começar',
    listLabel = 'Jogadores',
    startIndex = 0,
  }: PlayerListProps) => {
    const dragAndDrop = useDragAndDrop({
      itemCount: players.length,
      onReorder: onReorder || (() => {}),
      enabled: showActions && !!onReorder,
    });

    const [announcement, setAnnouncement] = useState('');
    // Only one card shows its position picker at a time.
    const [openRolePlayerId, setOpenRolePlayerId] = useState<string | null>(null);

    const handleRolePickerOpenChange = useCallback((playerId: string, open: boolean) => {
      setOpenRolePlayerId((current) => (open ? playerId : current === playerId ? null : current));
    }, []);

    const handleMove = useCallback(
      async (index: number, direction: -1 | 1) => {
        const target = index + direction;
        if (!onReorder || target < 0 || target >= players.length) return;
        const { name } = players[index];
        const total = players.length;
        setAnnouncement('');
        const succeeded = await onReorder(index, target);
        setAnnouncement(
          succeeded === false
            ? `Não foi possível mover ${name}. A ordem foi restaurada.`
            : `${name} movido para a posição ${target + 1} de ${total}`
        );
      },
      [onReorder, players]
    );

    const {
      draggedIndex,
      dragOverIndex,
      touchStartIndex,
      touchStartY,
      touchCurrentY,
      handleDragStart,
      handleDragEnd,
      handleDragOver,
      handleDragLeave,
      handleDrop,
      handleTouchStart,
      handleTouchMove,
      handleTouchEnd,
      handleTouchCancel,
      getItemShift,
      getItemHeight,
      isDragging,
      isDragOver,
      listRef,
      itemRefs,
    } = dragAndDrop;

    if (players.length === 0) {
      return (
        <div className={styles.empty}>
          <Users size={64} className={styles.emptyIcon} aria-hidden="true" />
          <p className={styles.emptyMessage}>{emptyMessage}</p>
          <p className={styles.emptySubMessage}>{emptySubMessage}</p>
        </div>
      );
    }

    return (
      <>
        <ul
          aria-label={listLabel}
          ref={listRef}
          className={styles.list}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchCancel}
        >
          {players.map((player, index) => {
            const shift = getItemShift(index);
            const itemHeight = getItemHeight();
            const shiftAmount = shift * itemHeight;
            const touchOffset =
              touchStartIndex === index && touchCurrentY !== null && touchStartY !== null
                ? touchCurrentY - touchStartY
                : null;

            return (
              <DraggableListItem
                key={player.id}
                player={player}
                index={index + startIndex}
                isDragging={isDragging(index)}
                isDragOver={isDragOver(index)}
                isShifting={shift !== 0}
                shiftAmount={shiftAmount}
                touchOffset={touchOffset}
                draggedIndex={draggedIndex}
                dragOverIndex={dragOverIndex}
                onTogglePriority={onTogglePriority}
                onSetRole={onSetRole}
                rolePickerOpen={openRolePlayerId === player.id}
                onRolePickerOpenChange={handleRolePickerOpenChange}
                onRemove={onRemove}
                showActions={showActions}
                draggable={showActions && !!onReorder}
                onDragStart={(e) => handleDragStart(e, index)}
                onDragEnd={handleDragEnd}
                onDragOver={(e) => handleDragOver(e, index)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, index)}
                onTouchStart={(e) => handleTouchStart(e, index)}
                onMove={onReorder ? (direction) => handleMove(index, direction) : undefined}
                onItemRef={(el) => {
                  itemRefs.current[index] = el;
                }}
              />
            );
          })}
        </ul>
        <div role="status" aria-live="polite" className={styles.srOnly}>
          {announcement}
        </div>
      </>
    );
  }
);
