import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';

const loadNodeSqlite = (): typeof import('node:sqlite') =>
  createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

const { DatabaseSync: Database } = loadNodeSqlite();

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (relative: string): string => readFileSync(resolve(apiRoot, relative), 'utf8');
const migrationFiles = (): string[] =>
  readdirSync(resolve(apiRoot, 'migrations'))
    .filter((file) => file.endsWith('.sql'))
    .sort();

const UUID = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

const freshDb = (): DatabaseSync => {
  const db = new Database(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  migrationFiles().forEach((file) => db.exec(read(`migrations/${file}`)));
  return db;
};

const count = (db: DatabaseSync, table: string): number =>
  (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

const seedGraph = (db: DatabaseSync): void => {
  db.exec(`
    INSERT INTO rooms (id) VALUES ('room1');
    INSERT INTO room_players (id, room_id, name, position) VALUES ('${UUID(1)}', 'room1', 'Ana', 0);
    INSERT INTO games (id, room_id) VALUES ('game1', 'room1');
    INSERT INTO game_players (id, game_id, name, position) VALUES ('${UUID(2)}', 'game1', 'Bia', 0);
    INSERT INTO teams (id, game_id, name, position) VALUES ('${UUID(3)}', 'game1', 'Time 1', 1);
    INSERT INTO team_players (team_id, game_player_id) VALUES ('${UUID(3)}', '${UUID(2)}');
  `);
};

describe('D1 migrations', () => {
  let db: DatabaseSync;
  beforeEach(() => {
    db = freshDb();
  });

  it('are numbered 0001.. without gaps', () => {
    const files = migrationFiles();
    expect(files).toEqual([
      '0001_create_rooms.sql',
      '0002_create_room_players.sql',
      '0003_create_games.sql',
      '0004_create_game_players.sql',
      '0005_create_teams.sql',
      '0006_add_room_details.sql',
      '0007_add_player_role.sql',
      '0008_add_goalkeeper_role.sql',
      '0009_add_room_max_players.sql',
      '0010_create_feature_flags.sql',
      '0011_create_users_and_sessions.sql',
      '0012_add_room_visibility.sql',
      '0013_create_leagues.sql',
      '0014_add_league_player_role.sql',
      '0015_create_league_round_scores.sql',
      '0016_add_player_rating.sql',
      '0017_add_league_goals_and_assists.sql',
      '0018_add_league_share_token.sql',
    ]);
  });

  it('create all fourteen tables and the named indexes on an empty database', () => {
    const names = (type: string): string[] =>
      (
        db
          .prepare("SELECT name FROM sqlite_master WHERE type = ? AND name NOT LIKE 'sqlite_%'")
          .all(type) as { name: string }[]
      ).map((row) => row.name);
    expect(names('table').sort()).toEqual([
      'feature_flags',
      'game_players',
      'games',
      'league_players',
      'league_round_players',
      'league_round_scores',
      'league_rounds',
      'leagues',
      'room_players',
      'rooms',
      'sessions',
      'team_players',
      'teams',
      'users',
    ]);
    expect(names('index')).toEqual(
      expect.arrayContaining([
        'idx_room_players_room_id',
        'idx_room_players_position',
        'idx_game_players_game_id',
        'idx_game_players_position',
        'idx_teams_game_id',
        'idx_sessions_user_id',
        'idx_sessions_expires_at',
        'idx_leagues_owner_user_id',
        'idx_leagues_share_token',
        'idx_league_players_position',
        'idx_league_rounds_number',
        'idx_league_rounds_room_id',
        'idx_league_round_scores_player',
      ])
    );
  });

  it('store timestamps as ISO 8601 UTC text with milliseconds', () => {
    db.exec("INSERT INTO rooms (id) VALUES ('room1')");
    const row = db.prepare('SELECT created_at FROM rooms').get() as { created_at: string };
    expect(row.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(Math.abs(Date.parse(row.created_at) - Date.now())).toBeLessThan(60_000);
  });

  it('keeps rows that exist before 0016 unrated', () => {
    const old = new Database(':memory:');
    migrationFiles()
      .filter((file) => file < '0016')
      .forEach((file) => old.exec(read(`migrations/${file}`)));
    old.exec(`
      INSERT INTO rooms (id) VALUES ('room1');
      INSERT INTO room_players (id, room_id, name, position) VALUES ('${UUID(1)}', 'room1', 'Ana', 0);
      INSERT INTO games (id, room_id) VALUES ('game1', 'room1');
      INSERT INTO game_players (id, game_id, name, position) VALUES ('${UUID(2)}', 'game1', 'Bia', 0);
    `);
    old.exec(read('migrations/0016_add_player_rating.sql'));
    expect(old.prepare('SELECT rating_tenths FROM room_players').get()).toEqual({
      rating_tenths: null,
    });
    expect(old.prepare('SELECT rating_tenths FROM game_players').get()).toEqual({
      rating_tenths: null,
    });
  });

  it.each(['room_players', 'game_players'])(
    '%s.rating_tenths accepts NULL and 0 to 100 and rejects values outside the range',
    (table) => {
      seedGraph(db);
      const set = (value: string): void => db.exec(`UPDATE ${table} SET rating_tenths = ${value}`);
      for (const ok of ['NULL', '0', '55', '100']) expect(() => set(ok)).not.toThrow();
      for (const bad of ['-1', '101']) expect(() => set(bad)).toThrow(/CHECK/);
      // A fractional value inside the range is stored as is: the column affinity does not reject it.
      set('7.5');
      expect(db.prepare(`SELECT rating_tenths FROM ${table}`).get()).toEqual({
        rating_tenths: 7.5,
      });
    }
  );

  it('rooms.visibility defaults to public, accepts private and rejects other values', () => {
    db.exec("INSERT INTO rooms (id) VALUES ('room1')");
    expect(db.prepare('SELECT visibility FROM rooms').get()).toEqual({ visibility: 'public' });
    db.exec("UPDATE rooms SET visibility = 'private'");
    expect(db.prepare('SELECT visibility FROM rooms').get()).toEqual({ visibility: 'private' });
    expect(() => db.exec("UPDATE rooms SET visibility = 'secret'")).toThrow(/CHECK/);
    expect(() => db.exec('UPDATE rooms SET visibility = NULL')).toThrow(/NOT NULL/);
  });

  it('gives rooms that exist before 0012 the public visibility', () => {
    const old = new Database(':memory:');
    migrationFiles()
      .filter((file) => file < '0012')
      .forEach((file) => old.exec(read(`migrations/${file}`)));
    old.exec("INSERT INTO rooms (id) VALUES ('old1')");
    old.exec(read('migrations/0012_add_room_visibility.sql'));
    expect(old.prepare('SELECT visibility FROM rooms').get()).toEqual({ visibility: 'public' });
  });

  it('default priority to 0 and notes to NULL', () => {
    seedGraph(db);
    expect(db.prepare('SELECT priority, notes FROM room_players').get()).toMatchObject({
      priority: 0,
      notes: null,
    });
  });

  it('role defaults to NULL, accepts the four roles and rejects anything else', () => {
    seedGraph(db);
    expect(db.prepare('SELECT role FROM room_players').get()).toEqual({ role: null });
    expect(db.prepare('SELECT role FROM game_players').get()).toEqual({ role: null });
    for (const role of ['goalkeeper', 'defender', 'midfielder', 'attacker']) {
      db.exec(`UPDATE room_players SET role = '${role}'`);
      db.exec(`UPDATE game_players SET role = '${role}'`);
    }
    db.exec('UPDATE room_players SET role = NULL');
    expect(() => db.exec("UPDATE room_players SET role = 'keeper'")).toThrow(
      /CHECK constraint failed/
    );
    expect(() => db.exec("UPDATE game_players SET role = 'keeper'")).toThrow(
      /CHECK constraint failed/
    );
  });

  describe('0008 goalkeeper rebuild', () => {
    const upgradedDb = (): DatabaseSync => {
      const old = new Database(':memory:');
      old.exec('PRAGMA foreign_keys = ON');
      migrationFiles()
        .filter((file) => file < '0008')
        .forEach((file) => old.exec(read(`migrations/${file}`)));
      old.exec(`
        INSERT INTO rooms (id) VALUES ('room1');
        INSERT INTO room_players (id, room_id, name, priority, notes, position, role)
          VALUES ('${UUID(1)}', 'room1', 'Ana', 1, 'nota', 0, 'defender'),
                 ('${UUID(4)}', 'room1', 'Caio', 0, NULL, 1, NULL);
        INSERT INTO games (id, room_id) VALUES ('game1', 'room1');
        INSERT INTO game_players (id, game_id, name, position, role)
          VALUES ('${UUID(2)}', 'game1', 'Bia', 0, 'attacker');
        INSERT INTO teams (id, game_id, name, position) VALUES ('${UUID(3)}', 'game1', 'Time 1', 1);
        INSERT INTO team_players (team_id, game_player_id) VALUES ('${UUID(3)}', '${UUID(2)}');
      `);
      old.exec('BEGIN');
      old.exec(read('migrations/0008_add_goalkeeper_role.sql'));
      old.exec('COMMIT');
      return old;
    };

    it('keeps every row, id, position and role', () => {
      const up = upgradedDb();
      expect(
        up
          .prepare(
            'SELECT id, name, priority, notes, position, role FROM room_players ORDER BY position'
          )
          .all()
      ).toEqual([
        { id: UUID(1), name: 'Ana', priority: 1, notes: 'nota', position: 0, role: 'defender' },
        { id: UUID(4), name: 'Caio', priority: 0, notes: null, position: 1, role: null },
      ]);
      expect(up.prepare('SELECT id, position, role FROM game_players').all()).toEqual([
        { id: UUID(2), position: 0, role: 'attacker' },
      ]);
      expect(count(up, 'team_players')).toBe(1);
    });

    it('accepts goalkeeper after the rebuild and still rejects other values', () => {
      const up = upgradedDb();
      up.exec("UPDATE room_players SET role = 'goalkeeper'");
      up.exec("UPDATE game_players SET role = 'goalkeeper'");
      expect(() => up.exec("UPDATE room_players SET role = 'keeper'")).toThrow(
        /CHECK constraint failed/
      );
      expect(() => up.exec("UPDATE game_players SET role = 'keeper'")).toThrow(
        /CHECK constraint failed/
      );
    });

    it('recreates the indexes, including the unique position', () => {
      const up = upgradedDb();
      const names = (
        up.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all() as {
          name: string;
        }[]
      ).map((row) => row.name);
      expect(names).toEqual(
        expect.arrayContaining([
          'idx_room_players_room_id',
          'idx_room_players_position',
          'idx_game_players_game_id',
          'idx_game_players_position',
        ])
      );
      expect(() =>
        up.exec(
          `INSERT INTO room_players (id, room_id, name, position) VALUES ('${UUID(9)}', 'room1', 'Dup', 0)`
        )
      ).toThrow(/UNIQUE constraint failed/);
    });

    it('keeps team_players tied to game_players by foreign key', () => {
      const up = upgradedDb();
      expect(up.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
      expect(() =>
        up.exec(
          `INSERT INTO team_players (team_id, game_player_id) VALUES ('${UUID(3)}', '${UUID(8)}')`
        )
      ).toThrow(/FOREIGN KEY constraint failed/);
      expect(() => up.exec(`DELETE FROM game_players WHERE id = '${UUID(2)}'`)).toThrow(
        /FOREIGN KEY constraint failed/
      );
    });

    it('still cascades game deletion to players and teams', () => {
      const up = upgradedDb();
      up.exec("DELETE FROM games WHERE id = 'game1'");
      expect(count(up, 'game_players')).toBe(0);
      expect(count(up, 'team_players')).toBe(0);
    });
  });

  describe('CHECK constraints', () => {
    beforeEach(() => {
      db.exec("INSERT INTO rooms (id) VALUES ('room1')");
    });

    it.each([1, 11, 0])('reject games.team_count = %i', (teamCount) => {
      expect(() =>
        db.exec(`INSERT INTO games (id, team_count) VALUES ('g', ${teamCount})`)
      ).toThrow(/CHECK constraint failed/);
    });

    it.each([2, 10])('accept games.team_count = %i', (teamCount) => {
      db.exec(`INSERT INTO games (id, team_count) VALUES ('g', ${teamCount})`);
      expect(count(db, 'games')).toBe(1);
    });

    it('rejects an unknown game_status and accepts setup and complete', () => {
      expect(() => db.exec("INSERT INTO games (id, game_status) VALUES ('g', 'running')")).toThrow(
        /games_game_status_check/
      );
      db.exec("INSERT INTO games (id, game_status) VALUES ('g1', 'setup')");
      db.exec("INSERT INTO games (id, game_status) VALUES ('g2', 'complete')");
      expect(count(db, 'games')).toBe(2);
    });

    it('leaves every room detail NULL by default and accepts a full set', () => {
      expect(
        db
          .prepare(
            'SELECT play_date, play_time, place_name, map_url, cost_per_player_cents, max_players FROM rooms'
          )
          .get()
      ).toEqual({
        play_date: null,
        play_time: null,
        place_name: null,
        map_url: null,
        cost_per_player_cents: null,
        max_players: null,
      });
      db.exec(`UPDATE rooms SET play_date = '2026-12-05', play_time = '19:30', place_name = 'Quadra',
        map_url = 'https://maps.example.com', cost_per_player_cents = 0`);
      expect(db.prepare('SELECT cost_per_player_cents FROM rooms').get()).toEqual({
        cost_per_player_cents: 0,
      });
    });

    it.each([2, 100])('accepts max_players = %i', (limit) => {
      db.exec(`UPDATE rooms SET max_players = ${limit}`);
      expect(db.prepare('SELECT max_players FROM rooms').get()).toEqual({ max_players: limit });
    });

    it.each([
      ["play_date = 'ontem'"],
      ["play_time = '7pm'"],
      ["place_name = ''"],
      [`place_name = '${'a'.repeat(101)}'`],
      [`map_url = '${'a'.repeat(501)}'`],
      ['cost_per_player_cents = -1'],
      ['max_players = 1'],
      ['max_players = 101'],
    ])('rejects room details %s', (assignment) => {
      expect(() => db.exec(`UPDATE rooms SET ${assignment}`)).toThrow(/CHECK constraint failed/);
    });

    it('rejects ids longer than 21 characters and empty ids', () => {
      expect(() => db.exec(`INSERT INTO rooms (id) VALUES ('${'a'.repeat(22)}')`)).toThrow(
        /CHECK constraint failed/
      );
      expect(() => db.exec("INSERT INTO rooms (id) VALUES ('')")).toThrow(
        /CHECK constraint failed/
      );
    });

    it('rejects player ids that are not 36 characters', () => {
      expect(() =>
        db.exec(
          "INSERT INTO room_players (id, room_id, name, position) VALUES ('x', 'room1', 'A', 0)"
        )
      ).toThrow(/CHECK constraint failed/);
    });

    it('rejects names over 50 and notes over 500 characters, accepts the limits', () => {
      const insert = (name: string, notes: string, position: number): void =>
        db.exec(
          `INSERT INTO room_players (id, room_id, name, notes, position)
           VALUES ('${UUID(position + 1)}', 'room1', '${name}', '${notes}', ${position})`
        );
      expect(() => insert('n'.repeat(51), '', 0)).toThrow(/CHECK constraint failed/);
      expect(() => insert('n', 'x'.repeat(501), 1)).toThrow(/CHECK constraint failed/);
      insert('n'.repeat(50), 'x'.repeat(500), 2);
      expect(count(db, 'room_players')).toBe(1);
    });

    it('rejects a priority outside 0 and 1', () => {
      expect(() =>
        db.exec(
          `INSERT INTO room_players (id, room_id, name, priority, position)
           VALUES ('${UUID(1)}', 'room1', 'A', 2, 0)`
        )
      ).toThrow(/CHECK constraint failed/);
    });

    it('rejects NULL in NOT NULL columns', () => {
      expect(() =>
        db.exec(
          `INSERT INTO room_players (id, room_id, name, position)
           VALUES ('${UUID(1)}', 'room1', NULL, 0)`
        )
      ).toThrow(/NOT NULL constraint failed/);
    });
  });

  describe('unique position indexes', () => {
    it('reject a duplicate position inside a room but allow it across rooms', () => {
      db.exec("INSERT INTO rooms (id) VALUES ('room1'), ('room2')");
      const insert = (id: number, room: string, position: number): void =>
        db.exec(
          `INSERT INTO room_players (id, room_id, name, position)
           VALUES ('${UUID(id)}', '${room}', 'A', ${position})`
        );
      insert(1, 'room1', 0);
      expect(() => insert(2, 'room1', 0)).toThrow(/UNIQUE constraint failed/);
      insert(3, 'room2', 0);
      expect(count(db, 'room_players')).toBe(2);
    });

    it('reject a duplicate position inside a game', () => {
      db.exec("INSERT INTO games (id) VALUES ('game1')");
      const insert = (id: number): void =>
        db.exec(
          `INSERT INTO game_players (id, game_id, name, position)
           VALUES ('${UUID(id)}', 'game1', 'A', 0)`
        );
      insert(1);
      expect(() => insert(2)).toThrow(/UNIQUE constraint failed/);
    });
  });

  describe('foreign keys', () => {
    it('are enforced', () => {
      expect(() =>
        db.exec(
          `INSERT INTO room_players (id, room_id, name, position)
           VALUES ('${UUID(1)}', 'missing', 'A', 0)`
        )
      ).toThrow(/FOREIGN KEY constraint failed/);
      expect(() => db.exec("INSERT INTO games (id, room_id) VALUES ('g', 'missing')")).toThrow(
        /FOREIGN KEY constraint failed/
      );
    });

    it('cascade from a room to its players', () => {
      seedGraph(db);
      db.exec("INSERT INTO rooms (id) VALUES ('room2')");
      db.exec(
        `INSERT INTO room_players (id, room_id, name, position) VALUES ('${UUID(9)}', 'room2', 'Z', 0)`
      );
      db.exec('DELETE FROM games');
      db.exec("DELETE FROM rooms WHERE id = 'room1'");
      expect(count(db, 'room_players')).toBe(1);
    });

    it('do not let a room with games be deleted (no cascade on games.room_id)', () => {
      seedGraph(db);
      expect(() => db.exec("DELETE FROM rooms WHERE id = 'room1'")).toThrow(
        /FOREIGN KEY constraint failed/
      );
    });

    it('cascade from a game to its players, teams and team assignments', () => {
      seedGraph(db);
      db.exec("DELETE FROM games WHERE id = 'game1'");
      expect(count(db, 'game_players')).toBe(0);
      expect(count(db, 'teams')).toBe(0);
      expect(count(db, 'team_players')).toBe(0);
      expect(count(db, 'room_players')).toBe(1);
    });

    it('cascade from a team to its assignments but keep the game players', () => {
      seedGraph(db);
      db.exec(`DELETE FROM teams WHERE id = '${UUID(3)}'`);
      expect(count(db, 'team_players')).toBe(0);
      expect(count(db, 'game_players')).toBe(1);
    });

    it('do not let an assigned game player be deleted on its own', () => {
      seedGraph(db);
      expect(() => db.exec(`DELETE FROM game_players WHERE id = '${UUID(2)}'`)).toThrow(
        /FOREIGN KEY constraint failed/
      );
    });
  });

  describe('feature_flags', () => {
    it('stores a flag as off unless it is set', () => {
      db.exec("INSERT INTO feature_flags (name) VALUES ('waitlist')");
      expect(db.prepare('SELECT enabled FROM feature_flags').get()).toMatchObject({ enabled: 0 });
    });

    it('accepts 0 and 1 and rejects any other value', () => {
      db.exec("INSERT INTO feature_flags (name, enabled) VALUES ('a', 1), ('b', 0)");
      expect(() => db.exec("INSERT INTO feature_flags (name, enabled) VALUES ('c', 2)")).toThrow(
        /CHECK constraint failed/
      );
      expect(count(db, 'feature_flags')).toBe(2);
    });

    it('rejects a duplicate name', () => {
      db.exec("INSERT INTO feature_flags (name) VALUES ('waitlist')");
      expect(() => db.exec("INSERT INTO feature_flags (name) VALUES ('waitlist')")).toThrow(
        /UNIQUE constraint failed/
      );
    });

    it('treats names that differ in case as different flags', () => {
      db.exec("INSERT INTO feature_flags (name) VALUES ('waitlist'), ('Waitlist')");
      expect(count(db, 'feature_flags')).toBe(2);
    });
  });

  describe('users and sessions', () => {
    const HASH = 'a'.repeat(64);

    it('keeps one user per provider and subject', () => {
      const db = freshDb();
      db.exec(`INSERT INTO users (id, provider, subject) VALUES ('${UUID(1)}', 'idp', 'sub-1')`);
      expect(() =>
        db.exec(`INSERT INTO users (id, provider, subject) VALUES ('${UUID(2)}', 'idp', 'sub-1')`)
      ).toThrow(/UNIQUE/);
    });

    it('allows the same subject under another provider', () => {
      const db = freshDb();
      db.exec(`INSERT INTO users (id, provider, subject) VALUES ('${UUID(1)}', 'idp-a', 'sub-1')`);
      db.exec(`INSERT INTO users (id, provider, subject) VALUES ('${UUID(2)}', 'idp-b', 'sub-1')`);
      expect(count(db, 'users')).toBe(2);
    });

    it('requires a 64 character session id and an existing user', () => {
      const db = freshDb();
      db.exec(`INSERT INTO users (id, provider, subject) VALUES ('${UUID(1)}', 'idp', 'sub-1')`);
      expect(() =>
        db.exec(
          `INSERT INTO sessions (id, user_id, expires_at, refreshed_at) VALUES ('short', '${UUID(1)}', 'x', 'x')`
        )
      ).toThrow(/CHECK/);
      expect(() =>
        db.exec(
          `INSERT INTO sessions (id, user_id, expires_at, refreshed_at) VALUES ('${HASH}', '${UUID(9)}', 'x', 'x')`
        )
      ).toThrow(/FOREIGN KEY/);
    });

    it('deletes a user together with their sessions', () => {
      const db = freshDb();
      db.exec(`INSERT INTO users (id, provider, subject) VALUES ('${UUID(1)}', 'idp', 'sub-1')`);
      db.exec(
        `INSERT INTO sessions (id, user_id, expires_at, refreshed_at) VALUES ('${HASH}', '${UUID(1)}', 'x', 'x')`
      );
      db.exec(`DELETE FROM users WHERE id = '${UUID(1)}'`);
      expect(count(db, 'sessions')).toBe(0);
    });
  });

  describe('leagues', () => {
    const OWNER = UUID(100);
    const seedLeague = (): void => {
      db.exec(`INSERT INTO users (id, provider, subject) VALUES ('${OWNER}', 'idp', 'sub-1')`);
      db.exec(
        `INSERT INTO leagues (id, owner_user_id, name) VALUES ('league1', '${OWNER}', 'Racha')`
      );
    };
    const addPlayer = (n: number, name: string, position: number, kind?: string): void =>
      db.exec(
        `INSERT INTO league_players (id, league_id, name, position${kind ? ', kind' : ''})
         VALUES ('${UUID(n)}', 'league1', '${name}', ${position}${kind ? `, '${kind}'` : ''})`
      );

    it('stores a created_at timestamp and defaults the player kind to regular', () => {
      seedLeague();
      addPlayer(1, 'Ana', 0);
      expect(db.prepare('SELECT created_at FROM leagues').get()).toEqual({
        created_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),
      });
      expect(db.prepare('SELECT kind FROM league_players').get()).toEqual({ kind: 'regular' });
    });

    it('has no share token until the owner creates one, and keeps a token unique', () => {
      seedLeague();
      expect(db.prepare('SELECT share_token FROM leagues').get()).toEqual({ share_token: null });
      db.exec(
        `INSERT INTO leagues (id, owner_user_id, name) VALUES ('league2', '${OWNER}', 'Outro')`
      );
      // Many leagues can have no token at once, but a token belongs to one league.
      db.exec("UPDATE leagues SET share_token = 'abc' WHERE id = 'league1'");
      expect(() => db.exec("UPDATE leagues SET share_token = 'abc' WHERE id = 'league2'")).toThrow(
        /UNIQUE constraint failed/
      );
      db.exec("UPDATE leagues SET share_token = NULL WHERE id = 'league1'");
      db.exec("UPDATE leagues SET share_token = 'abc' WHERE id = 'league2'");
    });

    it('accepts regular and rotating and rejects any other kind', () => {
      seedLeague();
      addPlayer(1, 'Ana', 0, 'regular');
      addPlayer(2, 'Bia', 1, 'rotating');
      expect(() => addPlayer(3, 'Caio', 2, 'guest')).toThrow(/CHECK constraint failed/);
    });

    it('accepts the four roles and NULL on a league player and rejects any other value', () => {
      seedLeague();
      const setRole = (n: number, role: string | null): void =>
        db.exec(
          `INSERT INTO league_players (id, league_id, name, position, role)
           VALUES ('${UUID(n)}', 'league1', 'P${n}', ${n}, ${role === null ? 'NULL' : `'${role}'`})`
        );
      ['goalkeeper', 'defender', 'midfielder', 'attacker', null].forEach((role, i) =>
        setRole(i + 1, role)
      );
      expect(db.prepare('SELECT COUNT(*) AS n FROM league_players').get()).toEqual({ n: 5 });
      expect(() => setRole(6, 'striker')).toThrow(/CHECK constraint failed/);
      addPlayer(7, 'Sem', 7);
      expect(db.prepare("SELECT role FROM league_players WHERE name = 'Sem'").get()).toEqual({
        role: null,
      });
    });

    it('limits league names to 1..60 and player names to 1..50 characters', () => {
      db.exec(`INSERT INTO users (id, provider, subject) VALUES ('${OWNER}', 'idp', 'sub-1')`);
      const league = (name: string): void =>
        db.exec(
          `INSERT INTO leagues (id, owner_user_id, name) VALUES ('l${name.length}', '${OWNER}', '${name}')`
        );
      expect(() => league('')).toThrow(/CHECK constraint failed/);
      expect(() => league('n'.repeat(61))).toThrow(/CHECK constraint failed/);
      league('n'.repeat(60));
      db.exec(
        "INSERT INTO leagues (id, owner_user_id, name) VALUES ('league1', '${OWNER}', 'Racha')".replace(
          '${OWNER}',
          OWNER
        )
      );
      expect(() => addPlayer(1, '', 0)).toThrow(/CHECK constraint failed/);
      expect(() => addPlayer(2, 'n'.repeat(51), 1)).toThrow(/CHECK constraint failed/);
      addPlayer(3, 'n'.repeat(50), 2);
    });

    it('rejects a player id that is not a uuid length and a negative position', () => {
      seedLeague();
      expect(() =>
        db.exec(
          "INSERT INTO league_players (id, league_id, name, position) VALUES ('x', 'league1', 'A', 0)"
        )
      ).toThrow(/CHECK constraint failed/);
      expect(() => addPlayer(1, 'Ana', -1)).toThrow(/CHECK constraint failed/);
    });

    it('leaves the details NULL by default and accepts a full set', () => {
      seedLeague();
      expect(
        db
          .prepare(
            'SELECT place_name, map_url, play_time, cost_per_player_cents, max_players FROM leagues'
          )
          .get()
      ).toEqual({
        place_name: null,
        map_url: null,
        play_time: null,
        cost_per_player_cents: null,
        max_players: null,
      });
      db.exec(`UPDATE leagues SET place_name = 'Quadra', map_url = 'https://maps.example.com',
        play_time = '19:30', cost_per_player_cents = 0, max_players = 14`);
      expect(db.prepare('SELECT max_players FROM leagues').get()).toEqual({ max_players: 14 });
    });

    it.each([
      ["place_name = ''"],
      [`place_name = '${'a'.repeat(101)}'`],
      ["map_url = ''"],
      [`map_url = '${'a'.repeat(501)}'`],
      ["play_time = '7pm'"],
      ["play_time = '3:30'"],
      ['cost_per_player_cents = -1'],
      ['max_players = 1'],
      ['max_players = 101'],
    ])('rejects league details %s', (assignment) => {
      seedLeague();
      expect(() => db.exec(`UPDATE leagues SET ${assignment}`)).toThrow(/CHECK constraint failed/);
    });

    it.each([2, 100])('accepts max_players = %i', (limit) => {
      seedLeague();
      db.exec(`UPDATE leagues SET max_players = ${limit}`);
      expect(db.prepare('SELECT max_players FROM leagues').get()).toEqual({ max_players: limit });
    });

    it('rejects the same name ignoring case inside a league but allows it in another league', () => {
      seedLeague();
      db.exec(
        `INSERT INTO leagues (id, owner_user_id, name) VALUES ('league2', '${OWNER}', 'Outra')`
      );
      addPlayer(1, 'Ana', 0);
      expect(() => addPlayer(2, 'ana', 1)).toThrow(/UNIQUE constraint failed/);
      db.exec(
        `INSERT INTO league_players (id, league_id, name, position) VALUES ('${UUID(3)}', 'league2', 'ana', 0)`
      );
      expect(count(db, 'league_players')).toBe(2);
    });

    it('rejects a duplicate position inside a league', () => {
      seedLeague();
      addPlayer(1, 'Ana', 0);
      expect(() => addPlayer(2, 'Bia', 0)).toThrow(/UNIQUE constraint failed/);
    });

    it('needs an existing owner', () => {
      expect(() =>
        db.exec(
          `INSERT INTO leagues (id, owner_user_id, name) VALUES ('league1', '${UUID(9)}', 'Racha')`
        )
      ).toThrow(/FOREIGN KEY constraint failed/);
    });

    it('cascades from a user to the leagues, the roster and the rounds', () => {
      seedLeague();
      addPlayer(1, 'Ana', 0);
      db.exec("INSERT INTO rooms (id) VALUES ('room1')");
      db.exec(
        `INSERT INTO room_players (id, room_id, name, position) VALUES ('${UUID(2)}', 'room1', 'Ana', 0)`
      );
      db.exec(
        "INSERT INTO league_rounds (id, league_id, room_id, round_number) VALUES ('round1', 'league1', 'room1', 1)"
      );
      db.exec(
        `INSERT INTO league_round_players (round_id, league_player_id, room_player_id) VALUES ('round1', '${UUID(1)}', '${UUID(2)}')`
      );
      db.exec(`DELETE FROM users WHERE id = '${OWNER}'`);
      expect(count(db, 'leagues')).toBe(0);
      expect(count(db, 'league_players')).toBe(0);
      expect(count(db, 'league_rounds')).toBe(0);
      expect(count(db, 'league_round_players')).toBe(0);
      expect(count(db, 'rooms')).toBe(1);
      expect(count(db, 'room_players')).toBe(1);
    });

    it('keeps one round number and one room per round, and one row per player in a round', () => {
      seedLeague();
      addPlayer(1, 'Ana', 0);
      db.exec("INSERT INTO rooms (id) VALUES ('room1'), ('room2')");
      db.exec(
        "INSERT INTO league_rounds (id, league_id, room_id, round_number) VALUES ('round1', 'league1', 'room1', 1)"
      );
      expect(() =>
        db.exec(
          "INSERT INTO league_rounds (id, league_id, room_id, round_number) VALUES ('round2', 'league1', 'room2', 1)"
        )
      ).toThrow(/UNIQUE constraint failed/);
      expect(() =>
        db.exec(
          "INSERT INTO league_rounds (id, league_id, room_id, round_number) VALUES ('round2', 'league1', 'room1', 2)"
        )
      ).toThrow(/UNIQUE constraint failed/);
      expect(() =>
        db.exec(
          "INSERT INTO league_rounds (id, league_id, room_id, round_number) VALUES ('round2', 'league1', 'room2', 0)"
        )
      ).toThrow(/CHECK constraint failed/);
      db.exec(
        `INSERT INTO league_round_players (round_id, league_player_id) VALUES ('round1', '${UUID(1)}')`
      );
      expect(() =>
        db.exec(
          `INSERT INTO league_round_players (round_id, league_player_id) VALUES ('round1', '${UUID(1)}')`
        )
      ).toThrow(/UNIQUE constraint failed/);
    });

    it('sets the linked room player to NULL when a guest removes the row', () => {
      seedLeague();
      addPlayer(1, 'Ana', 0);
      db.exec("INSERT INTO rooms (id) VALUES ('room1')");
      db.exec(
        `INSERT INTO room_players (id, room_id, name, position) VALUES ('${UUID(2)}', 'room1', 'Ana', 0)`
      );
      db.exec(
        "INSERT INTO league_rounds (id, league_id, room_id, round_number) VALUES ('round1', 'league1', 'room1', 1)"
      );
      db.exec(
        `INSERT INTO league_round_players (round_id, league_player_id, room_player_id) VALUES ('round1', '${UUID(1)}', '${UUID(2)}')`
      );
      db.exec(`DELETE FROM room_players WHERE id = '${UUID(2)}'`);
      expect(db.prepare('SELECT room_player_id FROM league_round_players').get()).toEqual({
        room_player_id: null,
      });
    });
  });

  describe('league round scores', () => {
    const seedScores = (): void => {
      db.exec(`INSERT INTO users (id, provider, subject) VALUES ('${UUID(9)}', 'idp', 'a')`);
      db.exec(
        `INSERT INTO leagues (id, owner_user_id, name) VALUES ('league1', '${UUID(9)}', 'Racha')`
      );
      db.exec(
        `INSERT INTO league_players (id, league_id, name, position) VALUES ('${UUID(1)}', 'league1', 'Ana', 0)`
      );
      db.exec("INSERT INTO rooms (id) VALUES ('room1')");
      db.exec(
        "INSERT INTO league_rounds (id, league_id, room_id, round_number) VALUES ('round1', 'league1', 'room1', 1)"
      );
    };
    const addScore = (value: number): void =>
      db.exec(
        `INSERT INTO league_round_scores (round_id, league_player_id, value_tenths, updated_at) VALUES ('round1', '${UUID(1)}', ${value}, 'now')`
      );

    it('accepts 0 to 100 tenths and rejects values outside', () => {
      seedScores();
      addScore(0);
      db.exec('DELETE FROM league_round_scores');
      addScore(100);
      db.exec('DELETE FROM league_round_scores');
      expect(() => addScore(101)).toThrow(/CHECK constraint failed/);
      expect(() => addScore(-1)).toThrow(/CHECK constraint failed/);
    });

    it('leaves goals and assists NULL (not recorded) and accepts zero or more, never negative', () => {
      seedScores();
      addScore(70);
      expect(db.prepare('SELECT goals, assists FROM league_round_scores').get()).toMatchObject({
        goals: null,
        assists: null,
      });
      db.exec('UPDATE league_round_scores SET goals = 0, assists = 3');
      expect(() => db.exec('UPDATE league_round_scores SET goals = -1')).toThrow(
        /CHECK constraint failed/
      );
      expect(() => db.exec('UPDATE league_round_scores SET assists = -1')).toThrow(
        /CHECK constraint failed/
      );
    });

    it('keeps one row per player in a round', () => {
      seedScores();
      addScore(70);
      expect(() => addScore(80)).toThrow(/UNIQUE constraint failed/);
    });

    it('goes with its round, its player or its league', () => {
      seedScores();
      addScore(70);
      db.exec("DELETE FROM league_rounds WHERE id = 'round1'");
      expect(count(db, 'league_round_scores')).toBe(0);

      db.exec(
        "INSERT INTO league_rounds (id, league_id, room_id, round_number) VALUES ('round1', 'league1', 'room1', 1)"
      );
      addScore(70);
      db.exec(`DELETE FROM league_players WHERE id = '${UUID(1)}'`);
      expect(count(db, 'league_round_scores')).toBe(0);

      db.exec(
        `INSERT INTO league_players (id, league_id, name, position) VALUES ('${UUID(1)}', 'league1', 'Ana', 0)`
      );
      addScore(70);
      db.exec("DELETE FROM leagues WHERE id = 'league1'");
      expect(count(db, 'league_round_scores')).toBe(0);
    });
  });

  describe('seed', () => {
    it('loads into a migrated database and can run twice', () => {
      db.exec(read('seeds/01_initial_data.sql'));
      db.exec(read('seeds/01_initial_data.sql'));
      expect(count(db, 'rooms')).toBe(1);
      expect(count(db, 'room_players')).toBe(8);
      expect(count(db, 'games')).toBe(1);
      expect(count(db, 'game_players')).toBe(8);
      expect(count(db, 'teams')).toBe(2);
      expect(count(db, 'team_players')).toBe(8);
      expect(
        db.prepare('SELECT priority FROM room_players WHERE name = ?').get('João')
      ).toMatchObject({ priority: 1 });
    });
  });
});
