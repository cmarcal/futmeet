import { describe, it, expect, vi, afterEach } from 'vitest';
import { copyText } from './copyText';

const setClipboard = (value: unknown) =>
  Object.defineProperty(globalThis.navigator, 'clipboard', { value, configurable: true });

afterEach(() => {
  setClipboard(undefined);
  vi.restoreAllMocks();
});

describe('copyText', () => {
  it('should use the async clipboard when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });

    expect(await copyText('https://x.test/a')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('https://x.test/a');
  });

  it('should fall back to execCommand when the clipboard API rejects', async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('denied')) });
    const exec = vi.fn().mockReturnValue(true);
    document.execCommand = exec;

    expect(await copyText('abc')).toBe(true);
    expect(exec).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('should fall back to execCommand when there is no clipboard API', async () => {
    const exec = vi.fn().mockReturnValue(true);
    document.execCommand = exec;

    expect(await copyText('abc')).toBe(true);
  });

  it('should report failure when every method fails', async () => {
    document.execCommand = vi.fn().mockReturnValue(false);

    expect(await copyText('abc')).toBe(false);
  });
});
