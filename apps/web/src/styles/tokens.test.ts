import { describe, expect, it } from 'vitest';

type RawModules = Record<string, string>;

// Raw text of every stylesheet and source file, keyed by path relative to the app root.
const cssModules = import.meta.glob('/src/**/*.css', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as RawModules;
const codeModules = import.meta.glob(
  ['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}', '!/src/test/**'],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  }
) as RawModules;

const TOKENS_KEY = '/src/styles/tokens.css';
const tokensCss = cssModules[TOKENS_KEY];

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

// Only the top-level :root block holds the base values; media overrides only touch type sizes.
const rootBlock = (css: string) => /:root\s*\{([\s\S]*?)\n\}/.exec(stripComments(css))?.[1] ?? '';

const parseTokens = (css: string): Map<string, string> =>
  new Map(
    [...rootBlock(css).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [
      name,
      value.trim(),
    ])
  );

const tokens = parseTokens(tokensCss);

const resolve = (name: string, seen: string[] = []): string => {
  const raw = tokens.get(name);
  if (raw === undefined) throw new Error(`token ${name} is not declared`);
  const ref = /^var\((--[\w-]+)\)$/.exec(raw);
  if (!ref) return raw;
  if (seen.includes(ref[1])) throw new Error(`token cycle at ${name}`);
  return resolve(ref[1], [...seen, name]);
};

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

const contrast = (foreground: string, background: string) => {
  const [a, b] = [luminance(foreground), luminance(background)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
};

const ratio = (fg: string, bg: string) => contrast(resolve(fg), resolve(bg));

// Every text/background pair the components use. Add a row when a new pairing ships.
const TEXT_PAIRS: Array<[string, string]> = [
  ['--color-text', '--color-background'],
  ['--color-text', '--color-surface'],
  ['--color-text', '--color-surface-sunken'],
  ['--color-text-muted', '--color-background'],
  ['--color-text-muted', '--color-surface'],
  ['--color-text-muted', '--color-surface-sunken'],
  ['--color-on-inverse-surface', '--color-inverse-surface'],
  ['--color-inverse-action', '--color-inverse-surface'],
  ['--color-on-primary', '--color-primary'],
  ['--color-on-primary', '--color-primary-hover'],
  ['--color-primary', '--color-surface'],
  ['--color-primary', '--color-background'],
  ['--color-primary', '--color-primary-container'],
  ['--color-primary-hover', '--color-primary-container'],
  ['--color-on-primary-container', '--color-primary-container'],
  ['--color-on-priority', '--color-priority'],
  ['--color-on-priority', '--color-priority-container'],
  ['--color-text', '--color-priority-container'],
  ['--color-text-muted', '--color-priority-container'],
  ['--color-error-hover', '--color-error-container'],
  ['--color-priority-ink', '--color-priority-container'],
  ['--color-priority-ink', '--color-priority-tint'],
  ['--color-priority-ink', '--color-surface'],
  ['--color-priority-ink', '--color-surface-sunken'],
  ['--color-error', '--color-surface'],
  ['--color-error', '--color-background'],
  ['--color-on-error', '--color-error'],
  ['--color-on-error', '--color-error-hover'],
  ['--color-on-error-container', '--color-error-container'],
  ['--color-error', '--color-error-container'],
  ['--color-on-success', '--color-success'],
  ['--color-on-success-container', '--color-success-container'],
  ['--color-on-warning-container', '--color-warning-container'],
  ['--color-text', '--color-warning-container'],
  ['--color-home-text', '--color-home-bg-top'],
  ['--color-home-text', '--color-home-bg-bottom'],
  ['--color-home-text', '--color-home-card'],
  ['--color-home-text-muted', '--color-home-bg-bottom'],
  ['--color-home-text-muted', '--color-home-card'],
  ['--color-home-accent', '--color-home-bg-top'],
  ['--color-home-accent', '--color-home-bg-bottom'],
  ['--color-home-accent', '--color-home-card'],
  ['--color-on-home-accent', '--color-home-accent'],
  ['--color-on-home-accent-muted', '--color-home-accent'],
  ['--color-notfound-text', '--color-notfound-background'],
  ['--color-notfound-text-muted', '--color-notfound-background'],
  ['--color-notfound-accent', '--color-notfound-background'],
  ['--color-on-notfound-accent', '--color-notfound-accent'],
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n): [string, string] => [
    '--color-on-primary',
    `--team-color-${n}`,
  ]),
];

const rel = (key: string) => key.replace('/src/', '');

const TEAM_COLORS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `--team-color-${n}`);

const hue = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  if (delta === 0) return 0;
  const base =
    max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return (base * 60 + 360) % 360;
};

const distance = (a: string, b: string) =>
  Math.hypot(
    ...[1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16))
  );

describe('design tokens: team colors', () => {
  it.each(TEAM_COLORS)('%s stands out from the white card (3:1)', (name) => {
    expect(ratio(name, '--color-surface')).toBeGreaterThanOrEqual(3);
  });

  it('has 8 distinct team colors', () => {
    expect(new Set(TEAM_COLORS.map((name) => resolve(name))).size).toBe(8);
  });

  it('keeps yellow for priority players only', () => {
    TEAM_COLORS.forEach((name) => {
      const h = hue(resolve(name));
      expect(h < 40 || h > 75).toBe(true);
    });
  });

  it('keeps neighbouring colors visibly apart, also across the wrap from 8 to 1', () => {
    TEAM_COLORS.forEach((name, i) => {
      const next = TEAM_COLORS[(i + 1) % TEAM_COLORS.length];
      expect(distance(resolve(name), resolve(next))).toBeGreaterThan(60);
    });
  });
});

describe('design tokens: results page (dark)', () => {
  const RESULTS_TEAMS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `--results-team-${n}`);

  it.each([
    ['--results-text', '--results-page-bg'],
    ['--results-text', '--results-card'],
    ['--results-text-muted', '--results-page-bg'],
    ['--results-text-muted', '--results-card'],
    ['--results-accent', '--results-card-header'],
    ['--results-accent', '--results-page-bg'],
    ['--results-on-accent', '--results-accent'],
    ['--results-on-whatsapp', '--results-whatsapp'],
    ['--results-priority-ink', '--results-priority-bg'],
    ['--results-text', '--results-card-header'],
    ...RESULTS_TEAMS.map((name): [string, string] => [name, '--results-card-header']),
  ])('%s on %s is at least 4.5:1', (fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('has 8 distinct team colors', () => {
    expect(new Set(RESULTS_TEAMS.map((name) => resolve(name))).size).toBe(8);
  });

  it('keeps neighbouring team colors apart, also across the wrap from 8 to 1', () => {
    RESULTS_TEAMS.forEach((name, i) => {
      const next = RESULTS_TEAMS[(i + 1) % RESULTS_TEAMS.length];
      expect(distance(resolve(name), resolve(next))).toBeGreaterThan(60);
    });
  });
});

describe('design tokens: contrast', () => {
  it.each(TEXT_PAIRS)('%s on %s is at least 4.5:1', (fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['--color-priority-ink', '--color-priority-tint'],
    ['--color-priority-ink', '--color-priority-border'],
    ['--color-priority-ink', '--color-priority-container'],
    ['--color-priority-ink', '--color-surface-sunken'],
  ])('%s graphic on %s keeps 3:1 for icons', (fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(3);
  });

  it('keeps the focus ring visible on the page and card backgrounds (3:1)', () => {
    expect(ratio('--color-focus-ring', '--color-background')).toBeGreaterThanOrEqual(3);
    expect(ratio('--color-focus-ring', '--color-surface')).toBeGreaterThanOrEqual(3);
  });

  it('never uses the priority yellow as a text color on a light surface', () => {
    expect(ratio('--color-priority', '--color-surface')).toBeLessThan(4.5);
    const textRoles = ['--color-text', '--color-text-muted', '--color-primary', '--color-error'];
    textRoles.forEach((role) => expect(resolve(role)).not.toBe(resolve('--color-priority')));
  });

  it('draws the referee whistle in white, readable on the pitch and not the yellow card color', () => {
    expect(resolve('--game-not-found-whistle')).toBe('#ffffff');
    expect(ratio('--game-not-found-whistle', '--game-not-found-bg-bottom')).toBeGreaterThanOrEqual(
      7
    );
    const css = cssModules['/src/components/RoomAlreadyStarted/RoomAlreadyStarted.module.css'];
    expect(css).toMatch(/\.whistle\s*\{[^}]*color:\s*var\(--game-not-found-whistle\)/);
  });

  it('keeps the game not found text and button readable on the dark screen', () => {
    expect(ratio('--game-not-found-text', '--game-not-found-bg-bottom')).toBeGreaterThanOrEqual(7);
    expect(
      ratio('--game-not-found-text-muted', '--game-not-found-bg-bottom')
    ).toBeGreaterThanOrEqual(4.5);
    expect(ratio('--game-not-found-on-accent', '--game-not-found-accent')).toBeGreaterThanOrEqual(
      7
    );
    expect(ratio('--game-not-found-accent', '--game-not-found-bg-bottom')).toBeGreaterThanOrEqual(
      3
    );
  });

  it('computes known WCAG ratios correctly', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrast('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });
});

describe('design tokens: scales', () => {
  it('uses the system font stack without a web font', () => {
    expect(tokens.get('--font-family')).toMatch(/system-ui|-apple-system/);
    expect(tokensCss).not.toMatch(/@font-face|fonts\.googleapis/);
  });

  it.each(['display', 'title', 'heading', 'body', 'caption'])(
    'declares size and line height for the %s type step',
    (step) => {
      expect(tokens.has(`--font-size-${step}`)).toBe(true);
      expect(tokens.has(`--line-height-${step}`)).toBe(true);
    }
  );

  it('keeps the spacing scale on a 4px grid', () => {
    [...tokens.entries()]
      .filter(([name]) => name.startsWith('--spacing-'))
      .forEach(([, value]) => expect(parseInt(value, 10) % 4).toBe(0));
  });

  it('uses card radii between 12px and 20px and a full pill radius', () => {
    const card = parseInt(resolve('--radius-card'), 10);
    expect(card).toBeGreaterThanOrEqual(12);
    expect(card).toBeLessThanOrEqual(20);
    expect(tokens.get('--radius-full')).toBe('9999px');
  });

  it.each(['--shadow-card', '--shadow-raised', '--shadow-sheet'])(
    'layers more than one shadow in %s',
    (name) => {
      expect((tokens.get(name) ?? '').match(/rgba\(/g)?.length).toBeGreaterThan(1);
    }
  );

  it('declares content widths and touch target sizes', () => {
    expect(tokens.has('--content-max-width')).toBe(true);
    expect(parseInt(resolve('--size-touch'), 10)).toBeGreaterThanOrEqual(44);
  });

  it('dropped the unused orange accent', () => {
    expect(tokens.has('--color-accent')).toBe(false);
  });
});

describe('design tokens: usage', () => {
  const HEX = /#[0-9a-fA-F]{3,8}\b/;
  const RGB = /\brgba?\(/;
  const cssFiles = Object.keys(cssModules).filter((key) => key !== TOKENS_KEY);

  it('finds the component and page stylesheets', () => {
    expect(cssFiles.length).toBeGreaterThan(15);
  });

  it.each(cssFiles.map((file) => [rel(file), file]))(
    '%s has no raw hex or rgb color',
    (_name, file) => {
      const css = stripComments(cssModules[file]);
      // A hex fallback in var(--x, #fff) counts too: the token must exist instead.
      expect(css).not.toMatch(HEX);
      expect(css).not.toMatch(RGB);
    }
  );

  it('has no raw hex colors in component code either', () => {
    const offenders = Object.keys(codeModules).filter((file) => HEX.test(codeModules[file]));
    expect(offenders.map(rel)).toEqual([]);
  });

  it('only references tokens that tokens.css declares', () => {
    const missing = cssFiles.flatMap((file) =>
      [...stripComments(cssModules[file]).matchAll(/var\((--[\w-]+)/g)]
        .map(([, name]) => name)
        .filter((name) => !tokens.has(name) && name !== '--team-color')
        .map((name) => `${rel(file)}: ${name}`)
    );
    expect(missing).toEqual([]);
  });

  it('resolves every declared token without cycles', () => {
    [...tokens.keys()].forEach((name) => expect(() => resolve(name)).not.toThrow());
  });
});

describe('design tokens: pitch surface', () => {
  const block =
    /\[data-surface='pitch'\]\s*\{([\s\S]*?)\n\}/.exec(stripComments(tokensCss))?.[1] ?? '';
  const pitch = new Map(
    [...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()])
  );
  const hexOf = (name: string): string => {
    const value = pitch.get(name) ?? tokens.get(name) ?? '';
    const ref = /^var\((--[\w-]+)\)$/.exec(value);
    return ref ? hexOf(ref[1]) : value;
  };
  const pitchRatio = (fg: string, bg: string) => contrast(hexOf(fg), hexOf(bg));

  it('declares the dark roles with the lime accent', () => {
    expect(block).not.toBe('');
    expect(pitch.get('--color-primary')).toBe('#c6f432');
    ['--color-background', '--color-surface', '--color-text'].forEach((name) =>
      expect(pitch.has(name)).toBe(true)
    );
  });

  it.each([
    ['--color-text', '--color-background'],
    ['--color-text', '--color-surface'],
    ['--color-text', '--color-surface-sunken'],
    ['--color-text-muted', '--color-background'],
    ['--color-text-muted', '--color-surface'],
    ['--color-text-muted', '--color-surface-sunken'],
    ['--color-primary', '--color-background'],
    ['--color-primary', '--color-surface'],
    ['--color-primary', '--color-primary-container'],
    ['--color-on-primary', '--color-primary'],
    ['--color-on-primary', '--color-primary-hover'],
    ['--color-error', '--color-surface'],
    ['--color-error', '--color-background'],
    ['--color-on-error', '--color-error'],
    ['--color-on-error', '--color-error-hover'],
    ['--color-priority-ink', '--color-surface'],
    ['--color-on-priority', '--color-priority'],
  ])('%s on %s is at least 4.5:1 in the pitch scope', (fg, bg) => {
    expect(pitchRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});
