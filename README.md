# Taro Plugins

Open-source SDK, local sandbox simulator, and third-party plugins for [Taro](https://taro.gay) (API v1, Taro `v0.235.0+`).

Taro's core app is closed source and end-to-end encrypted. This repository holds everything you need to build, test, pack, and publish workspace plugins without access to Taro's codebase, along with Taro's official third-party plugins.

## What a plugin looks like

A plugin is a `manifest.json`, a single `plugin.js`, and an optional `styles.css`. Taro runs it inside a null-origin `<iframe sandbox="allow-scripts">` with `connect-src 'none'` and exposes a permission-gated `window.taro` bridge.

```json
{
  "apiVersion": 1,
  "id": "com.example.quick-sync",
  "name": "Quick Sync",
  "version": "1.0.0",
  "description": "Adds a task from an external endpoint.",
  "permissions": ["tasks:write", "net", "net:relay"],
  "netDomains": ["https://api.example.com"],
  "settings": [
    { "key": "target_list", "label": "Task list", "type": "item", "scope": "workspace", "itemKinds": ["tasklist"] },
    { "key": "api_token", "label": "API token", "type": "secret", "scope": "user", "required": true }
  ],
  "commands": [
    { "id": "sync", "title": "Sync now" }
  ]
}
```

```js
window.taro.register.onCommand('sync', async () => {
  const { target_list } = await window.taro.config.getWorkspace();
  const res = await window.taro.net.fetch('https://api.example.com/items', {
    headers: { Authorization: 'Bearer {{secret:api_token}}' },
  });
  const items = JSON.parse(res.body);
  for (const item of items) {
    await window.taro.workspace.tasks.add(target_list, { title: item.title, dueDate: item.due });
  }
  await window.taro.ui.toast(`Synced ${items.length} item(s).`, 'success');
});
```

Personal tokens (like `api_token` above) stay encrypted in each user's personal workspace and are substituted on the host side via `{{secret:...}}`, so plugin code and other workspace members never see raw credentials.

## Try it locally

Requires Node.js 20+. Plain JavaScript plugins and the built-in CLI need no dependencies; run `npm install` once if you are building TypeScript plugins (uses `esbuild`).

```bash
git clone https://github.com/W1ll-Gale/Taro-Plugins.git
cd Taro-Plugins

# Start the local sandbox simulator + CORS dev server for the reference plugin
npm run dev -- plugins/hello-taro
```

- Open `http://localhost:4173/` to test your plugin in a standalone Taro sandbox simulator (theme switcher, mock workspace items, secret injection, and RPC log).
- Or paste `http://localhost:4173/manifest.json` into a real Taro workspace under **Plugins > Install > Local developer URL**.

Other commands:

```bash
npm run new -- com.yourname.my-plugin   # Scaffold a new plugin
npm run validate                        # Validate manifests and registry.json
npm run pack -- plugins/my-plugin       # Build a .taro-plugin.json file for direct upload
npm test                                # Run CLI and schema tests
```

## Documentation

- [Getting started](./docs/getting-started.md) - scaffold, run the simulator, test in Taro, pack
- [Architecture & security](./docs/architecture-and-security.md) - sandbox CSP, SHA-256 pinning, shared workspace approvals, secret injection, CORS relay
- [Manifest reference](./docs/manifest-reference.md) - every `manifest.json` field, permission, setting type, and workspace event
- [SDK reference](./docs/sdk-reference.md) - complete `window.taro` API (Tasks, Calendars, Notes, Sheets, Boards, custom items, widgets, Sprout tools)
- [Styling & themes](./docs/styling-and-themes.md) - `--taro-*` CSS variables and Workspace Theme Studio integration
- [Building API integrations](./docs/building-api-integrations.md) - host-side secret injection, `Link` pagination, and idempotent syncing
- [Publishing & directory](./docs/publishing-and-registry.md) - self-hosting or publishing via `registry.json`

TypeScript definitions live in [`sdk/index.d.ts`](./sdk/index.d.ts) and JSON Schemas in [`sdk/schema/`](./sdk/schema/).

## Plugins in this repo

Plugins under [`plugins/`](./plugins/) are validated and deployed to Cloudflare Pages at [`plugins.taro.gay`](https://plugins.taro.gay). Taro's default plugin directory points at:

```text
https://plugins.taro.gay/registry.json
```

Currently included:

- [`org.taro.github`](./plugins/github/README.md) - official GitHub integration covering OAuth Device Flow, synced Issues/PRs/Milestones/Releases, custom Repo Dashboard item, Board embeds, Home widget, and Workspace Theme Studio support.
- [`org.taro.shopping`](./plugins/shopping/README.md) - official 100% offline collaborative shopping list with smart quick-add, auto-aisles, multi-shop filters, budgets, workspace staples & bundles, trip history, Board embeds, Home widget, and mobile Shop mode.
- [`org.taro.study`](./plugins/study/README.md) - official 100% offline, encrypted spaced-repetition study plugin with lessons, Markdown cheat sheets, flashcards, 7 interactive question types, timed mock exams, AI-chat JSON import/export, cross-module due review, streaks, daily quests, Board embeds, and Home widget.
- [`org.taro.hello`](./plugins/hello-taro/README.md) - minimal reference plugin covering custom items, Board embeds, Home widgets, commands, item actions, events, schedules, and Sprout tools.

See [CONTRIBUTING.md](./CONTRIBUTING.md) if you want to submit a plugin or improve the SDK.

## Licence

MIT. See [LICENSE](./LICENSE).
