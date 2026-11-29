import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  serve: vi.fn(),
  server: { close: vi.fn() },
  db: { end: vi.fn(), query: vi.fn() },
  createPool: vi.fn(),
  createApp: vi.fn(),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  config: { port: 4000, databaseUrl: 'db://x' },
}));

vi.mock('@hono/node-server', () => ({ serve: mocks.serve }));
vi.mock('../config.js', () => ({ config: mocks.config }));
vi.mock('../app.js', () => ({ createApp: mocks.createApp }));
vi.mock('../composition.js', () => ({
  composeControllers: vi.fn(() => ({ roomController: 'room', gameController: 'game' })),
}));
vi.mock('@core/framework/postgres/index.js', () => ({ createPool: mocks.createPool }));
vi.mock('@core/logger/index.js', () => ({ createLogger: () => mocks.logger }));

const handlers = new Map<string, () => void>();

const boot = async () => {
  vi.resetModules();
  await import('../server.js');
};

beforeEach(() => {
  vi.clearAllMocks();
  handlers.clear();
  mocks.createPool.mockReturnValue(mocks.db);
  mocks.createApp.mockReturnValue({ fetch: 'fetch-fn' });
  mocks.serve.mockReturnValue(mocks.server);
  mocks.server.close.mockImplementation((cb: (err?: Error) => void) => cb());
  mocks.db.end.mockResolvedValue(undefined);
  vi.spyOn(process, 'on').mockImplementation(((signal: string, fn: () => void) => {
    handlers.set(signal, fn);
    return process;
  }) as never);
  vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
});

describe('Node entry', () => {
  it('builds the app from the pool and serves it on the configured port on 0.0.0.0', async () => {
    await boot();
    expect(mocks.createPool).toHaveBeenCalledWith('db://x');
    expect(mocks.createApp).toHaveBeenCalledWith(
      expect.objectContaining({
        config: mocks.config,
        roomController: 'room',
        gameController: 'game',
      })
    );
    expect(mocks.serve).toHaveBeenCalledWith(
      { fetch: 'fetch-fn', port: 4000, hostname: '0.0.0.0' },
      expect.any(Function)
    );
  });

  it('backs /ready with SELECT 1 on the pool and logs the listening port', async () => {
    await boot();
    const deps = mocks.createApp.mock.calls[0]![0];
    await deps.checkReady();
    expect(mocks.db.query).toHaveBeenCalledWith('SELECT 1');
    mocks.serve.mock.calls[0]![1]({ port: 4000 });
    expect(mocks.logger.info).toHaveBeenCalledWith({ port: 4000 }, 'Server listening');
  });

  it('closes the server and the pool, then exits, on SIGTERM', async () => {
    await boot();
    handlers.get('SIGTERM')!();
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0));
    expect(mocks.server.close).toHaveBeenCalledOnce();
    expect(mocks.db.end).toHaveBeenCalledOnce();
  });

  it('shuts down once when signalled twice', async () => {
    await boot();
    handlers.get('SIGINT')!();
    handlers.get('SIGTERM')!();
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledTimes(1));
    expect(mocks.server.close).toHaveBeenCalledOnce();
    expect(mocks.logger.info).toHaveBeenCalledWith(
      { signal: 'SIGTERM' },
      'Shutdown already in progress'
    );
  });

  it('logs the error and sets a failing exit code when shutdown fails', async () => {
    const before = process.exitCode;
    mocks.db.end.mockRejectedValue(new Error('boom'));
    await boot();
    handlers.get('SIGTERM')!();
    await vi.waitFor(() =>
      expect(mocks.logger.error).toHaveBeenCalledWith(
        expect.objectContaining({ signal: 'SIGTERM' }),
        'Error during shutdown'
      )
    );
    expect(process.exitCode).toBe(1);
    process.exitCode = before;
  });

  it('exits 1 at startup when a production secret is a placeholder', async () => {
    Object.assign(mocks.config, {
      nodeEnv: 'production',
      sessionSecret: 'change-me-change-me-change-me-change-me',
      apiKey: 'k3Jx9vQ2mT8wLp0RzY4nBc7HdFa1UeSg',
    });
    await boot();
    expect(mocks.serve).not.toHaveBeenCalled();
    expect(mocks.logger.error).toHaveBeenCalledWith(expect.any(Object), 'Failed to start');
    expect(process.exit).toHaveBeenCalledWith(1);
    delete (mocks.config as Record<string, unknown>)['nodeEnv'];
  });

  it('logs and exits 1 when startup throws', async () => {
    mocks.createPool.mockImplementation(() => {
      throw new Error('bad url');
    });
    await boot();
    expect(mocks.logger.error).toHaveBeenCalledWith(expect.any(Object), 'Failed to start');
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});
