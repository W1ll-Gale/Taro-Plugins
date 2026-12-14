# Manifest reference (`manifest.json`)

Every plugin starts with a `manifest.json` file. Add `"$schema": "../../sdk/schema/manifest.schema.json"` (or the published HTTPS schema URL) for instant editor autocomplete and validation.

## Top-level fields

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `apiVersion` | Yes | `1` | Must be `1`. |
| `id` | Yes | `string` | 3-64 lowercase chars matching `^[a-z0-9][a-z0-9.-]{1,62}[a-z0-9]$` (e.g. `com.example.issue-sync`). |
| `name` | Yes | `string` | Human-readable name (max 64 chars). |
| `version` | Yes | `string` | Semantic version (e.g. `1.0.0`). |
| `description` | Yes | `string` | Short summary shown in Browse and Installed lists (max 240 chars). |
| `author` | No | `string` | Author or organisation name (max 80 chars). |
| `homepage` | No | `string` | HTTPS URL for documentation or source repo. |
| `icon` | No | `string` | Short emoji or glyph (max 16 chars). |
| `iconUrl` | No | `string` | Optional relative SVG/PNG/WebP path (e.g. `"icon.svg"`), HTTPS URL, or base64 data URL (max 16 KB). Relative SVGs are sanitised and inlined when packed or published. |
| `entry` | No | `string` | Relative path or URL to JS bundle (defaults to `"plugin.js"`). |
| `styles` | No | `string` | Optional relative path or URL to a CSS stylesheet. |
| `permissions` | Yes | `string[]` | List of required capabilities (see below). |
| `netDomains` | No | `string[]` | Up to 32 allowed outbound URL/origin patterns or `{{setting:key}}` templates. |
| `settings` | No | `Setting[]` | Up to 50 declarative Workspace/User settings and personal secrets rendered natively by Taro. |
| `itemKinds` | No | `ItemKind[]` | Custom workspace item kinds (max 12). |
| `commands` | No | `Command[]` | Command Palette (`Cmd/Ctrl+K`) actions (max 32). |
| `itemActions` | No | `ItemAction[]` | Item `...` menu actions (max 24). |
| `widgets` | No | `Widget[]` | Workspace Home widgets (max 8). |
| `events` | No | `EventName[]` | Subscribed reactive workspace events (requires `events:subscribe`). |
| `schedules` | No | `Schedule[]` | Periodic client-side triggers while the workspace is open (max 8). |
| `sproutTools` | No | `SproutTool[]` | Custom tools exposed to Sprout (max 16, requires `sprout:tools`). |
| `hasCustomSettings` | No | `boolean` | When `true`, mounts your plugin in `mode="settings"` inside the Plugins dialog. |

## Permissions

| Permission | Grants |
| --- | --- |
| `workspace:tree` | `taro.workspace.listItems()` and `getItem()` (excluding Drive and Study items). |
| `tasks:read` | Read tasks and sections in Task Lists (`workspace.tasks.list`, `listSections`). |
| `tasks:write` | Create, update, complete, and remove tasks; add sections (`addSection`); create new Task Lists (also grants `tasks:read`). |
| `calendar:read` | Read calendars and events (`workspace.calendar.listCalendars`, `listEvents`). |
| `calendar:write` | Add calendars (`addCalendar`), add/update/remove events, and create new Calendars (also grants `calendar:read`). |
| `notes:read` | Read note Markdown (`workspace.notes.readText`). |
| `notes:write` | Append or replace note Markdown; create new Notes (also grants `notes:read`). |
| `boards:read` | List board elements (`workspace.boards.listElements`). |
| `boards:write` | Add notes to boards; create new Boards (also grants `boards:read`). |
| `sheets:read` | List sheets and read A1 ranges (`workspace.sheets.listSheets`, `readRange`). |
| `sheets:write` | Write cell values and create new Spreadsheets (also grants `sheets:read`). |
| `events:subscribe` | Receive reactive workspace events declared in `manifest.events`. |
| `sprout:tools` | Register AI tools declared in `manifest.sproutTools` with Sprout. |
| `storage:workspace` | Encrypted key-value storage shared with workspace members (`taro.storage.workspace`). |
| `storage:user` | Encrypted private key-value storage synced across the user's devices (`taro.storage.user`). |
| `secrets:read` | **Sensitive.** Read raw personal secret values in JS (`taro.config.readSecret`). Avoid when `{{secret:key}}` header injection suffices. |
| `net` | Make outbound HTTPS requests via `taro.net.fetch` and host-mediated OAuth Device Flow (`taro.auth.startDeviceFlow`, `pollDeviceFlow`) to origins listed in `netDomains`. |
| `net:relay` | **Sensitive.** Route CORS-blocked requests through Taro's stateless `/api/plugins/fetch` relay. |

## `netDomains` patterns

- Exact origin: `"https://api.github.com"`
- Exact origin + path prefix: `"https://api.example.com/v1/"`
- Subdomain wildcard: `"https://*.tracker.example.com"` (matches `https://team.tracker.example.com/...`, never matches `eviltracker.example.com` or `http://`)
- Dynamic setting reference: `"{{setting:api_host}}"` (resolves from the user's or workspace's `api_host` setting, normalised to `https://<host>`)

## Settings fields

Each entry in `settings` supports:
- `type`: `'text' | 'url' | 'number' | 'boolean' | 'select' | 'item' | 'secret'`
- `scope`: `'workspace'` (shared encrypted config) or `'user'` (encrypted per-user config in personal workspace). Fields with `type: 'secret'` are always forced to `scope: 'user'`.
- For `type: 'select'`, provide `options: [{ label, value }]`.
- For `type: 'item'`, optionally provide `itemKinds: ['tasklist']` to filter the native workspace item picker.

## Workspace events (`events`)

- `item.created` `{ itemId, kind, title, parentId }`
- `item.updated` `{ itemId, kind, title, parentId }`
- `item.deleted` `{ itemId, kind, title }`
- `task.created` `{ listId, taskId, title, status }`
- `task.updated` `{ listId, taskId, title, status }`
- `task.completed` `{ listId, taskId, title }`
- `task.deleted` `{ listId, taskId, title }`
