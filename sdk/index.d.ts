// Complete TypeScript contract for Taro Workspace Plugins (API v1).
// Matches Taro >= v0.235.0.

export type PluginApiVersion = 1;

export type PluginPermission =
  | 'workspace:tree'
  | 'tasks:read'
  | 'tasks:write'
  | 'calendar:read'
  | 'calendar:write'
  | 'notes:read'
  | 'notes:write'
  | 'boards:read'
  | 'boards:write'
  | 'sheets:read'
  | 'sheets:write'
  | 'events:subscribe'
  | 'sprout:tools'
  | 'storage:workspace'
  | 'storage:user'
  | 'secrets:read'
  | 'net'
  | 'net:relay';

export type PluginEventName =
  | 'item.created'
  | 'item.updated'
  | 'item.deleted'
  | 'task.created'
  | 'task.updated'
  | 'task.completed'
  | 'task.deleted';

export type PluginSettingType = 'text' | 'url' | 'number' | 'boolean' | 'select' | 'item' | 'secret';

export interface PluginSettingOption {
  label: string;
  value: string;
}

export interface PluginSettingField {
  key: string;
  label: string;
  description?: string;
  type: PluginSettingType;
  /** Secrets are always strictly per-user even if 'workspace' is specified. */
  scope: 'workspace' | 'user';
  required?: boolean;
  default?: string | number | boolean;
  placeholder?: string;
  options?: PluginSettingOption[];
  /** For type === 'item': restrict item picker to specific kinds (e.g. ['tasklist', 'calendar']). */
  itemKinds?: string[];
}

export interface PluginItemKindContrib {
  id: string;
  label: string;
  description: string;
  icon?: string;
  /** Defaults to true. Allows embedding instances of this custom item onto Boards. */
  embeddable?: boolean;
}

export interface PluginCommandContrib {
  id: string;
  title: string;
  description?: string;
  keywords?: string[];
}

export interface PluginItemActionContrib {
  id: string;
  label: string;
  /** Optional list of item kinds (e.g. ['tasklist', 'note']). Omit to appear on all item kinds. */
  kinds?: string[];
}

export interface PluginWidgetContrib {
  id: string;
  title: string;
  description?: string;
  /** Initial height in pixels (clamped to 120..640). */
  minHeight?: number;
}

export interface PluginScheduleContrib {
  id: string;
  label: string;
  /** Interval in minutes (1..1440). Only runs client-side while the workspace is open. */
  intervalMinutes: number;
  /** If true, fires shortly after the workspace opens in addition to the interval. */
  runOnOpen?: boolean;
}

export interface PluginSproutToolContrib {
  name: string;
  description: string;
  /** Standard JSON Schema object describing the tool arguments. */
  parameters: Record<string, unknown>;
  /** Mark true when the tool only reads data and causes no mutations or external side effects. */
  readOnly?: boolean;
}

export interface PluginManifest {
  apiVersion: PluginApiVersion;
  /** Reverse-DNS style identifier, 3-64 chars matching ^[a-z0-9][a-z0-9.-]{1,62}[a-z0-9]$. */
  id: string;
  name: string;
  /** Semantic version, e.g. "1.0.0". */
  version: string;
  description: string;
  author?: string;
  homepage?: string;
  icon?: string;
  /** Optional relative SVG/PNG/WebP path (e.g. "icon.svg"), HTTPS URL, or offline image data URL for the plugin logo. */
  iconUrl?: string;
  /** Relative JS bundle path (without ".." or leading "/") when installed from a manifest URL (defaults to "plugin.js"). */
  entry?: string;
  /** Optional relative CSS file path (without ".." or leading "/") when installed from a manifest URL. */
  styles?: string;
  permissions: PluginPermission[];
  /**
   * Approved outbound HTTPS origins or wildcard patterns, e.g.:
   *   "https://*.example.com"
   *   "https://api.github.com"
   *   "{{setting:api_host}}"
   */
  netDomains?: string[];
  settings?: PluginSettingField[];
  itemKinds?: PluginItemKindContrib[];
  commands?: PluginCommandContrib[];
  itemActions?: PluginItemActionContrib[];
  widgets?: PluginWidgetContrib[];
  events?: PluginEventName[];
  schedules?: PluginScheduleContrib[];
  sproutTools?: PluginSproutToolContrib[];
  /** When true, Taro also renders your plugin in mode="settings" inside the Plugins dialog. */
  hasCustomSettings?: boolean;
}

export interface PluginBundleFile {
  format: 'taro-plugin-bundle-v1';
  manifest: PluginManifest;
  code: string;
  styles?: string;
}

export interface PluginDirectoryEntry {
  id: string;
  name: string;
  version: string;
  description: string;
  author?: string;
  icon?: string;
  /** Optional HTTPS URL to an SVG or PNG logo shown in plugin directories. */
  iconUrl?: string;
  homepage?: string;
  manifestUrl: string;
  /** Optional HTTPS URL to the prebuilt `.taro-plugin.json` bundle. */
  bundleUrl?: string;
  /** Optional canonical SHA-256 hex digest of the plugin bundle for integrity verification. */
  sha256?: string;
  tags?: string[];
  official?: boolean;
}

export interface PluginDirectory {
  version: 1;
  name?: string;
  /** Optional HTTPS fallback mirror origins used automatically if the primary host is unreachable. */
  mirrors?: string[];
  plugins: PluginDirectoryEntry[];
}

export interface PluginThemeTokens {
  mode: 'light' | 'dark';
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  danger: string;
  radiusPx: number;
  fontSans: string;
  fontMono: string;
}

export type PluginMountMode = 'background' | 'item' | 'widget' | 'settings';

export interface PluginContext {
  pluginId: string;
  pluginVersion: string;
  workspaceId: string;
  /** True when mounted in the user's personal workspace; false in a shared workspace. */
  isPersonalWorkspace?: boolean;
  mode: PluginMountMode;
  canEdit: boolean;
  /** Present when mode === 'item'. */
  itemId?: string;
  /** Local kind ID (without the plugin:<id>: prefix) when mode === 'item'. */
  kindId?: string;
  /** Present when mode === 'widget'. */
  widgetId?: string;
  /** True when a custom item is embedded inside a Board. */
  embedded?: boolean;
  theme: PluginThemeTokens;
}

export interface PluginOAuthDeviceStartOptions {
  /** Device authorisation endpoint (must match manifest netDomains), e.g. "https://github.com/login/device/code". */
  deviceCodeUrl: string;
  /** Public OAuth application client_id (no client secret). */
  clientId: string;
  /** Space-delimited OAuth scopes, e.g. "repo read:user". */
  scope?: string;
  /** Optional extra form parameters. */
  extraParams?: Record<string, string>;
  /** Fetch mode ('auto' | 'direct' | 'relay'). Defaults to 'relay' when `net:relay` or a personal proxy is available, otherwise 'auto'. */
  mode?: 'auto' | 'direct' | 'relay';
}

export interface PluginOAuthDeviceStartResult {
  /** Opaque host-side session ID (the raw device_code never enters the iframe). */
  flowId: string;
  /** Short human-readable code to enter on the provider's page (e.g. "WDJB-MJHT"). */
  userCode: string;
  /** Verification URL the user opens (e.g. "https://github.com/login/device"). */
  verificationUri: string;
  /** Optional verification URL with user_code pre-filled, if returned by the provider. */
  verificationUriComplete?: string;
  /** Seconds until the user code expires. */
  expiresIn: number;
  /** Minimum polling interval in seconds. */
  interval: number;
}

export interface PluginOAuthDevicePollOptions {
  /** Flow ID returned by startDeviceFlow(). */
  flowId: string;
  /** Token endpoint (must match manifest netDomains), e.g. "https://github.com/login/oauth/access_token". */
  tokenUrl: string;
  /**
   * Secret setting key declared in manifest.settings (type: 'secret') where the
   * host stores the access token encrypted in the user's personal workspace.
   */
  secretKey: string;
  /** Optional second secret key for a returned refresh_token. */
  refreshSecretKey?: string;
  /** Fetch mode ('auto' | 'direct' | 'relay'). Defaults to 'relay' when `net:relay` or a personal proxy is available, otherwise 'auto'. */
  mode?: 'auto' | 'direct' | 'relay';
}

export type PluginOAuthDevicePollResult =
  | { status: 'pending'; interval?: number }
  | { status: 'slow_down'; interval: number }
  | { status: 'authorized'; scope?: string; tokenType?: string; expiresIn?: number }
  | { status: 'expired' | 'denied' | 'error'; error?: string };

export interface PluginNetFetchOptions {
  method?: 'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /**
   * Headers to send. Use `{{secret:key}}` placeholders for personal secrets;
   * Taro substitutes them on the host side before making the request.
   */
  headers?: Record<string, string>;
  body?: string;
  /**
   * - 'auto' (default): try direct browser CORS fetch, then fall back to user's custom proxy or Taro's stateless relay.
   * - 'direct': direct browser CORS fetch only.
   * - 'relay': go straight through user's custom proxy or Taro's stateless relay.
   */
  mode?: 'auto' | 'direct' | 'relay';
}

export interface PluginNetFetchResponse {
  status: number;
  statusText: string;
  ok: boolean;
  url: string;
  contentType: string;
  headers: Record<string, string>;
  body: string;
}

export interface WorkspaceItemSummary {
  id: string;
  kind: string;
  title: string;
  icon: string | null;
  parentId: string | null;
  pinned: boolean;
  createdAt: string;
}

export interface WorkspaceTaskSection {
  id: string;
  name: string;
  order: string;
}

export interface WorkspaceTask {
  id: string;
  title: string;
  description?: string;
  status: 'todo' | 'in_progress' | 'done';
  priority: 'none' | 'low' | 'medium' | 'high' | 'urgent';
  due_date?: string | null;
  due_time?: string | null;
  completed_at?: string | null;
  section_id?: string | null;
  labels: Array<{ id: string; name: string; color: string }>;
}

export interface WorkspaceCalendarSource {
  id: string;
  name: string;
  colour: string;
  kind: 'local' | 'ics' | 'workspace';
  readOnly: boolean;
}

export interface WorkspaceCalendarEvent {
  /** Present on stored event records; listEvents() returns expanded occurrences with `eventId`. */
  id?: string;
  /** Present on expanded occurrences returned by calendar.listEvents(). */
  eventId?: string;
  calendarId: string;
  title: string;
  start: string;
  end: string;
  allDay?: boolean;
  location?: string;
  notes?: string;
  colour?: string;
  color?: string;
  timeZone?: string;
}

export interface WorkspaceSheetMeta {
  id: string;
  name: string;
  rowCount: number;
  colCount: number;
}

export interface WorkspaceBoardElementSummary {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
}

export interface PluginRenderArgs {
  root: HTMLElement;
  context: PluginContext;
}

export interface TaroPluginSdk {
  readonly apiVersion: 1;
  readonly context: PluginContext;
  ui: {
    toast(message: string, tone?: 'info' | 'success' | 'error'): Promise<{ ok: true }>;
    confirm(message: string): Promise<boolean>;
    openItem(itemId: string): Promise<{ ok: true }>;
    /** Open an HTTPS URL in a new browser tab (host-mediated; unapproved domains prompt the user and may return cancelled). */
    openExternal(url: string): Promise<{ ok: true; url: string } | { ok: false; cancelled: true; url: string }>;
    /** Copy plain text to the user's clipboard via the host window (sandbox blocks raw clipboard API). */
    copyText(text: string): Promise<{ ok: boolean }>;
    /** Trigger a safe text/JSON/Markdown file download via the host window (sandbox blocks direct downloads). */
    downloadFile(input: { filename: string; content: string; mimeType?: string }): Promise<{ ok: boolean; filename: string }>;
    /** Resize the iframe height in pixels (for widget and settings views). */
    setHeight(heightPx: number): void;
  };
  theme: {
    get(): PluginThemeTokens;
    onChange(cb: (theme: PluginThemeTokens) => void): () => void;
  };
  config: {
    getWorkspace(): Promise<Record<string, unknown>>;
    getUser(): Promise<Record<string, unknown>>;
    setWorkspace(patch: Record<string, unknown>): Promise<{ ok: true }>;
    setUser(patch: Record<string, unknown>): Promise<{ ok: true }>;
    hasSecret(key: string): Promise<boolean>;
    /** Requires explicit `secrets:read` permission. Prefer `{{secret:key}}` in `taro.net.fetch`. */
    readSecret(key: string): Promise<string | null>;
    /** Fires live in mounted UI surfaces when workspace or personal plugin settings change. */
    onChange(cb: (event: { scope: 'user' | 'workspace' }) => void): () => void;
  };
  storage: {
    /** Encrypted Yjs KV map shared with workspace members. Requires `storage:workspace`. */
    workspace: {
      get<T = unknown>(key: string): Promise<T | null>;
      set(key: string, value: unknown): Promise<{ ok: true }>;
      delete(key: string): Promise<{ ok: true }>;
      list(): Promise<string[]>;
    };
    /** Encrypted personal KV map synced across the user's devices. Requires `storage:user`. */
    user: {
      get<T = unknown>(key: string): Promise<T | null>;
      set(key: string, value: unknown): Promise<{ ok: true }>;
      delete(key: string): Promise<{ ok: true }>;
      list(): Promise<string[]>;
    };
    /** Fires live in mounted UI surfaces when personal or workspace plugin storage changes. */
    onChange(cb: (event: { scope: 'user' | 'workspace' }) => void): () => void;
  };
  net: {
    /** Requires `net` (and `net:relay` if using Taro's stateless CORS relay). */
    fetch(url: string, options?: PluginNetFetchOptions): Promise<PluginNetFetchResponse>;
  };
  /** Host-mediated OAuth Device Flow (RFC 8628); raw tokens never enter the plugin iframe. */
  auth: {
    startDeviceFlow(options: PluginOAuthDeviceStartOptions): Promise<PluginOAuthDeviceStartResult>;
    pollDeviceFlow(options: PluginOAuthDevicePollOptions): Promise<PluginOAuthDevicePollResult>;
    clearSecret(secretKey: string): Promise<{ ok: true }>;
  };
  workspace: {
    listItems(filter?: { kind?: string; parentId?: string | null }): Promise<WorkspaceItemSummary[]>;
    getItem(itemId: string): Promise<WorkspaceItemSummary | null>;
    createItem(input: { kind: string; title: string; parentId?: string | null }): Promise<{ id: string; kind: string; title: string }>;
    tasks: {
      list(listId: string): Promise<WorkspaceTask[]>;
      listSections(listId: string): Promise<WorkspaceTaskSection[]>;
      addSection(listId: string, name: string): Promise<{ id: string; name: string }>;
      add(
        listId: string,
        input: {
          title: string;
          description?: string;
          dueDate?: string;
          due_date?: string;
          dueTime?: string;
          due_time?: string;
          isToday?: boolean;
          priority?: 'none' | 'low' | 'medium' | 'high' | 'urgent';
          sectionId?: string | null;
          labels?: Array<{ name: string; color?: string }>;
        }
      ): Promise<{ id: string }>;
      update(
        listId: string,
        taskId: string,
        patch: {
          title?: string;
          description?: string;
          dueDate?: string | null;
          due_date?: string | null;
          dueTime?: string | null;
          due_time?: string | null;
          priority?: 'none' | 'low' | 'medium' | 'high' | 'urgent';
          sectionId?: string | null;
          labels?: Array<{ name: string; color?: string }>;
        }
      ): Promise<{ ok: true }>;
      complete(listId: string, taskId: string, done?: boolean): Promise<{ ok: true; done: boolean }>;
      remove(listId: string, taskId: string): Promise<{ ok: true }>;
    };
    calendar: {
      listCalendars(calendarId: string): Promise<WorkspaceCalendarSource[]>;
      addCalendar(calendarId: string, input: { name: string; colour?: string; color?: string }): Promise<{ id: string; name: string; colour: string }>;
      listEvents(calendarId: string, range?: { from?: string; to?: string }): Promise<WorkspaceCalendarEvent[]>;
      addEvent(
        calendarId: string,
        input: {
          title: string;
          start: string;
          end?: string;
          allDay?: boolean;
          location?: string;
          notes?: string;
          calendarId?: string;
          colour?: string;
          color?: string;
          timeZone?: string;
        }
      ): Promise<{ id: string }>;
      updateEvent(calendarId: string, eventId: string, patch: Partial<WorkspaceCalendarEvent>): Promise<{ ok: true }>;
      removeEvent(calendarId: string, eventId: string): Promise<{ ok: true }>;
    };
    notes: {
      readText(noteId: string): Promise<string>;
      appendText(noteId: string, text: string): Promise<{ ok: true }>;
      replaceText(noteId: string, markdown: string): Promise<{ ok: true }>;
    };
    sheets: {
      listSheets(sheetId: string): Promise<WorkspaceSheetMeta[]>;
      readRange(sheetId: string, sheetNameOrId?: string, range?: string): Promise<{ sheetId: string; sheetName: string; range: string; rows: string[][] }>;
      setCell(sheetId: string, sheetNameOrId: string, row: number, col: number, value: string): Promise<{ ok: true }>;
    };
    boards: {
      listElements(boardId: string): Promise<WorkspaceBoardElementSummary[]>;
      addNote(boardId: string, input: { text: string; x?: number; y?: number; w?: number; h?: number; color?: string }): Promise<{ id: string }>;
    };
    /** Read and update this plugin's own custom `plugin:<id>:*` items from any handler (including background schedules, commands, and Sprout tools). */
    pluginItems: {
      getData(itemId: string): Promise<Record<string, unknown>>;
      setData(itemId: string, patch: Record<string, unknown>): Promise<{ ok: true }>;
      setMeta(itemId: string, meta: { searchText?: string; summary?: string }): Promise<{ ok: true }>;
    };
  };
  /** Only available when mode === 'item' (custom plugin item kinds). */
  item: {
    getData(): Promise<Record<string, unknown>>;
    setData(patch: Record<string, unknown>): Promise<{ ok: true }>;
    setSearchText(text: string): Promise<{ ok: true }>;
    setSummary(summary: string): Promise<{ ok: true }>;
    onDataChange(cb: (data: Record<string, unknown>) => void): () => void;
  };
  register: {
    onCommand(commandId: string, handler: () => unknown | Promise<unknown>): void;
    onItemAction(actionId: string, handler: (payload: { itemId: string; itemKind: string }) => unknown | Promise<unknown>): void;
    onEvent(eventName: PluginEventName, handler: (payload: Record<string, unknown>) => unknown | Promise<unknown>): void;
    onSchedule(scheduleId: string, handler: (payload: { reason?: string; triggeredAt: string }) => unknown | Promise<unknown>): void;
    onSproutTool(toolName: string, handler: (args: Record<string, unknown>) => unknown | Promise<unknown>): void;
    onRender(handler: (args: PluginRenderArgs) => void | Promise<void>): void;
  };
}

declare global {
  interface Window {
    taro: TaroPluginSdk;
  }
}

export function getTaro(): TaroPluginSdk;
export function escapeHtml(text: string): string;
export function definePlugin(setup: (taro: TaroPluginSdk) => void): void;
