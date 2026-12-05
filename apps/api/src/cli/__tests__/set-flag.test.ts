import { describe, it, expect, vi } from 'vitest';
import { buildSql, buildWranglerArgs, main, parseArgs, USAGE } from '../set-flag.js';

const ok = (argv: string[]) => {
  const result = parseArgs(argv);
  if (!result.ok) throw new Error(result.error);
  return result.command;
};

describe('parseArgs', () => {
  it('reads on and off, local by default', () => {
    expect(ok(['waitlist', 'on'])).toEqual({ name: 'waitlist', enabled: true, target: 'local' });
    expect(ok(['waitlist', 'off']).enabled).toBe(false);
  });

  it('reads the target and the environment', () => {
    expect(ok(['waitlist', 'on', '--remote', '--env', 'production'])).toEqual({
      name: 'waitlist',
      enabled: true,
      target: 'remote',
      env: 'production',
    });
    expect(ok(['--local', 'a-1', 'on']).target).toBe('local');
  });

  it.each([['ON'], ['true'], ['1'], ['']])('rejects the value %j', (value) => {
    expect(parseArgs(['waitlist', value])).toMatchObject({ ok: false });
  });

  it.each([['Waitlist'], ['a b'], ['x;drop'], ["a'b"], ['1a'], [''], ['a'.repeat(51)], ['-a']])(
    'rejects the name %j',
    (name) => {
      expect(parseArgs([name, 'on'])).toMatchObject({ ok: false });
    }
  );

  it('accepts a 50 character name', () => {
    expect(parseArgs(['a'.repeat(50), 'on'])).toMatchObject({ ok: true });
  });

  it('rejects missing and extra arguments', () => {
    expect(parseArgs([])).toMatchObject({ ok: false });
    expect(parseArgs(['waitlist'])).toMatchObject({ ok: false });
    expect(parseArgs(['waitlist', 'on', 'extra'])).toMatchObject({ ok: false });
  });

  it('rejects conflicting targets, unknown options and a bad --env', () => {
    expect(parseArgs(['a', 'on', '--local', '--remote'])).toMatchObject({ ok: false });
    expect(parseArgs(['a', 'on', '--force'])).toMatchObject({ ok: false });
    expect(parseArgs(['a', 'on', '--env'])).toMatchObject({ ok: false });
    expect(parseArgs(['a', 'on', '--env', 'x;y'])).toMatchObject({ ok: false });
  });

  it('allows the same target twice', () => {
    expect(parseArgs(['a', 'on', '--remote', '--remote'])).toMatchObject({ ok: true });
  });
});

describe('buildSql', () => {
  it('upserts the flag with a 1 or a 0', () => {
    expect(buildSql('waitlist', true)).toBe(
      "INSERT INTO feature_flags (name, enabled) VALUES ('waitlist', 1) ON CONFLICT(name) DO UPDATE SET enabled = excluded.enabled"
    );
    expect(buildSql('waitlist', false)).toContain("VALUES ('waitlist', 0)");
  });

  it('refuses a name that fails validation', () => {
    expect(() => buildSql("x'); DROP TABLE rooms; --", true)).toThrow('Invalid flag name');
  });
});

describe('buildWranglerArgs', () => {
  it('targets the DB binding locally', () => {
    expect(buildWranglerArgs({ name: 'a', enabled: true, target: 'local' })).toEqual([
      'd1',
      'execute',
      'DB',
      '--local',
      '--command',
      buildSql('a', true),
    ]);
  });

  it('passes --remote and --env', () => {
    const args = buildWranglerArgs({ name: 'a', enabled: false, target: 'remote', env: 'preview' });
    expect(args).toEqual(expect.arrayContaining(['--remote', '--env', 'preview']));
    expect(args.indexOf('--env')).toBeLessThan(args.indexOf('--command'));
  });
});

describe('main', () => {
  it('runs wrangler and returns its exit code', () => {
    const run = vi.fn().mockReturnValue(0);
    expect(main(['waitlist', 'on'], run, vi.fn())).toBe(0);
    expect(run).toHaveBeenCalledWith(buildWranglerArgs(ok(['waitlist', 'on'])));
    expect(main(['waitlist', 'on'], vi.fn().mockReturnValue(3), vi.fn())).toBe(3);
  });

  it('prints the usage and returns 1 without running wrangler on bad input', () => {
    const run = vi.fn();
    const log = vi.fn();
    expect(main(['Waitlist', 'on'], run, log)).toBe(1);
    expect(run).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining(USAGE));
  });
});
