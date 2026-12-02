import { describe, expect, it } from 'vitest';

const cssModules = import.meta.glob('/src/**/*.css', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

// Components and pages only: the global reset legitimately sets html/body sizes.
const componentSheets = Object.entries(cssModules)
  .filter(([path]) => path.endsWith('.module.css'))
  .map(([path, css]) => [path, stripComments(css)] as const);

/** The text of the rule that directly encloses `index`, nested blocks included. */
const enclosingRule = (css: string, index: number): string => {
  let depth = 0;
  let start = index;
  while (start > 0) {
    start -= 1;
    if (css[start] === '}') depth += 1;
    if (css[start] === '{') {
      if (depth === 0) break;
      depth -= 1;
    }
  }
  let end = index;
  depth = 1;
  while (end < css.length && depth > 0) {
    if (css[end] === '{') depth += 1;
    if (css[end] === '}') depth -= 1;
    end += 1;
  }
  return css.slice(start + 1, end - 1);
};

const matches = (css: string, pattern: RegExp) => [...css.matchAll(pattern)].map((m) => m.index);

describe('responsive guards', () => {
  it('should find the module stylesheets', () => {
    expect(componentSheets.length).toBeGreaterThan(10);
  });

  it('should pair every 100vh with a 100dvh fallback in the same rule', () => {
    const offenders = componentSheets.filter(([, css]) =>
      matches(css, /min-height:\s*100vh/g).some((index) => {
        const rule = enclosingRule(css, index);
        return !/min-height:\s*100vh;\s*min-height:\s*100dvh/.test(rule);
      })
    );
    expect(offenders.map(([path]) => path)).toEqual([]);
  });

  it('should not size anything with a bare 100vh or 100vw', () => {
    const offenders = componentSheets.filter(
      ([, css]) =>
        /(?<!min-)(?:height|width):\s*100v[hw]/.test(css) || /(?:^|[^\w-])100vw/.test(css)
    );
    expect(offenders.map(([path]) => path)).toEqual([]);
  });

  it('should pad every fixed bar by the bottom safe-area inset', () => {
    const fixedBars = componentSheets.filter(([, css]) => /position:\s*fixed/.test(css));
    expect(fixedBars.length).toBeGreaterThanOrEqual(3);
    const offenders = fixedBars.filter(([, css]) =>
      matches(css, /position:\s*fixed/g).some((index) => {
        const rule = enclosingRule(css, index);
        const pinnedToBottom = /(?:^|[\s;])bottom:/.test(rule);
        return pinnedToBottom && !/env\(safe-area-inset-bottom\)/.test(rule);
      })
    );
    expect(offenders.map(([path]) => path)).toEqual([]);
  });

  it('should let every pinned bottom bar scroll with the page on short landscape screens', () => {
    const pinnedBars = componentSheets.filter(([, css]) =>
      matches(css, /position:\s*fixed/g).some((index) =>
        /(?:^|[\s;])bottom:\s*0/.test(enclosingRule(css, index))
      )
    );
    const missing = pinnedBars.filter(([, css]) => !/\(max-height:\s*480px\)/.test(css));
    expect(missing.map(([path]) => path)).toEqual([]);
  });

  it('should never hide horizontal overflow with a scrolling control', () => {
    const offenders = componentSheets.filter(([, css]) => /overflow-x:\s*(auto|scroll)/.test(css));
    expect(offenders.map(([path]) => path)).toEqual([]);
  });

  it('should let #root grow with its content instead of pinning it to the viewport height', () => {
    const global = stripComments(cssModules['/src/styles/global.css']);
    const root = global.match(/#root\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(root).toMatch(/min-height:\s*100dvh/);
    // A fixed height makes page wrappers with overflow hidden shrink to the viewport and clip.
    expect(root).not.toMatch(/(?<!min-)height:/);
  });

  it('should cap the Layout column with the width tokens', () => {
    const layout = cssModules['/src/components/Layout/Layout.module.css'];
    expect(layout).toMatch(/\.narrow\s*\{[^}]*var\(--content-max-width-narrow\)/);
    expect(layout).toMatch(/\.default\s*\{[^}]*var\(--content-max-width\)/);
    expect(layout).toMatch(/\.wide\s*\{[^}]*var\(--content-max-width-wide\)/);
    expect(layout).toMatch(/var\(--page-gutter\)/);
  });

  it('should keep the page gutter growing with the viewport', () => {
    const tokens = cssModules['/src/styles/tokens.css'];
    expect(tokens).toMatch(/min-width:\s*768px\)[\s\S]*--page-gutter/);
    expect(tokens).toMatch(/min-width:\s*1024px\)[\s\S]*--page-gutter/);
  });
});
