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
  /** Relative or absolute JS bundle URL when installed from a manifest URL (defaults to "plugin.js"). */
  entry?: string;
  /** Optional relative or absolute CSS file URL when installed from a manifest URL. */
  styles?: string;
  permissions: PluginPermission[];
  /**
   * Approved outbound HTTPS origins or wildcard patterns, e.g.:
   *   "https://*.instructure.com"
   *   "https://api.github.com"
   *   "{{setting:canvas_host}}"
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
  homepage?: string;
  manifestUrl: string;
  tags?: string[];
  official?: boolean;
}

export interface PluginDirectory {
  version: 1;
  name?: string;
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

export interface WorkspaceTask {
  id: string;
  title: string;
  description?: string;
  status: 'todo' | 'in_progress' | 'done';
  priority: 'none' | 'low' | 'medium' | 'high' | 'urgent';
  due_date?: string | null;
  completed_at?: string | null;
  sectionId?: string | null;
  labels: Array<{ id: string; name: string; color: string }>;
}

export interface WorkspaceCalendarEvent {
  id?: string;
  eventId?: string;
  calendarId: string;
  title: string;
  start: string;
  end: string;
  allDay?: boolean;
  location?: string;
  notes?: string;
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
  };
  net: {
    /** Requires `net` (and `net:relay` if using Taro's stateless CORS relay). */
    fetch(url: string, options?: PluginNetFetchOptions): Promise<PluginNetFetchResponse>;
  };
  workspace: {
    listItems(filter?: { kind?: string; parentId?: string | null }): Promise<WorkspaceItemSummary[]>;
    getItem(itemId: string): Promise<WorkspaceItemSummary | null>;
    createItem(input: { kind: string; title: string; parentId?: string | null }): Promise<{ id: string; kind: string; title: string }>;
    tasks: {
      list(listId: string): Promise<WorkspaceTask[]>;
      add(
        listId: string,
        input: {
          title: string;
          description?: string;
          dueDate?: string;
          due_date?: string;
          priority?: 'none' | 'low' | 'medium' | 'high' | 'urgent';
          sectionId?: string | null;
          labels?: Array<{ name: string; color?: string }>;
        }
      ): Promise<{ id: string }>;
      update(
        listId: string,
        taskId: string,
        patch: { title?: string; description?: string; due_date?: string | null; priority?: string; sectionId?: string | null }
      ): Promise<{ ok: true }>;
      complete(listId: string, taskId: string, done?: boolean): Promise<{ ok: true; done: boolean }>;
      remove(listId: string, taskId: string): Promise<{ ok: true }>;
    };
    calendar: {
      listEvents(calendarId: string, range?: { from?: string; to?: string }): Promise<WorkspaceCalendarEvent[]>;
      addEvent(
        calendarId: string,
        input: { title: string; start: string; end?: string; allDay?: boolean; location?: string; notes?: string; calendarId?: string }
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
