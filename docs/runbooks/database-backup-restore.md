# Database backup and restore

The database is Cloudflare D1. There are no connection strings or provider accounts to manage. Decision: [ADR 026](../../src/docs/adr/20261129-026-cloudflare-workers-and-d1-as-hosting-target.md). The previous Postgres backup procedure was removed with the Postgres stack.

All commands run in `apps/api`. Exports contain player names: store them outside the repository and treat them as secrets.

## Backups

1. Built in: D1 Time Travel is always on and free. According to the Cloudflare documentation (<https://developers.cloudflare.com/d1/reference/time-travel/>, read on 2026-11-29) it keeps point-in-time history for **7 days on the Workers Free plan** (30 days on Paid). Nothing to enable.
2. Optional logical export, independent of Time Travel, before a risky migration:

```
npx wrangler d1 export futmeet-production --remote --output=futmeet-$(date +%F).sql
```

## Restore drill

Never practise on production. Use the preview database or a scratch one.

1. Note a bookmark: `npx wrangler d1 time-travel info futmeet-preview`.
2. Make a change (create a room through the preview site).
3. Restore to the bookmark: `npx wrangler d1 time-travel restore futmeet-preview --bookmark=<bookmark>`.
4. Check the room is gone and `/ready` is 200.
5. Record the result in the drill log below.

To restore from an export instead, create a scratch database (`npx wrangler d1 create futmeet-scratch`), run `npx wrangler d1 execute futmeet-scratch --remote --file=futmeet-YYYY-MM-DD.sql`, compare row counts (`SELECT count(*) FROM rooms;`), then delete the scratch database.

## Real restore

1. Note the current bookmark (`time-travel info`), so the restore can be undone.
2. Restore: `npx wrangler d1 time-travel restore futmeet-production --timestamp=<UNIX_TIMESTAMP>`. It overwrites the database in place and cancels in-flight queries.
3. Check `/ready` and a room load. Writes made after the chosen time are gone.
4. If it was the wrong time, restore to the bookmark from step 1.

## Drill log

| Date | Method | Result | Who |
|---|---|---|---|
| pending | - | Not yet run: it needs a real Cloudflare account | owner |
