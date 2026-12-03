import { useToast } from '../components/Toast';
import type { Player, PlayerRole } from '../types';

interface UndoRemoveActions {
  addPlayer: (player: { name: string; role?: PlayerRole }) => Promise<Player>;
  togglePriority: (playerId: string) => Promise<unknown>;
}

// Shows "removed" with an Undo action. The API can only append, so Undo re-adds the player at the
// end of the list with the same name, role and priority; the original position cannot be restored.
export const useUndoRemove = ({ addPlayer, togglePriority }: UndoRemoveActions) => {
  const { showToast } = useToast();

  const restore = async (player: Player) => {
    const created = await addPlayer({ name: player.name, role: player.role });
    if (player.priority) await togglePriority(created.id);
  };

  return (player: Player) =>
    showToast({
      message: `${player.name} removido`,
      actionLabel: 'Desfazer',
      // A failed re-add is reported by the mutation's own error state (the page alert).
      onAction: () => void restore(player).catch(() => undefined),
    });
};
