# Token catalog

Source of truth: `apps/web/src/styles/tokens.css`. This list names the tokens and what they are for.

## Color roles

| Token | Use |
|---|---|
| `--color-primary`, `-hover`, `-container`, `--color-on-primary`, `--color-on-primary-container` | Brand green: actions, links, selected state |
| `--color-priority`, `-container`, `-border`, `--color-on-priority` | Priority player only |
| `--color-background` | Page background |
| `--color-surface`, `--color-surface-raised`, `--color-surface-sunken` | Cards, raised layers, inputs and quiet buttons |
| `--color-text`, `--color-text-muted` | Body and secondary text |
| `--color-border`, `--color-border-subtle` | Control borders, card borders |
| `--color-focus-ring` | Focus outline (3:1 against page and card) |
| `--color-error`, `-hover`, `-container`, `--color-on-error`, `--color-on-error-container` | Errors and destructive actions |
| `--color-success`, `-container`, `--color-on-success`, `--color-on-success-container` | Success |
| `--color-warning`, `-container`, `--color-on-warning-container` | Warnings (amber, not the priority yellow) |
| `--color-hover-overlay`, `--color-pressed-overlay`, `--color-on-primary-overlay` | Translucent states |
| `--team-color-1` to `--team-color-8` | Team header fills |

## Type

System stack in `--font-family`. Steps: display 2rem (3rem from tablet), title 1.5rem (2rem), heading 1.125rem (1.25rem), body 1rem, body-sm 0.875rem, caption 0.75rem. Each step has a `--line-height-*`. Weights: regular 400, medium 500, semibold 600, bold 700.

## Space, size, shape

- Spacing: xs 4, sm 8, smd 12, md 16, lg 24, xl 32, 2xl 48, 3xl 64.
- Size: `--size-touch` 44px, `--size-touch-lg` 48px, `--action-bar-clearance` (bottom padding under a fixed action bar).
- Content width: narrow 600px, default 800px, wide 1200px.
- Radius: sm 6, md 10, lg 12, xl 16, 2xl 20, full 9999; roles `--radius-control` (12) and `--radius-card` (16).
- Shadow: card, raised, sheet, drag, button-hover, danger-hover.
- Motion: `--transition-fast` 150ms, `--transition-base` 200ms.
