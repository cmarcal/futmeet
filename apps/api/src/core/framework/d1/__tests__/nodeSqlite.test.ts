import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { Db, stmt } from '../index.js';
import { applyMigrations, createNodeD1, openNodeD1 } from '../nodeSqlite.js';
import { MIGRATIONS_DIR } from './testDatabase.js';

const { DatabaseSync: Database } = createRequire(import.meta.url)(
  'node:sqlite'
) as typeof import('node:sqlite');

const open = (): DatabaseSync => {
  const database = new Database(':memory:');
  database.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT UNIQUE)');
  return database;
};

const dirs: string[] = [];
const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'futmeet-sqlite-'));
  dirs.push(dir);
  return dir;
};

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe('createNodeD1', () => {
  it('returns rows as plain objects and counts changed rows, RETURNING included', async () => {
    const db = new Db(createNodeD1(open()));
    expect(await db.run(stmt('INSERT INTO t (v) VALUES (?1), (?2)', 'a', 'b'))).toBe(2);
    expect(await db.all(stmt('SELECT id, v FROM t ORDER BY id'))).toEqual([
      { id: 1, v: 'a' },
      { id: 2, v: 'b' },
    ]);
    expect(await db.all(stmt('UPDATE t SET v = v || ?1 RETURNING v', 'x'))).toEqual([
      { v: 'ax' },
      { v: 'bx' },
    ]);
    expect(await db.run(stmt('UPDATE t SET v = v || ?1', 'y'))).toBe(2);
    expect(await db.run(stmt('SELECT * FROM t'))).toBe(0);
  });

  it('rejects undefined and boolean parameters the way D1 does', async () => {
    const db = new Db(createNodeD1(open()));
    await expect(db.all(stmt('SELECT ?1', undefined))).rejects.toThrow(/D1_TYPE_ERROR/);
    await expect(db.all(stmt('SELECT ?1', true))).rejects.toThrow(/D1_TYPE_ERROR/);
  });

  it('accepts null, numbers and strings', async () => {
    const db = new Db(createNodeD1(open()));
    expect(await db.first(stmt('SELECT ?1 AS a, ?2 AS b, ?3 AS c', null, 7, 'x'))).toEqual({
      a: null,
      b: 7,
      c: 'x',
    });
  });

  it('batch runs statements in order and commits them together', async () => {
    const db = new Db(createNodeD1(open()));
    const results = await db.batch([
      stmt('INSERT INTO t (v) VALUES (?1)', 'a'),
      stmt('SELECT COUNT(*) AS n FROM t'),
    ]);
    expect(results[0]!.meta.changes).toBe(1);
    expect(results[1]!.results).toEqual([{ n: 1 }]);
  });

  it('batch rolls back every statement when one fails', async () => {
    const db = new Db(createNodeD1(open()));
    await db.run(stmt('INSERT INTO t (v) VALUES (?1)', 'a'));
    await expect(
      db.batch([
        stmt('INSERT INTO t (v) VALUES (?1)', 'b'),
        stmt('INSERT INTO t (v) VALUES (?1)', 'a'),
      ])
    ).rejects.toThrow(/UNIQUE constraint failed/);
    expect(await db.all(stmt('SELECT v FROM t'))).toEqual([{ v: 'a' }]);
  });

  it('batch rejects statements it did not prepare, and rolls back', async () => {
    const d1 = createNodeD1(open());
    const foreign = { bind: () => foreign, all: () => Promise.reject(new Error('unused')) };
    await expect(
      d1.batch([d1.prepare('INSERT INTO t (v) VALUES (?1)').bind('a'), foreign])
    ).rejects.toThrow(/only accepts statements/);
    expect(await new Db(d1).all(stmt('SELECT v FROM t'))).toEqual([]);
  });

  it('yields to the event loop so concurrent callers interleave between round trips', async () => {
    const db = new Db(createNodeD1(open()));
    const order: string[] = [];
    const first = db.all(stmt('SELECT 1')).then(() => order.push('db'));
    order.push('sync');
    await first;
    expect(order).toEqual(['sync', 'db']);
  });

  it('close() closes the database', async () => {
    const d1 = createNodeD1(open());
    d1.close();
    await expect(new Db(d1).all(stmt('SELECT 1'))).rejects.toThrow();
  });
});

describe('applyMigrations', () => {
  it('applies the SQL files in name order, once, and records them like wrangler does', () => {
    const dir = tempDir();
    writeFileSync(join(dir, '0002_b.sql'), 'CREATE TABLE b (id INTEGER);');
    writeFileSync(join(dir, '0001_a.sql'), 'CREATE TABLE a (id INTEGER);');
    writeFileSync(join(dir, 'notes.txt'), 'ignored');
    const database = new Database(':memory:');

    expect(applyMigrations(database, dir)).toEqual(['0001_a.sql', '0002_b.sql']);
    expect(applyMigrations(database, dir)).toEqual([]);
    expect(
      database
        .prepare('SELECT name FROM d1_migrations ORDER BY id')
        .all()
        .map((row) => row.name)
    ).toEqual(['0001_a.sql', '0002_b.sql']);

    writeFileSync(join(dir, '0003_c.sql'), 'CREATE TABLE c (id INTEGER);');
    expect(applyMigrations(database, dir)).toEqual(['0003_c.sql']);
  });

  it('rolls back a broken migration, does not record it and reports the error', () => {
    const dir = tempDir();
    writeFileSync(join(dir, '0001_ok.sql'), 'CREATE TABLE a (id INTEGER);');
    writeFileSync(join(dir, '0002_bad.sql'), 'CREATE TABLE b (id INTEGER); NOT SQL;');
    const database = new Database(':memory:');

    expect(() => applyMigrations(database, dir)).toThrow();
    expect(database.prepare('SELECT name FROM d1_migrations').all()).toEqual([
      expect.objectContaining({ name: '0001_ok.sql' }),
    ]);
    expect(database.prepare("SELECT name FROM sqlite_master WHERE name = 'b'").all()).toEqual([]);
  });

  it('applies the repository migrations to an empty database', () => {
    const database = new Database(':memory:');
    expect(applyMigrations(database, MIGRATIONS_DIR)).toHaveLength(5);
  });
});

describe('openNodeD1', () => {
  it('creates the folder and file, migrates, and keeps the data across reopen', async () => {
    const path = join(tempDir(), 'nested', 'dir', 'app.sqlite');
    const first = openNodeD1({ path, migrationsDir: MIGRATIONS_DIR });
    await new Db(first).run(stmt('INSERT INTO rooms (id) VALUES (?1)', 'room-1'));
    first.close();

    const second = openNodeD1({ path, migrationsDir: MIGRATIONS_DIR });
    expect(await new Db(second).all(stmt('SELECT id FROM rooms'))).toEqual([{ id: 'room-1' }]);
    second.close();
  });

  it('enforces foreign keys', async () => {
    const d1 = openNodeD1({ path: ':memory:', migrationsDir: MIGRATIONS_DIR });
    await expect(
      new Db(d1).run(
        stmt(
          'INSERT INTO room_players (id, room_id, name, position) VALUES (?1, ?2, ?3, 0)',
          '0'.repeat(36),
          'missing-room',
          'Ana'
        )
      )
    ).rejects.toThrow(/FOREIGN KEY constraint failed/);
    d1.close();
  });
});
