# Layer Examples

## Route

```typescript
const thingIdParam = validate('param', z.object({ thingId: idSchema }));
const createBody = validate('json', z.object({ name: z.string().min(1).max(50) }));

export const thingRoutes = (controller: ThingController): Hono<AppEnv> => {
  const app = new Hono<AppEnv>();
  app.get('/:thingId', thingIdParam, (c) => controller.getThing(c));
  app.post('/', createBody, (c) => controller.createThing(c));
  return app;
};
```

Invalid input answers `400 { code: 'VALIDATION_ERROR', message }` before the controller runs.

## Controller

```typescript
interface CreateBody { name: string }

export class ThingController {
  constructor(private readonly service: ThingService) {}

  getThing = async (c: Context): Promise<Response> => {
    const thing = await this.service.getThing(c.req.param('thingId') ?? '');
    return c.json(thing);
  };

  createThing = async (c: Context): Promise<Response> => {
    const body = await c.req.json<CreateBody>();
    const thing = await this.service.createThing(body.name);
    return c.json(thing, 201);
  };
}
```

## Service

```typescript
export class ThingService {
  constructor(private readonly repo: ThingRepository) {}

  async getThing(id: string): Promise<Thing> {
    const thing = await this.repo.findById(id);
    if (!thing) throw new ThingNotFound(id);
    return thing;
  }
}
```

## Common mistakes

- **Method declarations instead of arrow functions**: `getThing() {}` loses `this` when the controller method is passed around as a handler.
- **Try/catch in the service**: AppErrors and unexpected errors both bubble to the Hono `onError` handler (`createErrorHandler`). The only valid catch is in `withTransaction` for ROLLBACK, and it re-throws.
- **Status codes for errors in controllers**: AppError subclasses own the error status.
- **I/O at module top level**: build pools and apps inside the entry's request or start path, never at import time.
