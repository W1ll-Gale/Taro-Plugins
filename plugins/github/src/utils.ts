export function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderGitHubMarkSvg(size = 16, className = 'gh-mark'): string {
  return `<svg class="${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.475 2 2 6.48 2 12.01c0 4.425 2.87 8.175 6.85 9.5.5.09.685-.215.685-.48 0-.235-.01-.865-.015-1.7-2.785.605-3.375-1.345-3.375-1.345-.455-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1.005.07 1.535 1.035 1.535 1.035.895 1.53 2.345 1.09 2.915.835.09-.65.35-1.09.635-1.34-2.225-.255-4.565-1.115-4.565-4.955 0-1.095.39-1.99 1.03-2.69-.105-.255-.445-1.275.1-2.655 0 0 .84-.27 2.75 1.025A9.55 9.55 0 0 1 12 6.84c.85.005 1.705.115 2.505.335 1.91-1.295 2.75-1.025 2.75-1.025.545 1.38.205 2.4.1 2.655.64.7 1.03 1.595 1.03 2.69 0 3.85-2.345 4.695-4.575 4.945.36.31.68.92.68 1.855 0 1.34-.01 2.42-.01 2.75 0 .27.18.58.69.48A10.01 10.01 0 0 0 22 12.01C22 6.48 17.525 2 12 2Z"/></svg>`;
}

export type UiIconName =
  | 'book'
  | 'git-graph'
  | 'git-branch'
  | 'code'
  | 'issue'
  | 'pr'
  | 'play'
  | 'search'
  | 'star'
  | 'fork'
  | 'folder'
  | 'file'
  | 'scale'
  | 'link'
  | 'lock'
  | 'refresh'
  | 'external';

const UI_ICON_PATHS: Record<UiIconName, string> = {
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  'git-graph': '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M6 9v6"/><path d="M18 9c0 4.5-12 2.5-12 6"/>',
  'git-branch': '<line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
  code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
  issue: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  pr: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><line x1="6" y1="9" x2="6" y2="21"/>',
  play: '<circle cx="12" cy="12" r="9"/><polygon points="10 8 16 12 10 16 10 8" fill="currentColor" stroke="none"/>',
  search: '<circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  fork: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M6 8.5V10a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V8.5"/><line x1="12" y1="13" x2="12" y2="15.5"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
  scale: '<path d="M12 3v18"/><path d="M5 7h14"/><path d="M3 14l2-7 2 7a2 2 0 0 1-4 0z"/><path d="M17 14l2-7 2 7a2 2 0 0 1-4 0z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
};

export function uiIcon(name: UiIconName, size = 14): string {
  return `<svg class="gh-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${UI_ICON_PATHS[name]}</svg>`;
}

export function parseRepoSpec(input: string): { owner: string; repo: string } | null {
  let s = String(input ?? '').trim();
  if (!s) return null;
  // Accept full GitHub URLs like https://github.com/owner/repo(.git)/...
  const urlMatch = /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/i.exec(s);
  if (urlMatch) {
    s = `${urlMatch[1]}/${urlMatch[2]}`;
  }
  s = s.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
  const parts = s.split('/');
  if (parts.length !== 2) return null;
  const [owner, repo] = parts;
  if (!/^[A-Za-z0-9_.-]{1,100}$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(repo)) return null;
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') return null;
  return { owner, repo };
}

export function repoFullName(owner: string, repo: string): string {
  return `${owner}/${repo}`;
}

export function repoFromApiUrl(repositoryUrl?: string): string {
  if (!repositoryUrl) return '';
  const m = /\/repos\/([^/]+\/[^/]+)$/.exec(repositoryUrl);
  return m ? m[1] : '';
}

export function shortSha(sha: string): string {
  return String(sha ?? '').slice(0, 7);
}

export function firstLine(text: string): string {
  return String(text ?? '').split(/\r?\n/, 1)[0] || '';
}

export function relativeTime(iso?: string | null, nowMs = Date.now()): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.round((nowMs - ts) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 45) return 'just now';
  const future = diffSec < 0;
  const fmt = (n: number, unit: string) => (future ? `in ${n}${unit}` : `${n}${unit} ago`);
  if (abs < 3600) return fmt(Math.round(abs / 60), 'm');
  if (abs < 86400) return fmt(Math.round(abs / 3600), 'h');
  if (abs < 86400 * 30) return fmt(Math.round(abs / 86400), 'd');
  if (abs < 86400 * 365) return fmt(Math.round(abs / (86400 * 30)), 'mo');
  return fmt(Math.round(abs / (86400 * 365)), 'y');
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatRateLimitDetails(rl: { remaining: number; limit: number; reset: number }, nowMs = Date.now()): {
  compact: string;
  short: string;
  resetText: string;
  tooltip: string;
} {
  const short = `${rl.remaining.toLocaleString()} / ${rl.limit.toLocaleString()}`;
  const compactLimit = rl.limit >= 1000 && rl.limit % 1000 === 0 ? `${rl.limit / 1000}k` : String(rl.limit);
  const compact = `${rl.remaining.toLocaleString()}/${compactLimit}`;
  let resetText = 'hourly window';
  if (rl.reset > 0) {
    const resetMs = rl.reset * 1000;
    const diffMin = Math.max(1, Math.ceil((resetMs - nowMs) / 60_000));
    const clock = new Date(resetMs).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    resetText = `resets in ${diffMin}m at ${clock}`;
  }
  const tooltip =
    `GitHub API rate limit: ${short} requests remaining (${resetText}). ` +
    `Unchanged cached reads (304) cost 0 requests. Signed-in accounts get 5,000/hr; signed-out gets 60/hr.`;
  return { compact, short, resetText, tooltip };
}

export function formatDurationMs(startIso?: string | null, endIso?: string | null): string {
  if (!startIso || !endIso) return '';
  const ms = Date.parse(endIso) - Date.parse(startIso);
  if (!Number.isFinite(ms) || ms < 0) return '';
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (min < 60) return `${min}m ${remSec}s`;
  const hr = Math.floor(min / 60);
  return `${hr}h ${min % 60}m`;
}

export function formatKb(kb: number): string {
  if (!Number.isFinite(kb) || kb <= 0) return '0 KB';
  if (kb < 1024) return `${Math.round(kb)} KB`;
  if (kb < 1024 * 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${(kb / (1024 * 1024)).toFixed(2)} GB`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  return formatKb(bytes / 1024);
}

export function formatCompactNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

const AVATAR_PALETTE = [
  '#2563eb', '#0d9488', '#16a34a', '#ca8a04',
  '#ea580c', '#dc2626', '#7c3aed', '#0284c7',
  '#4f46e5', '#059669', '#d97706', '#be123c',
];

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function avatarColor(name: string): string {
  return AVATAR_PALETTE[hashString(name.toLowerCase()) % AVATAR_PALETTE.length];
}

export function initialsFor(name: string): string {
  const clean = String(name ?? '').trim().replace(/^@/, '');
  if (!clean) return '?';
  const parts = clean.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

export function renderAvatarBadge(login: string, size = 20): string {
  const name = login || 'unknown';
  const bg = avatarColor(name);
  return `<span class="gh-avatar" style="width:${size}px;height:${size}px;font-size:${Math.max(9, Math.round(size * 0.44))}px;background:${bg}" title="${escapeHtml(name)}">${escapeHtml(initialsFor(name))}</span>`;
}

export function normalizeHexColor(hex?: string | null, fallback = '#64748b'): string {
  if (!hex) return fallback;
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean.toLowerCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`.toLowerCase();
  }
  return fallback;
}

export function renderLabelPill(name: string, hexColor?: string | null): string {
  const hex = normalizeHexColor(hexColor, '#64748b');
  return `<span class="gh-label" style="--lbl:${hex}">${escapeHtml(name)}</span>`;
}

export function decodeBase64Utf8(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

export function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const chunks: string[] = [];
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(chunks.join(''));
}

/**
 * Highlights case-insensitive occurrences of `query` in `raw` text without
 * corrupting HTML entities (matches raw characters first, then escapes each segment).
 */
export function highlightSearchText(raw: string, query: string): string {
  const text = String(raw ?? '');
  const q = String(query ?? '').trim();
  if (!q) return escapeHtml(text);
  const escapedRe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(escapedRe, 'gi');
  let out = '';
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    if (m.index > lastIdx) out += escapeHtml(text.slice(lastIdx, m.index));
    out += `<mark class="gh-search-hl">${escapeHtml(m[0])}</mark>`;
    lastIdx = m.index + m[0].length;
  }
  if (lastIdx < text.length) out += escapeHtml(text.slice(lastIdx));
  return out;
}

/** Renders a small coloured CI status indicator dot. */
export function renderCiDot(status?: string | null): string {
  if (!status) return '';
  if (status === 'success') return '<span class="gh-ci-dot is-ok" title="Latest CI passed" aria-label="CI passed"></span>';
  if (status === 'failure' || status === 'timed_out' || status === 'action_required') {
    return '<span class="gh-ci-dot is-fail" title="Latest CI failed" aria-label="CI failed"></span>';
  }
  return `<span class="gh-ci-dot is-run" title="CI ${escapeHtml(status)}" aria-label="CI ${escapeHtml(status)}"></span>`;
}

/** Copies text through Taro's host clipboard bridge. */
export async function copyTextViaHost(
  ui: { copyText?: (text: string) => Promise<{ ok: boolean }> },
  text: string
): Promise<boolean> {
  try {
    if (typeof ui.copyText === 'function') {
      const res = await ui.copyText(text);
      return Boolean(res?.ok);
    }
  } catch {
    // Ignore on older hosts without clipboard bridge.
  }
  return false;
}

/** Runs an async worker over `items` with a bounded concurrency limit. */
export async function runWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  const max = Math.max(1, Math.min(limit, items.length || 1));
  let cursor = 0;
  const runners = Array.from({ length: max }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

export function parsePriorityRules(raw: unknown): Array<{ label: string; priority: 'low' | 'medium' | 'high' | 'urgent' }> {
  const text = typeof raw === 'string' && raw.trim()
    ? raw
    : 'urgent:urgent,p0:urgent,critical:urgent,high:high,p1:high,bug:medium,p2:medium,low:low,p3:low';
  const out: Array<{ label: string; priority: 'low' | 'medium' | 'high' | 'urgent' }> = [];
  for (const part of text.split(',')) {
    const [rawLabel, rawPrio] = part.split(':').map((x) => (x || '').trim().toLowerCase());
    if (!rawLabel) continue;
    if (rawPrio === 'low' || rawPrio === 'medium' || rawPrio === 'high' || rawPrio === 'urgent') {
      out.push({ label: rawLabel, priority: rawPrio });
    }
  }
  return out;
}

export function resolveIssuePriority(
  labels: Array<{ name: string }>,
  rules: Array<{ label: string; priority: 'low' | 'medium' | 'high' | 'urgent' }>
): 'none' | 'low' | 'medium' | 'high' | 'urgent' {
  const rank: Record<string, number> = { none: 0, low: 1, medium: 2, high: 3, urgent: 4 };
  let best: 'none' | 'low' | 'medium' | 'high' | 'urgent' = 'none';
  const names = new Set(labels.map((l) => l.name.trim().toLowerCase()));
  for (const r of rules) {
    if (names.has(r.label) && rank[r.priority] > rank[best]) {
      best = r.priority;
    }
  }
  return best;
}

export function isSafeHttpsUrl(raw?: string | null): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export const LANGUAGE_COLOURS: Record<string, string> = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Python: '#3572a5',
  Rust: '#dea584',
  Go: '#00add8',
  HTML: '#e34c26',
  CSS: '#563d7c',
  SCSS: '#c6538c',
  Shell: '#89e051',
  SQL: '#e38c00',
  Java: '#b07219',
  Kotlin: '#a97bff',
  Swift: '#f05138',
  Ruby: '#701516',
  PHP: '#4f5d95',
  'C++': '#f34b7d',
  C: '#555555',
  'C#': '#178600',
  Vue: '#41b883',
  Svelte: '#ff3e00',
  Dart: '#00b4ab',
  Markdown: '#083fa1',
  Dockerfile: '#384d54',
  YAML: '#cb171e',
  JSON: '#292929',
};

export function languageColour(lang: string): string {
  return LANGUAGE_COLOURS[lang] || avatarColor(lang);
}
