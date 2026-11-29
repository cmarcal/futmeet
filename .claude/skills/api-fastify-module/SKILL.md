---
name: api-fastify-module
description: Use when creating a module in apps/api, adding routes, or wiring a feature into the Hono composition root (the skill keeps its old name until the migration epic's docs issue renames it).
---

# Hono Module Architecture

The API runs on Hono (Fastify was removed, ADR 20261128-015). Each feature is a vertical slice: Route → Controller → Service → Repository → Query. Dependencies flow downward. Wiring happens by hand in `src/composition.ts` (repositories → services → controllers) and `src/app.ts` (`createApp(deps)`, no I/O, no listen). Entries: `src/server.ts` (Node, `@hono/node-server`) and `src/worker.ts` (Cloudflare Worker).

## File Layout

```
src/modules/<name>/
  route/index.ts       Hono sub-app, zod validators
  controller/index.ts  Reads params/body from the Hono context, calls service, sets HTTP status
  service/index.ts     Business rules, throws AppError
  repository/index.ts  Atomic batches, guards in SQL, returns WriteResult<T>
  query/index.ts       Raw SQL, row → domain type mapping
  entity/index.ts      DB row types (internal to module)
  error/index.ts       Module-specific AppError subclasses
```

Every file ships with tests (`testing-vitest` skill).

## Layer Rules

- **Route**: `(controller, ...middleware) => Hono<AppEnv>`; build with `new Hono<AppEnv>()`, mount with `app.route(prefix, sub)` in `createApp`. Validate with `validate('param' | 'json', zodSchema)` from `@core/validation/index.js` on every route with params or a body. Handlers are `(c) => controller.method(c)`.
- **Controller**: arrow-function properties taking `c: Context` and returning `Promise<Response>` (`c.json(body, status)`, `c.body(null, 204)`). Reads `c.req.param(...)` and `await c.req.json<Body>()` (already validated). Never catches.
- **Service**: business rules only. Throws typed module errors (`api-error-handling`), never returns null to callers, has no try/catch, does no pre-read before writes (the write's SQL carries the guards, see `api-d1-batch-writes` and `api-write-result-pattern`).
- **No top-level I/O and no `new Function`/`eval`** anywhere the Worker bundle reaches: the Workers runtime forbids both.
- **Imports**: across modules use `@modules/room/...`, never `../../room/...`.

## HTTP Status

| Operation | Status |
|-----------|--------|
| GET | 200 |
| POST creating a resource | 201 |
| PATCH / PUT | 200 |
| DELETE | 204, no body |

## Wiring

```typescript
// src/composition.ts
const thingRepository = new ThingRepository(db);
const thingService    = new ThingService(thingRepository);
const thingController = new ThingController(thingService);

// src/app.ts
app.route('/api/v1/things', thingRoutes(deps.thingController));
```

Order: repository → service → controller, then mount routes with a prefix. Security middleware (`registerSecurity`) is registered before any route.

## References

Read `references/layer-examples.md` for full route, controller and service code.
