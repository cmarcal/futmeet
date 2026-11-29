import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Db, stmt } from '@core/framework/d1/index.js';
import { DEFAULT_SQLITE_PATH, openNodeDatabase } from '../nodeDatabase.js';

const dirs: string[] = [];

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe('openNodeDatabase', () => {
  it('defaults to a git-ignored file under .wrangler', () => {
    expect(DEFAULT_SQLITE_PATH).toBe('.wrangler/node/futmeet.sqlite');
  });

  it('opens SQLITE_PATH with the repository migrations applied', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'futmeet-node-db-'));
    dirs.push(dir);
    const database = openNodeDatabase({ SQLITE_PATH: join(dir, 'app.sqlite') });
    const tables = await new Db(database).all<{ name: string }>(
      stmt("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    );
    expect(tables.map((table) => table.name)).toEqual(
      expect.arrayContaining(['rooms', 'room_players', 'games', 'game_players', 'teams'])
    );
    database.close();
  });

  it('opens :memory: when asked to', () => {
    openNodeDatabase({ SQLITE_PATH: ':memory:' }).close();
  });
});
