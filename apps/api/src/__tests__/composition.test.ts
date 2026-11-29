import { describe, it, expect } from 'vitest';
import { RoomController } from '@modules/room/controller/index.js';
import { GameController } from '@modules/game/controller/index.js';
import { composeControllers } from '../composition.js';

describe('composeControllers', () => {
  it('wires room and game controllers from one database', () => {
    const db = { prepare: () => undefined, batch: () => undefined } as never;
    const { roomController, gameController } = composeControllers(db);
    expect(roomController).toBeInstanceOf(RoomController);
    expect(gameController).toBeInstanceOf(GameController);
  });
});
