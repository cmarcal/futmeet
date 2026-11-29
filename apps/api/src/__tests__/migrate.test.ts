import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  close: vi.fn(),
  openNodeDatabase: vi.fn(),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  env: { LOG_LEVEL: 'error', SQLITE_PATH: ':memory:' },
}));

vi.mock('../nodeDatabase.js', () => ({ openNodeDatabase: mocks.openNodeDatabase }));
vi.mock('../nodeEnv.js', () => ({ readNodeEnv: () => mocks.env }));
vi.mock('@core/logger/index.js', () => ({ createLogger: () => mocks.logger }));

const boot = async () => {
  vi.resetModules();
  await import('../migrate.js');
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.openNodeDatabase.mockReturnValue({ close: mocks.close });
  vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
});

describe('migrate entry', () => {
  it('opens the database (which applies the migrations), closes it and does not exit with an error', async () => {
    await boot();
    expect(mocks.openNodeDatabase).toHaveBeenCalledWith(mocks.env);
    expect(mocks.close).toHaveBeenCalledOnce();
    expect(mocks.logger.info).toHaveBeenCalledWith('Migrations applied');
    expect(process.exit).not.toHaveBeenCalled();
  });

  it('logs the error and exits 1 when a migration fails, so the release stops', async () => {
    mocks.openNodeDatabase.mockImplementation(() => {
      throw new Error('syntax error');
    });
    await boot();
    expect(mocks.logger.error).toHaveBeenCalledWith(expect.any(Object), 'Migration failed');
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});
