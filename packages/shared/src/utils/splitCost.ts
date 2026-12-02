import type { RoomCost } from '../types/index.js';

export interface CostSplit {
  totalCents: number;
  perPlayerCents: number;
}

/**
 * Shows the cost both ways for the current number of players.
 *
 * A total is divided by the players and a per-player price is multiplied by them. Division rounds
 * up to the cent, so the per-player values always add up to at least the total. Returns null when
 * there is no cost or no players.
 */
export const splitCost = (cost: RoomCost | null, playerCount: number): CostSplit | null => {
  if (!cost || playerCount < 1) return null;
  if (cost.type === 'total') {
    return {
      totalCents: cost.amountCents,
      perPlayerCents: Math.ceil(cost.amountCents / playerCount),
    };
  }
  return { totalCents: cost.amountCents * playerCount, perPlayerCents: cost.amountCents };
};
