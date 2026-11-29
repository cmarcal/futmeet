import { describe, it, expect, vi } from 'vitest';
import { createLogger, redact } from '../index.js';

const sink = () => ({ log: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() });
const build = (level: string | undefined, s = sink()) => ({
  s,
  logger: createLogger(level, s as unknown as Console),
});

describe('createLogger', () => {
  it('writes one JSON line with level, time and message', () => {
    const { logger, s } = build('info');
    logger.info({ requestId: 'r1' }, 'hello');
    const entry = JSON.parse(s.info.mock.calls[0]![0] as string);
    expect(entry).toMatchObject({ level: 'info', requestId: 'r1', msg: 'hello' });
    expect(new Date(entry.time).toString()).not.toBe('Invalid Date');
  });

  it('accepts a bare string as the message', () => {
    const { logger, s } = build('info');
    logger.warn('careful');
    expect(JSON.parse(s.warn.mock.calls[0]![0] as string)).toMatchObject({ msg: 'careful' });
  });

  it('serializes errors and keeps non-error values as given', () => {
    const { logger, s } = build('info');
    logger.error({ err: new Error('boom') }, 'failed');
    logger.error({ err: 'plain' }, 'failed');
    const first = JSON.parse(s.error.mock.calls[0]![0] as string);
    expect(first.err).toMatchObject({ name: 'Error', message: 'boom' });
    expect(JSON.parse(s.error.mock.calls[1]![0] as string).err).toBe('plain');
  });

  it('drops entries below the configured level', () => {
    const { logger, s } = build('warn');
    logger.debug('d');
    logger.info('i');
    logger.warn('w');
    expect(s.log).not.toHaveBeenCalled();
    expect(s.info).not.toHaveBeenCalled();
    expect(s.warn).toHaveBeenCalledOnce();
  });

  it('routes debug to console.log', () => {
    const { logger, s } = build('debug');
    logger.debug('d');
    expect(s.log).toHaveBeenCalledOnce();
  });

  it('falls back to info for an unknown or missing level', () => {
    const unknown = build('loud');
    unknown.logger.debug('d');
    unknown.logger.info('i');
    expect(unknown.s.log).not.toHaveBeenCalled();
    expect(unknown.s.info).toHaveBeenCalledOnce();
    const missing = build(undefined);
    missing.logger.info('i');
    expect(missing.s.info).toHaveBeenCalledOnce();
  });

  it('logs to the global console by default', () => {
    const spy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    createLogger().info('x');
    expect(spy).toHaveBeenCalledOnce();
    spy.mockRestore();
  });
});

describe('redaction', () => {
  it('replaces secrets, cookies and keys at any depth, case-insensitively', () => {
    const { logger, s } = build('info');
    logger.info(
      {
        headers: { Cookie: 'futmeet_session=abc', 'X-Api-Key': 'k', accept: 'json' },
        config: { sessionSecret: 'sss', databaseUrl: 'postgres://u:p@h/db', port: 1 },
        list: [{ authorization: 'Bearer t' }],
      },
      'x'
    );
    const line = s.info.mock.calls[0]![0] as string;
    const entry = JSON.parse(line);
    expect(entry.headers).toEqual({
      Cookie: '[redacted]',
      'X-Api-Key': '[redacted]',
      accept: 'json',
    });
    expect(entry.config).toEqual({
      sessionSecret: '[redacted]',
      databaseUrl: '[redacted]',
      port: 1,
    });
    expect(entry.list).toEqual([{ authorization: '[redacted]' }]);
    expect(line).not.toContain('futmeet_session');
  });

  it('keeps primitives and stops at the depth limit', () => {
    expect(redact('plain')).toBe('plain');
    expect(redact(null)).toBeNull();
    const deep = { a: { b: { c: { d: { e: { f: { g: 'x' } } } } } } };
    expect(JSON.stringify(redact(deep))).toContain('[redacted]');
  });
});
