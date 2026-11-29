import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  serve: vi.fn(),
  server: { close: vi.fn() },
  database: { close: vi.fn(), prepare: vi.fn(), batch: vi.fn() },
  openNodeDatabase: vi.fn(),
  createApp: vi.fn(),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  config: { corsOrigins: [] },
  env: { PORT: '4000', LOG_LEVEL: 'error' },
  parseConfig: vi.fn(),
}));

vi.mock('@hono/node-server', () => ({ serve: mocks.serve }));
vi.mock('../nodeEnv.js', () => ({ readNodeEnv: () => mocks.env }));
vi.mock('@core/config/index.js', () => ({ parseConfig: mocks.parseConfig }));
vi.mock('../app.js', () => ({ createApp: mocks.createApp }));
vi.mock('../composition.js', () => ({
  composeControllers: vi.fn(() => ({ roomController: 'room', gameController: 'game' })),
}));
vi.mock('../nodeDatabase.js', () => ({ openNodeDatabase: mocks.openNodeDatabase }));
vi.mock('@core/logger/index.js', () => ({ createLogger: () => mocks.logger }));

const handlers = new Map<string, () => void>();

const boot = async () => {
  vi.resetModules();
  await import('../server.js');
};

beforeEach(() => {
  vi.clearAllMocks();
  handlers.clear();
  mocks.parseConfig.mockReturnValue(mocks.config);
  mocks.openNodeDatabase.mockReturnValue(mocks.database);
  mocks.createApp.mockReturnValue({ fetch: 'fetch-fn' });
  mocks.serve.mockReturnValue(mocks.server);
  mocks.server.close.mockImplementation((cb: (err?: Error) => void) => cb());
  mocks.database.close.mockReturnValue(undefined);
  vi.spyOn(process, 'on').mockImplementation(((signal: string, fn: () => void) => {
    handlers.set(signal, fn);
    return process;
  }) as never);
  vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
});

describe('Node entry', () => {
  it('opens the database from the env, builds the app and serves it on the configured port on 0.0.0.0', async () => {
    await boot();
    expect(mocks.openNodeDatabase).toHaveBeenCalledWith(mocks.env);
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

  it('backs /ready with SELECT 1 on the database and logs the listening port', async () => {
    mocks.database.prepare.mockReturnValue({
      all: vi.fn().mockResolvedValue({ results: [], meta: { changes: 0 } }),
    });
    await boot();
    const deps = mocks.createApp.mock.calls[0]![0];
    await deps.readiness.check();
    expect(mocks.database.prepare).toHaveBeenCalledWith('SELECT 1');
    mocks.serve.mock.calls[0]![1]({ port: 4000 });
    expect(mocks.logger.info).toHaveBeenCalledWith({ port: 4000 }, 'Server listening');
  });

  it('closes the server and the database, then exits, on SIGTERM', async () => {
    await boot();
    handlers.get('SIGTERM')!();
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0));
    expect(mocks.server.close).toHaveBeenCalledOnce();
    expect(mocks.database.close).toHaveBeenCalledOnce();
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
    mocks.database.close.mockImplementation(() => {
      throw new Error('boom');
    });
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

  it('parses the config from the Node env adapter plus the DB binding', async () => {
    await boot();
    expect(mocks.parseConfig).toHaveBeenCalledWith({ ...mocks.env, DB: mocks.database });
  });

  it('exits 1 at startup when the configuration is invalid', async () => {
    mocks.parseConfig.mockImplementation(() => {
      throw new Error('API_KEY is still a placeholder; set a real secret in production');
    });
    await boot();
    expect(mocks.serve).not.toHaveBeenCalled();
    expect(mocks.logger.error).toHaveBeenCalledWith(expect.any(Object), 'Failed to start');
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('listens on port 3001 when PORT is not set', async () => {
    const saved = mocks.env.PORT;
    delete (mocks.env as Record<string, unknown>)['PORT'];
    await boot();
    expect(mocks.serve.mock.calls[0]![0]).toMatchObject({ port: 3001 });
    mocks.env.PORT = saved;
  });

  it('logs and exits 1 when startup throws', async () => {
    mocks.openNodeDatabase.mockImplementation(() => {
      throw new Error('cannot open file');
    });
    await boot();
    expect(mocks.logger.error).toHaveBeenCalledWith(expect.any(Object), 'Failed to start');
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});
