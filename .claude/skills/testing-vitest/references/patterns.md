# Test Patterns

## Route: mock controller

```ts
const buildMockController = () => ({
  getItem: vi.fn(async (c: Context) => c.json({})),
});

const app = new Hono<AppEnv>();
app.route('/items', itemRoutes(buildMockController() as never));

it('returns 400 when playerId is not a UUID', async () => {
  const res = await app.request('/items/id123/members/not-a-uuid', { method: 'PATCH' });
  expect(res.status).toBe(400);
});
```

Validation is zod (`validate()` from `@core/validation`), so no extra format plugins are needed.

## Controller: service delegation and HTTP mapping

```ts
const mockService = { getItem: vi.fn() };
const controller = new MyController(mockService as never);
const app = new Hono();
app.get('/items/:id', controller.getItem);

it('calls service and replies 200', async () => {
  const item = { id: '1' };
  mockService.getItem.mockResolvedValue(item);
  const res = await app.request('/items/1');
  expect(mockService.getItem).toHaveBeenCalledWith('1');
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual(item);
});
```

## Core middleware: behaviour

```ts
const app = new Hono<AppEnv>();
app.use('*', myMiddleware(config));
app.get('/some-path', (c) => c.text('ok'));

it('answers 401 without credentials', async () => {
  const res = await app.request('/some-path');
  expect(res.status).toBe(401);
});
```

## Framework utility: constructor args

`vi.hoisted` avoids hoisting errors with class mocks.

```ts
const { MockClass } = vi.hoisted(() => ({ MockClass: vi.fn() }));
vi.mock('third-party', () => ({ default: { ClassName: MockClass } }));

import { createThing } from '../index.js';

it('passes correct options', () => {
  createThing('connection-string');
  expect(MockClass).toHaveBeenCalledWith(
    expect.objectContaining({ connectionString: 'connection-string', timeout: 5_000 })
  );
});
```

## Service and repository: query factory

```ts
const fakeQuery = { findById: vi.fn(), update: vi.fn() };
const repo = new MyRepository(db, () => fakeQuery);
```

## Web component

```ts
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

it('calls onClick when clicked', async () => {
  const handleClick = vi.fn();
  const user = userEvent.setup();
  render(<Button onClick={handleClick}>Click me</Button>);
  await user.click(screen.getByRole('button'));
  expect(handleClick).toHaveBeenCalledTimes(1);
});
```
