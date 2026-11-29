# Database backup and restore

> **Obsolete since the D1 repositories (#97).** The API no longer uses Postgres or `DATABASE_URL`. This page is kept until the cutover issue (#104) replaces it with the D1 equivalents (Time Travel, see [database migrations](database-migrations.md)).

Production uses a managed Postgres (ADR 20260406-005). Credentials and `DATABASE_URL` live only in GitHub Secrets, `production` environment (#72). Never paste a real URL into a file, a ticket or a log.

## Backups

1. Primary: enable the provider's automated backups with point-in-time recovery (Neon: history retention on the project; Supabase: PITR add-on; RDS: automated backups with at least 7 days of retention; Railway: scheduled backups). Set retention to the longest the plan allows.
2. Secondary: a logical dump, independent of the provider, at least weekly and before every risky migration:

```bash
pg_dump --format=custom --no-owner --file=futmeet-$(date +%F).dump "$DATABASE_URL"
```

Store the dump in access-controlled storage outside the repo. Dumps contain player data; treat them as secrets.

## Restore drill

Never restore over production. Restore into a scratch database, then verify.

Option A, provider point-in-time restore: create a branch or restored instance at a chosen timestamp (Neon: restore to a new branch; RDS: restore to a new instance), then use its connection string as `SCRATCH_DATABASE_URL`.

Option B, from a dump:

```bash
pg_restore --no-owner --dbname="$SCRATCH_DATABASE_URL" futmeet-YYYY-MM-DD.dump
```

Verify:

```bash
psql "$SCRATCH_DATABASE_URL" -c "select count(*) from rooms;" -c "select count(*) from games;" -c "select count(*) from room_players;"
psql "$SCRATCH_DATABASE_URL" -c "select name from knex_migrations order by id desc limit 1;"
```

Counts must match production within the data written since the backup, and the latest migration must match `npm run db:status`. Delete the scratch database afterwards.

## Real restore

1. Stop writes: scale the API to zero or put the site in maintenance.
2. Restore to a new database or branch (Option A or B).
3. Update the `DATABASE_URL` secret in the `production` environment, redeploy, and check `/health` and a room load.
4. Keep the old database until the new one is verified.

## Drill log

| Date | Method | Result | Who |
|---|---|---|---|
| pending | - | Not yet run: the drill needs the real production database and a provider account | owner |

Issue #66 acceptance requires one tested restore. Record it in this table when done.
