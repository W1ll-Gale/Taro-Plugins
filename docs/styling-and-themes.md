# Styling & Workspace Theme Studio tokens

Taro injects resolved theme CSS custom properties into every plugin iframe and updates them live when the user toggles light/dark mode or edits their Workspace Theme Studio colours.

## Injected CSS variables

| Variable | Purpose |
| --- | --- |
| `--taro-bg` | Page background colour |
| `--taro-surface` | Card / elevated surface background |
| `--taro-surface-2` | Secondary control or subtle highlight surface |
| `--taro-text` | Primary body text colour |
| `--taro-muted` | Secondary / helper text colour |
| `--taro-border` | Hairline border colour |
| `--taro-accent` | Workspace accent colour |
| `--taro-danger` | Destructive / error colour |
| `--taro-radius` | Card corner radius (e.g. `12px`) |
| `--taro-font` | UI sans-serif font stack |
| `--taro-font-mono` | Monospace font stack |

`color-scheme: light | dark` is also set automatically on `:root` so scrollbars and native controls match.

## Built-in starter classes

Taro ships a minimal stylesheet inside the sandbox so simple plugins look consistent with zero boilerplate:

- `.taro-card`: bordered surface card using `--taro-surface`, `--taro-border`, and `--taro-radius`.
- `.taro-btn`: standard secondary button.
- `.taro-btn.taro-btn-primary`: primary accent button.
- `.taro-input`: full-width text/select/textarea input (`16px` on phones so iOS does not zoom, `13px` on desktop).
- `.taro-muted`: muted text colour.

## Design guidelines for Taro plugins

1. **Adapt to `context.embedded` and Board paper polarity**: Board canvases use a shared light-paper surface (or a dark card surface when a Board theme sets a dark card background) so colours read consistently for all collaborators. When `context.embedded === true`, Taro resolves `--taro-bg`, `--taro-surface`, `--taro-text`, and `color-scheme` to match the host Board card's light/dark polarity automatically. Rely on the `--taro-*` variables rather than hardcoding dark or light hex colours, and keep outer padding compact.
2. **Resize widgets smoothly**: in `widget` and `settings` modes, call `taro.ui.setHeight(root.scrollHeight + 8)` after rendering or updating dynamic content so the card never clips or shows awkward scrollbars.
3. **Keep surfaces flat and calm**: reuse `--taro-surface`, `--taro-border`, and `--taro-accent` rather than heavy shadows, neon glows, or decorative gradients.
4. **Escape untrusted HTML**: always escape text from workspace items or external APIs before placing it into `innerHTML` (or build elements with `document.createElement` and `textContent`).
