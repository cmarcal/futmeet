# Database migrations runbook

Migrations run as a one-shot release step (see [ADR 008](../../src/docs/adr/20260406-008-one-shot-migration-release-step.md)).

## Deploy

From `apps/api`:

```
npm run docker:deploy
```

This runs `migrate:latest` once (`docker:migrate`), then starts api and web. If the migration fails, the command stops and the running API is left untouched. The `migrate` service never restarts.

## Concurrent deploys

Knex locks via `knex_migrations_lock`. A second deploy migrating at the same time fails with "Migration table is already locked" and stops. Wait for the first to finish, then rerun. If a crashed run left the lock stuck, check no migration is running, then `UPDATE knex_migrations_lock SET is_locked = 0`.

## Rollback

Take a backup first ([backup and restore](database-backup-restore.md)). Roll back the last batch:

```
docker compose --profile deploy run --rm migrate node --import tsx/esm src/scripts/db.ts migrate:rollback
```

Locally: `npm run db:rollback`. Then redeploy the previous API image.
