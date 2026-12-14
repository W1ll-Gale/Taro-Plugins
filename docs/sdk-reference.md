# SDK reference (`window.taro`)

Taro injects a frozen `window.taro` object before your `plugin.js` executes. Every method except `context`, `theme.get()`, `theme.onChange()`, `config.onChange()`, `storage.onChange()`, `item.onDataChange()`, `ui.setHeight()`, and `register.*` returns a `Promise`.

Full TypeScript declarations live in [`sdk/index.d.ts`](../sdk/index.d.ts).

## `taro.context`

Read-only metadata describing the current sandbox mount:

```ts
{
  pluginId: string;
  pluginVersion: string;
  workspaceId: string;
  isPersonalWorkspace?: boolean;
  mode: 'background' | 'item' | 'widget' | 'settings';
  canEdit: boolean;
  itemId?: string;    // present in mode === 'item'
  kindId?: string;    // local itemKind id in mode === 'item'
  widgetId?: string;  // present in mode === 'widget'
  embedded?: boolean; // true when a custom item is embedded on a Board
  theme: PluginThemeTokens;
}
```

## `taro.register`

Register handlers at top level when `plugin.js` loads:

- `taro.register.onCommand(commandId, async () => result)`
- `taro.register.onItemAction(actionId, async ({ itemId, itemKind }) => result)`
- `taro.register.onEvent(eventName, async (payload) => void)`
- `taro.register.onSchedule(scheduleId, async ({ reason, triggeredAt }) => result)`
- `taro.register.onSproutTool(toolName, async (args) => result)`
- `taro.register.onRender(async ({ root, context }) => void)`

## `taro.ui`

- `taro.ui.toast(message, tone?)`: show a Taro notification (`'info' | 'success' | 'error'`, message truncated to 240 chars).
- `taro.ui.confirm(message)`: ask for confirmation (`Promise<boolean>`, message truncated to 500 chars).
- `taro.ui.openItem(itemId)`: navigate the user to an item in the current workspace.
- `taro.ui.openExternal(url)`: open an HTTPS URL in a new browser tab (`noopener,noreferrer`). Required because the sandbox iframe omits `allow-popups`.
- `taro.ui.copyText(text)`: copy plain text to the clipboard from the host window (max 16,384 chars; sandboxed iframes block raw `navigator.clipboard`).
- `taro.ui.setHeight(heightPx)`: resize the iframe height in `widget` or `settings` mode (clamped to 80..2400 px).

## `taro.theme`

- `taro.theme.get()`: returns the current `PluginThemeTokens`.
- `taro.theme.onChange(cb)`: subscribe to live light/dark or Workspace Theme Studio changes; returns an unsubscribe function.

## `taro.config`

- `taro.config.getWorkspace()` / `setWorkspace(patch)`: read or update shared workspace plugin config (requires edit access for writes).
- `taro.config.getUser()` / `setUser(patch)`: read or update encrypted per-user settings stored in the user's personal workspace.
- `taro.config.hasSecret(key)`: returns `Promise<boolean>` indicating whether the user has configured that personal secret (requires no extra permission).
- `taro.config.readSecret(key)`: returns the raw secret string (requires `"secrets:read"`). Prefer `{{secret:key}}` substitution inside `taro.net.fetch`.
- `taro.config.onChange(cb)`: fires live in mounted UI views with `{ scope: 'user' | 'workspace' }` when plugin settings change; returns an unsubscribe function.

## `taro.storage`

Encrypted key-value storage (JSON-serialisable values):

- `taro.storage.workspace`: `get(key)`, `set(key, value)`, `delete(key)`, `list()` (requires `"storage:workspace"`, stored in a dedicated encrypted workspace Yjs doc).
- `taro.storage.user`: `get(key)`, `set(key, value)`, `delete(key)`, `list()` (requires `"storage:user"`, stored encrypted in the user's personal workspace and synced across their devices).
- `taro.storage.onChange(cb)`: fires live in mounted UI views with `{ scope: 'user' | 'workspace' }` whenever personal or workspace plugin storage changes (for example after a background sync finishes); returns an unsubscribe function.

## `taro.net`

- `taro.net.fetch(url, options?)`:
  ```ts
  const res = await taro.net.fetch('https://api.example.com/v1/projects', {
    method: 'GET',
    headers: {
      Authorization: 'Bearer {{secret:api_token}}',
      Accept: 'application/json',
    },
    mode: 'auto', // 'auto' | 'direct' | 'relay'
  });
  // res = { status, statusText, ok, url, contentType, headers, body }
  ```
  - `headers` exposes up to 15 safe response headers through the relay: `content-type`, `link` (RFC 5988 pagination), `etag`, `last-modified`, `retry-after`, `cache-control`, `x-rate-limit-remaining`, `x-rate-limit-limit`, `x-rate-limit-reset`, `x-ratelimit-remaining`, `x-ratelimit-limit`, `x-ratelimit-reset`, `x-request-cost`, `x-total-count`, and `x-next-page`.

## `taro.auth` (OAuth Device Flow)

Host-mediated RFC 8628 Device Flow so users can sign in with providers such as GitHub without generating manual API keys, and without exposing raw tokens to plugin JavaScript:

- `taro.auth.startDeviceFlow({ deviceCodeUrl, clientId, scope?, extraParams?, mode? })`: starts a device authorisation session on the host (keeping `device_code` off-iframe) and returns `{ flowId, userCode, verificationUri, verificationUriComplete?, expiresIn, interval }`.
- `taro.auth.pollDeviceFlow({ flowId, tokenUrl, secretKey, refreshSecretKey?, mode? })`: polls the provider's token endpoint on the host. When authorised, Taro writes `access_token` directly into the declared personal secret `secretKey` and returns `{ status: 'authorized', scope, tokenType, expiresIn }` without passing the raw token to the iframe.
- `taro.auth.clearSecret(secretKey)`: clears a declared personal secret (for example on Sign out).

## `taro.workspace`

All workspace operations respect the plugin's manifest permissions, the current user's workspace/item role, and any optional per-item/folder scope restrictions the user configured.

- **Tree**:
  - `listItems({ kind?, parentId? })`
  - `getItem(itemId)`
  - `createItem({ kind, title, parentId? })` (accepts native kinds like `'tasklist'`, `'calendar'`, `'note'`, `'board'`, `'sheet'`, or one of your plugin's own `itemKinds` local IDs)
- **Tasks (`taro.workspace.tasks`)**:
  - `list(listId)`
  - `listSections(listId)`
  - `addSection(listId, name)`
  - `add(listId, { title, description?, dueDate?, dueTime?, isToday?, priority?, sectionId?, labels? })`
  - `update(listId, taskId, { title?, description?, dueDate?, dueTime?, priority?, sectionId?, labels? })`
  - `complete(listId, taskId, done?)`
  - `remove(listId, taskId)`
- **Calendars (`taro.workspace.calendar`)**:
  - `listCalendars(calendarId)`
  - `addCalendar(calendarId, { name, colour? })`
  - `listEvents(calendarId, { from?, to? })` (pass both `from` and `to` ISO strings to expand recurring events within that window; omitting either returns raw stored event records)
  - `addEvent(calendarId, { title, start, end?, allDay?, location?, notes?, calendarId?, colour?, timeZone? })`
  - `updateEvent(calendarId, eventId, patch)`
  - `removeEvent(calendarId, eventId)`
- **Notes (`taro.workspace.notes`)**:
  - `readText(noteId)` (returns Markdown)
  - `appendText(noteId, text)`
  - `replaceText(noteId, markdown)`
- **Spreadsheets (`taro.workspace.sheets`)**:
  - `listSheets(sheetId)`
  - `readRange(sheetId, sheetNameOrId?, range?)` (A1 notation, defaults to `'A1:Z50'`, capped at 10,000 cells within rows `0..5000` and cols `0..200`)
  - `setCell(sheetId, sheetNameOrId, row, col, value)` (0-indexed row `0..5000` and col `0..200`)
- **Boards (`taro.workspace.boards`)**:
  - `listElements(boardId)`
  - `addNote(boardId, { text, x?, y?, w?, h?, color? })`
- **Own custom plugin items (`taro.workspace.pluginItems`)**:
  - `getData(itemId)`
  - `setData(itemId, patch)`
  - `setMeta(itemId, { searchText?, summary? })`
  - Works from any handler (including background schedules, commands, and Sprout tools) for items whose kind belongs to your plugin (`plugin:<yourId>:*`).

## `taro.item` (custom item kinds only)

Available when `context.mode === 'item'`:

- `getData()`: returns the item's encrypted Yjs `data` map as a plain object.
- `setData(patch)`: merges keys into the item's `data` map (set a key to `undefined` to delete it).
- `setSearchText(text)`: updates plain text indexed by Taro's on-device Search Everything (`Cmd/Ctrl+K`, max 40,000 chars).
- `setSummary(summary)`: sets the short 1-2 line summary shown on collapsed Board embeds (max 240 chars).
- `onDataChange(cb)`: fires live whenever another collaborator (or another tab) updates this item's `data` map.
