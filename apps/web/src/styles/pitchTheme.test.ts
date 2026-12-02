import { describe, expect, it } from 'vitest';
import tokensCss from './tokens.css?raw';

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

const pitchBlock =
  /\[data-surface='pitch'\]\s*\{([\s\S]*?)\n\}/.exec(stripComments(tokensCss))?.[1] ?? '';

const pitch = new Map(
  [...pitchBlock.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [
    name,
    value.trim(),
  ])
);

const channel = (value: number) => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex: string) => {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`expected a 6 digit hex color, got "${hex}"`);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(match[1].slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

const ratio = (fg: string, bg: string) => {
  const [a, b] = [luminance(pitch.get(fg) ?? ''), luminance(pitch.get(bg) ?? '')].sort(
    (x, y) => y - x
  );
  return (a + 0.05) / (b + 0.05);
};

const TEXT_PAIRS: Array<[string, string]> = [
  ['--color-text', '--color-background'],
  ['--color-text', '--color-surface'],
  ['--color-text', '--color-surface-sunken'],
  ['--color-text-muted', '--color-background'],
  ['--color-text-muted', '--color-surface'],
  ['--color-text-muted', '--color-surface-sunken'],
  ['--color-on-primary', '--color-primary'],
  ['--color-on-primary', '--color-primary-hover'],
  ['--color-primary', '--color-background'],
  ['--color-primary', '--color-surface'],
  ['--color-primary', '--color-primary-container'],
  ['--color-on-primary-container', '--color-primary-container'],
  ['--color-text', '--color-priority-container'],
  ['--color-priority-ink', '--color-priority-tint'],
  ['--color-priority-ink', '--color-surface-sunken'],
  ['--color-error', '--color-surface'],
  ['--color-error', '--color-background'],
  ['--color-error-hover', '--color-error-container'],
  ['--color-on-error', '--color-error'],
  ['--color-on-error', '--color-error-hover'],
  ['--color-on-priority', '--color-priority'],
  ['--color-text', '--color-control-key'],
  ['--color-text', '--color-control-track'],
];

describe('pitch theme', () => {
  it('declares the dark green background and the lime accent', () => {
    expect(pitch.get('--color-primary')?.toLowerCase()).toBe('#c6f432');
    expect(luminance(pitch.get('--color-background') ?? '')).toBeLessThan(0.05);
  });

  it.each([
    '--color-background',
    '--color-surface',
    '--color-surface-raised',
    '--color-surface-sunken',
    '--color-text',
    '--color-text-muted',
    '--color-border',
    '--color-border-subtle',
    '--color-primary',
    '--color-primary-hover',
    '--color-on-primary',
    '--color-focus-ring',
    '--color-priority-ink',
    '--color-error',
    '--color-control-track',
    '--color-control-key',
  ])('overrides %s', (name) => {
    expect(pitch.has(name)).toBe(true);
  });

  it.each([
    '--pitch-base',
    '--pitch-backdrop',
    '--pitch-fade',
    '--pitch-card-fill',
    '--shadow-pitch-cta',
  ])('declares %s in :root for the Players screen', (name) => {
    expect(stripComments(tokensCss)).toContain(`${name}:`);
  });

  it.each(TEXT_PAIRS)('%s on %s is at least 4.5:1', (fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the focus ring and priority star visible on the dark surfaces (3:1)', () => {
    expect(ratio('--color-focus-ring', '--color-background')).toBeGreaterThanOrEqual(3);
    expect(ratio('--color-priority-ink', '--color-surface')).toBeGreaterThanOrEqual(3);
  });
});
