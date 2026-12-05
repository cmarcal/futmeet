import { memo, useCallback, useState } from 'react';
import { Users } from 'lucide-react';
import { useDragAndDrop } from '../../hooks/useDragAndDrop';
import { useToast } from '../Toast';
import { MovePlayerSheet } from '../MovePlayerSheet';
import { DraggableListItem } from './DraggableListItem';
import { buildMovedMessage } from '../../utils/movePlayer';
import { highlightPlayer } from '../../utils/highlightPlayer';
import type { Player, PlayerRole } from '../../types';
import styles from './PlayerList.module.css';

export const REORDER_HINT = 'Toque no cartão para mover. Segure e arraste para reordenar.';

export interface PlayerListProps {
  players: Player[];
  onTogglePriority?: (playerId: string) => void;
  onSetRole?: (playerId: string, role: PlayerRole | null) => void;
  onRemove?: (playerId: string) => void;
  /** Indices are positions in the whole list, also when this list shows only part of it. */
  onReorder?: (fromIndex: number, toIndex: number) => void | Promise<boolean>;
  showActions?: boolean;
  emptyMessage?: string;
  emptySubMessage?: string;
  /** Accessible name of the list. */
  listLabel?: string;
  /** Rows before this list; the first row shows the number startIndex + 1. */
  startIndex?: number;
  /** Players in the whole list. Defaults to startIndex plus the players shown. */
  totalCount?: number;
  /** Room vagas. Positions above it are the waitlist. */
  capacity?: number | null;
  /** Shows how to move a player above the list. */
  showHint?: boolean;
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
    totalCount,
    capacity = null,
    showHint = false,
  }: PlayerListProps) => {
    const { showToast } = useToast();
    const total = totalCount ?? startIndex + players.length;
    const canReorder = showActions && !!onReorder;

    const [announcement, setAnnouncement] = useState('');
    // Only one card shows its position picker at a time.
    const [openRolePlayerId, setOpenRolePlayerId] = useState<string | null>(null);
    const [sheetPlayerId, setSheetPlayerId] = useState<string | null>(null);

    const handleRolePickerOpenChange = useCallback((playerId: string, open: boolean) => {
      setOpenRolePlayerId((current) => (open ? playerId : current === playerId ? null : current));
    }, []);

    // Moves a player between two positions of the whole list and tells screen readers the result.
    const moveTo = useCallback(
      async (player: Player, from: number, to: number): Promise<boolean> => {
        if (!onReorder) return false;
        setAnnouncement('');
        const succeeded = await onReorder(from, to);
        const moved = succeeded !== false;
        setAnnouncement(
          moved
            ? `${player.name} movido para a posição ${to + 1} de ${total}`
            : `Não foi possível mover ${player.name}. A ordem foi restaurada.`
        );
        return moved;
      },
      [onReorder, total]
    );

    const handleMove = useCallback(
      async (index: number, direction: -1 | 1) => {
        const target = index + direction;
        if (target < 0 || target >= players.length) return;
        await moveTo(players[index], startIndex + index, startIndex + target);
      },
      [moveTo, players, startIndex]
    );

    const handleDragReorder = useCallback(
      (fromIndex: number, toIndex: number) => {
        const player = players[fromIndex];
        if (!player) return;
        void moveTo(player, startIndex + fromIndex, startIndex + toIndex).then((moved) => {
          if (moved) highlightPlayer(player.id);
        });
      },
      [moveTo, players, startIndex]
    );

    const {
      draggedIndex,
      dragOverIndex,
      dragOffset,
      getItemShift,
      getItemHeight,
      isDragging,
      isDragOver,
      isClickSuppressed,
      listRef,
      itemRefs,
    } = useDragAndDrop({
      itemCount: players.length,
      onReorder: handleDragReorder,
      enabled: canReorder,
    });

    const handleOpenMove = useCallback(
      (playerId: string) => {
        if (isClickSuppressed()) return;
        setSheetPlayerId(playerId);
      },
      [isClickSuppressed]
    );

    const handleCloseSheet = useCallback(() => setSheetPlayerId(null), []);

    const sheetIndex = players.findIndex((player) => player.id === sheetPlayerId);
    const sheetPlayer = sheetIndex === -1 ? null : players[sheetIndex];

    const handleSelectPosition = async (toIndex: number) => {
      if (!sheetPlayer) return;
      const from = startIndex + sheetIndex;
      const { id } = sheetPlayer;
      setSheetPlayerId(null);
      if (from === toIndex) return;
      const moved = await moveTo(sheetPlayer, from, toIndex);
      if (!moved) return;
      highlightPlayer(id, { reveal: true });
      showToast({
        message: buildMovedMessage(sheetPlayer.name, toIndex + 1, capacity),
        actionLabel: 'Desfazer',
        // The list may have changed meanwhile; undo moves the same positions back.
        onAction: () => {
          void onReorder?.(toIndex, from);
        },
      });
    };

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
        <div className={styles.wrap}>
          {showHint && canReorder && <p className={styles.hint}>{REORDER_HINT}</p>}
          <ul aria-label={listLabel} ref={listRef} className={styles.list}>
            {players.map((player, index) => {
              const shift = getItemShift(index);
              const shiftAmount = shift * getItemHeight();
              const offset = isDragging(index) ? dragOffset : null;

              return (
                <DraggableListItem
                  key={player.id}
                  player={player}
                  index={index + startIndex}
                  total={total}
                  isDragging={isDragging(index)}
                  isDragOver={isDragOver(index)}
                  isShifting={shift !== 0}
                  shiftAmount={shiftAmount}
                  dragOffset={offset}
                  draggedIndex={draggedIndex}
                  dragOverIndex={dragOverIndex}
                  onTogglePriority={onTogglePriority}
                  onSetRole={onSetRole}
                  rolePickerOpen={openRolePlayerId === player.id}
                  onRolePickerOpenChange={handleRolePickerOpenChange}
                  onRemove={onRemove}
                  showActions={showActions}
                  onOpenMove={canReorder ? () => handleOpenMove(player.id) : undefined}
                  onMove={canReorder ? (direction) => handleMove(index, direction) : undefined}
                  onItemRef={(el) => {
                    itemRefs.current[index] = el;
                  }}
                />
              );
            })}
          </ul>
        </div>
        <div role="status" aria-live="polite" className={styles.srOnly}>
          {announcement}
        </div>
        <MovePlayerSheet
          open={sheetPlayer !== null}
          name={sheetPlayer?.name ?? ''}
          position={startIndex + sheetIndex + 1}
          total={total}
          capacity={capacity}
          onSelect={handleSelectPosition}
          onClose={handleCloseSheet}
        />
      </>
    );
  }
);
