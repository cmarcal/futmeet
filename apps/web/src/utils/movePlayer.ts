export interface QuickMove {
  id: 'first' | 'up' | 'down' | 'last';
  label: string;
  /** Zero-based index the player moves to. */
  toIndex: number;
  /** True when the move would leave the player where they are. */
  disabled: boolean;
}

export const getQuickMoves = (index: number, total: number): QuickMove[] => {
  const last = Math.max(total - 1, 0);
  const targets: Pick<QuickMove, 'id' | 'label' | 'toIndex'>[] = [
    { id: 'first', label: 'Primeiro', toIndex: 0 },
    { id: 'up', label: 'Subir 1', toIndex: Math.max(index - 1, 0) },
    { id: 'down', label: 'Descer 1', toIndex: Math.min(index + 1, last) },
    { id: 'last', label: 'Último', toIndex: last },
  ];
  return targets.map((move) => ({ ...move, disabled: move.toIndex === index }));
};

export type PositionCheck =
  | { status: 'empty' }
  | { status: 'not-integer' }
  | { status: 'out-of-range' }
  | { status: 'same' }
  | { status: 'ok'; position: number };

/** Checks what was typed in the move field: whole numbers from 1 to total, other than the current place. */
export const checkTypedPosition = (raw: string, current: number, total: number): PositionCheck => {
  const text = raw.trim();
  if (text === '') return { status: 'empty' };
  if (!/^[+-]?\d+$/.test(text)) return { status: 'not-integer' };
  const position = Number(text);
  if (!Number.isSafeInteger(position) || position < 1 || position > total) {
    return { status: 'out-of-range' };
  }
  if (position === current) return { status: 'same' };
  return { status: 'ok', position };
};

/** A position (1-based) above the room limit sits in the waitlist. */
export const isWaitlistPosition = (
  position: number,
  capacity: number | null | undefined
): boolean => capacity !== null && capacity !== undefined && position > capacity;

export const buildMovedMessage = (
  name: string,
  position: number,
  capacity: number | null | undefined
): string =>
  `${name} agora é a ${position}ª${isWaitlistPosition(position, capacity) ? ' (lista de espera)' : ''}`;
