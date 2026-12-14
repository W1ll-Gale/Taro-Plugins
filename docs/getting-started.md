# Getting started

This guide takes you from zero to a working Taro plugin in five minutes.

## Prerequisites

- **Node.js 20 or later** (no `npm install` is needed for plain JavaScript plugins or the built-in CLI and simulator; run `npm install` once to install `esbuild` if you build TypeScript plugins).
- Any editor (VS Code gets automatic `manifest.json` validation and autocomplete via the `$schema` link).
- Optional: a Taro workspace (`v0.235.0+`) for live testing.

## 1. Scaffold a plugin

```bash
# Plain JavaScript (zero dependencies)
npm run new -- com.yourname.my-plugin --dir plugins/my-plugin

# Multi-file TypeScript (bundled to plugin.js via esbuild; run npm install once)
npm run new -- com.yourname.my-plugin --ts --dir plugins/my-plugin
```

A plain JS plugin creates three files:

```text
plugins/my-plugin/
├── manifest.json   # Plugin identity, permissions, settings, and contributions
├── plugin.js       # Self-contained JavaScript bundle executed inside the sandbox
└── styles.css      # Optional CSS using Taro's --taro-* theme variables
```

A TypeScript plugin puts modules under `src/index.ts` and references `sdk/index.d.ts` for full type safety. `npm run build -- plugins/my-plugin` (as well as `dev`, `pack`, `validate`, and `build:pages`) automatically bundles `src/index.ts` into a single browser IIFE `plugin.js`.

## 2. Run the local dev server and Playground

```bash
npm run dev -- plugins/my-plugin
```

You get two URLs immediately:

- **`http://localhost:4173/`**: the standalone **Taro Plugin Playground**. It mounts your plugin inside the exact same null-origin `<iframe sandbox="allow-scripts">` with `connect-src 'none'`, mock tasks/calendars/notes/sheets/boards, light/dark + accent switching, mock personal secrets, handler trigger buttons, and a live RPC log.
- **`http://localhost:4173/manifest.json`**: a CORS-enabled manifest URL you can paste directly into a real Taro workspace under **Plugins > Install > Local developer URL**.

## 3. Understand the two execution modes

Taro loads your `plugin.js` in one of two ways:

1. **Background mode (`context.mode === 'background'`)**:
   - Boots lazily in a hidden sandboxed iframe when a command, item action, subscribed workspace event, periodic schedule, or Sprout tool is invoked.
   - Automatically sleeps after 60 seconds of inactivity.
   - Register handlers synchronously at top level using `taro.register.onCommand`, `onItemAction`, `onEvent`, `onSchedule`, and `onSproutTool`.
2. **UI mode (`context.mode === 'item' | 'widget' | 'settings'`)**:
   - Mounts a visible sandboxed iframe when the user opens one of your custom items (full page or embedded on a Board), views one of your Workspace Home widgets, or opens your custom settings panel.
   - Register your renderer with `taro.register.onRender(({ root, context }) => { ... })`.

Because the same `plugin.js` runs in both modes, keep top-level work fast and only mount DOM inside `onRender`.

## 4. Validate and pack

```bash
# Validate manifest schema, permissions, and bundle size cap (default 2048 KB)
npm run validate

# Pack a single .taro-plugin.json file users can upload directly
npm run pack -- plugins/my-plugin
```

Next, read:
- [Architecture & security model](./architecture-and-security.md)
- [Manifest reference](./manifest-reference.md)
- [SDK reference (`window.taro`)](./sdk-reference.md)
