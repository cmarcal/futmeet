# Database migrations runbook

The schema is D1 (SQLite). Migrations are forward-only SQL files in `apps/api/migrations/` (`0001_create_rooms.sql` and so on), applied by Wrangler. Design: [ADR 020](../../src/docs/adr/20261129-020-d1-schema-and-migrations.md).

## Locally

From `apps/api`:

```
npm run d1:migrate   # apply to the local D1 under .wrangler/state
npm run d1:seed      # load seeds/01_initial_data.sql (development only)
npm run d1:reset     # delete the local state and migrate again
npm run d1:check     # empty local database, migrations plus seed (what CI runs)
```

## Deploy

`.github/workflows/deploy.yml` runs `wrangler d1 migrations apply DB --remote --env <environment>` before it deploys the Worker. Wrangler records applied files in the `d1_migrations` table and applies only the new ones. Because the migration runs before the new Worker is live, each migration must work with the Worker version that is still serving: add columns and tables first, remove them in a later release.

## Failed migration

A migration file is applied as one unit. If it fails, Wrangler stops and the run is red; the Worker is not deployed and the old version keeps serving. Fix the SQL in a new commit (never edit a migration that already ran on a real database; add a new numbered file) and rerun the workflow. Check what was applied with `npx wrangler d1 migrations list DB --remote --env production`.

## Rollback

There is no `down` migration. To undo damage, use D1 Time Travel: [cutover and rollback](cloudflare-cutover-and-rollback.md#the-data-in-d1-is-damaged) and [backup and restore](database-backup-restore.md). To undo a schema change by hand, add a new migration that reverses it.

## Concurrent deploys

The workflow group `deploy-production` does not cancel a running deploy, so two migrations never run at the same time from the pipeline.
