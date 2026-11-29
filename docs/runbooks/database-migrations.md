# Database migrations runbook

The database is Cloudflare D1 (SQLite). Schema changes are forward-only SQL files in `apps/api/migrations/`, named `NNNN_description.sql` (Wrangler format). Decisions: [ADR 020](../../src/docs/adr/20261129-020-d1-schema-and-migrations.md) and [ADR 021](../../src/docs/adr/20261129-021-d1-repositories.md).

## Add a migration

1. Create the next numbered file in `apps/api/migrations/`. Never edit a file that has been applied anywhere.
2. SQLite cannot add constraints with `ALTER TABLE`; use a new table and copy for anything beyond `ADD COLUMN`.
3. Test it: `npm run d1:check` (empty local D1 plus seed) and the repository tests, which apply every file to an in-memory SQLite database.

## Apply

| Where | Command (from `apps/api`) |
|---|---|
| Local D1 used by `wrangler dev` | `npm run d1:migrate`; `npm run d1:reset` starts over |
| Node entry (`npm run dev`) | nothing to run: the entry applies pending files to its SQLite file on start |
| Remote D1 (preview, production) | `wrangler d1 migrations apply DB --env <preview\|production>`, added to the deploy workflow by the Cloudflare deploy issue (#103) |

Both tools record applied files in the `d1_migrations` table, so a file runs once per database.

## Rollback

There are no down migrations. For a bad migration or bad data change on a remote D1, restore with Time Travel (7 days on the free plan, destructive, restores the whole database in place):

```
wrangler d1 time-travel info <database>
wrangler d1 time-travel restore <database> --timestamp=<unix>
```

Note the timestamp before applying anything risky. For a schema mistake that has not hurt data, ship a new forward migration instead.

## Docker release step (legacy)

`docker compose --profile deploy run --rm migrate` runs `src/migrate.ts` against the SQLite file on the `apidata` volume. It exists only until the Cloudflare deploy replaces the Docker path (#103, #104).
