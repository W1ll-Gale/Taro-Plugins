# Taro Plugins

Open-source SDK, JSON schemas, documentation, local sandbox simulator, CLI tooling, and official third-party plugins for **Taro** (API v1, supported from Taro `v0.235.0`).

Taro's core application is closed source and zero-knowledge end-to-end encrypted. This repository is open source (MIT) and gives plugin authors everything needed to build, test, pack, and publish plugins without access to Taro's core codebase. It is also the home of Taro's official third-party integrations.

## What plugins can build

Plugins install **per workspace** and run inside a strict null-origin `<iframe sandbox="allow-scripts">` with `connect-src 'none'`. Through the typed `window.taro` RPC bridge, a plugin can:

- **Read and write workspace data** (permission-gated): Task Lists, Calendars, Notes, Spreadsheets, Boards, and the workspace item tree.
- **Register custom item kinds**: appear in the workspace "New" menu, sidebar tree, search index, and can be embedded on Boards.
- **Add Command Palette actions (`Cmd/Ctrl+K`)** and **item context-menu actions**.
- **Render Workspace Home widgets** and custom settings panels.
- **React to workspace events** (`item.created`, `task.completed`, etc.) and run **periodic schedules** while a workspace is open.
- **Expose custom tools to Sprout**, Taro's in-app assistant.
- **Call external APIs safely**: domain-allowlisted `taro.net.fetch` with host-side `{{secret:name}}` injection (so personal API tokens stay encrypted in each user's personal workspace and never leak to other workspace members or to plugin code) and an opt-in stateless CORS relay for APIs like Canvas LMS.

## Quick start (zero dependencies)

Requires Node.js 20+. No `npm install` is needed to use the CLI or simulator.

```bash
# 1. Validate all plugins in this repository
npm run validate

# 2. Run the reference plugin in the local dev server + Taro Playground
npm run dev -- plugins/hello-taro
# Opens:
#   Playground UI:   http://localhost:4173/
#   Taro dev URL:    http://localhost:4173/manifest.json

# 3. Scaffold a new plugin
npm run new -- com.yourname.my-plugin

# 4. Pack a single-file .taro-plugin.json bundle (with SHA-256 hash)
npm run pack -- plugins/hello-taro

# 5. Build the static directory and all plugin bundles for GitHub Pages
npm run build:pages
```

### Testing live inside Taro

1. Run `npm run dev -- plugins/hello-taro`.
2. In Taro, open a workspace and go to **Plugins** (puzzle icon in the sidebar header, or **Workspace settings > Plugins**).
3. Open the **Install** tab, scroll to **Local developer URL**, and paste `http://localhost:4173/manifest.json`.
4. Review the permissions and click **Attach dev plugin**. Every time the plugin restarts or opens a view, Taro fetches your latest local code.

## Repository layout

```text
Taro-Plugins/
├── sdk/                         # TypeScript definitions (@taro/plugin-sdk), ESM helpers & JSON Schemas
│   ├── index.d.ts               # Complete typed contract for window.taro and manifest.json
│   ├── index.js                 # Tiny runtime helper (getTaro, definePlugin, escapeHtml)
│   └── schema/
│       ├── manifest.schema.json # Draft 2020-12 JSON Schema for manifest.json
│       └── registry.schema.json # Draft 2020-12 JSON Schema for registry.json
├── tools/
│   ├── cli.mjs                  # validate, pack, dev, new, build-registry CLI
│   ├── sandbox-playground.html  # Local Taro sandbox simulator with mock workspace & RPC inspector
│   └── test-cli.mjs             # Automated test suite for CLI, schemas, and bundled plugins
├── docs/
│   ├── getting-started.md
│   ├── architecture-and-security.md
│   ├── manifest-reference.md
│   ├── sdk-reference.md
│   ├── styling-and-themes.md
│   ├── building-api-integrations.md
│   └── publishing-and-registry.md
├── templates/starter/           # Starter template used by `npm run new`
├── plugins/
│   └── hello-taro/              # Minimal reference plugin exercising every API surface
└── registry.json                # Source catalogue for the external plugin directory
```

## Official third-party plugins

Plugins living in [`plugins/`](./plugins/) are built, validated, and published automatically by [`.github/workflows/pages.yml`](./.github/workflows/pages.yml) to GitHub Pages alongside a generated `registry.json` that any Taro instance administrator can plug into **Admin > Settings > External plugin directory URL**.

| Plugin | ID | Description |
| --- | --- | --- |
| [Hello Taro](./plugins/hello-taro/README.md) | `org.taro.hello` | Minimal reference plugin exercising custom item kinds, Home widgets, commands, item actions, events, schedules, Sprout tools, and settings. |

## Documentation

- [Getting started](./docs/getting-started.md)
- [Architecture & security model](./docs/architecture-and-security.md)
- [Manifest reference](./docs/manifest-reference.md)
- [SDK reference (`window.taro`)](./docs/sdk-reference.md)
- [Styling & Workspace Theme Studio tokens](./docs/styling-and-themes.md)
- [Building external API integrations (e.g. Canvas LMS)](./docs/building-api-integrations.md)
- [Publishing & directory registry](./docs/publishing-and-registry.md)

## Licence

MIT. See [LICENSE](./LICENSE).
