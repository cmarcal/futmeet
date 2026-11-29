---
name: design-tokens-strategy
description: Use when referencing or defining design tokens (colors, spacing, typography, border radius, shadows) in CSS Modules.
---

# Design Tokens Strategy

All tokens are CSS variables in `apps/web/src/styles/tokens.css`, loaded once by `global.css`. Components reference semantic roles with `var()`. Raw colors exist only in `tokens.css`; `src/styles/tokens.test.ts` fails on any hex or `rgb()` elsewhere in CSS or TSX, on a `var(--x)` that is not declared, and on a text/background pair under 4.5:1.

Full catalog with values: `references/token-catalog.md`.

## Rules

- Use roles, never the palette: `--color-surface`, not `--palette-neutral-0`; `--color-primary`, not a green.
- Text on a fill uses its `on-` role: `--color-on-primary` on `--color-primary`, `--color-on-priority` on `--color-priority`.
- Yellow means priority player and nothing else. Priority is a yellow fill or tint (`--color-priority`, `--color-priority-container`) with dark text (`--color-on-priority`) plus the star icon. Never yellow text or a yellow icon on white.
- Type comes from the scale (`--font-size-display|title|heading|body|body-sm|caption` with matching `--line-height-*` and `--font-weight-*`). The font is the system stack (`--font-family`); a web font needs an ADR and a bundle budget check.
- Spacing stays on the 4px grid (`--spacing-xs` to `--spacing-3xl`). Touch targets use `--size-touch` (44px).
- Cards use `--radius-card`, buttons and inputs `--radius-control`, pills `--radius-full`.
- Shadows are layered: `--shadow-card`, `--shadow-raised`, `--shadow-sheet` (bottom bars), `--shadow-drag`.
- Page width comes from `--content-max-width-narrow|content-max-width|content-max-width-wide`.
- Team header colors are `--team-color-1` to `--team-color-8` (all pass 4.5:1 with white, none is yellow).
- Add a new token to `tokens.css` first, then a row to `TEXT_PAIRS` in `tokens.test.ts` if it is a text color or a fill. Never define one-off variables in module files.
- Media queries use `@import '../../styles/media.css';` and `@media (--tablet)` or `(--desktop)`. Do not import `tokens.css` in modules.
- No dark mode yet. The orange accent was dropped because nothing used it.

## Usage

```css
@import '../../styles/media.css';

.card {
  padding: var(--spacing-md);
  background-color: var(--color-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-card);
  box-shadow: var(--shadow-card);
  font-size: var(--font-size-body);
  line-height: var(--line-height-body);

  @media (--tablet) {
    padding: var(--spacing-lg);
  }
}

.card[data-priority='true'] {
  background-color: var(--color-priority-container);
  color: var(--color-on-priority);
}
```
