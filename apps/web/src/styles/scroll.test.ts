import { describe, expect, it } from 'vitest';
import globalCss from './global.css?raw';
import gameCss from '../pages/Game/GamePage.module.css?raw';
import waitingRoomCss from '../pages/WaitingRoom/WaitingRoomPage.module.css?raw';

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the top-level rule for `selector` (a plain tag or #id). */
const rule = (css: string, selector: string) => {
  const match = new RegExp(String.raw`(?:^|[\s}])${selector}\s*\{([^}]*)\}`).exec(
    stripComments(css)
  );
  if (!match) throw new Error(`rule ${selector} not found`);
  return match[1];
};

describe('scroll only when content overflows', () => {
  it.each(['html', 'body'])('%s is not a scroll container of its own', (selector) => {
    const block = rule(globalCss, selector);
    expect(block).not.toMatch(/overflow-y\s*:/);
    expect(block).not.toMatch(/(^|[\s;])height\s*:/);
  });

  it('lets #root grow with its content from a viewport-high minimum', () => {
    const block = rule(globalCss, '#root');
    expect(block).toMatch(/min-height:\s*100dvh/);
    expect(block).not.toMatch(/(^|[\s;])height\s*:/);
  });

  it('reserves only the action bar clearance below the waiting room content', () => {
    const css = stripComments(waitingRoomCss);
    expect(css).toMatch(/padding-bottom:\s*var\(--action-bar-clearance\);/);
    expect(css).not.toMatch(/spacing-2xl\)\s*\+\s*var\(--action-bar-clearance/);
  });

  it('does not reserve bottom clearance on the game page, the bar takes its own height', () => {
    expect(stripComments(gameCss)).not.toContain('--action-bar-clearance');
    // Base (phone) declarations only: the text before the first nested @media.
    const phoneContainer = rule(gameCss, String.raw`\.container`).split('@media')[0];
    expect(phoneContainer).not.toMatch(/padding-bottom\s*:/);
    const bar = rule(gameCss, String.raw`\.actionBar`);
    expect(bar).toMatch(/position:\s*sticky/);
    expect(bar).not.toMatch(/position:\s*fixed/);
  });

  it('lets the game column fill the viewport so the bar rests at the bottom edge', () => {
    expect(rule(gameCss, String.raw`\.container`)).toMatch(/flex:\s*1/);
    expect(rule(gameCss, String.raw`\.actionBar`)).toMatch(/margin-top:\s*auto/);
  });
});
