import { describe, it, expect, vi, beforeEach } from 'vitest';

const fastifyMock = vi.hoisted(() => ({
  factory: vi.fn(),
  instance: {
    get: vi.fn(),
    register: vi.fn().mockResolvedValue(undefined),
    listen: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
    log: { info: vi.fn(), error: vi.fn() },
  },
}));

vi.mock('fastify', () => ({
  default: (opts: unknown) => {
    fastifyMock.factory(opts);
    return fastifyMock.instance;
  },
}));
vi.mock('ajv-formats', () => ({ default: {} }));
vi.mock('./config.js', () => ({
  config: { port: 4000, nodeEnv: 'production', databaseUrl: 'db://x', trustProxy: true },
}));
vi.mock('@core/logger/index.js', () => ({ logger: {} }));
vi.mock('@core/framework/postgres/index.js', () => ({
  createPool: vi.fn(() => ({ end: vi.fn() })),
}));
vi.mock('@core/decorator/index.js', () => ({ registerDbDecorator: vi.fn() }));
vi.mock('@core/error/index.js', () => ({ registerErrorHandler: vi.fn() }));
vi.mock('@core/request-id/index.js', () => ({ registerRequestId: vi.fn() }));
vi.mock('@core/security/index.js', () => ({ registerSecurity: vi.fn() }));
vi.mock('@core/documentation/swagger/index.js', () => ({ registerSwagger: vi.fn() }));
vi.mock('@modules/room/route/index.js', () => ({ roomRoutes: vi.fn(() => 'room-routes') }));
vi.mock('@modules/game/route/index.js', () => ({ gameRoutes: vi.fn(() => 'game-routes') }));
vi.mock('@modules/room/repository/index.js', () => ({ RoomRepository: vi.fn() }));
vi.mock('@modules/room/service/index.js', () => ({ RoomService: vi.fn() }));
vi.mock('@modules/room/controller/index.js', () => ({ RoomController: vi.fn() }));
vi.mock('@modules/game/repository/index.js', () => ({ GameRepository: vi.fn() }));
vi.mock('@modules/game/service/index.js', () => ({ GameService: vi.fn() }));
vi.mock('@modules/game/controller/index.js', () => ({ GameController: vi.fn() }));

describe('API bootstrap', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  it('passes trustProxy from config to Fastify and listens on the configured port', async () => {
    const onSpy = vi.spyOn(process, 'on').mockImplementation(() => process);
    await import('./index.js');
    await vi.waitFor(() => expect(fastifyMock.instance.listen).toHaveBeenCalled());

    expect(fastifyMock.factory).toHaveBeenCalledWith(expect.objectContaining({ trustProxy: true }));
    expect(fastifyMock.instance.listen).toHaveBeenCalledWith({ port: 4000, host: '0.0.0.0' });
    expect(onSpy).toHaveBeenCalledWith('SIGTERM', expect.any(Function));
    onSpy.mockRestore();
  });

  it('registers room and game routes under versioned prefixes', async () => {
    const onSpy = vi.spyOn(process, 'on').mockImplementation(() => process);
    await import('./index.js');
    await vi.waitFor(() => expect(fastifyMock.instance.listen).toHaveBeenCalled());

    expect(fastifyMock.instance.register).toHaveBeenCalledWith('room-routes', {
      prefix: '/api/v1/rooms',
    });
    expect(fastifyMock.instance.register).toHaveBeenCalledWith('game-routes', {
      prefix: '/api/v1/games',
    });
    onSpy.mockRestore();
  });
});
