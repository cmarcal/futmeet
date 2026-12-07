import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  serve: vi.fn(),
  server: { close: vi.fn() },
  db: { prepare: vi.fn(), batch: vi.fn() },
  proxy: { env: {} as { DB?: unknown }, dispose: vi.fn() },
  getPlatformProxy: vi.fn(),
  createApp: vi.fn(),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  config: {},
  env: { PORT: '4000', LOG_LEVEL: 'error' },
  parseConfig: vi.fn(),
}));

vi.mock('@hono/node-server', () => ({ serve: mocks.serve }));
vi.mock('../nodeEnv.js', () => ({ readNodeEnv: () => mocks.env }));
vi.mock('@core/config/index.js', () => ({ parseConfig: mocks.parseConfig }));
vi.mock('../app.js', () => ({ createApp: mocks.createApp }));
vi.mock('../composition.js', () => ({
  composeControllers: vi.fn(() => ({
    roomController: 'room',
    gameController: 'game',
    flagController: 'flag',
    authController: 'auth',
  })),
}));
vi.mock('wrangler', () => ({ getPlatformProxy: mocks.getPlatformProxy }));
vi.mock('@core/logger/index.js', () => ({ createLogger: () => mocks.logger }));

const handlers = new Map<string, () => void>();

const boot = async () => {
  vi.resetModules();
  await import('../server.js');
  // start() is async (it awaits the platform proxy): it ends by serving or by exiting.
  await vi.waitFor(() =>
    expect(
      mocks.serve.mock.calls.length + vi.mocked(process.exit).mock.calls.length
    ).toBeGreaterThan(0)
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  handlers.clear();
  mocks.parseConfig.mockReturnValue(mocks.config);
  mocks.proxy.env = { DB: mocks.db };
  mocks.getPlatformProxy.mockResolvedValue(mocks.proxy);
  mocks.proxy.dispose.mockResolvedValue(undefined);
  mocks.createApp.mockReturnValue({ fetch: 'fetch-fn' });
  mocks.serve.mockReturnValue(mocks.server);
  mocks.server.close.mockImplementation((cb: (err?: Error) => void) => cb());
  vi.spyOn(process, 'on').mockImplementation(((signal: string, fn: () => void) => {
    handlers.set(signal, fn);
    return process;
  }) as never);
  vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
});

describe('Node entry', () => {
  it('builds the app on the local D1 and serves it on the configured port on 0.0.0.0', async () => {
    await boot();
    expect(mocks.getPlatformProxy).toHaveBeenCalledOnce();
    expect(mocks.createApp).toHaveBeenCalledWith(
      expect.objectContaining({
        config: mocks.config,
        roomController: 'room',
        gameController: 'game',
        flagController: 'flag',
        authController: 'auth',
      })
    );
    expect(mocks.serve).toHaveBeenCalledWith(
      { fetch: 'fetch-fn', port: 4000, hostname: '0.0.0.0' },
      expect.any(Function)
    );
  });

  it('gives the app in-memory rate limits for every budget, since Node has no bindings', async () => {
    await boot();
    const { rateLimits } = mocks.createApp.mock.calls[0]![0];
    expect(Object.keys(rateLimits).sort()).toEqual(['create', 'global', 'ready', 'session']);
    expect(await rateLimits.session.limit({ key: 'k' })).toEqual({ success: true });
  });

  it('backs /ready with SELECT 1 on D1 and logs the listening port', async () => {
    await boot();
    const deps = mocks.createApp.mock.calls[0]![0];
    mocks.db.prepare.mockReturnValue({ first: vi.fn().mockResolvedValue({}) });
    await deps.readiness.check();
    expect(mocks.db.prepare).toHaveBeenCalledWith('SELECT 1');
    mocks.serve.mock.calls[0]![1]({ port: 4000 });
    expect(mocks.logger.info).toHaveBeenCalledWith({ port: 4000 }, 'Server listening');
  });

  it('closes the server and the platform proxy, then exits, on SIGTERM', async () => {
    await boot();
    handlers.get('SIGTERM')!();
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0));
    expect(mocks.server.close).toHaveBeenCalledOnce();
    expect(mocks.proxy.dispose).toHaveBeenCalledOnce();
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
    mocks.proxy.dispose.mockRejectedValue(new Error('boom'));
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

  it('parses the config from the Node env adapter', async () => {
    await boot();
    expect(mocks.parseConfig).toHaveBeenCalledWith(mocks.env);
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
    mocks.getPlatformProxy.mockRejectedValue(new Error('no wrangler config'));
    await boot();
    expect(mocks.logger.error).toHaveBeenCalledWith(expect.any(Object), 'Failed to start');
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});
