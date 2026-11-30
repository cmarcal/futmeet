import { describe, it, expect, vi, afterEach } from 'vitest';
import { copyText } from './clipboard';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('copyText', () => {
  it('uses the async clipboard when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    await expect(copyText('oi')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('oi');
  });

  it('falls back to execCommand when the async clipboard rejects', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) },
    });
    const exec = vi.fn().mockReturnValue(true);
    document.execCommand = exec;

    await expect(copyText('oi')).resolves.toBe(true);
    expect(exec).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('falls back to execCommand when there is no async clipboard', async () => {
    vi.stubGlobal('navigator', {});
    document.execCommand = vi.fn().mockReturnValue(true);

    await expect(copyText('oi')).resolves.toBe(true);
  });

  it('returns false when every strategy fails', async () => {
    vi.stubGlobal('navigator', {});
    document.execCommand = vi.fn().mockReturnValue(false);

    await expect(copyText('oi')).resolves.toBe(false);
  });

  it('returns false when execCommand throws', async () => {
    vi.stubGlobal('navigator', {});
    document.execCommand = vi.fn(() => {
      throw new Error('blocked');
    });

    await expect(copyText('oi')).resolves.toBe(false);
  });
});

describe('copyText hidden field', () => {
  it('hides the fallback textarea with a class instead of inline styles', async () => {
    vi.stubGlobal('navigator', {});
    let seen: HTMLTextAreaElement | null = null;
    document.execCommand = vi.fn(() => {
      seen = document.querySelector('textarea');
      return true;
    });

    await copyText('oi');

    expect(seen).not.toBeNull();
    expect(seen!.className).not.toBe('');
    expect(seen!.getAttribute('style')).toBeNull();
  });
});
