"use strict";
(() => {
  // plugins/github/src/utils.ts
  function escapeHtml(text) {
    return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function renderGitHubMarkSvg(size = 16, className = "gh-mark") {
    return `<svg class="${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.475 2 2 6.48 2 12.01c0 4.425 2.87 8.175 6.85 9.5.5.09.685-.215.685-.48 0-.235-.01-.865-.015-1.7-2.785.605-3.375-1.345-3.375-1.345-.455-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1.005.07 1.535 1.035 1.535 1.035.895 1.53 2.345 1.09 2.915.835.09-.65.35-1.09.635-1.34-2.225-.255-4.565-1.115-4.565-4.955 0-1.095.39-1.99 1.03-2.69-.105-.255-.445-1.275.1-2.655 0 0 .84-.27 2.75 1.025A9.55 9.55 0 0 1 12 6.84c.85.005 1.705.115 2.505.335 1.91-1.295 2.75-1.025 2.75-1.025.545 1.38.205 2.4.1 2.655.64.7 1.03 1.595 1.03 2.69 0 3.85-2.345 4.695-4.575 4.945.36.31.68.92.68 1.855 0 1.34-.01 2.42-.01 2.75 0 .27.18.58.69.48A10.01 10.01 0 0 0 22 12.01C22 6.48 17.525 2 12 2Z"/></svg>`;
  }
  var UI_ICON_PATHS = {
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    "git-graph": '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M6 9v6"/><path d="M18 9c0 4.5-12 2.5-12 6"/>',
    "git-branch": '<line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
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
    external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>'
  };
  function uiIcon(name, size = 14) {
    return `<svg class="gh-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${UI_ICON_PATHS[name]}</svg>`;
  }
  function parseRepoSpec(input) {
    let s = String(input ?? "").trim();
    if (!s) return null;
    const urlMatch = /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/i.exec(s);
    if (urlMatch) {
      s = `${urlMatch[1]}/${urlMatch[2]}`;
    }
    s = s.replace(/^\/+|\/+$/g, "").replace(/\.git$/i, "");
    const parts = s.split("/");
    if (parts.length !== 2) return null;
    const [owner, repo] = parts;
    if (!/^[A-Za-z0-9_.-]{1,100}$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(repo)) return null;
    if (owner === "." || owner === ".." || repo === "." || repo === "..") return null;
    return { owner, repo };
  }
  function repoFullName(owner, repo) {
    return `${owner}/${repo}`;
  }
  function repoFromApiUrl(repositoryUrl) {
    if (!repositoryUrl) return "";
    const m = /\/repos\/([^/]+\/[^/]+)$/.exec(repositoryUrl);
    return m ? m[1] : "";
  }
  function shortSha(sha) {
    return String(sha ?? "").slice(0, 7);
  }
  function firstLine(text) {
    return String(text ?? "").split(/\r?\n/, 1)[0] || "";
  }
  function relativeTime(iso, nowMs = Date.now()) {
    if (!iso) return "";
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts)) return "";
    const diffSec = Math.round((nowMs - ts) / 1e3);
    const abs = Math.abs(diffSec);
    if (abs < 45) return "just now";
    const future = diffSec < 0;
    const fmt = (n, unit) => future ? `in ${n}${unit}` : `${n}${unit} ago`;
    if (abs < 3600) return fmt(Math.round(abs / 60), "m");
    if (abs < 86400) return fmt(Math.round(abs / 3600), "h");
    if (abs < 86400 * 30) return fmt(Math.round(abs / 86400), "d");
    if (abs < 86400 * 365) return fmt(Math.round(abs / (86400 * 30)), "mo");
    return fmt(Math.round(abs / (86400 * 365)), "y");
  }
  function formatShortDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  function formatRateLimitDetails(rl, nowMs = Date.now()) {
    const short = `${rl.remaining.toLocaleString()} / ${rl.limit.toLocaleString()}`;
    const compactLimit = rl.limit >= 1e3 && rl.limit % 1e3 === 0 ? `${rl.limit / 1e3}k` : String(rl.limit);
    const compact = `${rl.remaining.toLocaleString()}/${compactLimit}`;
    let resetText = "hourly window";
    if (rl.reset > 0) {
      const resetMs = rl.reset * 1e3;
      const diffMin = Math.max(1, Math.ceil((resetMs - nowMs) / 6e4));
      const clock = new Date(resetMs).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
      resetText = `resets in ${diffMin}m at ${clock}`;
    }
    const tooltip = `GitHub API rate limit: ${short} requests remaining (${resetText}). Unchanged cached reads (304) cost 0 requests. Signed-in accounts get 5,000/hr; signed-out gets 60/hr.`;
    return { compact, short, resetText, tooltip };
  }
  function formatDurationMs(startIso, endIso) {
    if (!startIso || !endIso) return "";
    const ms = Date.parse(endIso) - Date.parse(startIso);
    if (!Number.isFinite(ms) || ms < 0) return "";
    const sec = Math.floor(ms / 1e3);
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    const remSec = sec % 60;
    if (min < 60) return `${min}m ${remSec}s`;
    const hr = Math.floor(min / 60);
    return `${hr}h ${min % 60}m`;
  }
  function formatKb(kb) {
    if (!Number.isFinite(kb) || kb <= 0) return "0 KB";
    if (kb < 1024) return `${Math.round(kb)} KB`;
    if (kb < 1024 * 1024) return `${(kb / 1024).toFixed(1)} MB`;
    return `${(kb / (1024 * 1024)).toFixed(2)} GB`;
  }
  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    return formatKb(bytes / 1024);
  }
  function formatCompactNumber(n) {
    if (!Number.isFinite(n)) return "0";
    if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
    return String(n);
  }
  var AVATAR_PALETTE = [
    "#2563eb",
    "#0d9488",
    "#16a34a",
    "#ca8a04",
    "#ea580c",
    "#dc2626",
    "#7c3aed",
    "#0284c7",
    "#4f46e5",
    "#059669",
    "#d97706",
    "#be123c"
  ];
  function hashString(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function avatarColor(name) {
    return AVATAR_PALETTE[hashString(name.toLowerCase()) % AVATAR_PALETTE.length];
  }
  function initialsFor(name) {
    const clean = String(name ?? "").trim().replace(/^@/, "");
    if (!clean) return "?";
    const parts = clean.split(/[\s._-]+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }
  function renderAvatarBadge(login, size = 20) {
    const name = login || "unknown";
    const bg = avatarColor(name);
    return `<span class="gh-avatar" style="width:${size}px;height:${size}px;font-size:${Math.max(9, Math.round(size * 0.44))}px;background:${bg}" title="${escapeHtml(name)}">${escapeHtml(initialsFor(name))}</span>`;
  }
  function normalizeHexColor(hex, fallback = "#64748b") {
    if (!hex) return fallback;
    const clean = hex.trim().replace(/^#/, "");
    if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean.toLowerCase()}`;
    if (/^[0-9a-fA-F]{3}$/.test(clean)) {
      return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`.toLowerCase();
    }
    return fallback;
  }
  function renderLabelPill(name, hexColor) {
    const hex = normalizeHexColor(hexColor, "#64748b");
    return `<span class="gh-label" style="--lbl:${hex}">${escapeHtml(name)}</span>`;
  }
  function decodeBase64Utf8(b64) {
    const clean = b64.replace(/\s+/g, "");
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  }
  function encodeBase64Utf8(text) {
    const bytes = new TextEncoder().encode(text);
    const chunks = [];
    const chunkSize = 32768;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      chunks.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
    }
    return btoa(chunks.join(""));
  }
  function highlightSearchText(raw, query) {
    const text = String(raw ?? "");
    const q = String(query ?? "").trim();
    if (!q) return escapeHtml(text);
    const escapedRe = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(escapedRe, "gi");
    let out = "";
    let lastIdx = 0;
    let m;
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
  function renderCiDot(status) {
    if (!status) return "";
    if (status === "success") return '<span class="gh-ci-dot is-ok" title="Latest CI passed" aria-label="CI passed"></span>';
    if (status === "failure" || status === "timed_out" || status === "action_required") {
      return '<span class="gh-ci-dot is-fail" title="Latest CI failed" aria-label="CI failed"></span>';
    }
    return `<span class="gh-ci-dot is-run" title="CI ${escapeHtml(status)}" aria-label="CI ${escapeHtml(status)}"></span>`;
  }
  async function copyTextViaHost(ui, text) {
    try {
      if (typeof ui.copyText === "function") {
        const res = await ui.copyText(text);
        return Boolean(res?.ok);
      }
    } catch {
    }
    return false;
  }
  async function runWithConcurrency(items, limit, worker) {
    const results = new Array(items.length);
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
  function parsePriorityRules(raw) {
    const text = typeof raw === "string" && raw.trim() ? raw : "urgent:urgent,p0:urgent,critical:urgent,high:high,p1:high,bug:medium,p2:medium,low:low,p3:low";
    const out = [];
    for (const part of text.split(",")) {
      const [rawLabel, rawPrio] = part.split(":").map((x) => (x || "").trim().toLowerCase());
      if (!rawLabel) continue;
      if (rawPrio === "low" || rawPrio === "medium" || rawPrio === "high" || rawPrio === "urgent") {
        out.push({ label: rawLabel, priority: rawPrio });
      }
    }
    return out;
  }
  function resolveIssuePriority(labels, rules) {
    const rank = { none: 0, low: 1, medium: 2, high: 3, urgent: 4 };
    let best = "none";
    const names = new Set(labels.map((l) => l.name.trim().toLowerCase()));
    for (const r of rules) {
      if (names.has(r.label) && rank[r.priority] > rank[best]) {
        best = r.priority;
      }
    }
    return best;
  }
  function isSafeHttpsUrl(raw) {
    if (!raw) return false;
    try {
      const u = new URL(raw);
      return u.protocol === "https:" || u.protocol === "http:";
    } catch {
      return false;
    }
  }
  var LANGUAGE_COLOURS = {
    TypeScript: "#3178c6",
    JavaScript: "#f1e05a",
    Python: "#3572a5",
    Rust: "#dea584",
    Go: "#00add8",
    HTML: "#e34c26",
    CSS: "#563d7c",
    SCSS: "#c6538c",
    Shell: "#89e051",
    SQL: "#e38c00",
    Java: "#b07219",
    Kotlin: "#a97bff",
    Swift: "#f05138",
    Ruby: "#701516",
    PHP: "#4f5d95",
    "C++": "#f34b7d",
    C: "#555555",
    "C#": "#178600",
    Vue: "#41b883",
    Svelte: "#ff3e00",
    Dart: "#00b4ab",
    Markdown: "#083fa1",
    Dockerfile: "#384d54",
    YAML: "#cb171e",
    JSON: "#292929"
  };
  function languageColour(lang) {
    return LANGUAGE_COLOURS[lang] || avatarColor(lang);
  }

  // plugins/github/src/githubApi.ts
  var GITHUB_API_BASE = "https://api.github.com";
  var GITHUB_DEVICE_CODE_URL = "https://github.com/login/device/code";
  var GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";
  var GITHUB_SECRET_KEY = "github_token";
  var DEFAULT_GITHUB_OAUTH_CLIENT_ID = "Ov23ct7tNcE8EK7PCNJD";
  var MAX_CACHED_RAW_TEXT_BYTES = 512 * 1024;
  function normalizeHeaders(headers) {
    const out = {};
    if (!headers) return out;
    for (const [k, v] of Object.entries(headers)) {
      out[k.toLowerCase()] = v;
    }
    return out;
  }
  function encodeRefPath(ref) {
    return ref.split("/").map((seg) => encodeURIComponent(seg)).join("/");
  }
  function resolveRepoRelativePath(filePath, baseDir) {
    const clean = String(filePath || "").split(/[?#]/)[0].trim();
    if (!clean) return null;
    const combined = clean.startsWith("/") ? clean.slice(1) : baseDir ? `${baseDir.replace(/\/+$/, "")}/${clean}` : clean;
    const out = [];
    for (const seg of combined.split("/")) {
      if (!seg || seg === ".") continue;
      if (seg === "..") {
        if (out.length === 0) return null;
        out.pop();
      } else {
        out.push(seg);
      }
    }
    return out.length > 0 ? out.join("/") : null;
  }
  function isSafeInlineSvg(raw) {
    const cleaned = raw.replace(/<!--[\s\S]*?-->/g, "").trim();
    if (!cleaned || cleaned.length > 256e3) return false;
    if (!/<svg\b/i.test(cleaned) || !/<\/svg\s*>/i.test(cleaned)) return false;
    if (/<!(?:doctype|entity)\b/i.test(cleaned)) return false;
    if (/<(?:[a-z0-9_-]+:)?(?:script|style|foreignObject|iframe|object|embed|audio|video|animate[a-z]*|set)\b/i.test(cleaned)) return false;
    if (/\bon[a-z]+\s*=/i.test(cleaned)) return false;
    if (/&#(?:x[0-9a-f]+|\d+);?/i.test(cleaned)) return false;
    if (/(?:javascript|vbscript)\s*:|data\s*:\s*text\/html\b/i.test(cleaned)) return false;
    if (/\b(?:[a-z0-9_-]+:)?href\s*=\s*(?:["']\s*(?!#)[^"']*["']|(?!#)[^\s>]+)/i.test(cleaned)) return false;
    if (/url\(\s*["']?\s*(?!#)/i.test(cleaned)) return false;
    return true;
  }
  var GitHubApiError = class extends Error {
    constructor(message, status, url, opts = {}) {
      super(message);
      this.name = "GitHubApiError";
      this.status = status;
      this.url = url;
      this.isAuthError = status === 401;
      this.isNotFound = status === 404;
      this.isRateLimited = opts.isRateLimited ?? status === 429;
      this.isForbidden = status === 403 && !this.isRateLimited;
    }
  };
  function parseNextLink(linkHeader) {
    if (!linkHeader) return null;
    for (const part of linkHeader.split(",")) {
      const match = /<([^>]+)>;\s*rel="next"/i.exec(part.trim());
      if (match && match[1].startsWith(`${GITHUB_API_BASE}/`)) return match[1];
    }
    return null;
  }
  var GitHubClient = class {
    constructor(taro2) {
      this.taro = taro2;
      this.cache = /* @__PURE__ */ new Map();
      this.inFlight = /* @__PURE__ */ new Map();
      this.cacheEpoch = 0;
      this.rateLimit = null;
      this.searchRateLimit = null;
      this.maxCacheEntries = 180;
    }
    getRateLimit() {
      return this.rateLimit;
    }
    getSearchRateLimit() {
      return this.searchRateLimit;
    }
    clearCache() {
      this.cacheEpoch++;
      this.cache.clear();
      this.inFlight.clear();
    }
    /**
     * Expires in-memory TTL timers while keeping ETags intact so the next GET
     * sends `If-None-Match` and receives a free `304 Not Modified` when unchanged.
     */
    expireTtl() {
      for (const entry of this.cache.values()) {
        entry.fetchedAt = 0;
      }
    }
    /** Seed cached response + ETag from per-user encrypted warm cache so reopening a repo paints instantly. */
    seedWarmEntry(pathOrUrl, data, etag, accept) {
      const url = /^https:\/\//i.test(pathOrUrl) ? pathOrUrl : `${GITHUB_API_BASE}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
      const cacheKey = `${accept || "json"}:${url}`;
      if (!this.cache.has(cacheKey)) {
        this.setCache(cacheKey, { data, etag, fetchedAt: 0 });
      }
    }
    /** Export ETags for a set of API paths (stored only in per-user encrypted storage). */
    exportEtags(paths) {
      const out = {};
      for (const p of paths) {
        const url = /^https:\/\//i.test(p) ? p : `${GITHUB_API_BASE}${p.startsWith("/") ? "" : "/"}${p}`;
        const entry = this.cache.get(`json:${url}`);
        if (entry?.etag) out[p] = entry.etag;
      }
      return out;
    }
    async hasToken() {
      return this.taro.config.hasSecret(GITHUB_SECRET_KEY);
    }
    /**
     * Resolves the OAuth Client ID strictly from personal user config (or the built-in default).
     * Shared workspace config is deliberately ignored so collaborators cannot hijack Device Flow.
     */
    async getOAuthClientId() {
      const user = await this.taro.config.getUser();
      const configured = String(user.oauth_client_id || DEFAULT_GITHUB_OAUTH_CLIENT_ID).trim();
      return configured;
    }
    updateRateLimit(headers, url) {
      const remaining = Number(headers["x-ratelimit-remaining"] ?? headers["x-rate-limit-remaining"]);
      const limit = Number(headers["x-ratelimit-limit"] ?? headers["x-rate-limit-limit"]);
      const reset = Number(headers["x-ratelimit-reset"] ?? headers["x-rate-limit-reset"]);
      if (!Number.isFinite(remaining) || !Number.isFinite(limit) || limit <= 0) return;
      const info = {
        limit,
        remaining,
        reset: Number.isFinite(reset) ? reset : 0,
        updatedAt: Date.now()
      };
      const resource = (headers["x-ratelimit-resource"] || "").toLowerCase();
      const isSearch = resource === "search" || /\/search\//i.test(url);
      if (isSearch) {
        this.searchRateLimit = info;
      } else {
        this.rateLimit = info;
      }
    }
    setCache(key, entry) {
      if (this.cache.has(key)) this.cache.delete(key);
      this.cache.set(key, entry);
      while (this.cache.size > this.maxCacheEntries) {
        const oldest = this.cache.keys().next().value;
        if (!oldest) break;
        this.cache.delete(oldest);
      }
    }
    async request(pathOrUrl, opts = {}) {
      const method = opts.method || "GET";
      const url = /^https:\/\//i.test(pathOrUrl) ? pathOrUrl : `${GITHUB_API_BASE}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
      const isGitHubApiOrigin = url.startsWith(`${GITHUB_API_BASE}/`);
      const cacheKey = `${opts.rawText ? "raw:" : ""}${opts.accept || "json"}:${url}`;
      const existing = method === "GET" ? this.cache.get(cacheKey) : void 0;
      if (method === "GET" && !opts.bypassCache && existing && opts.cacheTtlMs && Date.now() - existing.fetchedAt < opts.cacheTtlMs) {
        return { data: existing.data, status: 200, headers: existing.headers || {}, fromCache: true };
      }
      if (method === "GET" && !opts.bypassCache) {
        const pending = this.inFlight.get(cacheKey);
        if (pending) {
          return pending;
        }
      }
      const requestEpoch = this.cacheEpoch;
      const run = async () => {
        const signedIn = await this.hasToken();
        const headers = {
          Accept: opts.accept || "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28"
        };
        if (signedIn && isGitHubApiOrigin) {
          headers.Authorization = `Bearer {{secret:${GITHUB_SECRET_KEY}}}`;
        }
        if (method === "GET" && existing?.etag && !opts.bypassCache) {
          headers["If-None-Match"] = existing.etag;
        }
        if (opts.body !== void 0) {
          headers["Content-Type"] = "application/json";
        }
        const res = await this.taro.net.fetch(url, {
          method,
          headers,
          body: opts.body !== void 0 ? JSON.stringify(opts.body) : void 0,
          mode: opts.mode || "auto"
        });
        const respHeaders = normalizeHeaders(res.headers);
        this.updateRateLimit(respHeaders, url);
        if (res.status === 304 && existing) {
          if (requestEpoch === this.cacheEpoch) {
            existing.fetchedAt = Date.now();
            if (respHeaders.link) existing.headers = { ...existing.headers || {}, ...respHeaders };
          }
          return { data: existing.data, status: 304, headers: existing.headers || respHeaders, fromCache: true };
        }
        if (res.status === 202 && opts.allow202) {
          return { data: null, status: 202, headers: respHeaders, fromCache: false };
        }
        if (!res.ok) {
          let msg = `GitHub API returned ${res.status}`;
          try {
            const errObj = JSON.parse(res.body);
            if (errObj && typeof errObj.message === "string") {
              msg = errObj.message;
            }
          } catch {
          }
          const remHeader = respHeaders["x-ratelimit-remaining"] ?? respHeaders["x-rate-limit-remaining"];
          const retryAfterSec = Number(respHeaders["retry-after"]);
          const isSecondaryRateLimit = /secondary rate limit|abuse detection/i.test(msg);
          const isRateLimited = res.status === 429 || isSecondaryRateLimit || res.status === 403 && (remHeader === "0" || Number.isFinite(retryAfterSec) && retryAfterSec > 0);
          if (res.status === 401) {
            msg = "GitHub token is invalid or expired. Sign in again in GitHub settings.";
          } else if (isRateLimited) {
            const resetTs = Number(respHeaders["x-ratelimit-reset"] ?? respHeaders["x-rate-limit-reset"]);
            const mins = Number.isFinite(retryAfterSec) && retryAfterSec > 0 ? Math.max(1, Math.ceil(retryAfterSec / 60)) : Number.isFinite(resetTs) && resetTs > 0 ? Math.max(1, Math.ceil((resetTs * 1e3 - Date.now()) / 6e4)) : 1;
            msg = signedIn ? `GitHub API rate limit reached. Try again in ~${mins} min.` : `Unauthenticated GitHub rate limit (60 req/hr) reached. Sign in with GitHub for 5,000 req/hr (resets in ~${mins} min).`;
          }
          throw new GitHubApiError(msg, res.status, url, { isRateLimited });
        }
        let data;
        if (opts.rawText) {
          data = res.body;
        } else if (!res.body) {
          data = null;
        } else {
          try {
            data = JSON.parse(res.body);
          } catch {
            throw new GitHubApiError("Unexpected non-JSON response from GitHub API.", res.status, url);
          }
        }
        if (method === "GET") {
          const isOversizedRaw = opts.rawText && typeof data === "string" && data.length > MAX_CACHED_RAW_TEXT_BYTES;
          if (requestEpoch === this.cacheEpoch && !isOversizedRaw) {
            this.setCache(cacheKey, {
              etag: respHeaders.etag,
              headers: respHeaders.link ? { link: respHeaders.link } : void 0,
              data,
              fetchedAt: Date.now()
            });
          }
        } else {
          this.clearCache();
        }
        return { data, status: res.status, headers: respHeaders, fromCache: false };
      };
      if (method === "GET" && !opts.bypassCache) {
        const p = run().finally(() => {
          if (this.inFlight.get(cacheKey) === p) this.inFlight.delete(cacheKey);
        });
        this.inFlight.set(cacheKey, p);
        return p;
      }
      return run();
    }
    async paginate(path, maxPages = 3) {
      const items = [];
      let url = path;
      let pages = 0;
      while (url && pages < maxPages) {
        const { data, headers } = await this.request(url, { cacheTtlMs: 3e4 });
        if (Array.isArray(data)) items.push(...data);
        url = parseNextLink(headers.link);
        pages++;
      }
      return items;
    }
    // ---- Identity & User Repos ----
    async getViewer() {
      const { data } = await this.request("/user", { cacheTtlMs: 6e4 });
      return data;
    }
    async listUserRepos(page = 1, perPage = 50) {
      const { data } = await this.request(
        `/user/repos?sort=pushed&direction=desc&affiliation=owner,collaborator,organization_member&per_page=${perPage}&page=${page}`,
        { cacheTtlMs: 6e4 }
      );
      return Array.isArray(data) ? data : [];
    }
    // ---- Repository Core ----
    async getRepo(owner, repo, bypassCache = false) {
      const { data } = await this.request(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
        cacheTtlMs: 6e4,
        bypassCache
      });
      return data;
    }
    async getLanguages(owner, repo) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/languages`,
        { cacheTtlMs: 3e5 }
      );
      return data || {};
    }
    async getReadme(owner, repo, ref) {
      try {
        const qs = ref ? `?ref=${encodeURIComponent(ref)}` : "";
        const { data } = await this.request(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme${qs}`,
          { accept: "application/vnd.github.raw+json", rawText: true, cacheTtlMs: 12e4 }
        );
        return data;
      } catch (err) {
        if (err instanceof GitHubApiError && err.isNotFound) return null;
        throw err;
      }
    }
    // ---- Stats (with graceful 202 handling) ----
    async getCommitActivity(owner, repo) {
      const res = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/stats/commit_activity`,
        { cacheTtlMs: 3e5, allow202: true }
      );
      if (res.status === 202 || !Array.isArray(res.data)) {
        return { status: res.status, weeks: [] };
      }
      return { status: res.status, weeks: res.data };
    }
    async getContributorsStats(owner, repo) {
      const res = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/stats/contributors`,
        { cacheTtlMs: 3e5, allow202: true }
      );
      if (res.status === 202 || !Array.isArray(res.data)) {
        return { status: res.status, contributors: [] };
      }
      return { status: res.status, contributors: res.data };
    }
    // ---- Branches, Tags, Commits, Compare ----
    async listBranches(owner, repo, perPage = 60) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=${perPage}`,
        { cacheTtlMs: 45e3 }
      );
      return Array.isArray(data) ? data : [];
    }
    async listTags(owner, repo, perPage = 40) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/tags?per_page=${perPage}`,
        { cacheTtlMs: 6e4 }
      );
      return Array.isArray(data) ? data : [];
    }
    async listCommits(owner, repo, opts = {}) {
      const q = new URLSearchParams();
      q.set("per_page", String(opts.perPage ?? 40));
      if (opts.page) q.set("page", String(opts.page));
      if (opts.sha) q.set("sha", opts.sha);
      if (opts.path) q.set("path", opts.path);
      if (opts.author) q.set("author", opts.author);
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?${q.toString()}`,
        { cacheTtlMs: 3e4 }
      );
      return Array.isArray(data) ? data : [];
    }
    async getCommit(owner, repo, sha) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(sha)}`,
        { cacheTtlMs: 3e5 }
      );
      return data;
    }
    async compareRefs(owner, repo, base, head) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/compare/${encodeRefPath(base)}...${encodeRefPath(head)}`,
        { cacheTtlMs: 45e3 }
      );
      return data;
    }
    // ---- Code / Tree ----
    async getRepoTree(owner, repo, ref) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
        { cacheTtlMs: 12e4 }
      );
      return { truncated: Boolean(data?.truncated), tree: Array.isArray(data?.tree) ? data.tree : [] };
    }
    async getFileWithSha(owner, repo, filePath, ref) {
      const encodedPath = filePath.split("/").map((s) => encodeURIComponent(s)).join("/");
      const q = ref ? `?ref=${encodeURIComponent(ref)}` : "";
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}${q}`,
        { bypassCache: true }
      );
      if (!data || Array.isArray(data) || typeof data.sha !== "string") {
        throw new Error("This path is a directory or unsupported file and cannot be edited inline.");
      }
      if (data.encoding === "none" || !data.content && Number(data.size || 0) > 1e6) {
        throw new Error("This file is larger than 1 MB and cannot be edited inline via the GitHub Contents API.");
      }
      const content = data.content && data.encoding === "base64" ? decodeBase64Utf8(data.content) : "";
      return { content, sha: data.sha };
    }
    async updateFileContent(owner, repo, filePath, input) {
      const encodedPath = filePath.split("/").map((s) => encodeURIComponent(s)).join("/");
      const b64 = encodeBase64Utf8(input.content);
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`,
        {
          method: "PUT",
          body: {
            message: input.message,
            content: b64,
            ...input.sha ? { sha: input.sha } : {},
            branch: input.branch
          }
        }
      );
      return {
        commitSha: data?.commit?.sha || "",
        newBlobSha: data?.content?.sha || input.sha
      };
    }
    async deleteFileContent(owner, repo, filePath, input) {
      const encodedPath = filePath.split("/").map((s) => encodeURIComponent(s)).join("/");
      await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`,
        {
          method: "DELETE",
          body: {
            message: input.message,
            sha: input.sha,
            branch: input.branch
          }
        }
      );
    }
    async createBranch(owner, repo, branchName, fromSha) {
      await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/refs`,
        {
          method: "POST",
          body: {
            ref: `refs/heads/${branchName}`,
            sha: fromSha
          }
        }
      );
    }
    async getRawFile(owner, repo, filePath, ref) {
      const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
      const qs = ref ? `?ref=${encodeURIComponent(ref)}` : "";
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}${qs}`,
        { accept: "application/vnd.github.raw+json", rawText: true, cacheTtlMs: 12e4 }
      );
      return data;
    }
    /**
     * Fetches a relative image file from the repository as a CSP-safe data URL
     * (`data:image/...;base64,...`) so README/Markdown images render inside Taro's
     * `img-src data: blob:` sandbox.
     */
    async getRepoImageDataUrl(owner, repo, filePath, ref, baseDir) {
      const clean = resolveRepoRelativePath(filePath, baseDir);
      if (!clean) return null;
      const ext = (clean.split(".").pop() || "").toLowerCase();
      const mime = ext === "png" ? "image/png" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "gif" ? "image/gif" : ext === "webp" ? "image/webp" : ext === "ico" ? "image/x-icon" : ext === "svg" ? "image/svg+xml" : null;
      if (!mime) return null;
      try {
        const encodedPath = clean.split("/").map(encodeURIComponent).join("/");
        const qs = ref ? `?ref=${encodeURIComponent(ref)}` : "";
        const { data } = await this.request(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}${qs}`,
          { cacheTtlMs: 3e5 }
        );
        if (!data || data.encoding !== "base64" || !data.content || data.size && data.size > 1e6) {
          return null;
        }
        const cleanB64 = data.content.replace(/\s+/g, "");
        if (!/^[A-Za-z0-9+/=]+$/.test(cleanB64)) return null;
        if (mime === "image/svg+xml") {
          const decodedSvg = decodeBase64Utf8(cleanB64);
          if (!isSafeInlineSvg(decodedSvg)) return null;
        }
        return `data:${mime};base64,${cleanB64}`;
      } catch {
        return null;
      }
    }
    // ---- Issues, PRs, Comments, Labels, Milestones, Releases ----
    async listIssues(owner, repo, opts = {}) {
      const q = new URLSearchParams();
      q.set("state", opts.state || "open");
      q.set("per_page", String(opts.perPage ?? 50));
      if (opts.page) q.set("page", String(opts.page));
      if (opts.labels) q.set("labels", opts.labels);
      if (opts.sort) q.set("sort", opts.sort);
      if (opts.direction) q.set("direction", opts.direction);
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?${q.toString()}`,
        { cacheTtlMs: 25e3 }
      );
      return Array.isArray(data) ? data : [];
    }
    async getIssue(owner, repo, number) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${number}`,
        { cacheTtlMs: 2e4 }
      );
      return data;
    }
    async listIssueComments(owner, repo, number, perPage = 100) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${number}/comments?per_page=${perPage}`,
        { cacheTtlMs: 2e4 }
      );
      return Array.isArray(data) ? data : [];
    }
    async createIssue(owner, repo, input) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues`,
        {
          method: "POST",
          body: {
            title: input.title,
            ...input.body ? { body: input.body } : {},
            ...input.labels && input.labels.length ? { labels: input.labels } : {}
          }
        }
      );
      return data;
    }
    async updateIssueState(owner, repo, number, state) {
      return this.updateIssue(owner, repo, number, { state });
    }
    async updateIssue(owner, repo, number, patch) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${number}`,
        { method: "PATCH", body: patch }
      );
      return data;
    }
    async listAssignees(owner, repo) {
      try {
        const { data } = await this.request(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/assignees?per_page=50`,
          { cacheTtlMs: 12e4 }
        );
        return Array.isArray(data) ? data : [];
      } catch {
        return [];
      }
    }
    async addComment(owner, repo, number, body) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${number}/comments`,
        { method: "POST", body: { body } }
      );
      return data;
    }
    async listLabels(owner, repo) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/labels?per_page=100`,
        { cacheTtlMs: 12e4 }
      );
      return Array.isArray(data) ? data : [];
    }
    async listPullRequests(owner, repo, opts = {}) {
      const q = new URLSearchParams();
      q.set("state", opts.state || "open");
      q.set("sort", "updated");
      q.set("direction", "desc");
      q.set("per_page", String(opts.perPage ?? 40));
      if (opts.page) q.set("page", String(opts.page));
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls?${q.toString()}`,
        { cacheTtlMs: 25e3 }
      );
      return Array.isArray(data) ? data : [];
    }
    async getPullRequest(owner, repo, number) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}`,
        { cacheTtlMs: 2e4 }
      );
      return data;
    }
    async listPullRequestFiles(owner, repo, number) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/files?per_page=60`,
        { cacheTtlMs: 45e3 }
      );
      return Array.isArray(data) ? data : [];
    }
    async createPullRequest(owner, repo, input) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`,
        {
          method: "POST",
          body: {
            title: input.title,
            head: input.head,
            base: input.base,
            ...input.body ? { body: input.body } : {},
            ...input.draft ? { draft: true } : {}
          }
        }
      );
      return data;
    }
    async listPullRequestReviewComments(owner, repo, number) {
      try {
        const { data } = await this.request(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/comments?per_page=80`,
          { cacheTtlMs: 25e3 }
        );
        return Array.isArray(data) ? data : [];
      } catch {
        return [];
      }
    }
    async createPullRequestReviewComment(owner, repo, number, input) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/comments`,
        {
          method: "POST",
          body: {
            body: input.body,
            commit_id: input.commitId,
            path: input.path,
            line: input.line,
            side: input.side || "RIGHT"
          }
        }
      );
      return data;
    }
    async replyToPullRequestReviewComment(owner, repo, number, commentId, body) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/comments/${commentId}/replies`,
        { method: "POST", body: { body } }
      );
      return data;
    }
    async listPullRequestReviews(owner, repo, number) {
      try {
        const { data } = await this.request(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/reviews?per_page=30`,
          { cacheTtlMs: 25e3 }
        );
        return Array.isArray(data) ? data : [];
      } catch {
        return [];
      }
    }
    async submitPullRequestReview(owner, repo, number, input) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/reviews`,
        {
          method: "POST",
          body: {
            event: input.event,
            ...input.body?.trim() ? { body: input.body.trim() } : {}
          }
        }
      );
      return data;
    }
    async mergePullRequest(owner, repo, number, input) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/merge`,
        {
          method: "PUT",
          body: {
            merge_method: input.mergeMethod,
            ...input.commitTitle?.trim() ? { commit_title: input.commitTitle.trim() } : {}
          }
        }
      );
      return data;
    }
    async listCheckRuns(owner, repo, ref) {
      try {
        const { data } = await this.request(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(ref)}/check-runs?per_page=40`,
          { cacheTtlMs: 25e3 }
        );
        return Array.isArray(data?.check_runs) ? data.check_runs : [];
      } catch {
        return [];
      }
    }
    async listMilestones(owner, repo, state = "open") {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/milestones?state=${state}&per_page=50`,
        { cacheTtlMs: 6e4 }
      );
      return Array.isArray(data) ? data : [];
    }
    async listReleases(owner, repo, perPage = 20) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases?per_page=${perPage}`,
        { cacheTtlMs: 6e4 }
      );
      return Array.isArray(data) ? data : [];
    }
    // ---- Actions / CI ----
    async listWorkflowRuns(owner, repo, opts = {}) {
      const q = new URLSearchParams();
      q.set("per_page", String(opts.perPage ?? 25));
      if (opts.branch) q.set("branch", opts.branch);
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs?${q.toString()}`,
        { cacheTtlMs: 25e3 }
      );
      return Array.isArray(data?.workflow_runs) ? data.workflow_runs : [];
    }
    async listWorkflowRunJobs(owner, repo, runId) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs/${runId}/jobs?per_page=40`,
        { cacheTtlMs: 25e3 }
      );
      return Array.isArray(data?.jobs) ? data.jobs : [];
    }
    async rerunFailedJobs(owner, repo, runId) {
      await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs/${runId}/rerun-failed-jobs`,
        { method: "POST", rawText: true }
      );
    }
    async getWorkflowJobLogs(owner, repo, jobId) {
      const { data } = await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/jobs/${jobId}/logs`,
        { rawText: true, mode: "relay", cacheTtlMs: 6e4 }
      );
      return typeof data === "string" ? data : "";
    }
    async listWorkflows(owner, repo) {
      try {
        const { data } = await this.request(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows?per_page=40`,
          { cacheTtlMs: 6e4 }
        );
        return Array.isArray(data?.workflows) ? data.workflows.filter((w) => w.state === "active") : [];
      } catch {
        return [];
      }
    }
    async dispatchWorkflow(owner, repo, workflowId, ref, inputs) {
      await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${workflowId}/dispatches`,
        {
          method: "POST",
          rawText: true,
          body: {
            ref,
            ...inputs && Object.keys(inputs).length ? { inputs } : {}
          }
        }
      );
    }
    // ---- Search ----
    async searchIssues(query, perPage = 25) {
      const q = new URLSearchParams();
      q.set("q", query);
      q.set("sort", "updated");
      q.set("order", "desc");
      q.set("per_page", String(Math.min(50, Math.max(1, perPage))));
      const { data } = await this.request(
        `/search/issues?${q.toString()}`,
        { cacheTtlMs: 3e4 }
      );
      return {
        totalCount: Number(data?.total_count || 0),
        items: Array.isArray(data?.items) ? data.items : []
      };
    }
    async searchCode(owner, repo, query, perPage = 20) {
      const q = new URLSearchParams();
      q.set("q", `${query.trim()} repo:${owner}/${repo}`);
      q.set("per_page", String(Math.min(30, Math.max(1, perPage))));
      const { data } = await this.request(`/search/code?${q.toString()}`, {
        accept: "application/vnd.github.text-match+json",
        cacheTtlMs: 3e4
      });
      return {
        totalCount: Number(data?.total_count || 0),
        items: Array.isArray(data?.items) ? data.items : []
      };
    }
    async searchCommits(owner, repo, query, perPage = 20) {
      const q = new URLSearchParams();
      q.set("q", `${query.trim()} repo:${owner}/${repo}`);
      q.set("per_page", String(Math.min(30, Math.max(1, perPage))));
      const { data } = await this.request(
        `/search/commits?${q.toString()}`,
        { cacheTtlMs: 3e4 }
      );
      return {
        totalCount: Number(data?.total_count || 0),
        items: Array.isArray(data?.items) ? data.items : []
      };
    }
    async searchRepositories(query, perPage = 15) {
      const q = new URLSearchParams();
      q.set("q", query.trim());
      q.set("per_page", String(Math.min(30, Math.max(1, perPage))));
      const { data } = await this.request(
        `/search/repositories?${q.toString()}`,
        { cacheTtlMs: 3e4 }
      );
      return Array.isArray(data?.items) ? data.items : [];
    }
  };

  // plugins/github/src/authUi.ts
  function isGitHubVerificationUri(raw) {
    if (!raw) return false;
    try {
      const u = new URL(raw);
      return u.protocol === "https:" && (u.hostname === "github.com" || u.hostname.endsWith(".github.com"));
    } catch {
      return false;
    }
  }
  function mountGitHubAuthPanel(opts) {
    const { taro: taro2, gh: gh2, container } = opts;
    let active = null;
    let statusError = null;
    let busy = false;
    let includePrivate = true;
    let clientId = DEFAULT_GITHUB_OAUTH_CLIENT_ID;
    let copiedBanner = false;
    let unmounted = false;
    const stopFlow = () => {
      if (active) {
        active.cancelled = true;
        if (active.timer) clearTimeout(active.timer);
        active = null;
      }
    };
    const notifyHeight = () => {
      opts.onHeightChange?.();
    };
    const pollOnce = async (flow, manual = false) => {
      if (flow.cancelled || unmounted || flow.polling) return;
      const minWaitMs = manual ? 3e3 : flow.intervalSec * 1e3;
      const elapsed = Date.now() - flow.lastPollAt;
      if (flow.lastPollAt > 0 && elapsed + 150 < minWaitMs) {
        schedulePoll(flow, Math.max(1e3, minWaitMs - elapsed));
        return;
      }
      if (flow.timer) {
        clearTimeout(flow.timer);
        flow.timer = null;
      }
      if (Date.now() >= flow.expiresAt) {
        active = null;
        statusError = "The GitHub sign-in code expired. Try again.";
        render();
        return;
      }
      flow.polling = true;
      flow.lastPollAt = Date.now();
      try {
        const res = await taro2.auth.pollDeviceFlow({
          flowId: flow.flowId,
          tokenUrl: GITHUB_TOKEN_URL,
          secretKey: GITHUB_SECRET_KEY,
          mode: "relay"
        });
        if (flow.cancelled || unmounted) return;
        if (res.status === "authorized") {
          active = null;
          gh2.clearCache();
          await taro2.ui.toast("Signed in to GitHub.", "success");
          try {
            await opts.onAuthorized();
          } catch (cbErr) {
            if (!unmounted) {
              statusError = cbErr instanceof Error ? cbErr.message : "Signed in, but refreshing GitHub data failed.";
              render();
            }
          }
          return;
        }
        if (res.status === "pending") {
          schedulePoll(flow);
          return;
        }
        if (res.status === "slow_down") {
          flow.intervalSec = Math.max(flow.intervalSec + 5, res.interval || flow.intervalSec + 5);
          schedulePoll(flow);
          return;
        }
        active = null;
        if (res.status === "denied") statusError = "GitHub sign-in was cancelled.";
        else if (res.status === "expired") statusError = "The GitHub sign-in code expired. Try again.";
        else statusError = res.error || "GitHub sign-in failed.";
        render();
      } catch (err) {
        if (flow.cancelled || unmounted) return;
        active = null;
        statusError = err instanceof Error ? err.message : "GitHub sign-in polling failed.";
        render();
      } finally {
        flow.polling = false;
      }
    };
    const schedulePoll = (flow, delayMs) => {
      if (flow.cancelled || unmounted) return;
      if (flow.timer) clearTimeout(flow.timer);
      flow.timer = setTimeout(() => {
        void pollOnce(flow);
      }, delayMs ?? flow.intervalSec * 1e3);
    };
    const onReturnToTab = () => {
      if (document.visibilityState === "visible" && active && !active.cancelled) {
        void pollOnce(active, false);
      }
    };
    document.addEventListener("visibilitychange", onReturnToTab);
    window.addEventListener("focus", onReturnToTab);
    const startFlow = async () => {
      stopFlow();
      statusError = null;
      copiedBanner = false;
      busy = true;
      render();
      try {
        const resolvedCid = (await gh2.getOAuthClientId()).trim();
        if (unmounted) return;
        clientId = resolvedCid;
        if (!resolvedCid) {
          busy = false;
          statusError = "No GitHub OAuth Client ID is configured. Set one under Advanced options or paste a Personal Access Token.";
          render();
          return;
        }
        const scope = includePrivate ? "repo read:user" : "public_repo read:user";
        const scopeLabel = includePrivate ? "private & public repos" : "public repos only";
        const started = await taro2.auth.startDeviceFlow({
          deviceCodeUrl: GITHUB_DEVICE_CODE_URL,
          clientId: resolvedCid,
          scope,
          mode: "relay"
        });
        if (unmounted) return;
        const safeUri = isGitHubVerificationUri(started.verificationUri) ? started.verificationUri : "https://github.com/login/device";
        const safeCompleteUri = isGitHubVerificationUri(started.verificationUriComplete) ? started.verificationUriComplete : void 0;
        const flow = {
          flowId: started.flowId,
          userCode: started.userCode,
          verificationUri: safeUri,
          verificationUriComplete: safeCompleteUri,
          intervalSec: Math.max(5, started.interval || 5),
          expiresAt: Date.now() + (started.expiresIn || 900) * 1e3,
          lastPollAt: Date.now(),
          scopeLabel,
          timer: null,
          polling: false,
          cancelled: false
        };
        active = flow;
        busy = false;
        copiedBanner = await copyTextViaHost(taro2.ui, started.userCode);
        if (unmounted || flow.cancelled || active !== flow) return;
        render();
        schedulePoll(flow);
      } catch (err) {
        if (unmounted) return;
        busy = false;
        statusError = err instanceof Error ? err.message : "Could not start GitHub sign-in.";
        render();
      }
    };
    const render = () => {
      if (unmounted) return;
      const heading = opts.heading || "Connect GitHub";
      const subtitle = opts.subtitle || "Stored encrypted in your personal workspace only. Never shared with other workspace members.";
      const usingCustomCid = Boolean(clientId && clientId !== DEFAULT_GITHUB_OAUTH_CLIENT_ID);
      if (active) {
        const flow = active;
        container.innerHTML = `
        <div class="taro-card gh-auth-card">
          <div class="gh-auth-title gh-row-inline">${renderGitHubMarkSvg(16)}<span>Enter this code on GitHub</span></div>
          <div class="gh-device-code-row">
            <code class="gh-device-code">${escapeHtml(flow.userCode)}</code>
            <button type="button" class="taro-btn taro-btn-primary" id="gh-copy-open">
              ${copiedBanner ? "Open GitHub (code copied)" : "Copy code & open GitHub"}
            </button>
          </div>
          <div class="gh-auth-waiting">
            <span class="gh-spinner" aria-hidden="true"></span>
            <span class="taro-muted gh-small">Waiting for authorisation (${escapeHtml(flow.scopeLabel)})...</span>
            <button type="button" class="taro-btn gh-btn-xs" id="gh-check-now">Check now</button>
            <button type="button" class="taro-btn gh-btn-xs" id="gh-cancel-flow">Cancel</button>
          </div>
        </div>
      `;
        container.querySelector("#gh-copy-open")?.addEventListener("click", async () => {
          const ok = await copyTextViaHost(taro2.ui, flow.userCode);
          if (ok) {
            copiedBanner = true;
            await taro2.ui.toast(`Copied ${flow.userCode}`, "info");
          }
          await taro2.ui.openExternal(flow.verificationUriComplete || flow.verificationUri);
        });
        container.querySelector("#gh-check-now")?.addEventListener("click", () => {
          if (active) void pollOnce(active, true);
        });
        container.querySelector("#gh-cancel-flow")?.addEventListener("click", () => {
          stopFlow();
          render();
        });
        notifyHeight();
        return;
      }
      container.innerHTML = `
      <div class="taro-card gh-auth-card ${opts.compact ? "is-compact" : ""}">
        <div class="gh-auth-top">
          <div>
            <div class="gh-auth-title gh-row-inline">${renderGitHubMarkSvg(17)}<span>${escapeHtml(heading)}</span></div>
            <p class="taro-muted gh-small gh-m0">${escapeHtml(subtitle)}</p>
          </div>
          <button type="button" class="taro-btn taro-btn-primary" id="gh-signin-btn" ${busy ? "disabled" : ""}>
            ${renderGitHubMarkSvg(15)}<span>${busy ? "Starting..." : "Sign in with GitHub"}</span>
          </button>
        </div>
        ${usingCustomCid ? `<div class="taro-muted gh-small">Using personal custom OAuth Client ID: <code>${escapeHtml(clientId)}</code></div>` : ""}
        ${statusError ? `<div class="gh-alert gh-alert-danger">${escapeHtml(statusError)}</div>` : ""}
        <label class="gh-privacy-toggle">
          <input type="checkbox" id="gh-scope-private" ${includePrivate ? "checked" : ""} />
          <span>Include private repositories</span>
        </label>
      </div>
    `;
      container.querySelector("#gh-signin-btn")?.addEventListener("click", () => {
        void startFlow();
      });
      container.querySelector("#gh-scope-private")?.addEventListener("change", (ev) => {
        includePrivate = ev.target.checked;
      });
      notifyHeight();
    };
    void gh2.getOAuthClientId().then((cid) => {
      if (unmounted) return;
      clientId = cid;
      render();
    });
    render();
    return () => {
      unmounted = true;
      document.removeEventListener("visibilitychange", onReturnToTab);
      window.removeEventListener("focus", onReturnToTab);
      stopFlow();
    };
  }

  // plugins/github/src/charts.ts
  function renderLanguageBar(languages) {
    const entries = Object.entries(languages).filter(([, bytes]) => bytes > 0).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((sum, [, b]) => sum + b, 0);
    if (!entries.length || total <= 0) {
      return `<div class="taro-muted gh-small">No language breakdown reported.</div>`;
    }
    const top = entries.slice(0, 7);
    const otherBytes = entries.slice(7).reduce((sum, [, b]) => sum + b, 0);
    if (otherBytes > 0) top.push(["Other", otherBytes]);
    const rawWidths = top.map(([, bytes]) => Math.max(1.2, bytes / total * 100));
    const widthSum = rawWidths.reduce((s, w) => s + w, 0);
    const scale = widthSum > 100 ? 100 / widthSum : 1;
    const segments = top.map(([lang, bytes], idx) => {
      const pct = bytes / total * 100;
      const width = rawWidths[idx] * scale;
      const col = lang === "Other" ? "var(--taro-muted)" : languageColour(lang);
      return `<span class="gh-lang-seg" style="width:${width.toFixed(2)}%;background:${col}" title="${escapeHtml(lang)}: ${pct.toFixed(1)}%"></span>`;
    }).join("");
    const legend = top.map(([lang, bytes]) => {
      const pct = (bytes / total * 100).toFixed(1);
      const col = lang === "Other" ? "var(--taro-muted)" : languageColour(lang);
      return `<span class="gh-lang-item"><span class="gh-dot" style="background:${col}"></span><span>${escapeHtml(lang)}</span><span class="taro-muted">${pct}%</span></span>`;
    }).join("");
    return `<div class="gh-lang-bar">${segments}</div><div class="gh-lang-legend">${legend}</div>`;
  }
  function synthesizeWeeklyActivityFromCommits(commits, weeksCount = 16, nowMs = Date.now()) {
    const dayMs = 86400 * 1e3;
    const weekMs = 7 * dayMs;
    const nowDate = new Date(nowMs);
    const startOfTodayUtc = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate());
    const startOfCurrentWeek = startOfTodayUtc - nowDate.getUTCDay() * dayMs;
    const buckets = [];
    for (let i = weeksCount - 1; i >= 0; i--) {
      buckets.push({
        week: Math.floor((startOfCurrentWeek - i * weekMs) / 1e3),
        total: 0,
        days: [0, 0, 0, 0, 0, 0, 0]
      });
    }
    const firstWeekMs = buckets[0].week * 1e3;
    for (const c of commits) {
      const ts = Date.parse(c.commit?.author?.date || c.commit?.committer?.date || "");
      if (!Number.isFinite(ts) || ts < firstWeekMs) continue;
      const idx = Math.floor((ts - firstWeekMs) / weekMs);
      if (idx >= 0 && idx < buckets.length) {
        buckets[idx].total++;
        const day = new Date(ts).getUTCDay();
        buckets[idx].days[day]++;
      }
    }
    return buckets;
  }
  function renderCommitPulseSvg(weeks, height = 84) {
    if (!weeks.length) {
      return `<div class="taro-muted gh-small">No commit activity yet.</div>`;
    }
    const slice = weeks.slice(-26);
    const maxVal = Math.max(1, ...slice.map((w) => w.total));
    const barW = 10;
    const gap = 3;
    const width = slice.length * (barW + gap) + 4;
    const plotH = height - 18;
    const bars = slice.map((w, idx) => {
      const h = w.total > 0 ? Math.max(3, Math.round(w.total / maxVal * plotH)) : 2;
      const x = 2 + idx * (barW + gap);
      const y = plotH - h + 4;
      const dateStr = new Date(w.week * 1e3).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
      const opacity = w.total > 0 ? 0.9 : 0.2;
      return `<rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="2" fill="var(--taro-accent)" fill-opacity="${opacity}"><title>Week of ${escapeHtml(dateStr)}: ${w.total} commit(s)</title></rect>`;
    }).join("");
    const totalCommits = slice.reduce((s, w) => s + w.total, 0);
    return `
    <div class="gh-chart-wrap">
      <svg class="gh-pulse-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Commit activity pulse">
        ${bars}
      </svg>
      <div class="gh-chart-foot">
        <span class="taro-muted">Last ${slice.length} weeks</span>
        <span class="taro-muted">${formatCompactNumber(totalCommits)} commits · peak ${maxVal}/wk</span>
      </div>
    </div>
  `;
  }
  function renderWeekdayHeatmap(weeks) {
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const totals = [0, 0, 0, 0, 0, 0, 0];
    for (const w of weeks.slice(-26)) {
      for (let d = 0; d < 7; d++) totals[d] += w.days?.[d] || 0;
    }
    const maxVal = Math.max(1, ...totals);
    return `
    <div class="gh-weekday-grid">
      ${days.map((label, idx) => {
      const val = totals[idx];
      const pct = val > 0 ? Math.max(4, Math.round(val / maxVal * 100)) : 0;
      return `
            <div class="gh-weekday-col" title="${label}: ${val} commit(s)">
              <div class="gh-weekday-track"><div class="gh-weekday-fill" style="height:${pct}%"></div></div>
              <span class="gh-weekday-label">${label}</span>
            </div>
          `;
    }).join("")}
    </div>
  `;
  }
  function renderContributorsList(stats, fallbackCommits = []) {
    let rows = [];
    if (stats.length > 0) {
      rows = stats.filter((s) => s.author?.login).map((s) => {
        let additions = 0;
        let deletions = 0;
        for (const w of s.weeks || []) {
          additions += w.a || 0;
          deletions += w.d || 0;
        }
        return {
          login: s.author.login,
          commits: s.total || 0,
          additions,
          deletions
        };
      }).sort((a, b) => b.commits - a.commits).slice(0, 8);
    } else if (fallbackCommits.length > 0) {
      const counts = /* @__PURE__ */ new Map();
      for (const c of fallbackCommits) {
        const login = c.author?.login || c.commit?.author?.name || "unknown";
        counts.set(login, (counts.get(login) || 0) + 1);
      }
      rows = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([login, commits]) => ({ login, commits, additions: 0, deletions: 0 }));
    }
    if (!rows.length) {
      return `<div class="taro-muted gh-small">No contributor stats available yet.</div>`;
    }
    const maxCommits = Math.max(1, rows[0].commits);
    return `
    <div class="gh-contrib-list">
      ${rows.map((r) => {
      const pct = Math.max(4, Math.round(r.commits / maxCommits * 100));
      const delta = r.additions || r.deletions ? `<span class="gh-add">+${formatCompactNumber(r.additions)}</span> <span class="gh-del">-${formatCompactNumber(r.deletions)}</span>` : "";
      return `
            <div class="gh-contrib-row">
              ${renderAvatarBadge(r.login, 22)}
              <div class="gh-contrib-main">
                <div class="gh-contrib-top">
                  <span class="gh-contrib-name">${escapeHtml(r.login)}</span>
                  <span class="gh-contrib-meta">${r.commits} commits ${delta}</span>
                </div>
                <div class="gh-contrib-bar"><span style="width:${pct}%"></span></div>
              </div>
            </div>
          `;
    }).join("")}
    </div>
  `;
  }

  // plugins/github/src/diffHighlight.ts
  function parseUnifiedPatch(patch) {
    if (!patch) return [];
    const lines = patch.split(/\r?\n/);
    const out = [];
    let oldNum = 0;
    let newNum = 0;
    for (const raw of lines) {
      if (raw.startsWith("@@")) {
        const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
        if (m) {
          oldNum = Number(m[1]);
          newNum = Number(m[2]);
        }
        out.push({ kind: "hunk", oldLine: null, newLine: null, text: raw });
      } else if (raw.startsWith("+")) {
        out.push({ kind: "add", oldLine: null, newLine: newNum++, text: raw.slice(1) });
      } else if (raw.startsWith("-")) {
        out.push({ kind: "del", oldLine: oldNum++, newLine: null, text: raw.slice(1) });
      } else if (raw.startsWith("\\")) {
        out.push({ kind: "ctx", oldLine: null, newLine: null, text: raw });
      } else {
        const content = raw.startsWith(" ") ? raw.slice(1) : raw;
        out.push({ kind: "ctx", oldLine: oldNum > 0 ? oldNum++ : null, newLine: newNum > 0 ? newNum++ : null, text: content });
      }
    }
    return out;
  }
  var KEYWORDS = /* @__PURE__ */ new Set([
    "as",
    "async",
    "await",
    "break",
    "case",
    "catch",
    "class",
    "const",
    "continue",
    "debugger",
    "def",
    "default",
    "defer",
    "delete",
    "do",
    "elif",
    "else",
    "enum",
    "export",
    "extends",
    "extern",
    "false",
    "finally",
    "fn",
    "for",
    "from",
    "func",
    "function",
    "go",
    "goto",
    "if",
    "impl",
    "implements",
    "import",
    "in",
    "instanceof",
    "interface",
    "is",
    "keyof",
    "lambda",
    "let",
    "loop",
    "match",
    "mod",
    "mut",
    "namespace",
    "new",
    "nil",
    "None",
    "not",
    "null",
    "of",
    "or",
    "and",
    "override",
    "package",
    "pass",
    "private",
    "protected",
    "pub",
    "public",
    "raise",
    "readonly",
    "ref",
    "return",
    "select",
    "self",
    "Self",
    "static",
    "struct",
    "super",
    "switch",
    "this",
    "throw",
    "trait",
    "true",
    "True",
    "False",
    "try",
    "type",
    "typeof",
    "undefined",
    "unsafe",
    "use",
    "using",
    "var",
    "void",
    "where",
    "while",
    "with",
    "yield"
  ]);
  var SQL_KEYWORDS = /* @__PURE__ */ new Set([
    "SELECT",
    "FROM",
    "WHERE",
    "INSERT",
    "INTO",
    "VALUES",
    "UPDATE",
    "SET",
    "DELETE",
    "CREATE",
    "TABLE",
    "INDEX",
    "ALTER",
    "DROP",
    "JOIN",
    "LEFT",
    "RIGHT",
    "INNER",
    "OUTER",
    "ON",
    "AS",
    "AND",
    "OR",
    "NOT",
    "NULL",
    "IS",
    "IN",
    "LIKE",
    "ORDER",
    "BY",
    "GROUP",
    "HAVING",
    "LIMIT",
    "OFFSET",
    "PRIMARY",
    "KEY",
    "FOREIGN",
    "REFERENCES",
    "UNIQUE",
    "DEFAULT",
    "CHECK",
    "EXISTS",
    "CASE",
    "WHEN",
    "THEN",
    "ELSE",
    "END",
    "UNION",
    "ALL",
    "DISTINCT",
    "ASC",
    "DESC",
    "BEGIN",
    "COMMIT",
    "ROLLBACK",
    "TRANSACTION",
    "PRAGMA",
    "IF"
  ]);
  var BUILTIN_TYPES = /* @__PURE__ */ new Set([
    "any",
    "boolean",
    "bigint",
    "char",
    "double",
    "float",
    "i8",
    "i16",
    "i32",
    "i64",
    "i128",
    "int",
    "isize",
    "never",
    "number",
    "object",
    "short",
    "str",
    "string",
    "symbol",
    "u8",
    "u16",
    "u32",
    "u64",
    "u128",
    "unknown",
    "usize",
    "Array",
    "Date",
    "Error",
    "Map",
    "Option",
    "Promise",
    "Record",
    "RegExp",
    "Result",
    "Set",
    "String",
    "Vec"
  ]);
  var HASH_COMMENT_LANGS = /* @__PURE__ */ new Set([
    "py",
    "python",
    "sh",
    "bash",
    "zsh",
    "fish",
    "yaml",
    "yml",
    "toml",
    "rb",
    "ruby",
    "pl",
    "perl",
    "r",
    "dockerfile",
    "makefile",
    "mk",
    "conf",
    "ini",
    "env",
    "gitignore"
  ]);
  var MARKUP_LANGS = /* @__PURE__ */ new Set(["html", "htm", "xml", "svg", "vue", "svelte", "xhtml", "astro"]);
  var CSS_LANGS = /* @__PURE__ */ new Set(["css", "scss", "sass", "less"]);
  var JSON_LANGS = /* @__PURE__ */ new Set(["json", "jsonc", "json5"]);
  var MD_LANGS = /* @__PURE__ */ new Set(["md", "markdown", "mdx"]);
  var SQL_LANGS = /* @__PURE__ */ new Set(["sql", "sqlite"]);
  function lineCommentPrefixForPath(filePath) {
    const ext = extFromPath(filePath);
    if (HASH_COMMENT_LANGS.has(ext)) return "# ";
    if (SQL_LANGS.has(ext)) return "-- ";
    return "// ";
  }
  function languageLabelFromPath(filePath) {
    const name = (filePath.split("/").pop() || "").toLowerCase();
    if (name === "dockerfile") return "Dockerfile";
    if (name === "makefile") return "Makefile";
    const ext = extFromPath(filePath);
    const map = {
      ts: "TypeScript",
      tsx: "TSX",
      js: "JavaScript",
      jsx: "JSX",
      mjs: "JavaScript",
      cjs: "JavaScript",
      py: "Python",
      rs: "Rust",
      go: "Go",
      java: "Java",
      kt: "Kotlin",
      swift: "Swift",
      c: "C",
      h: "C",
      cpp: "C++",
      cc: "C++",
      hpp: "C++",
      cs: "C#",
      rb: "Ruby",
      php: "PHP",
      html: "HTML",
      htm: "HTML",
      xml: "XML",
      svg: "SVG",
      vue: "Vue",
      svelte: "Svelte",
      css: "CSS",
      scss: "SCSS",
      less: "Less",
      json: "JSON",
      jsonc: "JSONC",
      md: "Markdown",
      mdx: "MDX",
      yml: "YAML",
      yaml: "YAML",
      toml: "TOML",
      sh: "Shell",
      bash: "Bash",
      zsh: "Zsh",
      sql: "SQL",
      txt: "Plain text"
    };
    return map[ext] || (ext ? ext.toUpperCase() : "Plain text");
  }
  var CODE_TOKEN_RE_HASH = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|@[A-Za-z_][A-Za-z0-9_]*|\b0[xX][0-9a-fA-F_]+\b|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  var CODE_TOKEN_RE_NO_HASH = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|@[A-Za-z_][A-Za-z0-9_]*|\b0[xX][0-9a-fA-F_]+\b|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  var SQL_TOKEN_RE = /(--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  var JSON_TOKEN_RE = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"|\b(?:true|false|null)\b|-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)/g;
  var CSS_TOKEN_RE = /(\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|@[a-zA-Z-]+|#[0-9a-fA-F]{3,8}\b|[a-zA-Z-]+(?=\s*:)|-?\b\d+(?:\.\d+)?(?:px|rem|em|vh|vw|dvh|%|deg|ms|s|fr)?\b|\b[a-zA-Z_][a-zA-Z0-9_-]*(?=\())/g;
  var MARKUP_TOKEN_RE = /(<!--[\s\S]*?-->|<\/?[A-Za-z][A-Za-z0-9:._-]*(?:\/?>)?|\/>|>|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b[A-Za-z_:][A-Za-z0-9:._-]*(?=\s*=))/g;
  function highlightMarkdownLine(line) {
    if (/^\s*#{1,6}\s/.test(line)) {
      return `<span class="gh-tok-kw">${escapeHtml(line)}</span>`;
    }
    if (/^\s*```/.test(line)) {
      return `<span class="gh-tok-meta">${escapeHtml(line)}</span>`;
    }
    if (/^\s*>\s?/.test(line)) {
      return `<span class="gh-tok-comment">${escapeHtml(line)}</span>`;
    }
    const mdRe = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\[[^\]]+\]\([^)]+\)|^\s*(?:[-*+]|\d+\.)\s)/g;
    let out = "";
    let last = 0;
    let m;
    while ((m = mdRe.exec(line)) !== null) {
      if (m.index > last) out += escapeHtml(line.slice(last, m.index));
      const tok = m[0];
      let cls = "gh-tok-kw";
      if (tok.startsWith("`")) cls = "gh-tok-string";
      else if (tok.startsWith("[")) cls = "gh-tok-fn";
      else if (/^\s*(?:[-*+]|\d+\.)\s$/.test(tok)) cls = "gh-tok-num";
      out += `<span class="${cls}">${escapeHtml(tok)}</span>`;
      last = mdRe.lastIndex;
    }
    if (last < line.length) out += escapeHtml(line.slice(last));
    return out;
  }
  function highlightLineTokens(line, langHint = "") {
    if (!line) return "";
    const lower = langHint.toLowerCase();
    if (MD_LANGS.has(lower)) {
      return highlightMarkdownLine(line);
    }
    if (MARKUP_LANGS.has(lower)) {
      let out = "";
      let last = 0;
      MARKUP_TOKEN_RE.lastIndex = 0;
      let m2;
      while ((m2 = MARKUP_TOKEN_RE.exec(line)) !== null) {
        if (m2.index > last) out += escapeHtml(line.slice(last, m2.index));
        const tok = m2[0];
        let cls = "";
        if (tok.startsWith("<!--")) cls = "gh-tok-comment";
        else if (tok.startsWith("<") || tok === ">" || tok === "/>") cls = "gh-tok-tag";
        else if (tok.startsWith('"') || tok.startsWith("'")) cls = "gh-tok-string";
        else cls = "gh-tok-attr";
        out += `<span class="${cls}">${escapeHtml(tok)}</span>`;
        last = MARKUP_TOKEN_RE.lastIndex;
      }
      if (last < line.length) out += escapeHtml(line.slice(last));
      return out;
    }
    if (JSON_LANGS.has(lower)) {
      let out = "";
      let last = 0;
      JSON_TOKEN_RE.lastIndex = 0;
      let m2;
      while ((m2 = JSON_TOKEN_RE.exec(line)) !== null) {
        if (m2.index > last) out += escapeHtml(line.slice(last, m2.index));
        const tok = m2[0];
        let cls = "";
        if (tok.startsWith("//") || tok.startsWith("/*")) cls = "gh-tok-comment";
        else if (tok.startsWith('"')) {
          const after = line.slice(JSON_TOKEN_RE.lastIndex);
          cls = /^\s*:/.test(after) ? "gh-tok-prop" : "gh-tok-string";
        } else if (tok === "true" || tok === "false" || tok === "null") {
          cls = "gh-tok-kw";
        } else {
          cls = "gh-tok-num";
        }
        out += `<span class="${cls}">${escapeHtml(tok)}</span>`;
        last = JSON_TOKEN_RE.lastIndex;
      }
      if (last < line.length) out += escapeHtml(line.slice(last));
      return out;
    }
    if (CSS_LANGS.has(lower)) {
      let out = "";
      let last = 0;
      CSS_TOKEN_RE.lastIndex = 0;
      let m2;
      while ((m2 = CSS_TOKEN_RE.exec(line)) !== null) {
        if (m2.index > last) out += escapeHtml(line.slice(last, m2.index));
        const tok = m2[0];
        let cls = "";
        if (tok.startsWith("/*")) cls = "gh-tok-comment";
        else if (tok.startsWith('"') || tok.startsWith("'")) cls = "gh-tok-string";
        else if (tok.startsWith("@")) cls = "gh-tok-kw";
        else if (tok.startsWith("#") || /^-?\d/.test(tok)) cls = "gh-tok-num";
        else {
          const nextCh = line[CSS_TOKEN_RE.lastIndex] || "";
          cls = nextCh === "(" ? "gh-tok-fn" : "gh-tok-prop";
        }
        out += `<span class="${cls}">${escapeHtml(tok)}</span>`;
        last = CSS_TOKEN_RE.lastIndex;
      }
      if (last < line.length) out += escapeHtml(line.slice(last));
      return out;
    }
    if (SQL_LANGS.has(lower)) {
      let out = "";
      let last = 0;
      SQL_TOKEN_RE.lastIndex = 0;
      let m2;
      while ((m2 = SQL_TOKEN_RE.exec(line)) !== null) {
        if (m2.index > last) out += escapeHtml(line.slice(last, m2.index));
        const tok = m2[0];
        let cls = "";
        if (tok.startsWith("--") || tok.startsWith("/*")) cls = "gh-tok-comment";
        else if (tok.startsWith("'") || tok.startsWith('"')) cls = "gh-tok-string";
        else if (/^\d/.test(tok)) cls = "gh-tok-num";
        else if (SQL_KEYWORDS.has(tok.toUpperCase())) cls = "gh-tok-kw";
        out += cls ? `<span class="${cls}">${escapeHtml(tok)}</span>` : escapeHtml(tok);
        last = SQL_TOKEN_RE.lastIndex;
      }
      if (last < line.length) out += escapeHtml(line.slice(last));
      return out;
    }
    const hashComments = HASH_COMMENT_LANGS.has(lower);
    const tokenRe = hashComments ? CODE_TOKEN_RE_HASH : CODE_TOKEN_RE_NO_HASH;
    let result = "";
    let lastIdx = 0;
    tokenRe.lastIndex = 0;
    let m;
    while ((m = tokenRe.exec(line)) !== null) {
      if (m.index > lastIdx) {
        result += escapeHtml(line.slice(lastIdx, m.index));
      }
      const tok = m[0];
      let cls = "";
      if (tok.startsWith("//") || tok.startsWith("/*") || hashComments && tok.startsWith("#")) {
        cls = "gh-tok-comment";
      } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith("`")) {
        cls = "gh-tok-string";
      } else if (tok.startsWith("@")) {
        cls = "gh-tok-meta";
      } else if (/^\d/.test(tok)) {
        cls = "gh-tok-num";
      } else if (KEYWORDS.has(tok)) {
        cls = "gh-tok-kw";
      } else if (BUILTIN_TYPES.has(tok) || /^[A-Z][A-Za-z0-9_]*$/.test(tok) && /[a-z]/.test(tok)) {
        cls = "gh-tok-type";
      } else {
        const nextCh = line[tokenRe.lastIndex];
        if (nextCh === "(") cls = "gh-tok-fn";
      }
      result += cls ? `<span class="${cls}">${escapeHtml(tok)}</span>` : escapeHtml(tok);
      lastIdx = tokenRe.lastIndex;
    }
    if (lastIdx < line.length) {
      result += escapeHtml(line.slice(lastIdx));
    }
    return result;
  }
  function highlightCodeLine(line, langHint = "") {
    return highlightLineTokens(line, langHint) || " ";
  }
  function highlightCodeBlock(content, filename) {
    const lang = extFromPath(filename);
    const lines = content.split("\n");
    const isMarkup = MARKUP_LANGS.has(lang);
    const isMd = MD_LANGS.has(lang);
    const blockOpen = isMarkup ? "<!--" : "/*";
    const blockClose = isMarkup ? "-->" : "*/";
    const supportsBlockComments = !isMd && !HASH_COMMENT_LANGS.has(lang);
    let inBlockComment = false;
    const out = new Array(lines.length);
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      if (!supportsBlockComments) {
        out[i] = highlightLineTokens(raw, lang);
        continue;
      }
      if (inBlockComment) {
        const closeIdx = raw.indexOf(blockClose);
        if (closeIdx === -1) {
          out[i] = `<span class="gh-tok-comment">${escapeHtml(raw)}</span>`;
          continue;
        }
        const endPos = closeIdx + blockClose.length;
        const commentPart = `<span class="gh-tok-comment">${escapeHtml(raw.slice(0, endPos))}</span>`;
        const rest = raw.slice(endPos);
        inBlockComment = false;
        const nextOpen = findUnquotedSequence(rest, blockOpen);
        if (nextOpen >= 0 && rest.indexOf(blockClose, nextOpen + blockOpen.length) === -1) {
          inBlockComment = true;
          out[i] = commentPart + highlightLineTokens(rest.slice(0, nextOpen), lang) + `<span class="gh-tok-comment">${escapeHtml(rest.slice(nextOpen))}</span>`;
        } else {
          out[i] = commentPart + highlightLineTokens(rest, lang);
        }
        continue;
      }
      const openIdx = findUnquotedSequence(raw, blockOpen);
      if (openIdx >= 0 && raw.indexOf(blockClose, openIdx + blockOpen.length) === -1) {
        inBlockComment = true;
        out[i] = highlightLineTokens(raw.slice(0, openIdx), lang) + `<span class="gh-tok-comment">${escapeHtml(raw.slice(openIdx))}</span>`;
      } else {
        out[i] = highlightLineTokens(raw, lang);
      }
    }
    return out.join("\n") + (content.endsWith("\n") ? " " : "");
  }
  function findUnquotedSequence(line, seq) {
    let quote = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quote) {
        if (ch === "\\") {
          i++;
          continue;
        }
        if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") {
        quote = ch;
        continue;
      }
      if (ch === "/" && line[i + 1] === "/") return -1;
      if (line.startsWith(seq, i)) return i;
    }
    return -1;
  }
  function extFromPath(filePath) {
    const name = filePath.split("/").pop() || "";
    const idx = name.lastIndexOf(".");
    return idx >= 0 ? name.slice(idx + 1).toLowerCase() : "";
  }
  function renderUnifiedDiffHtml(patch, filename, maxLines = 250, opts = {}) {
    const rows = parseUnifiedPatch(patch);
    if (!rows.length) {
      return `<div class="gh-diff-empty">No text diff available (binary file or large change).</div>`;
    }
    const lang = extFromPath(filename);
    const shown = rows.slice(0, maxLines);
    const htmlRows = shown.map((r) => {
      if (r.kind === "hunk") {
        return `<tr class="gh-diff-hunk"><td class="gh-ln"></td><td class="gh-ln"></td><td class="gh-code">${escapeHtml(r.text)}</td></tr>`;
      }
      const sign = r.kind === "add" ? "+" : r.kind === "del" ? "-" : " ";
      const cls = r.kind === "add" ? "gh-diff-add" : r.kind === "del" ? "gh-diff-del" : "gh-diff-ctx";
      const commentBtn = opts.allowLineComment && r.newLine ? `<button type="button" class="gh-diff-add-comment" data-diff-comment-file="${escapeHtml(filename)}" data-diff-comment-line="${r.newLine}" title="Comment on line ${r.newLine}">+</button>` : "";
      return `<tr class="${cls}"><td class="gh-ln">${r.oldLine ?? ""}</td><td class="gh-ln">${r.newLine ?? ""}</td><td class="gh-code">${commentBtn}<span class="gh-diff-sign">${sign}</span>${highlightCodeLine(r.text, lang)}</td></tr>`;
    }).join("");
    const truncated = rows.length > maxLines ? `<div class="gh-diff-empty">Showing first ${maxLines} of ${rows.length} diff lines.</div>` : "";
    return `<div class="gh-diff-wrap"><table class="gh-diff-table"><tbody>${htmlRows}</tbody></table>${truncated}</div>`;
  }
  function buildLocalUnifiedPatch(original, edited) {
    const normA = original.replace(/\r\n/g, "\n");
    const normB = edited.replace(/\r\n/g, "\n");
    if (normA === normB) return "";
    const a = normA.split("\n");
    const b = normB.split("\n");
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start++;
    let endA = a.length - 1;
    let endB = b.length - 1;
    while (endA >= start && endB >= start && a[endA] === b[endB]) {
      endA--;
      endB--;
    }
    const midA = a.slice(start, endA + 1);
    const midB = b.slice(start, endB + 1);
    const ops = [];
    if (midA.length * midB.length <= 25e4) {
      const m = midA.length;
      const n = midB.length;
      const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
      for (let i2 = m - 1; i2 >= 0; i2--) {
        for (let j2 = n - 1; j2 >= 0; j2--) {
          dp[i2][j2] = midA[i2] === midB[j2] ? dp[i2 + 1][j2 + 1] + 1 : Math.max(dp[i2 + 1][j2], dp[i2][j2 + 1]);
        }
      }
      let i = 0;
      let j = 0;
      while (i < m && j < n) {
        if (midA[i] === midB[j]) {
          ops.push({ kind: "ctx", text: midA[i] });
          i++;
          j++;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
          ops.push({ kind: "del", text: midA[i] });
          i++;
        } else {
          ops.push({ kind: "add", text: midB[j] });
          j++;
        }
      }
      while (i < m) ops.push({ kind: "del", text: midA[i++] });
      while (j < n) ops.push({ kind: "add", text: midB[j++] });
    } else {
      for (const line of midA) ops.push({ kind: "del", text: line });
      for (const line of midB) ops.push({ kind: "add", text: line });
    }
    const ctxBefore = a.slice(Math.max(0, start - 3), start);
    const ctxAfter = a.slice(endA + 1, Math.min(a.length, endA + 4));
    const oldStart = Math.max(1, start - ctxBefore.length + 1);
    const newStart = oldStart;
    const oldCount = ctxBefore.length + midA.length + ctxAfter.length;
    const newCount = ctxBefore.length + midB.length + ctxAfter.length;
    const out = [`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`];
    for (const l of ctxBefore) out.push(` ${l}`);
    for (const op of ops) out.push(`${op.kind === "del" ? "-" : op.kind === "add" ? "+" : " "}${op.text}`);
    for (const l of ctxAfter) out.push(` ${l}`);
    return out.join("\n");
  }
  function renderSplitDiffHtml(patch, filename, maxLines = 250, opts = {}) {
    const rows = parseUnifiedPatch(patch);
    if (!rows.length) {
      return `<div class="gh-diff-empty">No text diff available (binary file or large change).</div>`;
    }
    const lang = extFromPath(filename);
    const shown = rows.slice(0, maxLines);
    const pairs = [];
    let i = 0;
    while (i < shown.length) {
      const cur = shown[i];
      if (cur.kind === "hunk") {
        pairs.push({ kind: "hunk", text: cur.text });
        i++;
      } else if (cur.kind === "ctx") {
        pairs.push({
          kind: "pair",
          leftLine: cur.oldLine,
          leftText: cur.text,
          leftKind: "ctx",
          rightLine: cur.newLine,
          rightText: cur.text,
          rightKind: "ctx"
        });
        i++;
      } else {
        const dels = [];
        const adds = [];
        while (i < shown.length && shown[i].kind === "del") {
          dels.push(shown[i]);
          i++;
        }
        while (i < shown.length && shown[i].kind === "add") {
          adds.push(shown[i]);
          i++;
        }
        const len = Math.max(dels.length, adds.length);
        for (let k = 0; k < len; k++) {
          const d = dels[k];
          const a = adds[k];
          pairs.push({
            kind: "pair",
            leftLine: d ? d.oldLine : null,
            leftText: d ? d.text : "",
            leftKind: d ? "del" : "empty",
            rightLine: a ? a.newLine : null,
            rightText: a ? a.text : "",
            rightKind: a ? "add" : "empty"
          });
        }
      }
    }
    const htmlRows = pairs.map((p) => {
      if (p.kind === "hunk") {
        return `<tr class="gh-diff-hunk"><td colspan="4" class="gh-code">${escapeHtml(p.text)}</td></tr>`;
      }
      const lCls = p.leftKind === "del" ? "gh-diff-del" : p.leftKind === "empty" ? "gh-diff-pad" : "";
      const rCls = p.rightKind === "add" ? "gh-diff-add" : p.rightKind === "empty" ? "gh-diff-pad" : "";
      const commentBtn = opts.allowLineComment && p.rightLine ? `<button type="button" class="gh-diff-add-comment" data-diff-comment-file="${escapeHtml(filename)}" data-diff-comment-line="${p.rightLine}" title="Comment on line ${p.rightLine}">+</button>` : "";
      return `<tr><td class="gh-ln ${lCls}">${p.leftLine ?? ""}</td><td class="gh-code gh-split-cell ${lCls}">${p.leftKind === "empty" ? "" : highlightCodeLine(p.leftText, lang)}</td><td class="gh-ln ${rCls}">${p.rightLine ?? ""}</td><td class="gh-code gh-split-cell ${rCls}">${commentBtn}${p.rightKind === "empty" ? "" : highlightCodeLine(p.rightText, lang)}</td></tr>`;
    }).join("");
    const truncated = rows.length > maxLines ? `<div class="gh-diff-empty">Showing first ${maxLines} of ${rows.length} diff lines.</div>` : "";
    return `<div class="gh-diff-wrap"><table class="gh-diff-table gh-diff-split"><tbody>${htmlRows}</tbody></table>${truncated}</div>`;
  }
  function renderCodeViewerHtml(content, filename, maxLines = 1200, highlightLine = null) {
    const lang = extFromPath(filename);
    const allLines = content.split(/\r?\n/);
    const shown = allLines.slice(0, maxLines);
    const rows = shown.map((line, i) => {
      const ln = i + 1;
      const cls = highlightLine === ln ? ' class="gh-code-hl"' : "";
      return `<tr${cls} data-code-line="${ln}"><td class="gh-ln">${ln}</td><td class="gh-code">${highlightCodeLine(line, lang)}</td></tr>`;
    }).join("");
    const note = allLines.length > maxLines ? `<div class="gh-diff-empty">Showing first ${maxLines} of ${allLines.length} lines.</div>` : "";
    return `<div class="gh-diff-wrap"><table class="gh-diff-table gh-code-table"><tbody>${rows}</tbody></table>${note}</div>`;
  }

  // plugins/github/src/fileIcons.ts
  var SPECIAL_FILENAMES = {
    "package.json": { kind: "package", label: "Package manifest", colour: "#22c55e", glyph: "braces" },
    "package-lock.json": { kind: "lockfile", label: "Lockfile", colour: "#94a3b8", glyph: "lock" },
    "pnpm-lock.yaml": { kind: "lockfile", label: "Lockfile", colour: "#94a3b8", glyph: "lock" },
    "yarn.lock": { kind: "lockfile", label: "Lockfile", colour: "#94a3b8", glyph: "lock" },
    "bun.lock": { kind: "lockfile", label: "Lockfile", colour: "#94a3b8", glyph: "lock" },
    "bun.lockb": { kind: "lockfile", label: "Lockfile", colour: "#94a3b8", glyph: "lock" },
    "cargo.lock": { kind: "lockfile", label: "Lockfile", colour: "#94a3b8", glyph: "lock" },
    "poetry.lock": { kind: "lockfile", label: "Lockfile", colour: "#94a3b8", glyph: "lock" },
    "composer.lock": { kind: "lockfile", label: "Lockfile", colour: "#94a3b8", glyph: "lock" },
    "gemfile.lock": { kind: "lockfile", label: "Lockfile", colour: "#94a3b8", glyph: "lock" },
    "flake.lock": { kind: "lockfile", label: "Lockfile", colour: "#94a3b8", glyph: "lock" },
    "go.sum": { kind: "lockfile", label: "Go checksums", colour: "#94a3b8", glyph: "lock" },
    "go.mod": { kind: "go", label: "Go module", colour: "#06b6d4", badge: "GO" },
    "cargo.toml": { kind: "rust", label: "Cargo manifest", colour: "#ea580c", badge: "RS" },
    "pyproject.toml": { kind: "python", label: "Python project", colour: "#3b82f6", badge: "PY" },
    "requirements.txt": { kind: "python", label: "Python requirements", colour: "#3b82f6", badge: "PY" },
    dockerfile: { kind: "docker", label: "Dockerfile", colour: "#0ea5e9", glyph: "docker" },
    "docker-compose.yml": { kind: "docker", label: "Docker Compose", colour: "#0ea5e9", glyph: "docker" },
    "docker-compose.yaml": { kind: "docker", label: "Docker Compose", colour: "#0ea5e9", glyph: "docker" },
    "compose.yml": { kind: "docker", label: "Docker Compose", colour: "#0ea5e9", glyph: "docker" },
    "compose.yaml": { kind: "docker", label: "Docker Compose", colour: "#0ea5e9", glyph: "docker" },
    ".dockerignore": { kind: "docker", label: "Docker ignore", colour: "#0ea5e9", glyph: "docker" },
    ".gitignore": { kind: "git", label: "Git ignore", colour: "#f05032", glyph: "git" },
    ".gitattributes": { kind: "git", label: "Git attributes", colour: "#f05032", glyph: "git" },
    ".gitmodules": { kind: "git", label: "Git submodules", colour: "#f05032", glyph: "git" },
    ".gitkeep": { kind: "git", label: "Git keep", colour: "#f05032", glyph: "git" },
    ".editorconfig": { kind: "config", label: "EditorConfig", colour: "#94a3b8", glyph: "gear" },
    ".npmrc": { kind: "config", label: "npm config", colour: "#94a3b8", glyph: "gear" },
    ".nvmrc": { kind: "config", label: "Node version", colour: "#22c55e", glyph: "gear" },
    ".node-version": { kind: "config", label: "Node version", colour: "#22c55e", glyph: "gear" },
    makefile: { kind: "build", label: "Makefile", colour: "#f59e0b", glyph: "gear" },
    "cmakelists.txt": { kind: "build", label: "CMake", colour: "#f59e0b", glyph: "gear" },
    justfile: { kind: "build", label: "Justfile", colour: "#f59e0b", glyph: "gear" },
    rakefile: { kind: "ruby", label: "Rakefile", colour: "#e11d48", glyph: "gem" },
    gemfile: { kind: "ruby", label: "Gemfile", colour: "#e11d48", glyph: "gem" },
    "wrangler.toml": { kind: "config", label: "Wrangler config", colour: "#f97316", glyph: "gear" },
    "wrangler.jsonc": { kind: "config", label: "Wrangler config", colour: "#f97316", glyph: "gear" },
    "vercel.json": { kind: "config", label: "Vercel config", colour: "#94a3b8", glyph: "gear" },
    "netlify.toml": { kind: "config", label: "Netlify config", colour: "#14b8a6", glyph: "gear" },
    _headers: { kind: "config", label: "HTTP headers", colour: "#94a3b8", glyph: "gear" },
    _redirects: { kind: "config", label: "HTTP redirects", colour: "#94a3b8", glyph: "gear" }
  };
  var EXTENSION_ICONS = {
    // TypeScript & JavaScript
    ts: { kind: "typescript", label: "TypeScript", colour: "#3b82f6", badge: "TS" },
    mts: { kind: "typescript", label: "TypeScript", colour: "#3b82f6", badge: "TS" },
    cts: { kind: "typescript", label: "TypeScript", colour: "#3b82f6", badge: "TS" },
    tsx: { kind: "tsx", label: "TypeScript JSX", colour: "#38bdf8", glyph: "react" },
    js: { kind: "javascript", label: "JavaScript", colour: "#eab308", badge: "JS" },
    mjs: { kind: "javascript", label: "JavaScript", colour: "#eab308", badge: "JS" },
    cjs: { kind: "javascript", label: "JavaScript", colour: "#eab308", badge: "JS" },
    jsx: { kind: "jsx", label: "JavaScript JSX", colour: "#38bdf8", glyph: "react" },
    // Web
    html: { kind: "html", label: "HTML", colour: "#f97316", glyph: "code" },
    htm: { kind: "html", label: "HTML", colour: "#f97316", glyph: "code" },
    css: { kind: "css", label: "CSS", colour: "#a855f7", glyph: "hash" },
    scss: { kind: "scss", label: "SCSS", colour: "#ec4899", glyph: "hash" },
    sass: { kind: "sass", label: "Sass", colour: "#ec4899", glyph: "hash" },
    less: { kind: "less", label: "Less", colour: "#818cf8", glyph: "hash" },
    vue: { kind: "vue", label: "Vue", colour: "#10b981", glyph: "vue" },
    svelte: { kind: "svelte", label: "Svelte", colour: "#f97316", badge: "SV" },
    astro: { kind: "astro", label: "Astro", colour: "#f97316", badge: "AS" },
    // Backend & systems languages
    py: { kind: "python", label: "Python", colour: "#3b82f6", badge: "PY" },
    pyi: { kind: "python", label: "Python stub", colour: "#3b82f6", badge: "PY" },
    pyw: { kind: "python", label: "Python", colour: "#3b82f6", badge: "PY" },
    ipynb: { kind: "notebook", label: "Jupyter Notebook", colour: "#f97316", badge: "NB" },
    rs: { kind: "rust", label: "Rust", colour: "#ea580c", badge: "RS" },
    go: { kind: "go", label: "Go", colour: "#06b6d4", badge: "GO" },
    c: { kind: "c", label: "C", colour: "#64748b", badge: "C" },
    h: { kind: "c", label: "C header", colour: "#8b5cf6", badge: "H" },
    cpp: { kind: "cpp", label: "C++", colour: "#ec4899", badge: "C+" },
    cc: { kind: "cpp", label: "C++", colour: "#ec4899", badge: "C+" },
    cxx: { kind: "cpp", label: "C++", colour: "#ec4899", badge: "C+" },
    hpp: { kind: "cpp", label: "C++ header", colour: "#ec4899", badge: "H+" },
    hh: { kind: "cpp", label: "C++ header", colour: "#ec4899", badge: "H+" },
    cs: { kind: "csharp", label: "C#", colour: "#22c55e", badge: "C#" },
    java: { kind: "java", label: "Java", colour: "#f97316", badge: "JV" },
    kt: { kind: "kotlin", label: "Kotlin", colour: "#a855f7", badge: "KT" },
    kts: { kind: "kotlin", label: "Kotlin script", colour: "#a855f7", badge: "KT" },
    swift: { kind: "swift", label: "Swift", colour: "#f97316", badge: "SW" },
    rb: { kind: "ruby", label: "Ruby", colour: "#e11d48", glyph: "gem" },
    erb: { kind: "ruby", label: "ERB template", colour: "#e11d48", glyph: "gem" },
    php: { kind: "php", label: "PHP", colour: "#6366f1", badge: "PH" },
    dart: { kind: "dart", label: "Dart", colour: "#06b6d4", badge: "DT" },
    zig: { kind: "zig", label: "Zig", colour: "#f59e0b", badge: "ZG" },
    lua: { kind: "lua", label: "Lua", colour: "#3b82f6", badge: "LU" },
    r: { kind: "r", label: "R", colour: "#3b82f6", badge: "R" },
    ex: { kind: "elixir", label: "Elixir", colour: "#a855f7", badge: "EX" },
    exs: { kind: "elixir", label: "Elixir script", colour: "#a855f7", badge: "EX" },
    scala: { kind: "scala", label: "Scala", colour: "#ef4444", badge: "SC" },
    // Data, query & config
    json: { kind: "json", label: "JSON", colour: "#f59e0b", glyph: "braces" },
    jsonc: { kind: "json", label: "JSON with Comments", colour: "#f59e0b", glyph: "braces" },
    json5: { kind: "json", label: "JSON5", colour: "#f59e0b", glyph: "braces" },
    yml: { kind: "yaml", label: "YAML", colour: "#ef4444", glyph: "list" },
    yaml: { kind: "yaml", label: "YAML", colour: "#ef4444", glyph: "list" },
    toml: { kind: "toml", label: "TOML", colour: "#94a3b8", glyph: "gear" },
    ini: { kind: "config", label: "INI config", colour: "#94a3b8", glyph: "gear" },
    conf: { kind: "config", label: "Config", colour: "#94a3b8", glyph: "gear" },
    cfg: { kind: "config", label: "Config", colour: "#94a3b8", glyph: "gear" },
    properties: { kind: "config", label: "Properties", colour: "#94a3b8", glyph: "gear" },
    xml: { kind: "xml", label: "XML", colour: "#f97316", glyph: "code" },
    plist: { kind: "xml", label: "Property list", colour: "#f97316", glyph: "code" },
    sql: { kind: "sql", label: "SQL", colour: "#f59e0b", glyph: "database" },
    sqlite: { kind: "database", label: "SQLite", colour: "#f59e0b", glyph: "database" },
    db: { kind: "database", label: "Database", colour: "#f59e0b", glyph: "database" },
    graphql: { kind: "graphql", label: "GraphQL", colour: "#ec4899", glyph: "hex" },
    gql: { kind: "graphql", label: "GraphQL", colour: "#ec4899", glyph: "hex" },
    prisma: { kind: "prisma", label: "Prisma schema", colour: "#14b8a6", glyph: "database" },
    csv: { kind: "csv", label: "CSV", colour: "#22c55e", glyph: "table" },
    tsv: { kind: "tsv", label: "TSV", colour: "#22c55e", glyph: "table" },
    // Shell & scripts
    sh: { kind: "shell", label: "Shell script", colour: "#22c55e", glyph: "terminal" },
    bash: { kind: "shell", label: "Bash script", colour: "#22c55e", glyph: "terminal" },
    zsh: { kind: "shell", label: "Zsh script", colour: "#22c55e", glyph: "terminal" },
    fish: { kind: "shell", label: "Fish script", colour: "#22c55e", glyph: "terminal" },
    ps1: { kind: "shell", label: "PowerShell", colour: "#3b82f6", glyph: "terminal" },
    bat: { kind: "shell", label: "Batch script", colour: "#22c55e", glyph: "terminal" },
    cmd: { kind: "shell", label: "Command script", colour: "#22c55e", glyph: "terminal" },
    // Docs & text
    md: { kind: "markdown", label: "Markdown", colour: "#38bdf8", glyph: "markdown" },
    mdx: { kind: "markdown", label: "MDX", colour: "#38bdf8", glyph: "markdown" },
    markdown: { kind: "markdown", label: "Markdown", colour: "#38bdf8", glyph: "markdown" },
    txt: { kind: "text", label: "Plain text", colour: "#94a3b8", glyph: "text" },
    log: { kind: "text", label: "Log file", colour: "#94a3b8", glyph: "text" },
    rst: { kind: "text", label: "reStructuredText", colour: "#94a3b8", glyph: "text" },
    adoc: { kind: "text", label: "AsciiDoc", colour: "#94a3b8", glyph: "text" },
    pdf: { kind: "pdf", label: "PDF document", colour: "#ef4444", glyph: "pdf" },
    // Images, media, fonts & archives
    png: { kind: "image", label: "PNG image", colour: "#10b981", glyph: "image" },
    jpg: { kind: "image", label: "JPEG image", colour: "#10b981", glyph: "image" },
    jpeg: { kind: "image", label: "JPEG image", colour: "#10b981", glyph: "image" },
    gif: { kind: "image", label: "GIF image", colour: "#10b981", glyph: "image" },
    webp: { kind: "image", label: "WebP image", colour: "#10b981", glyph: "image" },
    ico: { kind: "image", label: "Icon", colour: "#10b981", glyph: "image" },
    avif: { kind: "image", label: "AVIF image", colour: "#10b981", glyph: "image" },
    bmp: { kind: "image", label: "Bitmap image", colour: "#10b981", glyph: "image" },
    svg: { kind: "svg", label: "SVG vector", colour: "#f59e0b", glyph: "vector" },
    mp4: { kind: "media", label: "Video", colour: "#a855f7", glyph: "media" },
    webm: { kind: "media", label: "Video", colour: "#a855f7", glyph: "media" },
    mov: { kind: "media", label: "Video", colour: "#a855f7", glyph: "media" },
    mp3: { kind: "media", label: "Audio", colour: "#a855f7", glyph: "media" },
    wav: { kind: "media", label: "Audio", colour: "#a855f7", glyph: "media" },
    ogg: { kind: "media", label: "Audio", colour: "#a855f7", glyph: "media" },
    woff: { kind: "font", label: "Web font", colour: "#ec4899", glyph: "font" },
    woff2: { kind: "font", label: "Web font", colour: "#ec4899", glyph: "font" },
    ttf: { kind: "font", label: "Font", colour: "#ec4899", glyph: "font" },
    otf: { kind: "font", label: "Font", colour: "#ec4899", glyph: "font" },
    eot: { kind: "font", label: "Font", colour: "#ec4899", glyph: "font" },
    zip: { kind: "archive", label: "Archive", colour: "#f59e0b", glyph: "archive" },
    tar: { kind: "archive", label: "Archive", colour: "#f59e0b", glyph: "archive" },
    gz: { kind: "archive", label: "Archive", colour: "#f59e0b", glyph: "archive" },
    tgz: { kind: "archive", label: "Archive", colour: "#f59e0b", glyph: "archive" },
    "7z": { kind: "archive", label: "Archive", colour: "#f59e0b", glyph: "archive" },
    rar: { kind: "archive", label: "Archive", colour: "#f59e0b", glyph: "archive" },
    wasm: { kind: "wasm", label: "WebAssembly", colour: "#6366f1", glyph: "archive" },
    lock: { kind: "lockfile", label: "Lockfile", colour: "#94a3b8", glyph: "lock" }
  };
  var DEFAULT_FILE_ICON = {
    kind: "file",
    label: "File",
    colour: "#94a3b8",
    glyph: "file"
  };
  var FOLDER_COLOURS = {
    ".github": "#8b5cf6",
    src: "#3b82f6",
    source: "#3b82f6",
    lib: "#3b82f6",
    packages: "#3b82f6",
    components: "#0ea5e9",
    test: "#10b981",
    tests: "#10b981",
    __tests__: "#10b981",
    spec: "#10b981",
    docs: "#38bdf8",
    doc: "#38bdf8",
    public: "#14b8a6",
    static: "#14b8a6",
    assets: "#14b8a6",
    images: "#14b8a6",
    scripts: "#22c55e",
    tools: "#22c55e",
    bin: "#22c55e",
    config: "#94a3b8",
    ".vscode": "#3b82f6",
    dist: "#f59e0b",
    build: "#f59e0b"
  };
  function resolveFileIcon(filePath) {
    const clean = String(filePath || "").trim();
    const base = (clean.split("/").pop() || clean).toLowerCase();
    if (!base) return DEFAULT_FILE_ICON;
    if (SPECIAL_FILENAMES[base]) return SPECIAL_FILENAMES[base];
    if (base === ".env" || base.startsWith(".env.")) {
      return { kind: "env", label: "Environment file", colour: "#eab308", glyph: "key" };
    }
    if (base.startsWith("readme")) {
      return { kind: "readme", label: "README", colour: "#3b82f6", glyph: "book" };
    }
    if (base.startsWith("license") || base.startsWith("licence") || base.startsWith("copying")) {
      return { kind: "licence", label: "Licence", colour: "#a855f7", glyph: "scale" };
    }
    if (base.startsWith("changelog") || base === "history.md") {
      return { kind: "changelog", label: "Changelog", colour: "#14b8a6", glyph: "list" };
    }
    if (base.startsWith("dockerfile.")) {
      return { kind: "docker", label: "Dockerfile", colour: "#0ea5e9", glyph: "docker" };
    }
    if (base.endsWith(".d.ts") || base.endsWith(".d.mts") || base.endsWith(".d.cts")) {
      return { kind: "dts", label: "TypeScript declarations", colour: "#60a5fa", badge: "dT" };
    }
    if (base.startsWith("tsconfig") && base.endsWith(".json")) {
      return { kind: "tsconfig", label: "TypeScript config", colour: "#3b82f6", glyph: "gear" };
    }
    if (base.startsWith("jsconfig") && base.endsWith(".json")) {
      return { kind: "jsconfig", label: "JavaScript config", colour: "#eab308", glyph: "gear" };
    }
    if (/^(?:vite|vitest|webpack|rollup|esbuild|babel|postcss|tailwind|eslint|prettier|jest|playwright)\.config\./.test(base) || base.startsWith(".eslintrc") || base.startsWith(".prettierrc") || base.startsWith(".babelrc")) {
      return { kind: "config", label: "Tooling config", colour: "#94a3b8", glyph: "gear" };
    }
    const dotIdx = base.lastIndexOf(".");
    if (dotIdx > 0 && dotIdx < base.length - 1) {
      const ext = base.slice(dotIdx + 1);
      if (EXTENSION_ICONS[ext]) return EXTENSION_ICONS[ext];
    }
    return DEFAULT_FILE_ICON;
  }
  var GLYPH_PATHS = {
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
    code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/><line x1="14" y1="4" x2="10" y2="20"/>',
    braces: '<path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1"/><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"/>',
    hash: '<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>',
    markdown: '<rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="M6.5 15V9l2.75 3.25L12 9v6"/><path d="M16.5 9v6"/><polyline points="14.5 13 16.5 15 18.5 13"/>',
    terminal: '<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><polyline points="7 10 10 12.5 7 15"/><line x1="12.5" y1="15" x2="16.5" y2="15"/>',
    database: '<ellipse cx="12" cy="5.5" rx="7.5" ry="3"/><path d="M4.5 5.5v13c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-13"/><path d="M4.5 12c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5" fill="currentColor" stroke="none"/><path d="m21 15-4.5-4.5a2 2 0 0 0-2.83 0L6 18.2"/>',
    vector: '<polygon points="12 3 21 19 3 19"/><circle cx="12" cy="3" r="1.5" fill="currentColor" stroke="none"/><circle cx="21" cy="19" r="1.5" fill="currentColor" stroke="none"/><circle cx="3" cy="19" r="1.5" fill="currentColor" stroke="none"/>',
    media: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><polygon points="10 8.5 16 12 10 15.5 10 8.5" fill="currentColor" stroke="none"/>',
    font: '<path d="M4 20 9.5 6 15 20"/><line x1="6" y1="15.5" x2="13" y2="15.5"/><path d="M17 12.5c1.5-1 3.5-.5 3.5 1.5V20"/><path d="M20.5 16.5c-2 0-3.5.7-3.5 2s1.2 1.8 2.3 1.5"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"/><line x1="10" y1="13.5" x2="14" y2="13.5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8.5-8.5"/><path d="m16 7 2.5 2.5"/><path d="m18.5 4.5 2 2"/>',
    git: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><line x1="6" y1="8.5" x2="6" y2="15.5"/><path d="M18 8.5c0 4-12 2.5-12 7"/>',
    docker: '<rect x="3" y="10" width="18" height="9" rx="2"/><rect x="6" y="5" width="4" height="5" rx="0.8"/><rect x="11" y="5" width="4" height="5" rx="0.8"/><line x1="8" y1="14.5" x2="16" y2="14.5"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    scale: '<path d="M12 3v18"/><path d="M5 7h14"/><path d="M3 14l2-7 2 7a2 2 0 0 1-4 0z"/><path d="M17 14l2-7 2 7a2 2 0 0 1-4 0z"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9.5" x2="21" y2="9.5"/><line x1="3" y1="14.5" x2="21" y2="14.5"/><line x1="9.5" y1="9.5" x2="9.5" y2="20"/>',
    list: '<line x1="8" y1="6.5" x2="20" y2="6.5"/><line x1="8" y1="12" x2="20" y2="12"/><line x1="8" y1="17.5" x2="20" y2="17.5"/><circle cx="4.5" cy="6.5" r="1" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4.5" cy="17.5" r="1" fill="currentColor" stroke="none"/>',
    text: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>',
    gem: '<polygon points="6 4 18 4 22 10 12 21 2 10"/><line x1="2" y1="10" x2="22" y2="10"/><polyline points="12 4 8.5 10 12 21 15.5 10 12 4"/>',
    hex: '<polygon points="12 2.5 20.5 7.25 20.5 16.75 12 21.5 3.5 16.75 3.5 7.25"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>',
    react: '<circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="9" ry="3.8"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(120 12 12)"/>',
    vue: '<polygon points="2.5 4.5 12 20.5 21.5 4.5 17.5 4.5 12 13.8 6.5 4.5"/>',
    pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M8 15.5h2.2a1.3 1.3 0 0 0 0-2.6H8v5"/>'
  };
  function renderFileIcon(filePath, size = 15) {
    const desc = resolveFileIcon(filePath);
    const title = escapeHtml(desc.label);
    if (desc.badge) {
      const fontSize = desc.badge.length === 1 ? 12 : 9.5;
      return `<svg class="gh-ico gh-file-ico" width="${size}" height="${size}" viewBox="0 0 24 24" style="color:${desc.colour}" role="img" aria-label="${title}" data-file-kind="${escapeHtml(desc.kind)}"><title>${title}</title><rect x="2.25" y="2.25" width="19.5" height="19.5" rx="4.5" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.6"/><text x="12" y="15.7" text-anchor="middle" fill="currentColor" stroke="none" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="${fontSize}" font-weight="700">${escapeHtml(desc.badge)}</text></svg>`;
    }
    const paths = GLYPH_PATHS[desc.glyph || "file"] || GLYPH_PATHS.file;
    return `<svg class="gh-ico gh-file-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" style="color:${desc.colour}" role="img" aria-label="${title}" data-file-kind="${escapeHtml(desc.kind)}"><title>${title}</title>${paths}</svg>`;
  }
  function renderFolderIcon(dirName, size = 15) {
    const clean = String(dirName || "").trim().split("/").pop()?.toLowerCase() || "";
    const colour = FOLDER_COLOURS[clean] || "#60a5fa";
    return `<svg class="gh-ico gh-folder-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" style="color:${colour}" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`;
  }

  // plugins/github/src/gitGraph.ts
  var GRAPH_LANE_COLOURS = [
    "#159a5f",
    "#2563eb",
    "#d97706",
    "#9333ea",
    "#0891b2",
    "#e11d48",
    "#4f46e5",
    "#65a30d"
  ];
  function commitTimestamp(c) {
    const iso = c.commit?.committer?.date || c.commit?.author?.date || "";
    const ts = Date.parse(iso);
    return Number.isFinite(ts) ? ts : 0;
  }
  function mergeBranchCommits(commitLists, maxCommits = 120) {
    const bySha = /* @__PURE__ */ new Map();
    for (const list of commitLists) {
      for (const c of list) {
        if (c?.sha && !bySha.has(c.sha)) {
          bySha.set(c.sha, c);
        }
      }
    }
    const all = [...bySha.values()];
    if (all.length <= 1) return all;
    const inDegree = /* @__PURE__ */ new Map();
    const childrenMap = /* @__PURE__ */ new Map();
    for (const c of all) {
      inDegree.set(c.sha, 0);
      childrenMap.set(c.sha, []);
    }
    for (const c of all) {
      for (const p of c.parents || []) {
        if (bySha.has(p.sha)) {
          inDegree.set(p.sha, (inDegree.get(p.sha) || 0) + 1);
          childrenMap.get(c.sha).push(p.sha);
        }
      }
    }
    const ready = [];
    for (const c of all) {
      if ((inDegree.get(c.sha) || 0) === 0) ready.push(c);
    }
    const sortReady = () => ready.sort((a, b) => commitTimestamp(b) - commitTimestamp(a));
    sortReady();
    const ordered = [];
    const visited = /* @__PURE__ */ new Set();
    while (ready.length > 0 && ordered.length < maxCommits) {
      const next = ready.shift();
      if (visited.has(next.sha)) continue;
      visited.add(next.sha);
      ordered.push(next);
      for (const parentSha of childrenMap.get(next.sha) || []) {
        const deg = (inDegree.get(parentSha) || 1) - 1;
        inDegree.set(parentSha, deg);
        if (deg === 0 && !visited.has(parentSha)) {
          const parent = bySha.get(parentSha);
          if (parent) {
            ready.push(parent);
            sortReady();
          }
        }
      }
    }
    if (ordered.length < Math.min(all.length, maxCommits)) {
      const rest = all.filter((c) => !visited.has(c.sha)).sort((a, b) => commitTimestamp(b) - commitTimestamp(a));
      for (const c of rest) {
        if (ordered.length >= maxCommits) break;
        ordered.push(c);
      }
    }
    return ordered;
  }
  function buildGitGraph(commits, branches = [], tags = [], defaultBranch = "main") {
    const refsBySha = /* @__PURE__ */ new Map();
    const addRef = (sha, badge) => {
      const arr = refsBySha.get(sha) || [];
      arr.push(badge);
      refsBySha.set(sha, arr);
    };
    for (const b of branches) {
      if (!b?.commit?.sha) continue;
      addRef(b.commit.sha, {
        kind: b.name === defaultBranch ? "head" : "branch",
        name: b.name
      });
    }
    for (const t of tags) {
      if (!t?.commit?.sha) continue;
      addRef(t.commit.sha, { kind: "tag", name: t.name });
    }
    let lanes = [];
    let nextColorIdx = 0;
    const pickColor = () => GRAPH_LANE_COLOURS[nextColorIdx++ % GRAPH_LANE_COLOURS.length];
    const firstEmptyLane = (arr) => {
      const idx = arr.findIndex((x) => x === null);
      return idx >= 0 ? idx : arr.length;
    };
    const rows = [];
    let globalMaxLanes = 1;
    for (const commit of commits) {
      const sha = commit.sha;
      const edges = [];
      const matchingIndices = [];
      for (let i = 0; i < lanes.length; i++) {
        if (lanes[i]?.sha === sha) matchingIndices.push(i);
      }
      let lane;
      let color;
      if (matchingIndices.length > 0) {
        lane = matchingIndices[0];
        color = lanes[lane].color;
        for (const idx of matchingIndices) {
          edges.push({ fromLane: idx, toLane: lane, color: lanes[idx].color, segment: "top" });
        }
      } else {
        lane = firstEmptyLane(lanes);
        color = pickColor();
        if (lane === lanes.length) lanes.push({ sha, color });
        else lanes[lane] = { sha, color };
      }
      const nextLanes = lanes.map((x) => x ? { ...x } : null);
      for (let k = 1; k < matchingIndices.length; k++) {
        nextLanes[matchingIndices[k]] = null;
      }
      for (let i = 0; i < lanes.length; i++) {
        if (lanes[i] && lanes[i].sha !== sha) {
          edges.push({ fromLane: i, toLane: i, color: lanes[i].color, segment: "pass" });
        }
      }
      const parents = (commit.parents || []).map((p) => p.sha).filter(Boolean);
      if (parents.length === 0) {
        nextLanes[lane] = null;
      } else {
        const firstParent = parents[0];
        const existingFirst = nextLanes.findIndex((l, idx) => idx !== lane && l?.sha === firstParent);
        if (existingFirst >= 0) {
          edges.push({ fromLane: lane, toLane: existingFirst, color, segment: "bottom" });
          nextLanes[lane] = null;
        } else {
          nextLanes[lane] = { sha: firstParent, color };
          edges.push({ fromLane: lane, toLane: lane, color, segment: "bottom" });
        }
        for (let pIdx = 1; pIdx < parents.length; pIdx++) {
          const parentSha = parents[pIdx];
          const existing = nextLanes.findIndex((l) => l?.sha === parentSha);
          if (existing >= 0) {
            edges.push({ fromLane: lane, toLane: existing, color: nextLanes[existing].color, segment: "bottom" });
          } else {
            const newLane = firstEmptyLane(nextLanes);
            const pColor = pickColor();
            if (newLane === nextLanes.length) nextLanes.push({ sha: parentSha, color: pColor });
            else nextLanes[newLane] = { sha: parentSha, color: pColor };
            edges.push({ fromLane: lane, toLane: newLane, color: pColor, segment: "bottom" });
          }
        }
      }
      while (nextLanes.length > 0 && nextLanes[nextLanes.length - 1] === null) {
        nextLanes.pop();
      }
      const rowLanes = Math.max(lanes.length, nextLanes.length, lane + 1);
      if (rowLanes > globalMaxLanes) globalMaxLanes = rowLanes;
      rows.push({
        commit,
        lane,
        color,
        isMerge: parents.length > 1,
        refs: refsBySha.get(sha) || [],
        edges,
        maxLanes: rowLanes
      });
      lanes = nextLanes;
    }
    const capped = Math.min(globalMaxLanes, 14);
    for (const r of rows) {
      r.maxLanes = capped;
    }
    return rows;
  }
  function renderGraphRowSvg(row, rowHeight = 40, laneStep = 14) {
    const padX = 10;
    const maxIdx = Math.max(0, Math.min(row.maxLanes, 14) - 1);
    const width = Math.max(28, padX * 2 + maxIdx * laneStep);
    const midY = rowHeight / 2;
    const xOf = (l) => padX + Math.min(l, maxIdx) * laneStep;
    const paths = [];
    for (const e of row.edges) {
      const x1 = xOf(e.fromLane);
      const x2 = xOf(e.toLane);
      if (e.segment === "pass") {
        paths.push(`<line x1="${x1}" y1="0" x2="${x2}" y2="${rowHeight}" stroke="${e.color}" stroke-width="2" stroke-opacity="0.85" />`);
      } else if (e.segment === "top") {
        if (x1 === x2) {
          paths.push(`<line x1="${x1}" y1="0" x2="${x2}" y2="${midY}" stroke="${e.color}" stroke-width="2" />`);
        } else {
          paths.push(`<path d="M ${x1} 0 C ${x1} ${midY * 0.65}, ${x2} ${midY * 0.35}, ${x2} ${midY}" fill="none" stroke="${e.color}" stroke-width="2" />`);
        }
      } else if (e.segment === "bottom") {
        if (x1 === x2) {
          paths.push(`<line x1="${x1}" y1="${midY}" x2="${x2}" y2="${rowHeight}" stroke="${e.color}" stroke-width="2" />`);
        } else {
          const yCtrl1 = midY + (rowHeight - midY) * 0.45;
          const yCtrl2 = midY + (rowHeight - midY) * 0.65;
          paths.push(`<path d="M ${x1} ${midY} C ${x1} ${yCtrl1}, ${x2} ${yCtrl2}, ${x2} ${rowHeight}" fill="none" stroke="${e.color}" stroke-width="2" />`);
        }
      }
    }
    const cx = xOf(row.lane);
    const node = row.isMerge ? `<circle cx="${cx}" cy="${midY}" r="4.5" fill="var(--taro-surface)" stroke="${row.color}" stroke-width="2.2" />` : `<circle cx="${cx}" cy="${midY}" r="3.8" fill="${row.color}" stroke="var(--taro-surface)" stroke-width="1.5" />`;
    return `<svg class="gh-graph-svg" width="${width}" height="${rowHeight}" viewBox="0 0 ${width} ${rowHeight}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${paths.join("")}${node}</svg>`;
  }
  function renderRefBadges(refs) {
    if (!refs.length) return "";
    return refs.map((r) => {
      const cls = r.kind === "head" ? "gh-ref gh-ref-head" : r.kind === "tag" ? "gh-ref gh-ref-tag" : "gh-ref gh-ref-branch";
      return `<span class="${cls}">${escapeHtml(r.name)}</span>`;
    }).join("");
  }

  // plugins/github/src/logFormat.ts
  var MAX_SCAN_CHARS = 75e4;
  function stripAnsi(raw) {
    return String(raw || "").replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g, "").replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, "").replace(/\r/g, "");
  }
  var ISO_PREFIX_RE = /^(\d{4}-\d{2}-\d{2}T(\d{2}:\d{2}:\d{2})(?:\.\d+)?Z)\s?(.*)$/;
  var ERROR_LINE_RE = /(^##\[error\]|\bFAIL\b|\bAssertionError\b|\berror TS\d+:|\bTypeError:|\bReferenceError:|\bSyntaxError:|Process completed with exit code [1-9]|npm ERR!|\bERR_ASSERTION\b|\bException:|^\s*ERROR[:\s])/i;
  var WARN_LINE_RE = /(^##\[warning\]|^\s*WARN(?:ING)?[:\s])/;
  function parseWorkflowJobLogs(raw, maxLines = 360) {
    const input = String(raw || "");
    let sliced = input;
    let preTruncated = false;
    if (input.length > MAX_SCAN_CHARS) {
      preTruncated = true;
      const tail = input.slice(-MAX_SCAN_CHARS);
      const nl = tail.indexOf("\n");
      sliced = nl >= 0 ? tail.slice(nl + 1) : tail;
    }
    const cleaned = stripAnsi(sliced);
    const rawLines = cleaned.split("\n");
    if (rawLines.length > 1 && rawLines[rawLines.length - 1] === "") rawLines.pop();
    const totalLines = rawLines.length;
    const parsedAll = [];
    let errorCount = 0;
    let firstErrorIdx = -1;
    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i];
      const m = ISO_PREFIX_RE.exec(line);
      const ts = m ? m[2] : "";
      const rawText = m ? m[3] : line;
      if (rawText === "##[endgroup]") continue;
      let level = "normal";
      let text = rawText;
      if (rawText.startsWith("##[group]")) {
        level = "group";
        text = rawText.slice("##[group]".length);
      } else if (rawText.startsWith("##[command]")) {
        level = "group";
        text = `$ ${rawText.slice("##[command]".length)}`;
      } else if (ERROR_LINE_RE.test(rawText) && !/\b0\s+errors?\b/i.test(rawText)) {
        level = "error";
        text = rawText.replace(/^##\[error\]/, "");
      } else if (WARN_LINE_RE.test(rawText)) {
        level = "warn";
        text = rawText.replace(/^##\[warning\]/, "");
      }
      const idx = parsedAll.length;
      parsedAll.push({ lineNo: i + 1, ts, text, level });
      if (level === "error") {
        errorCount++;
        if (firstErrorIdx === -1) firstErrorIdx = idx;
      }
    }
    let lines = parsedAll;
    let truncated = preTruncated;
    if (parsedAll.length > maxLines) {
      truncated = true;
      const tailCount = Math.floor(maxLines * 0.65);
      const tailStart = parsedAll.length - tailCount;
      if (firstErrorIdx >= 0 && firstErrorIdx < tailStart) {
        const errWinStart = Math.max(0, firstErrorIdx - 12);
        const errWinEnd = Math.min(tailStart, errWinStart + (maxLines - tailCount));
        const out = [];
        if (errWinStart > 0) {
          out.push({
            lineNo: -1,
            ts: "",
            text: `... ${errWinStart} earlier line(s) omitted ...`,
            level: "group"
          });
        }
        out.push(...parsedAll.slice(errWinStart, errWinEnd));
        const middleGap = tailStart - errWinEnd;
        if (middleGap > 0) {
          out.push({
            lineNo: -1,
            ts: "",
            text: `... ${middleGap} intermediate line(s) omitted ...`,
            level: "group"
          });
        }
        out.push(...parsedAll.slice(tailStart));
        lines = out;
      } else {
        const omitted = parsedAll.length - maxLines;
        lines = [
          {
            lineNo: -1,
            ts: "",
            text: `... ${omitted} earlier line(s) omitted ...`,
            level: "group"
          },
          ...parsedAll.slice(parsedAll.length - maxLines)
        ];
      }
    } else if (preTruncated && parsedAll.length > 0) {
      lines = [
        {
          lineNo: -1,
          ts: "",
          text: "... earlier log output truncated for performance ...",
          level: "group"
        },
        ...parsedAll
      ];
    }
    return {
      lines,
      totalLines,
      truncated,
      errorCount,
      firstErrorLineNo: firstErrorIdx >= 0 ? parsedAll[firstErrorIdx].lineNo : null
    };
  }
  function renderJobLogsHtml(raw, jobId) {
    const parsed = parseWorkflowJobLogs(raw);
    if (!parsed.lines.length) {
      return `<div class="gh-log-box"><div class="taro-muted gh-small">No log output available for this job.</div></div>`;
    }
    const rows = parsed.lines.map((l) => {
      if (l.lineNo === -1) {
        return `<div class="gh-log-gap">${escapeHtml(l.text)}</div>`;
      }
      const cls = l.level === "error" ? "gh-log-line is-error" : l.level === "warn" ? "gh-log-line is-warn" : l.level === "group" ? "gh-log-line is-group" : "gh-log-line";
      return `<div class="${cls}" data-log-line="${l.lineNo}"><span class="gh-log-ln">${l.lineNo}</span><span class="gh-log-ts">${escapeHtml(l.ts)}</span><span class="gh-log-txt">${escapeHtml(l.text)}</span></div>`;
    }).join("");
    return `
    <div class="gh-log-box" data-log-job="${jobId}">
      <div class="gh-log-head">
        <span class="gh-small taro-muted">
          ${parsed.totalLines.toLocaleString()} lines${parsed.truncated ? " (showing error context + tail)" : ""}${parsed.errorCount ? ` · <strong class="gh-del">${parsed.errorCount} error line(s)</strong>` : ""}
        </span>
        <div class="gh-row-inline">
          ${parsed.firstErrorLineNo ? `<button type="button" class="taro-btn gh-btn-xs" data-log-jump-err="${jobId}" data-err-line="${parsed.firstErrorLineNo}">Jump to error</button>` : ""}
          <button type="button" class="taro-btn gh-btn-xs" data-log-copy="${jobId}">Copy log</button>
          <button type="button" class="taro-btn gh-btn-xs" data-log-close="${jobId}">Hide</button>
        </div>
      </div>
      <div class="gh-log-scroll">${rows}</div>
    </div>
  `;
  }
  function findFirstMatchingLine(content, query) {
    const q = query.trim().toLowerCase();
    if (!q || !content) return null;
    const lines = content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].toLowerCase().includes(q)) return i + 1;
    }
    const firstWord = q.split(/\s+/).find((w) => w.length >= 2);
    if (firstWord) {
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].toLowerCase().includes(firstWord)) return i + 1;
      }
    }
    return null;
  }

  // plugins/github/src/markdown.ts
  var ALLOWED_HTML_TAGS = /* @__PURE__ */ new Set([
    "a",
    "b",
    "blockquote",
    "br",
    "center",
    "code",
    "dd",
    "del",
    "details",
    "div",
    "dl",
    "dt",
    "em",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "hr",
    "i",
    "img",
    "kbd",
    "li",
    "ol",
    "p",
    "picture",
    "pre",
    "s",
    "small",
    "span",
    "strong",
    "sub",
    "summary",
    "sup",
    "table",
    "tbody",
    "td",
    "th",
    "thead",
    "tr",
    "u",
    "ul"
  ]);
  var VOID_TAGS = /* @__PURE__ */ new Set(["br", "hr", "img"]);
  var STRIP_CONTENT_TAGS = /* @__PURE__ */ new Set(["script", "style", "iframe", "object", "embed", "svg", "noscript"]);
  function decodeHtmlEntities(raw) {
    return raw.replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 1114111 ? String.fromCodePoint(cp) : "";
    }).replace(/&#(\d+);/g, (_m, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 1114111 ? String.fromCodePoint(cp) : "";
    }).replace(/&amp;/gi, "&");
  }
  function parseHtmlAttrs(rawAttrs) {
    const attrs = {};
    const re = /([a-zA-Z][a-zA-Z0-9:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let m;
    while ((m = re.exec(rawAttrs)) !== null) {
      const key = m[1].toLowerCase();
      const val = m[2] ?? m[3] ?? m[4] ?? "";
      attrs[key] = decodeHtmlEntities(val);
    }
    return attrs;
  }
  function isRelativeRepoImage(src) {
    const s = src.trim();
    if (!s || s.startsWith("//") || /^(?:https?:|data:|javascript:|mailto:|#)/i.test(s)) return false;
    return /\.(?:png|jpe?g|gif|webp|svg|ico)(?:[?#].*)?$/i.test(s);
  }
  function renderImageToken(srcRaw, altRaw, widthRaw, heightRaw, insideLink = false) {
    const src = srcRaw.trim();
    const alt = altRaw.trim() || "Image";
    const wNum = widthRaw ? Number(String(widthRaw).replace(/px$/i, "")) : NaN;
    const hNum = heightRaw ? Number(String(heightRaw).replace(/px$/i, "")) : NaN;
    const wAttr = Number.isFinite(wNum) && wNum > 0 && wNum <= 1200 ? ` data-img-width="${Math.round(wNum)}"` : "";
    const hAttr = Number.isFinite(hNum) && hNum > 0 && hNum <= 1200 ? ` data-img-height="${Math.round(hNum)}"` : "";
    if (isRelativeRepoImage(src)) {
      const cleanPath = src.startsWith("./") ? src.slice(2) : src;
      return `<span class="gh-repo-img-slot" data-repo-img="${escapeHtml(cleanPath)}" data-img-alt="${escapeHtml(alt)}"${wAttr}${hAttr}>${escapeHtml(alt)}</span>`;
    }
    if (!insideLink && isSafeHttpsUrl(src)) {
      return `<a href="#" class="gh-ext-link gh-img-badge" data-ext-url="${escapeHtml(src)}">[img: ${escapeHtml(alt)}]</a>`;
    }
    return `<span class="gh-img-badge">[img: ${escapeHtml(alt)}]</span>`;
  }
  function renderSanitisedHtmlTag(rawTag, stack) {
    if (rawTag.startsWith("<!--")) return "";
    const m = /^<\s*(\/)?\s*([a-zA-Z0-9]+)([\s\S]*?)(\/)?\s*>$/.exec(rawTag);
    if (!m) return escapeHtml(rawTag);
    const isClose = Boolean(m[1]);
    const tag = m[2].toLowerCase();
    const attrStr = m[3] || "";
    const isSelfClosing = Boolean(m[4]);
    if (tag === "source") return "";
    if (!ALLOWED_HTML_TAGS.has(tag)) return "";
    if (isClose) {
      if (VOID_TAGS.has(tag)) return "";
      let idx = -1;
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].sourceTag === tag) {
          idx = i;
          break;
        }
      }
      if (idx === -1) return "";
      let closed = "";
      while (stack.length > idx) {
        const top = stack.pop();
        closed += `</${top.emitTag}>`;
      }
      return closed;
    }
    const attrs = parseHtmlAttrs(attrStr);
    if (tag === "img") {
      const insideLink = stack.some((e) => e.emitTag === "a");
      return renderImageToken(attrs.src || "", attrs.alt || attrs.title || "", attrs.width, attrs.height, insideLink);
    }
    if (tag === "a") {
      const href = (attrs.href || "").trim();
      const insideLink = stack.some((e) => e.emitTag === "a");
      if (isSafeHttpsUrl(href) && !insideLink) {
        if (!isSelfClosing) stack.push({ sourceTag: "a", emitTag: "a" });
        return isSelfClosing ? `<a href="#" class="gh-ext-link" data-ext-url="${escapeHtml(href)}"></a>` : `<a href="#" class="gh-ext-link" data-ext-url="${escapeHtml(href)}">`;
      }
      if (!isSelfClosing) stack.push({ sourceTag: "a", emitTag: "span" });
      return isSelfClosing ? '<span class="gh-dead-link"></span>' : '<span class="gh-dead-link">';
    }
    if (tag === "center") {
      if (!isSelfClosing) stack.push({ sourceTag: "center", emitTag: "div" });
      return isSelfClosing ? '<div class="gh-align-center"></div>' : '<div class="gh-align-center">';
    }
    const outAttrs = [];
    const align = (attrs.align || "").toLowerCase();
    if (align === "center" || align === "left" || align === "right") {
      outAttrs.push(`class="gh-align-${align}"`);
    } else if (tag === "hr") {
      outAttrs.push('class="gh-md-hr"');
    } else if (tag === "table") {
      outAttrs.push('class="gh-md-table"');
    } else if (tag === "blockquote") {
      outAttrs.push('class="gh-md-quote"');
    } else if (tag === "details") {
      outAttrs.push('class="gh-md-details"');
      if ("open" in attrs) outAttrs.push("open");
    } else if (tag === "kbd") {
      outAttrs.push('class="gh-md-kbd"');
    }
    if (tag === "td" || tag === "th") {
      const cs = Number(attrs.colspan);
      const rs = Number(attrs.rowspan);
      if (Number.isFinite(cs) && cs > 1 && cs <= 12) outAttrs.push(`colspan="${Math.round(cs)}"`);
      if (Number.isFinite(rs) && rs > 1 && rs <= 12) outAttrs.push(`rowspan="${Math.round(rs)}"`);
    }
    const attrPart = outAttrs.length ? ` ${outAttrs.join(" ")}` : "";
    if (VOID_TAGS.has(tag)) return `<${tag}${attrPart} />`;
    if (isSelfClosing) return `<${tag}${attrPart}></${tag}>`;
    stack.push({ sourceTag: tag, emitTag: tag });
    return `<${tag}${attrPart}>`;
  }
  function stripDangerousHtmlBlocks(raw) {
    let s = raw;
    let commentStart = s.indexOf("<!--");
    while (commentStart !== -1) {
      const commentEnd = s.indexOf("-->", commentStart + 4);
      if (commentEnd === -1) {
        s = s.slice(0, commentStart);
        break;
      }
      s = s.slice(0, commentStart) + s.slice(commentEnd + 3);
      commentStart = s.indexOf("<!--", commentStart);
    }
    const lower = s.toLowerCase();
    let out = "";
    let pos = 0;
    while (pos < s.length) {
      const lt = lower.indexOf("<", pos);
      if (lt === -1) {
        out += s.slice(pos);
        break;
      }
      out += s.slice(pos, lt);
      let cursor = lt + 1;
      while (cursor < lower.length && /\s/.test(lower[cursor])) cursor++;
      const tagStart = cursor;
      while (cursor < lower.length && /[a-z0-9]/.test(lower[cursor])) cursor++;
      const tagName = lower.slice(tagStart, cursor);
      const nextCh = lower[cursor] || "";
      if (STRIP_CONTENT_TAGS.has(tagName) && (!nextCh || /[\s/>]/.test(nextCh))) {
        const openEnd = lower.indexOf(">", cursor);
        if (openEnd === -1) break;
        const isSelfClose = lower[openEnd - 1] === "/";
        if (isSelfClose) {
          pos = openEnd + 1;
          continue;
        }
        let closeSearch = openEnd + 1;
        let closedAt = -1;
        while (closeSearch < lower.length) {
          const closeLt = lower.indexOf("</", closeSearch);
          if (closeLt === -1) break;
          let c = closeLt + 2;
          while (c < lower.length && /\s/.test(lower[c])) c++;
          if (lower.startsWith(tagName, c)) {
            c += tagName.length;
            while (c < lower.length && /\s/.test(lower[c])) c++;
            if (lower[c] === ">") {
              closedAt = c + 1;
              break;
            }
          }
          closeSearch = closeLt + 2;
        }
        pos = closedAt !== -1 ? closedAt : openEnd + 1;
        continue;
      }
      out += "<";
      pos = lt + 1;
    }
    return out;
  }
  function isTableSeparatorLine(line) {
    if (!line.includes("|")) return false;
    const trimmed = line.trim();
    if (!trimmed) return false;
    for (let i = 0; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (ch !== "|" && ch !== "-" && ch !== ":" && ch !== " " && ch !== "	") return false;
    }
    return trimmed.includes("-");
  }
  function renderScopedInline(raw) {
    const localStack = [];
    let html = renderInline(raw, localStack);
    while (localStack.length > 0) {
      html += `</${localStack.pop().emitTag}>`;
    }
    return html;
  }
  function renderMarkdownInlineText(seg, insideLink = false) {
    const tokens = [];
    const stash = (html) => {
      const idx = tokens.length;
      tokens.push(html);
      return `\0T${idx}\0`;
    };
    let s = seg;
    s = s.replace(
      /\[\s*!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)\s*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
      (_m, alt, imgUrl, linkUrl) => {
        const imgHtml = renderImageToken(imgUrl, alt, void 0, void 0, true);
        if (!insideLink && isSafeHttpsUrl(linkUrl)) {
          return stash(`<a href="#" class="gh-ext-link" data-ext-url="${escapeHtml(linkUrl)}">${imgHtml}</a>`);
        }
        return stash(imgHtml);
      }
    );
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, alt, url) => {
      return stash(renderImageToken(url, alt, void 0, void 0, insideLink));
    });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, text, url) => {
      const labelHtml = escapeHtml(text);
      if (!insideLink && isSafeHttpsUrl(url)) {
        return stash(`<a href="#" class="gh-ext-link" data-ext-url="${escapeHtml(url)}">${labelHtml}</a>`);
      }
      return stash(labelHtml);
    });
    if (!insideLink) {
      s = s.replace(/(^|[\s(])(https:\/\/[^\s<)"']+)/g, (_m, pre, url) => {
        const cleanUrl = url.replace(/[.,!?:;]+$/, "");
        const trail = url.slice(cleanUrl.length);
        if (!isSafeHttpsUrl(cleanUrl)) return `${pre}${url}`;
        return `${pre}${stash(`<a href="#" class="gh-ext-link" data-ext-url="${escapeHtml(cleanUrl)}">${escapeHtml(cleanUrl)}</a>`)}${trail}`;
      });
    }
    let out = escapeHtml(s);
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    out = out.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    out = out.replace(/(^|[\s(])\*([^*]+)\*(?=[\s).,!?:;]|$)/g, "$1<em>$2</em>");
    return out.replace(/\u0000T(\d+)\u0000/g, (_m, idx) => tokens[Number(idx)] ?? "");
  }
  function renderInline(raw, stack) {
    const codeSegments = raw.split(/(`[^`]+`)/g);
    return codeSegments.map((seg) => {
      if (seg.startsWith("`") && seg.endsWith("`") && seg.length >= 2) {
        return `<code class="gh-inline-code">${escapeHtml(seg.slice(1, -1))}</code>`;
      }
      const cleaned = stripDangerousHtmlBlocks(seg);
      const htmlRe = /<!--[\s\S]*?-->|<\/?[a-zA-Z][a-zA-Z0-9]*(?:\s[^<>]*)?\/?>/g;
      let out = "";
      let lastIdx = 0;
      let m;
      while ((m = htmlRe.exec(cleaned)) !== null) {
        if (m.index > lastIdx) {
          const insideLink = stack.some((e) => e.emitTag === "a");
          out += renderMarkdownInlineText(cleaned.slice(lastIdx, m.index), insideLink);
        }
        out += renderSanitisedHtmlTag(m[0], stack);
        lastIdx = htmlRe.lastIndex;
      }
      if (lastIdx < cleaned.length) {
        const insideLink = stack.some((e) => e.emitTag === "a");
        out += renderMarkdownInlineText(cleaned.slice(lastIdx), insideLink);
      }
      return out;
    }).join("");
  }
  function splitTableRow(row) {
    const trimmed = row.trim().replace(/^\|/, "").replace(/\|$/, "");
    const cells = [];
    let cur = "";
    let inCode = false;
    for (let i = 0; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (ch === "`") {
        inCode = !inCode;
        cur += ch;
      } else if (ch === "\\" && trimmed[i + 1] === "|") {
        cur += "|";
        i++;
      } else if (ch === "|" && !inCode) {
        cells.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  }
  var BLOCK_HTML_START_RE = /^\s*<(?:p|div|center|h[1-6]|details|summary|table|thead|tbody|tr|ul|ol|blockquote|hr|picture|br)\b/i;
  function renderMarkdown(markdown) {
    const src = String(markdown ?? "").replace(/\u0000/g, "").replace(/\r\n/g, "\n").trim();
    if (!src) return '<p class="taro-muted">No description provided.</p>';
    const lines = src.split("\n");
    const out = [];
    const htmlStack = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const fence = /^(`{3,}|~{3,})([A-Za-z0-9_+-]*)/.exec(line.trim());
      if (fence) {
        const fenceChars = fence[1];
        const lang = fence[2] || "";
        const closeRe = new RegExp(`^${fenceChars[0]}{${fenceChars.length},}\\s*$`);
        const codeLines = [];
        i++;
        while (i < lines.length && !closeRe.test(lines[i].trim())) {
          codeLines.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++;
        const highlighted = codeLines.map((l) => highlightCodeLine(l, lang)).join("\n");
        out.push(`<pre class="gh-md-pre"><code>${highlighted}</code></pre>`);
        continue;
      }
      if (!line.trim()) {
        i++;
        continue;
      }
      const dangerousBlockOpen = /^\s*(?:<!--|<\s*(script|style|iframe|object|embed|svg|noscript)\b)/i.exec(line);
      if (dangerousBlockOpen) {
        const isComment = line.trim().startsWith("<!--");
        const endRe = isComment ? /-->/ : new RegExp(`<\\/\\s*${dangerousBlockOpen[1]}\\s*>`, "i");
        if (endRe.test(line)) {
          const cleanedLine = stripDangerousHtmlBlocks(line).trim();
          if (cleanedLine) out.push(renderInline(cleanedLine, htmlStack));
          i++;
          continue;
        }
        i++;
        while (i < lines.length && !endRe.test(lines[i])) {
          i++;
        }
        if (i < lines.length) i++;
        continue;
      }
      if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
        out.push('<hr class="gh-md-hr" />');
        i++;
        continue;
      }
      const heading = /^(#{1,6})\s+(.*)$/.exec(line);
      if (heading) {
        const level = Math.min(6, Math.max(1, heading[1].length));
        out.push(`<h${level} class="gh-md-h gh-md-h${level}">${renderScopedInline(heading[2].trim())}</h${level}>`);
        i++;
        continue;
      }
      const openBlockMatch = /^\s*<(p|div|center|h[1-6]|blockquote)\b[^>]*>/i.exec(line);
      if (openBlockMatch) {
        const tagName = openBlockMatch[1].toLowerCase();
        const closeRe = new RegExp(`<\\/\\s*${tagName}\\s*>`, "i");
        if (closeRe.test(line)) {
          out.push(renderInline(line, htmlStack));
          i++;
          continue;
        }
        const chunk = [line];
        i++;
        while (i < lines.length && lines[i].trim()) {
          chunk.push(lines[i]);
          if (closeRe.test(lines[i])) {
            i++;
            break;
          }
          i++;
        }
        out.push(renderInline(chunk.join(" "), htmlStack));
        continue;
      }
      if (BLOCK_HTML_START_RE.test(line) || /^\s*<\/(?:p|div|center|h[1-6]|details|summary|table|thead|tbody|tr|ul|ol|blockquote|picture)\s*>\s*$/i.test(line)) {
        const rendered = renderInline(line, htmlStack);
        if (rendered) out.push(rendered);
        i++;
        continue;
      }
      if (line.trim().startsWith(">")) {
        const quoteLines = [];
        while (i < lines.length && lines[i].trim().startsWith(">")) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
          i++;
        }
        const alertMatch = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i.exec(quoteLines[0] || "");
        if (alertMatch) {
          const kind = alertMatch[1].toLowerCase();
          const bodyText = quoteLines.slice(1).join(" ");
          out.push(
            `<div class="gh-md-alert gh-md-alert-${kind}"><div class="gh-md-alert-title">${alertMatch[1].toUpperCase()}</div><div>${renderScopedInline(bodyText)}</div></div>`
          );
        } else {
          out.push(`<blockquote class="gh-md-quote">${renderScopedInline(quoteLines.join(" "))}</blockquote>`);
        }
        continue;
      }
      if (line.includes("|") && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
        const headers = splitTableRow(line);
        i += 2;
        const bodyRows = [];
        while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
          bodyRows.push(splitTableRow(lines[i]));
          i++;
        }
        const ths = headers.map((h) => `<th>${renderScopedInline(h)}</th>`).join("");
        const trs = bodyRows.map((row) => `<tr>${headers.map((_h, idx) => `<td>${renderScopedInline(row[idx] || "")}</td>`).join("")}</tr>`).join("");
        out.push(`<div class="gh-table-scroll"><table class="gh-md-table"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`);
        continue;
      }
      if (/^\s*[-*+]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          const body = lines[i].replace(/^\s*[-*+]\s+/, "");
          const task = /^\[([ xX])\]\s+(.*)$/.exec(body);
          if (task) {
            const checked = task[1].toLowerCase() === "x";
            items.push(`<li class="gh-md-task"><span class="gh-md-check ${checked ? "is-done" : ""}">${checked ? "✓" : ""}</span><span>${renderScopedInline(task[2])}</span></li>`);
          } else {
            items.push(`<li>${renderScopedInline(body)}</li>`);
          }
          i++;
        }
        out.push(`<ul class="gh-md-list">${items.join("")}</ul>`);
        continue;
      }
      if (/^\s*\d+\.\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          const body = lines[i].replace(/^\s*\d+\.\s+/, "");
          items.push(`<li>${renderScopedInline(body)}</li>`);
          i++;
        }
        out.push(`<ol class="gh-md-list">${items.join("")}</ol>`);
        continue;
      }
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^(?:`{3,}|~{3,})/.test(lines[i].trim()) && !/^#{1,6}\s+/.test(lines[i]) && !BLOCK_HTML_START_RE.test(lines[i]) && !/^\s*[-*+]\s+/.test(lines[i]) && !/^\s*\d+\.\s+/.test(lines[i]) && !lines[i].trim().startsWith(">")) {
        para.push(lines[i].trim());
        i++;
      }
      const renderedPara = renderScopedInline(para.join(" "));
      if (renderedPara) {
        out.push(`<p class="gh-md-p">${renderedPara}</p>`);
      }
    }
    let unclosed = "";
    while (htmlStack.length > 0) {
      unclosed += `</${htmlStack.pop().emitTag}>`;
    }
    if (unclosed) out.push(unclosed);
    return `<div class="gh-md">${out.join("")}</div>`;
  }

  // plugins/github/src/privacy.ts
  var STORAGE_PRIVATE_SYNC_PREFIX = "github_priv_sync_v1:";
  function privateSyncOptInKey(workspaceId, owner, repo) {
    return `${STORAGE_PRIVATE_SYNC_PREFIX}${workspaceId}:${owner}/${repo}`.toLowerCase();
  }
  async function getUserPrivateWorkspaceSyncOptIn(taro2, owner, repo) {
    try {
      const val = await taro2.storage.user.get(
        privateSyncOptInKey(taro2.context.workspaceId, owner, repo)
      );
      return val === true;
    } catch {
      return false;
    }
  }
  async function setUserPrivateWorkspaceSyncOptIn(taro2, owner, repo, enabled) {
    const key = privateSyncOptInKey(taro2.context.workspaceId, owner, repo);
    if (enabled) {
      await taro2.storage.user.set(key, true);
    } else {
      await taro2.storage.user.delete(key);
    }
  }
  function canPersistRepoContentInItemDoc(repo, isPersonalWorkspace) {
    if (isPersonalWorkspace) return true;
    return !repo.private;
  }
  function buildSafeItemConfigPatch(repo, isPersonalWorkspace) {
    const allowContent = canPersistRepoContentInItemDoc(repo, isPersonalWorkspace);
    return {
      owner: repo.owner.login,
      repo: repo.name,
      isPrivateHint: repo.private,
      publicSnapshot: allowContent ? {
        description: (repo.description || "").slice(0, 200),
        stars: repo.stargazers_count,
        forks: repo.forks_count,
        openIssues: repo.open_issues_count,
        defaultBranch: repo.default_branch,
        language: repo.language,
        updatedAt: repo.updated_at
      } : null
    };
  }
  function buildSafeItemSummary(repo, isPersonalWorkspace, openPrCount) {
    const slug = repo.full_name;
    if (!canPersistRepoContentInItemDoc(repo, isPersonalWorkspace)) {
      return `Private GitHub repository: ${slug} (sign in with GitHub to view)`;
    }
    const bits = [slug];
    if (repo.language) bits.push(repo.language);
    bits.push(`${repo.stargazers_count} stars`);
    if (typeof openPrCount === "number") {
      const pureIssues = Math.max(0, repo.open_issues_count - openPrCount);
      bits.push(`${pureIssues} issues`, `${openPrCount} PRs`);
    } else {
      bits.push(`${repo.open_issues_count} open`);
    }
    return bits.join(" · ").slice(0, 240);
  }
  function buildSafeItemSearchText(repo, isPersonalWorkspace, issues = [], commits = []) {
    const slug = repo.full_name;
    if (!canPersistRepoContentInItemDoc(repo, isPersonalWorkspace)) {
      return `github repository private ${slug} ${repo.owner.login} ${repo.name}`;
    }
    const lines = [
      `GitHub ${slug}`,
      repo.description || "",
      repo.language || "",
      (repo.topics || []).join(" ")
    ];
    for (const iss of issues.slice(0, 80)) {
      lines.push(`#${iss.number} ${iss.title}`);
    }
    for (const c of commits.slice(0, 60)) {
      lines.push(`${c.sha.slice(0, 7)} ${firstLine(c.commit.message)}`);
    }
    return lines.filter(Boolean).join("\n").slice(0, 38e3);
  }
  function buildPrivateRepoFallbackSummary(owner, repo) {
    return `Private GitHub repository: ${repoFullName(owner, repo)} (sign in with GitHub to view)`;
  }
  function buildPrivateRepoSyncWarning(fullName, targetLabel) {
    return `${fullName} is a private GitHub repository. Continuing will copy repository content into this shared workspace's ${targetLabel}, where other members who can view that item will be able to see it. Continue?`;
  }
  async function confirmPrivateWorkspaceExport(taro2, opts) {
    if (!opts.isPrivate) return true;
    if (taro2.context.isPersonalWorkspace) return true;
    if (opts.allowOptIn) return true;
    if (opts.interactive === false) return false;
    return taro2.ui.confirm(buildPrivateRepoSyncWarning(opts.fullName, opts.targetLabel));
  }

  // plugins/github/src/sync.ts
  var REPO_ITEM_FULL_KIND = "plugin:org.taro.github:repo";
  var STORAGE_TASK_MAP_KEY = "github_task_sync_map_v1";
  var STORAGE_CAL_MAP_KEY = "github_calendar_sync_map_v1";
  var STORAGE_INBOX_CACHE_KEY = "github_inbox_cache_v1";
  var STORAGE_LAST_SYNC_KEY = "github_last_sync_at";
  var STORAGE_ALERT_SEEN_KEY = "github_alert_seen_v1";
  var WARM_CACHE_PREFIX = "github_warm_v1:";
  var WARM_CACHE_MAX_AGE_MS = 1e3 * 60 * 60 * 12;
  var taskSyncQueue = Promise.resolve();
  var calSyncQueue = Promise.resolve();
  function taskSyncKey(listId, fullName, num) {
    return `${listId}:${fullName.toLowerCase()}#${num}`;
  }
  function findTaskSyncEntry(syncMap, listId, fullName, num) {
    const normKey = taskSyncKey(listId, fullName, num);
    if (syncMap[normKey]) return { key: normKey, record: syncMap[normKey] };
    const exactLegacy = `${listId}:${fullName}#${num}`;
    if (syncMap[exactLegacy]) return { key: exactLegacy, record: syncMap[exactLegacy] };
    const targetLower = fullName.toLowerCase();
    for (const [k, rec] of Object.entries(syncMap)) {
      if (rec.listId === listId && rec.number === num && rec.repo.toLowerCase() === targetLower) {
        return { key: k, record: rec };
      }
    }
    return null;
  }
  function calSyncKey(calendarId, fullName, kind, id) {
    return `${calendarId}:${fullName.toLowerCase()}:${kind}:${id}`;
  }
  function escapeSheetTextCell(value) {
    const s = String(value ?? "");
    if (/^[\s]*[=+\-@]|^[\t\r\n]/.test(s)) return `'${s}`;
    return s;
  }
  async function clearAllGitHubUserCaches(taro2, gh2) {
    gh2.clearCache();
    await Promise.all([
      taro2.storage.user.delete(STORAGE_INBOX_CACHE_KEY).catch(() => {
      }),
      taro2.storage.user.delete(STORAGE_ALERT_SEEN_KEY).catch(() => {
      }),
      taro2.storage.user.delete(STORAGE_LAST_SYNC_KEY).catch(() => {
      })
    ]);
    try {
      const keys = await taro2.storage.user.list();
      const userKeys = keys.filter(
        (k) => k.startsWith(WARM_CACHE_PREFIX) || k.startsWith(STORAGE_PRIVATE_SYNC_PREFIX)
      );
      await Promise.all(userKeys.map((k) => taro2.storage.user.delete(k).catch(() => {
      })));
    } catch {
    }
  }
  async function loadWarmRepoCache(taro2, owner, repo) {
    try {
      const cached = await taro2.storage.user.get(`${WARM_CACHE_PREFIX}${owner}/${repo}`.toLowerCase());
      if (!cached || !cached.repo || Date.now() - Number(cached.savedAt || 0) > WARM_CACHE_MAX_AGE_MS) {
        return null;
      }
      return cached;
    } catch {
      return null;
    }
  }
  async function saveWarmRepoCache(taro2, owner, repo, payload) {
    try {
      const compact = {
        savedAt: Date.now(),
        repo: payload.repo,
        languages: payload.languages,
        branches: payload.branches?.slice(0, 30),
        runs: payload.runs?.slice(0, 10),
        latestCommits: payload.latestCommits?.slice(0, 12),
        readme: typeof payload.readme === "string" ? payload.readme.slice(0, 28e3) : payload.readme,
        etags: payload.etags
      };
      await taro2.storage.user.set(`${WARM_CACHE_PREFIX}${owner}/${repo}`.toLowerCase(), compact);
    } catch {
    }
  }
  async function listWorkspaceRepoItems(taro2) {
    const items = await taro2.workspace.listItems({ kind: REPO_ITEM_FULL_KIND });
    const out = [];
    for (const it of items) {
      try {
        const raw = await taro2.workspace.pluginItems.getData(it.id);
        if (raw?.owner && raw?.repo) {
          out.push({
            itemId: it.id,
            title: it.title,
            owner: String(raw.owner),
            repo: String(raw.repo),
            fullName: repoFullName(String(raw.owner), String(raw.repo)),
            config: raw
          });
        }
      } catch {
      }
    }
    return out;
  }
  async function resolveDefaultRepoSpec(taro2, explicitRepo) {
    if (explicitRepo) {
      const parsed = parseRepoSpec(explicitRepo);
      if (parsed) return parsed;
    }
    const wsCfg = await taro2.config.getWorkspace();
    if (typeof wsCfg.default_repo === "string") {
      const parsed = parseRepoSpec(wsCfg.default_repo);
      if (parsed) return parsed;
    }
    const items = await listWorkspaceRepoItems(taro2);
    if (items.length > 0) {
      return { owner: items[0].owner, repo: items[0].repo };
    }
    return null;
  }
  async function refreshPersonalInbox(taro2, gh2) {
    const signedIn = await gh2.hasToken();
    if (!signedIn) return null;
    const viewer = await gh2.getViewer();
    const [reviewsRes, assignedRes, myPrsRes] = await Promise.all([
      gh2.searchIssues("is:open is:pr review-requested:@me", 20),
      gh2.searchIssues("is:open assignee:@me", 20),
      gh2.searchIssues("is:open is:pr author:@me", 20)
    ]);
    const cache = {
      updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      login: viewer.login,
      reviews: reviewsRes.items,
      assigned: assignedRes.items,
      myPrs: myPrsRes.items
    };
    await taro2.storage.user.set(STORAGE_INBOX_CACHE_KEY, cache);
    return cache;
  }
  async function ensureSectionId(taro2, listId, sectionName, cache) {
    const clean = sectionName.trim();
    if (!clean) return null;
    const key = clean.toLowerCase();
    if (cache.has(key)) return cache.get(key);
    const existing = await taro2.workspace.tasks.listSections(listId);
    for (const s of existing) {
      cache.set(s.name.trim().toLowerCase(), s.id);
    }
    if (cache.has(key)) return cache.get(key);
    const created = await taro2.workspace.tasks.addSection(listId, clean);
    cache.set(key, created.id);
    return created.id;
  }
  async function syncIssueToTaskList(taro2, listId, owner, repo, issue, opts = {}) {
    const fullName = repoFullName(owner, repo);
    const isPr = Boolean(issue.pull_request);
    const normKey = taskSyncKey(listId, fullName, issue.number);
    const syncMap = opts.syncMap || (await taro2.storage.workspace.get(STORAGE_TASK_MAP_KEY) || {});
    const sectionCache = opts.sectionCache || /* @__PURE__ */ new Map();
    let priorityRules = opts.priorityRules;
    let sectionMode = opts.sectionMode;
    if (!priorityRules || sectionMode === void 0) {
      const wsCfg = await taro2.config.getWorkspace();
      priorityRules = priorityRules || parsePriorityRules(wsCfg.priority_labels);
      sectionMode = sectionMode ?? String(wsCfg.sync_section_mode || "repo");
    }
    let sectionName = "";
    if (sectionMode === "repo") sectionName = fullName;
    else if (sectionMode === "milestone") sectionName = issue.milestone?.title || "No milestone";
    else if (sectionMode === "type") sectionName = isPr ? "Pull Requests" : "Issues";
    const sectionId = sectionName ? await ensureSectionId(taro2, listId, sectionName, sectionCache) : null;
    const titlePrefix = isPr ? `[PR #${issue.number}] ` : `[#${issue.number}] `;
    const title = `${titlePrefix}${issue.title}`;
    const dueDate = issue.milestone?.due_on ? issue.milestone.due_on.slice(0, 10) : void 0;
    const priority = resolveIssuePriority(issue.labels || [], priorityRules);
    const labels = (issue.labels || []).slice(0, 6).map((l) => ({
      name: l.name,
      color: normalizeHexColor(l.color, "#64748b")
    }));
    const bodySnippet = issue.body ? `

${issue.body.slice(0, 400)}` : "";
    const description = `${fullName}#${issue.number}
${issue.html_url}${bodySnippet}`;
    const found = findTaskSyncEntry(syncMap, listId, fullName, issue.number);
    if (found) {
      const existing = found.record;
      const stateChanged = existing.state !== issue.state;
      try {
        await taro2.workspace.tasks.update(listId, existing.taskId, {
          title,
          description,
          dueDate: dueDate ?? null,
          priority,
          sectionId,
          labels
        });
        if (found.key !== normKey) delete syncMap[found.key];
        syncMap[normKey] = {
          ...existing,
          repo: fullName,
          state: issue.state,
          updatedAt: issue.updated_at
        };
        if (stateChanged) {
          await taro2.storage.workspace.set(STORAGE_TASK_MAP_KEY, syncMap);
          await taro2.workspace.tasks.complete(listId, existing.taskId, issue.state === "closed");
        } else if (!opts.syncMap) {
          await taro2.storage.workspace.set(STORAGE_TASK_MAP_KEY, syncMap);
        }
        return "updated";
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg && !/not found|missing|deleted/i.test(msg)) {
          throw err;
        }
        if (found.key !== normKey) delete syncMap[found.key];
      }
    }
    const created = await taro2.workspace.tasks.add(listId, {
      title,
      description,
      dueDate,
      priority,
      sectionId,
      labels
    });
    syncMap[normKey] = {
      taskId: created.id,
      listId,
      repo: fullName,
      number: issue.number,
      isPr,
      state: issue.state,
      updatedAt: issue.updated_at
    };
    if (issue.state === "closed") {
      await taro2.storage.workspace.set(STORAGE_TASK_MAP_KEY, syncMap);
      await taro2.workspace.tasks.complete(listId, created.id, true);
    } else if (!opts.syncMap) {
      await taro2.storage.workspace.set(STORAGE_TASK_MAP_KEY, syncMap);
    }
    return "created";
  }
  async function syncReposToTaskList(taro2, gh2, opts = {}) {
    const run = async () => {
      if (!taro2.context.canEdit) {
        throw new Error("You need edit permissions in this workspace to sync GitHub issues.");
      }
      const wsCfg = await taro2.config.getWorkspace();
      const listId = opts.listId || (typeof wsCfg.target_tasklist === "string" ? wsCfg.target_tasklist : "");
      if (!listId) {
        throw new Error("Select a Target Task List in GitHub plugin settings first.");
      }
      const includePrs = Boolean(wsCfg.sync_include_prs);
      const sectionMode = String(wsCfg.sync_section_mode || "repo");
      const priorityRules = parsePriorityRules(wsCfg.priority_labels);
      const wsRepos = await listWorkspaceRepoItems(taro2);
      const targets = [];
      if (opts.onlyRepo) {
        targets.push({ owner: opts.onlyRepo.owner, repo: opts.onlyRepo.repo });
      } else {
        for (const r of wsRepos) {
          targets.push({ owner: r.owner, repo: r.repo });
        }
        if (targets.length === 0 && typeof wsCfg.default_repo === "string") {
          const parsed = parseRepoSpec(wsCfg.default_repo);
          if (parsed) targets.push(parsed);
        }
      }
      if (targets.length === 0) {
        throw new Error("Add a GitHub Repository item or set a Default repository in settings first.");
      }
      const syncMap = await taro2.storage.workspace.get(STORAGE_TASK_MAP_KEY) || {};
      const sectionCache = /* @__PURE__ */ new Map();
      let created = 0;
      let updated = 0;
      let skippedPrivate = 0;
      let reposSynced = 0;
      for (const target of targets) {
        let repoMeta;
        try {
          repoMeta = await gh2.getRepo(target.owner, target.repo);
        } catch (err) {
          if (err instanceof GitHubApiError && (err.isNotFound || err.isAuthError || err.isForbidden)) continue;
          throw err;
        }
        const allowPrivate = repoMeta.private ? await getUserPrivateWorkspaceSyncOptIn(taro2, repoMeta.owner.login, repoMeta.name) : false;
        const allowed = await confirmPrivateWorkspaceExport(taro2, {
          isPrivate: repoMeta.private,
          fullName: repoMeta.full_name,
          targetLabel: "Task List",
          allowOptIn: allowPrivate,
          interactive: Boolean(opts.interactive)
        });
        if (!allowed) {
          skippedPrivate++;
          continue;
        }
        const canonOwner = repoMeta.owner.login;
        const canonRepo = repoMeta.name;
        const canonLower = repoMeta.full_name.toLowerCase();
        const rawOpen = await gh2.paginate(
          `/repos/${encodeURIComponent(canonOwner)}/${encodeURIComponent(canonRepo)}/issues?state=open&sort=updated&direction=desc&per_page=50`,
          4
        );
        const openFiltered = rawOpen.filter((it) => includePrs || !it.pull_request);
        const seenNumbers = /* @__PURE__ */ new Set();
        for (const issue of openFiltered) {
          seenNumbers.add(issue.number);
          const outcome = await syncIssueToTaskList(taro2, listId, canonOwner, canonRepo, issue, {
            sectionMode,
            priorityRules,
            sectionCache,
            syncMap
          });
          if (outcome === "created") created++;
          else updated++;
        }
        const trackedOpen = Object.values(syncMap).filter(
          (rec) => rec.listId === listId && rec.repo.toLowerCase() === canonLower && rec.state === "open" && !seenNumbers.has(rec.number) && (includePrs || !rec.isPr)
        );
        if (trackedOpen.length > 0) {
          const fetched = await runWithConcurrency(trackedOpen.slice(0, 40), 4, async (rec) => {
            try {
              return await gh2.getIssue(canonOwner, canonRepo, rec.number);
            } catch {
              return null;
            }
          });
          for (const latest of fetched) {
            if (!latest) continue;
            const outcome = await syncIssueToTaskList(taro2, listId, canonOwner, canonRepo, latest, {
              sectionMode,
              priorityRules,
              sectionCache,
              syncMap
            });
            if (outcome === "created") created++;
            else updated++;
          }
        }
        await taro2.storage.workspace.set(STORAGE_TASK_MAP_KEY, syncMap);
        reposSynced++;
      }
      await taro2.storage.user.set(STORAGE_LAST_SYNC_KEY, (/* @__PURE__ */ new Date()).toISOString());
      return { created, updated, skippedPrivate, reposSynced };
    };
    const next = taskSyncQueue.then(run, run);
    taskSyncQueue = next.catch(() => {
    });
    return next;
  }
  async function syncMilestonesToCalendar(taro2, gh2, opts = {}) {
    const run = async () => {
      if (!taro2.context.canEdit) {
        throw new Error("You need edit permissions in this workspace to sync GitHub milestones.");
      }
      const wsCfg = await taro2.config.getWorkspace();
      const calendarId = opts.calendarId || (typeof wsCfg.target_calendar === "string" ? wsCfg.target_calendar : "");
      if (!calendarId) {
        throw new Error("Select a Target Calendar in GitHub plugin settings first.");
      }
      const includeReleases = opts.includeReleases ?? wsCfg.sync_include_releases !== false;
      const wsRepos = await listWorkspaceRepoItems(taro2);
      const targets = [];
      if (opts.onlyRepo) {
        targets.push({ owner: opts.onlyRepo.owner, repo: opts.onlyRepo.repo });
      } else {
        for (const r of wsRepos) {
          targets.push({ owner: r.owner, repo: r.repo });
        }
        if (targets.length === 0 && typeof wsCfg.default_repo === "string") {
          const parsed = parseRepoSpec(wsCfg.default_repo);
          if (parsed) targets.push(parsed);
        }
      }
      if (!targets.length) throw new Error("No GitHub repositories configured to sync.");
      const sources = await taro2.workspace.calendar.listCalendars(calendarId);
      let layer = sources.find((c) => c.name === "GitHub Milestones");
      if (!layer) {
        const added = await taro2.workspace.calendar.addCalendar(calendarId, {
          name: "GitHub Milestones",
          colour: "#2563eb"
        });
        layer = { ...added, kind: "local", readOnly: false };
      }
      let relLayer = sources.find((c) => c.name === "GitHub Releases");
      if (includeReleases && !relLayer) {
        const added = await taro2.workspace.calendar.addCalendar(calendarId, {
          name: "GitHub Releases",
          colour: "#159a5f"
        });
        relLayer = { ...added, kind: "local", readOnly: false };
      }
      const calMap = await taro2.storage.workspace.get(STORAGE_CAL_MAP_KEY) || {};
      let created = 0;
      let updated = 0;
      let skippedPrivate = 0;
      for (const target of targets) {
        let repoMeta;
        try {
          repoMeta = await gh2.getRepo(target.owner, target.repo);
        } catch (err) {
          if (err instanceof GitHubApiError && (err.isNotFound || err.isAuthError || err.isForbidden)) continue;
          throw err;
        }
        const allowPrivate = repoMeta.private ? await getUserPrivateWorkspaceSyncOptIn(taro2, repoMeta.owner.login, repoMeta.name) : false;
        const allowed = await confirmPrivateWorkspaceExport(taro2, {
          isPrivate: repoMeta.private,
          fullName: repoMeta.full_name,
          targetLabel: "Calendar",
          allowOptIn: allowPrivate,
          interactive: Boolean(opts.interactive)
        });
        if (!allowed) {
          skippedPrivate++;
          continue;
        }
        const milestones = await gh2.listMilestones(repoMeta.owner.login, repoMeta.name, "all");
        for (const ms of milestones) {
          const mapKey = calSyncKey(calendarId, repoMeta.full_name, "milestone", ms.number);
          const legacyKey = `${calendarId}:${repoMeta.full_name}:ms:${ms.number}`;
          const prev = calMap[mapKey] || calMap[legacyKey];
          if (!ms.due_on) continue;
          if (ms.state === "closed" && !prev) continue;
          const day = ms.due_on.slice(0, 10);
          const closedBadge = ms.state === "closed" ? " [Closed]" : "";
          const title = `${repoMeta.name}: ${ms.title}${closedBadge}`;
          const notes = `Milestone #${ms.number} (${ms.state}, ${ms.closed_issues}/${ms.open_issues + ms.closed_issues} closed)
${ms.html_url}${ms.description ? `

${ms.description}` : ""}`;
          if (prev) {
            try {
              await taro2.workspace.calendar.updateEvent(calendarId, prev.eventId, {
                title,
                start: day,
                end: day,
                allDay: true,
                notes,
                calendarId: layer.id
              });
              if (legacyKey !== mapKey && calMap[legacyKey]) {
                calMap[mapKey] = { ...prev, key: mapKey };
                delete calMap[legacyKey];
              }
              updated++;
              continue;
            } catch (err) {
              const msg = err instanceof Error ? err.message : "";
              if (msg && !/not found|missing|deleted/i.test(msg)) throw err;
            }
          }
          const added = await taro2.workspace.calendar.addEvent(calendarId, {
            title,
            start: day,
            end: day,
            allDay: true,
            notes,
            calendarId: layer.id,
            colour: layer.colour
          });
          if (legacyKey !== mapKey) delete calMap[legacyKey];
          calMap[mapKey] = {
            eventId: added.id,
            calendarId,
            sourceId: layer.id,
            repo: repoMeta.full_name,
            kind: "milestone",
            key: mapKey
          };
          created++;
        }
        if (includeReleases && relLayer) {
          const releases = await gh2.listReleases(repoMeta.owner.login, repoMeta.name, 20).catch(() => []);
          for (const rel of releases) {
            if (rel.draft) continue;
            const dateIso = rel.published_at || rel.created_at;
            if (!dateIso) continue;
            const day = dateIso.slice(0, 10);
            const mapKey = calSyncKey(calendarId, repoMeta.full_name, "release", rel.tag_name);
            const legacyKey = `${calendarId}:${repoMeta.full_name}:rel:${rel.tag_name}`;
            const title = `${repoMeta.name} ${rel.tag_name}${rel.prerelease ? " (pre)" : ""}`;
            const notes = `Release ${rel.name || rel.tag_name}
${rel.html_url}${rel.body ? `

${rel.body.slice(0, 500)}` : ""}`;
            const prev = calMap[mapKey] || calMap[legacyKey];
            if (prev) {
              try {
                await taro2.workspace.calendar.updateEvent(calendarId, prev.eventId, {
                  title,
                  start: day,
                  end: day,
                  allDay: true,
                  notes,
                  calendarId: relLayer.id
                });
                if (legacyKey !== mapKey && calMap[legacyKey]) {
                  calMap[mapKey] = { ...prev, key: mapKey };
                  delete calMap[legacyKey];
                }
                updated++;
                continue;
              } catch (err) {
                const msg = err instanceof Error ? err.message : "";
                if (msg && !/not found|missing|deleted/i.test(msg)) throw err;
              }
            }
            const added = await taro2.workspace.calendar.addEvent(calendarId, {
              title,
              start: day,
              end: day,
              allDay: true,
              notes,
              calendarId: relLayer.id,
              colour: relLayer.colour
            });
            if (legacyKey !== mapKey) delete calMap[legacyKey];
            calMap[mapKey] = {
              eventId: added.id,
              calendarId,
              sourceId: relLayer.id,
              repo: repoMeta.full_name,
              kind: "release",
              key: mapKey
            };
            created++;
          }
        }
        await taro2.storage.workspace.set(STORAGE_CAL_MAP_KEY, calMap);
      }
      return { created, updated, skippedPrivate };
    };
    const next = calSyncQueue.then(run, run);
    calSyncQueue = next.catch(() => {
    });
    return next;
  }
  async function pinCardToBoard(taro2, opts) {
    if (!taro2.context.canEdit) {
      throw new Error("You need edit permissions in this workspace to pin cards to a Board.");
    }
    const ok = await confirmPrivateWorkspaceExport(taro2, {
      isPrivate: opts.isPrivate,
      fullName: opts.repoFullName,
      targetLabel: "Board",
      interactive: true
    });
    if (!ok) return null;
    const wsCfg = await taro2.config.getWorkspace();
    const boards = await taro2.workspace.listItems({ kind: "board" });
    const preferredId = opts.boardId || (typeof wsCfg.target_board === "string" ? wsCfg.target_board : "");
    const board = preferredId ? boards.find((b) => b.id === preferredId) : boards[0];
    if (!board) {
      throw new Error(
        preferredId ? "The configured Target Board was not found. Pick another Target Board in GitHub settings." : "No Board found in this workspace. Create a Board or set a Target Board in GitHub settings first."
      );
    }
    const existing = await taro2.workspace.boards.listElements(board.id);
    const baseY = existing.reduce((max, el) => Math.max(max, (el.y || 0) + (el.h || 0)), 0) + 32;
    const text = `**${opts.heading}**

${opts.details}

[Open on GitHub](${opts.url})`;
    const added = await taro2.workspace.boards.addNote(board.id, {
      text,
      x: 40,
      y: baseY,
      w: 288,
      h: 168,
      color: opts.color || "#f8fafc"
    });
    return { boardId: board.id, boardTitle: board.title || "Board", noteId: added.id };
  }
  async function exportRepoToSheet(taro2, gh2, spec) {
    if (!taro2.context.canEdit) {
      throw new Error("You need edit permissions in this workspace to export to a Spreadsheet.");
    }
    const target = spec || await resolveDefaultRepoSpec(taro2);
    if (!target) {
      throw new Error("Add a GitHub Repository item or set a Default repository in settings first.");
    }
    const repo = await gh2.getRepo(target.owner, target.repo);
    if (!taro2.context.canEdit) {
      throw new Error("You need edit permissions in this workspace to pin cards to a Board.");
    }
    const ok = await confirmPrivateWorkspaceExport(taro2, {
      isPrivate: repo.private,
      fullName: repo.full_name,
      targetLabel: "Spreadsheet",
      interactive: true
    });
    if (!ok) return null;
    const [rawIssues, contributors] = await Promise.all([
      gh2.listIssues(target.owner, target.repo, { state: "all", perPage: 40 }).catch(() => []),
      gh2.getContributorsStats(target.owner, target.repo).catch(() => ({ status: 0, contributors: [] }))
    ]);
    const created = await taro2.workspace.createItem({
      kind: "sheet",
      title: `${repo.name} · GitHub Report`
    });
    const sheets = await taro2.workspace.sheets.listSheets(created.id);
    const tabName = sheets[0]?.name || "Sheet1";
    const itemsSlice = rawIssues.slice(0, 35);
    const issueStartRow = 4;
    const issueEndRow = issueStartRow + Math.max(0, itemsSlice.length - 1);
    const rows = [
      ["Repository", escapeSheetTextCell(repo.full_name), "Stars", String(repo.stargazers_count), "Forks", String(repo.forks_count), "Open", String(repo.open_issues_count)],
      itemsSlice.length ? [
        "Open items",
        `=COUNTIF(C${issueStartRow}:C${issueEndRow},"open")`,
        "Closed items",
        `=COUNTIF(C${issueStartRow}:C${issueEndRow},"closed")`,
        "PRs",
        `=COUNTIF(B${issueStartRow}:B${issueEndRow},"PR")`,
        "Issues",
        `=COUNTIF(B${issueStartRow}:B${issueEndRow},"Issue")`
      ] : [],
      ["#", "Type", "State", "Title", "Author", "Labels", "Updated", "URL"]
    ];
    for (const it of itemsSlice) {
      rows.push([
        `#${it.number}`,
        it.pull_request ? "PR" : "Issue",
        it.state,
        escapeSheetTextCell(it.title),
        escapeSheetTextCell(it.user?.login || ""),
        escapeSheetTextCell(it.labels.map((l) => l.name).join(", ")),
        it.updated_at.slice(0, 10),
        escapeSheetTextCell(it.html_url)
      ]);
    }
    if (contributors.contributors.length) {
      rows.push([]);
      rows.push(["Contributor", "Total Commits", "Additions", "Deletions"]);
      const contribStartRow = rows.length + 1;
      const sorted = [...contributors.contributors].sort((a, b) => b.total - a.total).slice(0, 15);
      for (const c of sorted) {
        const adds = c.weeks.reduce((s, w) => s + w.a, 0);
        const dels = c.weeks.reduce((s, w) => s + w.d, 0);
        rows.push([escapeSheetTextCell(c.author?.login || "unknown"), String(c.total), String(adds), String(dels)]);
      }
      const contribEndRow = rows.length;
      rows.push([
        "Total",
        `=SUM(B${contribStartRow}:B${contribEndRow})`,
        `=SUM(C${contribStartRow}:C${contribEndRow})`,
        `=SUM(D${contribStartRow}:D${contribEndRow})`
      ]);
    }
    const writes = [];
    for (let r = 0; r < rows.length; r++) {
      const line = rows[r];
      for (let c = 0; c < line.length; c++) {
        if (line[c] !== "") writes.push([r, c, line[c]]);
      }
    }
    const BATCH_SIZE = 24;
    for (let i = 0; i < writes.length; i += BATCH_SIZE) {
      await Promise.all(
        writes.slice(i, i + BATCH_SIZE).map(([r, c, val]) => taro2.workspace.sheets.setCell(created.id, tabName, r, c, val))
      );
    }
    await taro2.ui.openItem(created.id);
    return { sheetItemId: created.id, rowCount: rows.length };
  }
  async function checkWorkspaceAlerts(taro2, gh2) {
    const userCfg = await taro2.config.getUser();
    if (userCfg.enable_alerts === false) return { newFailures: 0, newReviews: 0 };
    const signedIn = await gh2.hasToken();
    const prev = await taro2.storage.user.get(STORAGE_ALERT_SEEN_KEY) || {
      initialised: false,
      failedRunIds: [],
      reviewPrIds: []
    };
    const seenRuns = new Set(prev.failedRunIds || []);
    const seenReviews = new Set(prev.reviewPrIds || []);
    const newFailureMsgs = [];
    const newReviewMsgs = [];
    const wsRepos = await listWorkspaceRepoItems(taro2);
    await runWithConcurrency(wsRepos.slice(0, 8), 4, async (r) => {
      try {
        const repo = await gh2.getRepo(r.owner, r.repo);
        const runs = await gh2.listWorkflowRuns(r.owner, r.repo, { branch: repo.default_branch, perPage: 6 });
        const seenWorkflows = /* @__PURE__ */ new Set();
        for (const run of runs) {
          const wfKey = run.name || String(run.id);
          if (seenWorkflows.has(wfKey)) continue;
          seenWorkflows.add(wfKey);
          if (run.conclusion === "failure" && !seenRuns.has(run.id)) {
            seenRuns.add(run.id);
            if (prev.initialised) {
              newFailureMsgs.push(`${r.repo}: ${run.display_title || run.name || "Workflow"} failed`);
            }
          }
        }
      } catch {
      }
    });
    if (signedIn) {
      try {
        const viewer = await gh2.getViewer();
        if (viewer?.login) {
          const revRes = await gh2.searchIssues(`is:open is:pr review-requested:${viewer.login}`, 10);
          for (const pr of revRes.items) {
            if (!seenReviews.has(pr.id)) {
              seenReviews.add(pr.id);
              if (prev.initialised) {
                newReviewMsgs.push(`PR #${pr.number}: ${pr.title}`);
              }
            }
          }
        }
      } catch {
      }
    }
    await taro2.storage.user.set(STORAGE_ALERT_SEEN_KEY, {
      initialised: true,
      failedRunIds: [...seenRuns].slice(-60),
      reviewPrIds: [...seenReviews].slice(-60)
    });
    if (newFailureMsgs.length) {
      await taro2.ui.toast(`GitHub CI failed: ${newFailureMsgs[0]}${newFailureMsgs.length > 1 ? ` (+${newFailureMsgs.length - 1} more)` : ""}`, "error");
    }
    if (newReviewMsgs.length) {
      await taro2.ui.toast(`New GitHub review request: ${newReviewMsgs[0]}${newReviewMsgs.length > 1 ? ` (+${newReviewMsgs.length - 1} more)` : ""}`, "info");
    }
    return { newFailures: newFailureMsgs.length, newReviews: newReviewMsgs.length };
  }
  async function createIssueFromNoteAction(taro2, gh2, noteId) {
    const signedIn = await gh2.hasToken();
    if (!signedIn) {
      await taro2.ui.toast("Sign in with GitHub in plugin settings first.", "error");
      return;
    }
    const target = await resolveDefaultRepoSpec(taro2);
    if (!target) {
      await taro2.ui.toast("Add a GitHub Repository item or set a Default repository in settings.", "error");
      return;
    }
    const item = await taro2.workspace.getItem(noteId);
    const title = item?.title?.trim() || "Issue from Taro Note";
    const body = await taro2.workspace.notes.readText(noteId);
    const ok = await taro2.ui.confirm(`Create GitHub issue "${title}" in ${repoFullName(target.owner, target.repo)}?`);
    if (!ok) return;
    const created = await gh2.createIssue(target.owner, target.repo, { title, body });
    await taro2.workspace.notes.appendText(noteId, `

---
GitHub Issue: [#${created.number}](${created.html_url})`);
    await taro2.ui.toast(`Created ${repoFullName(target.owner, target.repo)}#${created.number}.`, "success");
  }
  async function dropIssuesOntoBoardAction(taro2, gh2, boardId) {
    if (!taro2.context.canEdit) {
      await taro2.ui.toast("You need edit permissions in this workspace to add cards to a Board.", "error");
      return;
    }
    const target = await resolveDefaultRepoSpec(taro2);
    if (!target) {
      await taro2.ui.toast("Add a GitHub Repository item or set a Default repository first.", "error");
      return;
    }
    const repoMeta = await gh2.getRepo(target.owner, target.repo);
    if (!taro2.context.canEdit) {
      throw new Error("You need edit permissions in this workspace to pin cards to a Board.");
    }
    const ok = await confirmPrivateWorkspaceExport(taro2, {
      isPrivate: repoMeta.private,
      fullName: repoMeta.full_name,
      targetLabel: "Board",
      interactive: true
    });
    if (!ok) return;
    const issues = (await gh2.listIssues(target.owner, target.repo, { state: "open", perPage: 30 })).filter((i) => !i.pull_request).slice(0, 9);
    if (!issues.length) {
      await taro2.ui.toast(`No open issues found in ${repoMeta.full_name}.`, "info");
      return;
    }
    const existing = await taro2.workspace.boards.listElements(boardId);
    const baseY = existing.reduce((max, el) => Math.max(max, (el.y || 0) + (el.h || 0)), 0) + 40;
    for (let i = 0; i < issues.length; i++) {
      const iss = issues[i];
      const col = i % 3;
      const row = Math.floor(i / 3);
      const labelStr = iss.labels.length ? `
Labels: ${iss.labels.map((l) => l.name).join(", ")}` : "";
      const color = iss.labels[0]?.color ? normalizeHexColor(iss.labels[0].color, "#fef08a") : "#fef08a";
      await taro2.workspace.boards.addNote(boardId, {
        text: `**#${iss.number} ${iss.title}**
${repoMeta.full_name}${labelStr}
${iss.html_url}`,
        x: 40 + col * 270,
        y: baseY + row * 185,
        w: 250,
        h: 165,
        color
      });
    }
    await taro2.ui.toast(`Added ${issues.length} issue card(s) from ${repoMeta.full_name} to Board.`, "success");
  }
  async function draftChangelogNote(taro2, gh2, explicitRepo, compare) {
    if (!taro2.context.canEdit) {
      throw new Error("You need edit permissions in this workspace to create a changelog Note.");
    }
    const target = explicitRepo || await resolveDefaultRepoSpec(taro2);
    if (!target) throw new Error("No repository configured for changelog generation.");
    const repoMeta = await gh2.getRepo(target.owner, target.repo);
    if (!taro2.context.canEdit) {
      throw new Error("You need edit permissions in this workspace to pin cards to a Board.");
    }
    const ok = await confirmPrivateWorkspaceExport(taro2, {
      isPrivate: repoMeta.private,
      fullName: repoMeta.full_name,
      targetLabel: "Note",
      interactive: true
    });
    if (!ok) return null;
    const fullName = repoMeta.full_name;
    let title = `${target.repo} changelog`;
    const lines = [];
    if (compare) {
      const diff = await gh2.compareRefs(target.owner, target.repo, compare.base, compare.head);
      title = `${target.repo}: ${compare.base}...${compare.head}`;
      lines.push(`# ${fullName} (${compare.base}...${compare.head})`);
      lines.push("");
      lines.push(`- **Commits:** ${diff.total_commits} (ahead by ${diff.ahead_by}, behind by ${diff.behind_by})`);
      lines.push(`- **Compare:** ${diff.html_url}`);
      lines.push("");
      lines.push("## Commits");
      for (const c of diff.commits.slice(0, 80)) {
        const author = c.author?.login ? ` (@${c.author.login})` : "";
        lines.push(`- \`${c.sha.slice(0, 7)}\` ${firstLine(c.commit.message)}${author}`);
      }
    } else {
      const prs = await gh2.listPullRequests(target.owner, target.repo, { state: "closed", perPage: 30 });
      const merged = prs.filter((p) => Boolean(p.merged_at)).slice(0, 25);
      const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      title = `${target.repo} changelog (${today})`;
      lines.push(`# ${fullName} changelog (${today})`);
      lines.push("");
      if (merged.length > 0) {
        lines.push("## Recently merged pull requests");
        for (const pr of merged) {
          const who = pr.user?.login ? ` by @${pr.user.login}` : "";
          lines.push(`- [#${pr.number}](${pr.html_url}) ${pr.title}${who}`);
        }
      } else {
        const commits = await gh2.listCommits(target.owner, target.repo, { perPage: 25 });
        lines.push("## Recent commits");
        for (const c of commits) {
          lines.push(`- \`${c.sha.slice(0, 7)}\` ${firstLine(c.commit.message)}`);
        }
      }
    }
    const created = await taro2.workspace.createItem({ kind: "note", title });
    await taro2.workspace.notes.replaceText(created.id, lines.join("\n"));
    await taro2.ui.openItem(created.id);
    return { itemId: created.id };
  }
  async function handleTaskCompletedEvent(taro2, gh2, payload) {
    if (payload.done === false) return;
    const wsCfg = await taro2.config.getWorkspace();
    if (!wsCfg.close_on_complete) return;
    const taskId = String(payload.taskId || "");
    const listId = String(payload.listId || "");
    if (!taskId || !listId) return;
    const signedIn = await gh2.hasToken();
    if (!signedIn) return;
    const syncMap = await taro2.storage.workspace.get(STORAGE_TASK_MAP_KEY) || {};
    const matchEntry = Object.entries(syncMap).find(
      ([, rec2]) => rec2.taskId === taskId && rec2.listId === listId && !rec2.isPr && rec2.state === "open"
    );
    if (!matchEntry) return;
    const [key, rec] = matchEntry;
    const parsed = parseRepoSpec(rec.repo);
    if (!parsed) return;
    try {
      await gh2.updateIssueState(parsed.owner, parsed.repo, rec.number, "closed");
      syncMap[key] = { ...rec, state: "closed", updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
      await taro2.storage.workspace.set(STORAGE_TASK_MAP_KEY, syncMap);
      await taro2.ui.toast(`Closed GitHub issue ${rec.repo}#${rec.number}.`, "success");
    } catch (err) {
      await taro2.ui.toast(
        `Could not close ${rec.repo}#${rec.number} on GitHub: ${err instanceof Error ? err.message : "permission denied"}`,
        "error"
      );
    }
  }
  function registerSproutTools(taro2, gh2) {
    const requireRepo = async (argRepo) => {
      const spec = await resolveDefaultRepoSpec(taro2, typeof argRepo === "string" ? argRepo : void 0);
      if (!spec) throw new Error("Specify a repository in owner/repo format or add a GitHub Repository item to this workspace.");
      return spec;
    };
    taro2.register.onSproutTool("repo_overview", async (args) => {
      const { owner, repo } = await requireRepo(args.repo);
      const [info, languages, branches, commits, runs] = await Promise.all([
        gh2.getRepo(owner, repo),
        gh2.getLanguages(owner, repo),
        gh2.listBranches(owner, repo, 20),
        gh2.listCommits(owner, repo, { perPage: 10 }),
        gh2.listWorkflowRuns(owner, repo, { perPage: 5 }).catch(() => [])
      ]);
      return {
        fullName: info.full_name,
        private: info.private,
        description: info.description,
        defaultBranch: info.default_branch,
        stars: info.stargazers_count,
        forks: info.forks_count,
        openIssuesCount: info.open_issues_count,
        languages,
        branches: branches.map((b) => b.name),
        recentCommits: commits.map((c) => ({
          sha: c.sha.slice(0, 7),
          message: firstLine(c.commit.message),
          author: c.author?.login || c.commit.author.name,
          date: c.commit.author.date
        })),
        recentCiRuns: runs.map((r) => ({
          name: r.name,
          branch: r.head_branch,
          status: r.status,
          conclusion: r.conclusion
        }))
      };
    });
    taro2.register.onSproutTool("search_issues", async (args) => {
      const rawQ = String(args.query || "is:open").trim();
      const spec = args.repo ? parseRepoSpec(String(args.repo)) : await resolveDefaultRepoSpec(taro2);
      const fullQuery = spec && !rawQ.includes("repo:") ? `repo:${repoFullName(spec.owner, spec.repo)} ${rawQ}` : rawQ;
      const limit = Math.min(30, Math.max(1, Number(args.limit) || 15));
      const res = await gh2.searchIssues(fullQuery, limit);
      return {
        totalCount: res.totalCount,
        items: res.items.map((it) => ({
          number: it.number,
          title: it.title,
          state: it.state,
          isPullRequest: Boolean(it.pull_request),
          author: it.user?.login,
          labels: it.labels.map((l) => l.name),
          url: it.html_url,
          updatedAt: it.updated_at
        }))
      };
    });
    taro2.register.onSproutTool("get_issue", async (args) => {
      const { owner, repo } = await requireRepo(args.repo);
      const num = Number(args.number);
      if (!Number.isFinite(num) || num <= 0) throw new Error("Provide a valid issue number.");
      const [issue, comments] = await Promise.all([
        gh2.getIssue(owner, repo, num),
        gh2.listIssueComments(owner, repo, num, 20)
      ]);
      return {
        number: issue.number,
        title: issue.title,
        state: issue.state,
        author: issue.user?.login,
        labels: issue.labels.map((l) => l.name),
        milestone: issue.milestone?.title || null,
        body: (issue.body || "").slice(0, 8e3),
        url: issue.html_url,
        comments: comments.map((c) => ({
          author: c.user?.login,
          createdAt: c.created_at,
          body: c.body.slice(0, 2e3)
        }))
      };
    });
    taro2.register.onSproutTool("get_pr_diff", async (args) => {
      const { owner, repo } = await requireRepo(args.repo);
      const num = Number(args.number);
      if (!Number.isFinite(num) || num <= 0) throw new Error("Provide a valid pull request number.");
      const [pr, files] = await Promise.all([
        gh2.getPullRequest(owner, repo, num),
        gh2.listPullRequestFiles(owner, repo, num)
      ]);
      return {
        number: pr.number,
        title: pr.title,
        state: pr.state,
        draft: pr.draft,
        merged: Boolean(pr.merged_at),
        base: pr.base.ref,
        head: pr.head.ref,
        additions: pr.additions,
        deletions: pr.deletions,
        changedFiles: pr.changed_files,
        body: (pr.body || "").slice(0, 4e3),
        files: files.slice(0, 25).map((f) => ({
          filename: f.filename,
          status: f.status,
          additions: f.additions,
          deletions: f.deletions,
          patch: f.patch ? f.patch.slice(0, 2500) : null
        }))
      };
    });
    taro2.register.onSproutTool("compare_refs", async (args) => {
      const { owner, repo } = await requireRepo(args.repo);
      const base = String(args.base || "").trim();
      const head = String(args.head || "").trim();
      if (!base || !head) throw new Error("Provide both base and head refs.");
      const cmp = await gh2.compareRefs(owner, repo, base, head);
      return {
        status: cmp.status,
        aheadBy: cmp.ahead_by,
        behindBy: cmp.behind_by,
        totalCommits: cmp.total_commits,
        url: cmp.html_url,
        commits: cmp.commits.slice(0, 50).map((c) => ({
          sha: c.sha.slice(0, 7),
          message: firstLine(c.commit.message),
          author: c.author?.login || c.commit.author.name
        })),
        files: (cmp.files || []).slice(0, 30).map((f) => ({
          filename: f.filename,
          status: f.status,
          additions: f.additions,
          deletions: f.deletions
        }))
      };
    });
    taro2.register.onSproutTool("read_file", async (args) => {
      const { owner, repo } = await requireRepo(args.repo);
      const filePath = String(args.path || "").trim();
      if (!filePath) throw new Error("Provide a repository file path.");
      const ref = typeof args.ref === "string" && args.ref.trim() ? args.ref.trim() : void 0;
      const content = await gh2.getRawFile(owner, repo, filePath, ref);
      return {
        repo: repoFullName(owner, repo),
        path: filePath,
        ref: ref || "default",
        truncated: content.length > 2e4,
        content: content.slice(0, 2e4)
      };
    });
    taro2.register.onSproutTool("list_actions", async (args) => {
      const { owner, repo } = await requireRepo(args.repo);
      const limit = Math.min(20, Math.max(1, Number(args.limit) || 10));
      const runs = await gh2.listWorkflowRuns(owner, repo, { perPage: limit });
      return {
        repo: repoFullName(owner, repo),
        runs: runs.map((r) => ({
          id: r.id,
          name: r.name,
          title: r.display_title,
          branch: r.head_branch,
          status: r.status,
          conclusion: r.conclusion,
          actor: r.actor?.login,
          createdAt: r.created_at,
          url: r.html_url
        }))
      };
    });
    taro2.register.onSproutTool("create_issue", async (args) => {
      const { owner, repo } = await requireRepo(args.repo);
      const title = String(args.title || "").trim();
      if (!title) throw new Error("Issue title is required.");
      const body = typeof args.body === "string" ? args.body : void 0;
      const labels = Array.isArray(args.labels) ? args.labels.map(String) : void 0;
      const created = await gh2.createIssue(owner, repo, { title, body, labels });
      return { number: created.number, title: created.title, url: created.html_url };
    });
    taro2.register.onSproutTool("comment_issue", async (args) => {
      const { owner, repo } = await requireRepo(args.repo);
      const num = Number(args.number);
      const body = String(args.body || "").trim();
      if (!Number.isFinite(num) || num <= 0 || !body) throw new Error("Provide valid issue number and body.");
      const c = await gh2.addComment(owner, repo, num, body);
      return { id: c.id, url: c.html_url };
    });
    taro2.register.onSproutTool("sync_now", async (args) => {
      const spec = args.repo ? parseRepoSpec(String(args.repo)) : null;
      const result = await syncReposToTaskList(taro2, gh2, { onlyRepo: spec || void 0, interactive: false });
      return result;
    });
  }

  // plugins/github/src/repoView.ts
  function ciStatusPill(status, conclusion) {
    const val = conclusion || status || "unknown";
    if (val === "success") return `<span class="gh-pill gh-pill-ok">passed</span>`;
    if (val === "failure" || val === "timed_out") return `<span class="gh-pill gh-pill-fail">${escapeHtml(val)}</span>`;
    if (val === "cancelled" || val === "skipped" || val === "neutral") return `<span class="gh-pill">${escapeHtml(val)}</span>`;
    return `<span class="gh-pill gh-pill-run">${escapeHtml(val.replace(/_/g, " "))}</span>`;
  }
  var CLEANUP_KEY = "__ghRepoCleanup";
  async function mountRepoView(root, context, taro2, gh2) {
    const rootAny = root;
    rootAny[CLEANUP_KEY]?.();
    const isEmbedded = Boolean(context.embedded);
    const isPersonal = Boolean(context.isPersonalWorkspace);
    let cleanupAuth = null;
    let unmounted = false;
    let autoRefreshSec = 60;
    let autoRefreshTimer = null;
    let silentRefreshing = false;
    let lastRefreshMs = Date.now();
    let repoLoadGen = 0;
    let searchGen = 0;
    let graphGen = 0;
    let commitGen = 0;
    let compareGen = 0;
    let codeTreeGen = 0;
    let codeFileGen = 0;
    let fileHistoryGen = 0;
    let issuesGen = 0;
    let issueDetailGen = 0;
    let prsGen = 0;
    let prDetailGen = 0;
    let runsGen = 0;
    let embedBranchGen = 0;
    let statsRetryTimer = null;
    let dispatchRefreshTimer = null;
    let pendingChordG = false;
    let chordTimer = null;
    const repoImgCache = /* @__PURE__ */ new Map();
    const MAX_REPO_IMG_CACHE = 40;
    const setRepoImgCache = (key, val) => {
      if (repoImgCache.has(key)) repoImgCache.delete(key);
      repoImgCache.set(key, val);
      while (repoImgCache.size > MAX_REPO_IMG_CACHE) {
        const oldest = repoImgCache.keys().next().value;
        if (!oldest) break;
        repoImgCache.delete(oldest);
      }
    };
    const embedBranchUserKey = context.itemId ? `github_embed_branch_v1:${context.itemId}` : "";
    const initialData = await taro2.item.getData();
    const savedUserEmbedBranch = embedBranchUserKey ? await taro2.storage.user.get(embedBranchUserKey).catch(() => null) : null;
    const state = {
      config: initialData || {},
      signedIn: await gh2.hasToken(),
      viewer: null,
      activeTab: initialData?.defaultTab || "overview",
      embedLens: initialData?.embedLens || "overview",
      embedBranch: initialData?.embedBranch || savedUserEmbedBranch || "",
      allowPrivateSync: false,
      configuring: !(initialData?.owner && initialData?.repo),
      pickerRepos: [],
      pickerFilter: "",
      pickerSearchResults: [],
      searchingPublicRepos: false,
      loadingPicker: false,
      repoSearchQuery: "",
      repoSearchScope: "all",
      repoSearching: false,
      searchPendingCount: 0,
      repoSearchError: null,
      searchCodeHits: [],
      searchFileHits: [],
      searchCommitHits: [],
      searchIssueHits: [],
      repo: null,
      loadingRepo: false,
      repoError: null,
      noAccess: false,
      languages: {},
      activityWeeks: [],
      activityComputing: false,
      contributors: [],
      readme: null,
      readmeLoaded: false,
      showReadme: true,
      branches: [],
      tags: [],
      graphMode: "all",
      graphCommits: [],
      graphSearch: "",
      graphPage: 1,
      loadingGraph: false,
      selectedCommitSha: null,
      selectedCommitDetail: null,
      loadingCommitDetail: false,
      graphCompareSha: null,
      graphCompareResult: null,
      loadingGraphCompare: false,
      compareBase: "",
      compareHead: "",
      compareResult: null,
      loadingCompare: false,
      showCreatePrForm: false,
      creatingPr: false,
      branchAheadBehind: {},
      milestones: [],
      releases: [],
      branchesLoaded: false,
      codeRef: "",
      codeTree: [],
      codeTreeTruncated: false,
      codePath: "",
      codeFilter: "",
      selectedFile: null,
      selectedFileContent: null,
      selectedFileError: null,
      selectedFileImageUrl: null,
      selectedFileHighlightLine: null,
      editingFile: false,
      editingFileSha: null,
      editorDraft: "",
      editFileMsg: "",
      editorTab: "edit",
      editorWrap: false,
      editorExpanded: false,
      editorFindOpen: false,
      editorFindQuery: "",
      editorReplaceQuery: "",
      editorFindCase: false,
      commitToNewBranch: false,
      newBranchName: "",
      creatingNewFile: false,
      newFileDraft: { path: "", content: "", msg: "" },
      newPrDraft: { title: "", body: "", draft: false },
      dispatchInputsDraft: "",
      prCommentDraft: "",
      committingFile: false,
      showFileHistory: false,
      fileHistoryCommits: [],
      loadingFileHistory: false,
      loadingFile: false,
      renderMdPreview: true,
      codeLoadedRef: null,
      issueState: "open",
      issueSearch: "",
      issueLabelFilter: "",
      issues: [],
      issuesLoaded: false,
      loadingIssues: false,
      showNewIssueForm: false,
      editingIssue: false,
      repoLabels: [],
      repoAssignees: [],
      triageMetaLoaded: false,
      selectedIssueNum: null,
      selectedIssueDetail: null,
      selectedIssueComments: [],
      loadingIssueDetail: false,
      prState: "open",
      prSearch: "",
      prs: [],
      prsLoaded: false,
      loadingPrs: false,
      selectedPrNum: null,
      selectedPrDetail: null,
      selectedPrReviews: [],
      selectedPrReviewComments: [],
      replyingThreadId: null,
      draftLineComment: null,
      diffFileFilter: "",
      diffMode: "unified",
      showShortcuts: false,
      prActionBusy: false,
      selectedPrSubTab: "overview",
      selectedPrComments: [],
      selectedPrFiles: [],
      selectedPrChecks: [],
      loadingPrDetail: false,
      runs: [],
      runsBranch: "",
      runsLoaded: false,
      loadingRuns: false,
      expandedRunId: null,
      runJobs: {},
      openLogJobId: null,
      jobLogs: {},
      loadingJobLogId: null,
      workflows: [],
      workflowsLoaded: false,
      showDispatchForm: false,
      dispatchingWorkflow: false
    };
    const resetRepoTransientState = () => {
      repoLoadGen++;
      searchGen++;
      graphGen++;
      commitGen++;
      compareGen++;
      codeTreeGen++;
      codeFileGen++;
      fileHistoryGen++;
      issuesGen++;
      issueDetailGen++;
      prsGen++;
      prDetailGen++;
      runsGen++;
      embedBranchGen++;
      if (statsRetryTimer) {
        clearTimeout(statsRetryTimer);
        statsRetryTimer = null;
      }
      if (dispatchRefreshTimer) {
        clearTimeout(dispatchRefreshTimer);
        dispatchRefreshTimer = null;
      }
      repoImgCache.clear();
      state.repo = null;
      state.loadingRepo = false;
      state.repoError = null;
      state.noAccess = false;
      state.allowPrivateSync = false;
      state.repoSearching = false;
      state.searchPendingCount = 0;
      state.loadingGraph = false;
      state.loadingCommitDetail = false;
      state.loadingGraphCompare = false;
      state.loadingCompare = false;
      state.creatingPr = false;
      state.committingFile = false;
      state.loadingFileHistory = false;
      state.loadingFile = false;
      state.loadingIssues = false;
      state.loadingIssueDetail = false;
      state.loadingPrs = false;
      state.loadingPrDetail = false;
      state.prActionBusy = false;
      state.loadingRuns = false;
      state.loadingJobLogId = null;
      state.dispatchingWorkflow = false;
      state.languages = {};
      state.activityWeeks = [];
      state.activityComputing = false;
      state.contributors = [];
      state.readme = null;
      state.readmeLoaded = false;
      state.branches = [];
      state.tags = [];
      state.graphMode = "all";
      state.graphCommits = [];
      state.graphSearch = "";
      state.graphPage = 1;
      state.selectedCommitSha = null;
      state.selectedCommitDetail = null;
      state.graphCompareSha = null;
      state.graphCompareResult = null;
      state.compareBase = "";
      state.compareHead = "";
      state.compareResult = null;
      state.showCreatePrForm = false;
      state.newPrDraft = { title: "", body: "", draft: false };
      state.branchAheadBehind = {};
      state.milestones = [];
      state.releases = [];
      state.branchesLoaded = false;
      state.codeRef = "";
      state.codeTree = [];
      state.codeTreeTruncated = false;
      state.codeLoadedRef = null;
      state.codeFilter = "";
      state.selectedFile = null;
      state.selectedFileContent = null;
      state.selectedFileError = null;
      state.selectedFileImageUrl = null;
      state.selectedFileHighlightLine = null;
      state.editingFile = false;
      state.editingFileSha = null;
      state.editorDraft = "";
      state.editFileMsg = "";
      state.commitToNewBranch = false;
      state.newBranchName = "";
      state.creatingNewFile = false;
      state.newFileDraft = { path: "", content: "", msg: "" };
      state.showFileHistory = false;
      state.fileHistoryCommits = [];
      state.codePath = "";
      state.repoSearchQuery = "";
      state.repoSearchError = null;
      state.searchCodeHits = [];
      state.searchFileHits = [];
      state.searchCommitHits = [];
      state.searchIssueHits = [];
      state.issues = [];
      state.issuesLoaded = false;
      state.showNewIssueForm = false;
      state.editingIssue = false;
      state.repoLabels = [];
      state.repoAssignees = [];
      state.triageMetaLoaded = false;
      state.selectedIssueNum = null;
      state.selectedIssueDetail = null;
      state.selectedIssueComments = [];
      state.prs = [];
      state.prsLoaded = false;
      state.selectedPrNum = null;
      state.selectedPrDetail = null;
      state.selectedPrReviews = [];
      state.selectedPrReviewComments = [];
      state.selectedPrComments = [];
      state.selectedPrFiles = [];
      state.selectedPrChecks = [];
      state.replyingThreadId = null;
      state.draftLineComment = null;
      state.diffFileFilter = "";
      state.prCommentDraft = "";
      state.runs = [];
      state.runsBranch = "";
      state.runsLoaded = false;
      state.expandedRunId = null;
      state.runJobs = {};
      state.openLogJobId = null;
      state.jobLogs = {};
      state.workflows = [];
      state.workflowsLoaded = false;
      state.showDispatchForm = false;
      state.dispatchInputsDraft = "";
      state.embedBranch = state.config.embedBranch || "";
    };
    const loadPickerRepos = async () => {
      if (!state.signedIn) return;
      state.loadingPicker = true;
      render();
      try {
        state.pickerRepos = await gh2.listUserRepos(1, 50);
      } catch {
        state.pickerRepos = [];
      } finally {
        state.loadingPicker = false;
        render();
      }
    };
    const persistSafeRepoMeta = async (repo, openPrCount) => {
      if (!context.canEdit) return;
      const patch = buildSafeItemConfigPatch(repo, isPersonal);
      const summary = buildSafeItemSummary(repo, isPersonal, openPrCount);
      const searchText = buildSafeItemSearchText(repo, isPersonal, state.issues, state.graphCommits);
      await taro2.item.setData(patch).catch(() => {
      });
      await taro2.item.setSummary(summary).catch(() => {
      });
      await taro2.item.setSearchText(searchText).catch(() => {
      });
    };
    const loadRepoCore = async (bypassCache = false) => {
      const owner = state.config.owner;
      const repoName = state.config.repo;
      if (!owner || !repoName) {
        state.configuring = true;
        render();
        return;
      }
      const gen = ++repoLoadGen;
      state.configuring = false;
      state.repoError = null;
      state.noAccess = false;
      if (!bypassCache && !state.repo) {
        const warm = await loadWarmRepoCache(taro2, owner, repoName);
        if (warm && gen === repoLoadGen && !unmounted) {
          state.repo = warm.repo;
          if (warm.languages) state.languages = warm.languages;
          if (warm.branches?.length) state.branches = warm.branches;
          if (warm.runs?.length) {
            state.runs = warm.runs;
            state.runsLoaded = true;
          }
          if (warm.latestCommits?.length) {
            state.graphCommits = warm.latestCommits;
            state.activityWeeks = synthesizeWeeklyActivityFromCommits(warm.latestCommits);
          }
          if (warm.readme !== void 0) {
            state.readme = warm.readme;
            state.readmeLoaded = true;
          }
          if (!state.codeRef) state.codeRef = warm.repo.default_branch;
          if (!state.compareBase) state.compareBase = warm.repo.default_branch;
          const repoPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`;
          gh2.seedWarmEntry(repoPath, warm.repo, warm.etags?.[repoPath]);
          if (warm.languages) {
            const langPath = `${repoPath}/languages`;
            gh2.seedWarmEntry(langPath, warm.languages, warm.etags?.[langPath]);
          }
          render();
        }
      }
      state.loadingRepo = !state.repo;
      if (state.loadingRepo) render();
      try {
        state.signedIn = await gh2.hasToken();
        if (state.signedIn && !state.viewer) {
          state.viewer = await gh2.getViewer().catch(() => null);
        }
        const repo = await gh2.getRepo(owner, repoName, bypassCache);
        if (unmounted || gen !== repoLoadGen) return;
        state.repo = repo;
        state.allowPrivateSync = repo.private ? await getUserPrivateWorkspaceSyncOptIn(taro2, repo.owner.login, repo.name) : false;
        if (unmounted || gen !== repoLoadGen) return;
        if (!state.codeRef) state.codeRef = repo.default_branch;
        if (!state.compareBase) state.compareBase = repo.default_branch;
        void persistSafeRepoMeta(repo);
        const activeEmbedBranch = state.embedBranch || repo.default_branch;
        if (isEmbedded) {
          const [langs, branches, commits, runs] = await Promise.all([
            gh2.getLanguages(owner, repoName).catch(() => state.languages),
            gh2.listBranches(owner, repoName, 15).catch(() => state.branches),
            gh2.listCommits(owner, repoName, { sha: activeEmbedBranch, perPage: 10 }).catch(() => state.graphCommits),
            gh2.listWorkflowRuns(owner, repoName, { branch: state.embedBranch || void 0, perPage: 6 }).catch(() => state.runs)
          ]);
          if (unmounted || gen !== repoLoadGen) return;
          state.languages = langs;
          state.branches = branches;
          state.graphCommits = commits;
          state.activityWeeks = synthesizeWeeklyActivityFromCommits(commits);
          state.runs = runs;
          state.runsLoaded = true;
          void ensureEmbedLensLoaded(state.embedLens);
        } else {
          const [commits, runs, langs, branches] = await Promise.all([
            gh2.listCommits(owner, repoName, { sha: repo.default_branch, perPage: 35 }).catch(() => state.graphCommits),
            gh2.listWorkflowRuns(owner, repoName, { perPage: 10 }).catch(() => state.runs),
            gh2.getLanguages(owner, repoName).catch(() => state.languages),
            gh2.listBranches(owner, repoName, 40).catch(() => state.branches)
          ]);
          if (unmounted || gen !== repoLoadGen) return;
          state.graphCommits = commits;
          state.runs = runs;
          state.runsLoaded = true;
          state.languages = langs;
          state.branches = branches;
          if (!state.activityWeeks.length && commits.length) {
            state.activityWeeks = synthesizeWeeklyActivityFromCommits(commits);
          }
          if (!state.compareHead && branches.length > 1) {
            const other = branches.find((b) => b.name !== repo.default_branch);
            if (other) state.compareHead = other.name;
          }
          state.loadingRepo = false;
          render();
          const readmePromise = loadReadme(owner, repoName, repo.default_branch, gen);
          if (state.activeTab !== "overview") {
            void ensureTabLoaded(state.activeTab);
          }
          if (state.codeLoadedRef !== repo.default_branch && !state.codeTree.length) {
            void gh2.getRepoTree(owner, repoName, repo.default_branch).then((treeRes) => {
              if (!unmounted && gen === repoLoadGen && !state.codeTree.length) {
                state.codeTree = treeRes.tree;
                state.codeTreeTruncated = treeRes.truncated;
                state.codeLoadedRef = repo.default_branch;
              }
            }).catch(() => {
            });
          }
          const [tags, act, contribs] = await Promise.all([
            gh2.listTags(owner, repoName, 30).catch(() => state.tags),
            gh2.getCommitActivity(owner, repoName).catch(() => ({ status: 0, weeks: [] })),
            gh2.getContributorsStats(owner, repoName).catch(() => ({ status: 0, contributors: [] }))
          ]);
          if (unmounted || gen !== repoLoadGen) return;
          state.tags = tags;
          state.activityComputing = act.status === 202;
          if (act.weeks.length > 0) state.activityWeeks = act.weeks;
          if (contribs.contributors.length > 0) state.contributors = contribs.contributors;
          if (state.activityComputing && !statsRetryTimer) {
            statsRetryTimer = setTimeout(async () => {
              statsRetryTimer = null;
              if (unmounted || gen !== repoLoadGen || !state.repo) return;
              const [act2, contribs2] = await Promise.all([
                gh2.getCommitActivity(owner, repoName).catch(() => ({ status: 0, weeks: [] })),
                gh2.getContributorsStats(owner, repoName).catch(() => ({ status: 0, contributors: [] }))
              ]);
              if (unmounted || gen !== repoLoadGen) return;
              state.activityComputing = act2.status === 202;
              if (act2.weeks.length > 0) state.activityWeeks = act2.weeks;
              if (contribs2.contributors.length > 0) state.contributors = contribs2.contributors;
              render();
            }, 2500);
          }
          await readmePromise;
          if (unmounted || gen !== repoLoadGen) return;
          const repoPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`;
          void saveWarmRepoCache(taro2, owner, repoName, {
            savedAt: Date.now(),
            repo,
            languages: state.languages,
            branches: state.branches,
            runs: state.runs,
            latestCommits: state.graphCommits,
            readme: state.readme,
            etags: gh2.exportEtags([repoPath, `${repoPath}/languages`])
          });
        }
      } catch (err) {
        if (unmounted || gen !== repoLoadGen) return;
        if (err instanceof GitHubApiError && (err.isNotFound || err.isAuthError || err.isForbidden)) {
          state.noAccess = true;
          state.repoError = err.message;
          if (context.canEdit && state.config.isPrivateHint) {
            void taro2.item.setSummary(buildPrivateRepoFallbackSummary(owner, repoName)).catch(() => {
            });
          }
        } else {
          state.repoError = err instanceof Error ? err.message : "Could not load repository.";
        }
      } finally {
        if (gen === repoLoadGen) {
          lastRefreshMs = Date.now();
          state.loadingRepo = false;
          render();
        }
      }
    };
    const loadReadme = async (owner, repoName, ref, gen = repoLoadGen) => {
      try {
        const next = await gh2.getReadme(owner, repoName, ref);
        if (unmounted || gen !== repoLoadGen) return;
        state.readme = next;
      } catch {
        if (unmounted || gen !== repoLoadGen) return;
        if (!state.readmeLoaded) state.readme = null;
      } finally {
        if (!unmounted && gen === repoLoadGen) {
          state.readmeLoaded = true;
          render();
        }
      }
    };
    const loadGraphData = async () => {
      if (!state.repo) return;
      const gGen = ++graphGen;
      const rGen = repoLoadGen;
      const owner = state.repo.owner.login;
      const repoName = state.repo.name;
      const defaultBranch = state.repo.default_branch;
      state.loadingGraph = true;
      render();
      try {
        if (state.graphMode === "all") {
          const branchList = state.branches.length ? state.branches : await gh2.listBranches(owner, repoName, 40);
          if (unmounted || gGen !== graphGen || rGen !== repoLoadGen) return;
          state.branches = branchList;
          const sorted = [
            ...branchList.filter((b) => b.name === defaultBranch),
            ...branchList.filter((b) => b.name !== defaultBranch)
          ].slice(0, 6);
          const perBranch = sorted.length > 2 ? 25 : 40;
          const lists = await Promise.all(
            sorted.map(
              (b) => gh2.listCommits(owner, repoName, { sha: b.name, perPage: perBranch, page: state.graphPage }).catch(() => [])
            )
          );
          if (unmounted || gGen !== graphGen || rGen !== repoLoadGen) return;
          const merged = mergeBranchCommits(
            state.graphPage > 1 ? [state.graphCommits, ...lists] : lists,
            state.graphPage * 90
          );
          state.graphCommits = merged;
        } else {
          const list = await gh2.listCommits(owner, repoName, {
            sha: state.graphMode,
            perPage: 45,
            page: state.graphPage
          });
          if (unmounted || gGen !== graphGen || rGen !== repoLoadGen) return;
          state.graphCommits = state.graphPage > 1 ? mergeBranchCommits([state.graphCommits, list], state.graphPage * 60) : list;
        }
      } catch (err) {
        if (gGen === graphGen && rGen === repoLoadGen) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not load commit graph.", "error");
        }
      } finally {
        if (gGen === graphGen && rGen === repoLoadGen) {
          state.loadingGraph = false;
          render();
        }
      }
    };
    const loadCommitDetail = async (sha) => {
      if (!state.repo) return;
      const cGen = ++commitGen;
      const rGen = repoLoadGen;
      state.selectedCommitSha = sha;
      state.selectedCommitDetail = null;
      state.graphCompareSha = null;
      state.graphCompareResult = null;
      state.loadingCommitDetail = true;
      render();
      try {
        const detail = await gh2.getCommit(state.repo.owner.login, state.repo.name, sha);
        if (unmounted || cGen !== commitGen || rGen !== repoLoadGen) return;
        state.selectedCommitDetail = detail;
      } catch (err) {
        if (cGen === commitGen && rGen === repoLoadGen) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not load commit diff.", "error");
        }
      } finally {
        if (cGen === commitGen && rGen === repoLoadGen) {
          state.loadingCommitDetail = false;
          render();
        }
      }
    };
    const loadCommitCompare = async (baseSha, headSha) => {
      if (!state.repo || baseSha === headSha) return;
      const cGen = ++commitGen;
      const rGen = repoLoadGen;
      state.selectedCommitSha = headSha;
      state.loadingCommitDetail = false;
      state.graphCompareSha = baseSha;
      state.graphCompareResult = null;
      state.loadingGraphCompare = true;
      render();
      try {
        const cmp = await gh2.compareRefs(state.repo.owner.login, state.repo.name, baseSha, headSha);
        if (unmounted || cGen !== commitGen || rGen !== repoLoadGen) return;
        state.graphCompareResult = cmp;
      } catch (err) {
        if (cGen === commitGen && rGen === repoLoadGen) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not compare commits.", "error");
        }
      } finally {
        if (cGen === commitGen && rGen === repoLoadGen) {
          state.loadingGraphCompare = false;
          render();
        }
      }
    };
    const loadBranchesExtras = async () => {
      if (!state.repo) return;
      const rGen = repoLoadGen;
      const owner = state.repo.owner.login;
      const repoName = state.repo.name;
      const defaultBranch = state.repo.default_branch;
      const [milestones, releases] = await Promise.all([
        gh2.listMilestones(owner, repoName, "all").catch(() => []),
        gh2.listReleases(owner, repoName, 15).catch(() => [])
      ]);
      if (unmounted || rGen !== repoLoadGen) return;
      state.milestones = milestones;
      state.releases = releases;
      state.branchesLoaded = true;
      render();
      const others = state.branches.filter((b) => b.name !== defaultBranch && !state.branchAheadBehind[b.name]).slice(0, 6);
      if (!others.length) return;
      let updatedAny = false;
      await runWithConcurrency(others, 4, async (b) => {
        try {
          const cmp = await gh2.compareRefs(owner, repoName, defaultBranch, b.name);
          if (unmounted || rGen !== repoLoadGen) return;
          state.branchAheadBehind[b.name] = { ahead: cmp.ahead_by, behind: cmp.behind_by };
          updatedAny = true;
        } catch {
        }
      });
      if (updatedAny && !unmounted && rGen === repoLoadGen && !isUserTypingOrInspectingPopover()) {
        render();
      }
    };
    const runCompare = async () => {
      if (!state.repo || !state.compareBase || !state.compareHead) return;
      const cGen = ++compareGen;
      const rGen = repoLoadGen;
      state.loadingCompare = true;
      state.compareResult = null;
      render();
      try {
        const res = await gh2.compareRefs(
          state.repo.owner.login,
          state.repo.name,
          state.compareBase,
          state.compareHead
        );
        if (unmounted || cGen !== compareGen || rGen !== repoLoadGen) return;
        state.compareResult = res;
      } catch (err) {
        if (cGen === compareGen && rGen === repoLoadGen) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Compare failed.", "error");
        }
      } finally {
        if (cGen === compareGen && rGen === repoLoadGen) {
          state.loadingCompare = false;
          render();
        }
      }
    };
    const loadCodeTree = async (ref) => {
      if (!state.repo) return;
      const tGen = ++codeTreeGen;
      const rGen = repoLoadGen;
      state.codeRef = ref;
      try {
        const res = await gh2.getRepoTree(state.repo.owner.login, state.repo.name, ref);
        if (unmounted || tGen !== codeTreeGen || rGen !== repoLoadGen) return;
        state.codeTree = res.tree;
        state.codeTreeTruncated = res.truncated;
        state.codeLoadedRef = ref;
      } catch (err) {
        if (tGen === codeTreeGen && rGen === repoLoadGen) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not load repository tree.", "error");
        }
      }
      if (!unmounted && tGen === codeTreeGen && rGen === repoLoadGen) render();
    };
    const isImageFile = (filePath) => /\.(png|jpe?g|gif|webp|svg|ico)$/i.test(filePath);
    const loadCodeFile = async (filePath, highlightQuery) => {
      if (!state.repo) return;
      const fGen = ++codeFileGen;
      const rGen = repoLoadGen;
      const owner = state.repo.owner.login;
      const repoName = state.repo.name;
      const ref = state.codeRef || state.repo.default_branch;
      state.selectedFile = filePath;
      state.selectedFileContent = null;
      state.selectedFileError = null;
      state.selectedFileImageUrl = null;
      state.selectedFileHighlightLine = null;
      state.editingFile = false;
      state.editingFileSha = null;
      state.showFileHistory = false;
      state.fileHistoryCommits = [];
      state.loadingFile = true;
      render();
      try {
        if (isImageFile(filePath)) {
          const cacheKey = `${owner}/${repoName}@${ref}:${filePath}`;
          const dataUrl = repoImgCache.get(cacheKey) || await gh2.getRepoImageDataUrl(owner, repoName, filePath, ref);
          if (unmounted || fGen !== codeFileGen || rGen !== repoLoadGen) return;
          if (dataUrl) {
            setRepoImgCache(cacheKey, dataUrl);
            state.selectedFileImageUrl = dataUrl;
          } else {
            state.selectedFileError = "Image preview is unavailable (file may exceed 1 MB or contain unsupported SVG content).";
          }
        } else {
          const text = await gh2.getRawFile(owner, repoName, filePath, ref);
          if (unmounted || fGen !== codeFileGen || rGen !== repoLoadGen) return;
          state.selectedFileContent = text;
          if (highlightQuery) {
            state.selectedFileHighlightLine = findFirstMatchingLine(text, highlightQuery);
          }
        }
      } catch (err) {
        if (unmounted || fGen !== codeFileGen || rGen !== repoLoadGen) return;
        state.selectedFileError = err instanceof Error ? err.message : String(err);
      } finally {
        if (fGen === codeFileGen && rGen === repoLoadGen) {
          state.loadingFile = false;
          render();
        }
      }
    };
    const loadFileHistory = async (filePath) => {
      if (!state.repo) return;
      const hGen = ++fileHistoryGen;
      const rGen = repoLoadGen;
      state.showFileHistory = true;
      state.loadingFileHistory = true;
      render();
      try {
        const list = await gh2.listCommits(state.repo.owner.login, state.repo.name, {
          sha: state.codeRef || state.repo.default_branch,
          path: filePath,
          perPage: 20
        });
        if (unmounted || hGen !== fileHistoryGen || rGen !== repoLoadGen) return;
        state.fileHistoryCommits = list;
      } catch (err) {
        if (hGen === fileHistoryGen && rGen === repoLoadGen) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not load file history.", "error");
        }
      } finally {
        if (hGen === fileHistoryGen && rGen === repoLoadGen) {
          state.loadingFileHistory = false;
          render();
        }
      }
    };
    const ensureTriageMeta = async () => {
      if (!state.repo || state.triageMetaLoaded) return;
      const rGen = repoLoadGen;
      const owner = state.repo.owner.login;
      const repoName = state.repo.name;
      const [labels, assignees, milestones] = await Promise.all([
        gh2.listLabels(owner, repoName).catch(() => []),
        gh2.listAssignees(owner, repoName).catch(() => []),
        state.milestones.length ? Promise.resolve(state.milestones) : gh2.listMilestones(owner, repoName, "open").catch(() => [])
      ]);
      if (unmounted || rGen !== repoLoadGen) return;
      state.repoLabels = labels;
      state.repoAssignees = assignees;
      if (!state.milestones.length) state.milestones = milestones;
      state.triageMetaLoaded = true;
      if (!isUserTypingOrInspectingPopover()) render();
    };
    const loadIssues = async () => {
      if (!state.repo) return;
      const iGen = ++issuesGen;
      const rGen = repoLoadGen;
      state.loadingIssues = true;
      render();
      try {
        const raw = await gh2.listIssues(state.repo.owner.login, state.repo.name, {
          state: state.issueState,
          perPage: 60
        });
        if (unmounted || iGen !== issuesGen || rGen !== repoLoadGen) return;
        state.issues = raw.filter((it) => !it.pull_request);
        state.issuesLoaded = true;
        void persistSafeRepoMeta(state.repo);
      } catch (err) {
        if (iGen === issuesGen && rGen === repoLoadGen) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not load issues.", "error");
        }
      } finally {
        if (iGen === issuesGen && rGen === repoLoadGen) {
          state.loadingIssues = false;
          render();
        }
      }
    };
    const loadIssueDetail = async (num) => {
      if (!state.repo) return;
      const dGen = ++issueDetailGen;
      const rGen = repoLoadGen;
      const owner = state.repo.owner.login;
      const repoName = state.repo.name;
      state.selectedIssueNum = num;
      state.selectedIssueDetail = state.issues.find((i) => i.number === num) || null;
      state.editingIssue = false;
      state.selectedIssueComments = [];
      state.loadingIssueDetail = true;
      render();
      try {
        const needFetchIssue = !state.selectedIssueDetail;
        const [fetchedIssue, comments] = await Promise.all([
          needFetchIssue ? gh2.getIssue(owner, repoName, num).catch(() => null) : Promise.resolve(state.selectedIssueDetail),
          gh2.listIssueComments(owner, repoName, num)
        ]);
        if (unmounted || dGen !== issueDetailGen || rGen !== repoLoadGen) return;
        if (fetchedIssue) state.selectedIssueDetail = fetchedIssue;
        state.selectedIssueComments = comments;
        if (state.signedIn && !state.triageMetaLoaded) {
          void ensureTriageMeta();
        }
      } catch {
        if (dGen === issueDetailGen && rGen === repoLoadGen) {
          state.selectedIssueComments = [];
        }
      } finally {
        if (dGen === issueDetailGen && rGen === repoLoadGen) {
          state.loadingIssueDetail = false;
          render();
        }
      }
    };
    const loadPrs = async () => {
      if (!state.repo) return;
      const pGen = ++prsGen;
      const rGen = repoLoadGen;
      state.loadingPrs = true;
      render();
      try {
        const list = await gh2.listPullRequests(state.repo.owner.login, state.repo.name, {
          state: state.prState,
          perPage: 40
        });
        if (unmounted || pGen !== prsGen || rGen !== repoLoadGen) return;
        state.prs = list;
        state.prsLoaded = true;
        if (state.prState === "open") {
          void persistSafeRepoMeta(state.repo, state.prs.length);
        }
      } catch (err) {
        if (pGen === prsGen && rGen === repoLoadGen) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not load pull requests.", "error");
        }
      } finally {
        if (pGen === prsGen && rGen === repoLoadGen) {
          state.loadingPrs = false;
          render();
        }
      }
    };
    const loadPrDetail = async (num) => {
      if (!state.repo) return;
      const dGen = ++prDetailGen;
      const rGen = repoLoadGen;
      const owner = state.repo.owner.login;
      const repoName = state.repo.name;
      state.selectedPrNum = num;
      state.selectedPrDetail = null;
      state.selectedPrReviews = [];
      state.selectedPrReviewComments = [];
      state.replyingThreadId = null;
      state.draftLineComment = null;
      state.prCommentDraft = "";
      state.selectedPrComments = [];
      state.selectedPrFiles = [];
      state.selectedPrChecks = [];
      state.loadingPrDetail = true;
      render();
      try {
        const [detail, comments, files, reviews, reviewComments] = await Promise.all([
          gh2.getPullRequest(owner, repoName, num),
          gh2.listIssueComments(owner, repoName, num),
          gh2.listPullRequestFiles(owner, repoName, num),
          gh2.listPullRequestReviews(owner, repoName, num),
          gh2.listPullRequestReviewComments(owner, repoName, num)
        ]);
        if (unmounted || dGen !== prDetailGen || rGen !== repoLoadGen) return;
        state.selectedPrDetail = detail;
        state.selectedPrComments = comments;
        state.selectedPrFiles = files;
        state.selectedPrReviews = reviews;
        state.selectedPrReviewComments = reviewComments;
        const checks = await gh2.listCheckRuns(owner, repoName, detail.head.sha);
        if (unmounted || dGen !== prDetailGen || rGen !== repoLoadGen) return;
        state.selectedPrChecks = checks;
      } catch (err) {
        if (dGen === prDetailGen && rGen === repoLoadGen) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not load pull request.", "error");
        }
      } finally {
        if (dGen === prDetailGen && rGen === repoLoadGen) {
          state.loadingPrDetail = false;
          render();
        }
      }
    };
    const loadJobLogs = async (jobId) => {
      if (!state.repo) return;
      if (state.openLogJobId === jobId) {
        state.openLogJobId = null;
        render();
        return;
      }
      const rGen = repoLoadGen;
      state.openLogJobId = jobId;
      if (state.jobLogs[jobId]) {
        render();
        return;
      }
      state.loadingJobLogId = jobId;
      render();
      try {
        const rawLog = await gh2.getWorkflowJobLogs(state.repo.owner.login, state.repo.name, jobId);
        if (unmounted || rGen !== repoLoadGen) return;
        state.jobLogs[jobId] = rawLog.length > 75e4 ? rawLog.slice(-75e4) : rawLog;
      } catch (err) {
        if (unmounted || rGen !== repoLoadGen) return;
        state.jobLogs[jobId] = `Could not fetch job logs: ${err instanceof Error ? err.message : String(err)}`;
      } finally {
        if (rGen === repoLoadGen) {
          state.loadingJobLogId = null;
          render();
        }
      }
    };
    const loadWorkflows = async () => {
      if (!state.repo || state.workflowsLoaded) return;
      const rGen = repoLoadGen;
      const wfs = await gh2.listWorkflows(state.repo.owner.login, state.repo.name);
      if (unmounted || rGen !== repoLoadGen) return;
      state.workflows = wfs;
      state.workflowsLoaded = true;
      render();
    };
    const loadRuns = async () => {
      if (!state.repo) return;
      const aGen = ++runsGen;
      const rGen = repoLoadGen;
      state.loadingRuns = true;
      render();
      try {
        const runs = await gh2.listWorkflowRuns(state.repo.owner.login, state.repo.name, {
          branch: state.runsBranch || void 0,
          perPage: 25
        });
        if (unmounted || aGen !== runsGen || rGen !== repoLoadGen) return;
        state.runs = runs;
        state.runsLoaded = true;
      } catch (err) {
        if (aGen === runsGen && rGen === repoLoadGen) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not load workflow runs.", "error");
        }
      } finally {
        if (aGen === runsGen && rGen === repoLoadGen) {
          state.loadingRuns = false;
          render();
        }
      }
    };
    const computeLocalSearchHits = (q) => {
      const lower = q.toLowerCase();
      state.searchFileHits = state.codeTree.filter((e) => e.type === "blob" && e.path.toLowerCase().includes(lower)).slice(0, 40);
      state.searchCommitHits = state.graphCommits.filter(
        (c) => c.sha.toLowerCase().includes(lower) || c.commit.message.toLowerCase().includes(lower) || (c.author?.login || c.commit.author.name || "").toLowerCase().includes(lower)
      ).slice(0, 20);
      const localIssues = state.issues.filter(
        (i) => i.title.toLowerCase().includes(lower) || String(i.number) === lower
      );
      state.searchIssueHits = localIssues.slice(0, 20);
    };
    const runRepoSearch = async (rawQuery) => {
      if (!state.repo) return;
      const q = rawQuery.trim();
      const sGen = ++searchGen;
      state.repoSearchQuery = q;
      state.repoSearchError = null;
      if (!q) {
        state.searchCodeHits = [];
        state.searchFileHits = [];
        state.searchCommitHits = [];
        state.searchIssueHits = [];
        state.repoSearching = false;
        state.searchPendingCount = 0;
        render();
        return;
      }
      state.activeTab = "search";
      state.searchCodeHits = [];
      computeLocalSearchHits(q);
      const owner = state.repo.owner.login;
      const repoName = state.repo.name;
      const ref = state.codeRef || state.repo.default_branch;
      const scope = state.repoSearchScope;
      const tasks = [];
      const wantFiles = scope === "all" || scope === "files";
      const wantCode = scope === "all" || scope === "code";
      const wantCommits = scope === "all" || scope === "commits";
      const wantIssues = scope === "all" || scope === "issues";
      const finishOne = () => {
        if (unmounted || sGen !== searchGen) return;
        state.searchPendingCount = Math.max(0, state.searchPendingCount - 1);
        if (state.searchPendingCount === 0) state.repoSearching = false;
        render();
      };
      if (wantFiles && state.codeLoadedRef !== ref && !state.codeTree.length) {
        tasks.push(
          gh2.getRepoTree(owner, repoName, ref).then((res) => {
            if (unmounted || sGen !== searchGen) return;
            state.codeTree = res.tree;
            state.codeTreeTruncated = res.truncated;
            state.codeLoadedRef = ref;
            const lower = q.toLowerCase();
            state.searchFileHits = state.codeTree.filter((e) => e.type === "blob" && e.path.toLowerCase().includes(lower)).slice(0, 40);
          }).catch(() => {
          }).finally(finishOne)
        );
      }
      if (wantCode) {
        tasks.push(
          gh2.searchCode(owner, repoName, q, 20).then((res) => {
            if (unmounted || sGen !== searchGen) return;
            state.searchCodeHits = res.items.map((hit) => ({
              name: hit.name,
              path: hit.path,
              html_url: hit.html_url,
              fragment: hit.text_matches?.[0]?.fragment || ""
            }));
          }).catch(() => {
            if (unmounted || sGen !== searchGen) return;
            if (!state.signedIn) {
              state.repoSearchError = "GitHub requires sign-in for code content search. File names, commits, issues and PRs are shown below.";
            }
          }).finally(finishOne)
        );
      }
      if (wantCommits) {
        tasks.push(
          gh2.searchCommits(owner, repoName, q, 20).then((res) => {
            if (unmounted || sGen !== searchGen) return;
            if (res.items.length) state.searchCommitHits = res.items;
          }).catch(() => {
          }).finally(finishOne)
        );
      }
      if (wantIssues) {
        tasks.push(
          gh2.searchIssues(`repo:${owner}/${repoName} ${q}`, 20).then((res) => {
            if (unmounted || sGen !== searchGen) return;
            state.searchIssueHits = res.items;
          }).catch(() => {
          }).finally(finishOne)
        );
      }
      state.searchPendingCount = tasks.length;
      state.repoSearching = tasks.length > 0;
      render();
      if (tasks.length) {
        await Promise.allSettled(tasks);
      }
    };
    const ensureTabLoaded = async (tab) => {
      if (!state.repo) return;
      if (tab === "graph") await loadGraphData();
      else if (tab === "branches" && !state.branchesLoaded) await loadBranchesExtras();
      else if (tab === "code" && state.codeLoadedRef !== (state.codeRef || state.repo.default_branch)) {
        await loadCodeTree(state.codeRef || state.repo.default_branch);
      } else if (tab === "issues" && !state.issuesLoaded) await loadIssues();
      else if (tab === "prs" && !state.prsLoaded) await loadPrs();
      else if (tab === "actions" && !state.runsLoaded) await loadRuns();
    };
    const ensureEmbedLensLoaded = async (lens) => {
      if (!state.repo) return;
      if (lens === "issues" && !state.issuesLoaded) await loadIssues();
      else if (lens === "prs" && !state.prsLoaded) await loadPrs();
      else if (lens === "actions" && !state.runsLoaded) await loadRuns();
    };
    const renderSetupView = () => {
      const filtered = state.pickerRepos.filter((r) => {
        if (!state.pickerFilter.trim()) return true;
        const q = state.pickerFilter.trim().toLowerCase();
        return r.full_name.toLowerCase().includes(q) || (r.description || "").toLowerCase().includes(q);
      });
      return `
      <div class="gh-setup">
        <div class="taro-card">
          <h2 class="gh-h2 gh-row-inline">${renderGitHubMarkSvg(18)}<span>Connect a GitHub repository</span></h2>
          <p class="taro-muted gh-small">
            Link any public or private repository to explore its branch graph, commits, diffs, code, issues, PRs, Actions CI, and stats right inside Taro.
          </p>
          ${!isPersonal ? `
            <div class="gh-privacy-note">
              <strong>Shared workspace privacy:</strong> Private repositories are fetched live with each member's own GitHub sign-in and are never cached in shared workspace storage. Members without GitHub access to a private repo will see no private data.
            </div>
          ` : ""}
          <div id="gh-manual-repo-form" class="gh-row-inline gh-mt-10" role="search">
            <input id="gh-manual-repo-input" class="taro-input" placeholder="owner/repo, GitHub URL, or search query..." value="${state.config.owner && state.config.repo ? escapeHtml(repoFullName(state.config.owner, state.config.repo)) : ""}" />
            <button type="button" id="gh-manual-repo-submit" class="taro-btn taro-btn-primary">Link or search</button>
          </div>
          ${state.searchingPublicRepos ? '<div class="gh-empty taro-muted gh-small">Searching GitHub repositories...</div>' : ""}
          ${state.pickerSearchResults.length ? `
            <div class="gh-picker-list gh-mt-8">
              ${state.pickerSearchResults.slice(0, 10).map((r) => `
                  <div class="gh-picker-row">
                    <div class="gh-picker-main">
                      <div class="gh-strong">${escapeHtml(r.full_name)} ${r.private ? '<span class="gh-pill gh-pill-private">Private</span>' : ""}</div>
                      <div class="taro-muted gh-small">${r.description ? `${escapeHtml(r.description.slice(0, 95))} · ` : ""}${r.language ? `${escapeHtml(r.language)} · ` : ""}${formatCompactNumber(r.stargazers_count)} stars</div>
                    </div>
                    <button type="button" class="taro-btn gh-btn-sm" data-pick-repo="${escapeHtml(r.full_name)}" data-private="${r.private ? "1" : "0"}">Select</button>
                  </div>
                `).join("")}
            </div>
          ` : ""}
        </div>

        ${state.signedIn ? `
          <div class="taro-card gh-mt-10">
            <div class="gh-section-head">
              <h3 class="gh-section-title">Or pick from your GitHub repositories</h3>
              <button type="button" class="taro-btn gh-btn-xs" id="gh-reload-picker" ${state.loadingPicker ? "disabled" : ""}>Refresh</button>
            </div>
            <input id="gh-picker-search" class="taro-input" placeholder="Filter repositories..." value="${escapeHtml(state.pickerFilter)}" />
            <div class="gh-picker-list">
              ${state.loadingPicker ? `<div class="gh-empty taro-muted">Loading repositories...</div>` : ""}
              ${!state.loadingPicker && !filtered.length ? `<div class="gh-empty taro-muted">No matching repositories found.</div>` : ""}
              ${filtered.slice(0, 20).map((r) => `
                  <div class="gh-picker-row">
                    <div class="gh-picker-main">
                      <div class="gh-strong">
                        ${escapeHtml(r.full_name)}
                        ${r.private ? '<span class="gh-pill gh-pill-private">Private</span>' : '<span class="gh-pill">Public</span>'}
                      </div>
                      <div class="taro-muted gh-small">
                        ${r.description ? `${escapeHtml(r.description.slice(0, 90))} · ` : ""}${r.language ? `${escapeHtml(r.language)} · ` : ""}pushed ${relativeTime(r.pushed_at)}
                      </div>
                    </div>
                    <button type="button" class="taro-btn gh-btn-sm" data-pick-repo="${escapeHtml(r.full_name)}" data-private="${r.private ? "1" : "0"}">Select</button>
                  </div>
                `).join("")}
            </div>
          </div>
        ` : `<div id="gh-setup-auth" class="gh-mt-10"></div>`}
      </div>
    `;
    };
    const renderNoAccessView = () => {
      const slug = repoFullName(state.config.owner || "", state.config.repo || "");
      return `
      <div class="gh-setup">
        <div class="taro-card">
          <div class="gh-strong gh-h2">${escapeHtml(slug)}</div>
          ${state.signedIn ? `
            <p class="taro-muted gh-small">
              GitHub did not grant access to <strong>${escapeHtml(slug)}</strong>${state.viewer ? ` for <code>@${escapeHtml(state.viewer.login)}</code>` : ""}.
              This repository may be private to another collaborator or may no longer exist. No private repository data is stored in this workspace.
            </p>
            <div class="gh-row-inline gh-mt-10">
              <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-retry-access">Retry</button>
              ${context.canEdit ? `<button type="button" class="taro-btn gh-btn-sm" id="gh-change-repo-btn">Change repository</button>` : ""}
            </div>
          ` : `
            <p class="taro-muted gh-small">
              This repository is private or requires GitHub authentication. Sign in with your own GitHub account to view it if you have access.
            </p>
          `}
        </div>
        ${!state.signedIn ? `<div id="gh-noaccess-auth" class="gh-mt-10"></div>` : ""}
      </div>
    `;
    };
    const renderEmbedCard = () => {
      const repo = state.repo;
      if (!repo) {
        if (state.noAccess) return renderNoAccessView();
        if (state.configuring) return renderSetupView();
        return `<div class="gh-empty taro-muted">${state.loadingRepo ? "Loading repository..." : escapeHtml(state.repoError || "Unavailable")}</div>`;
      }
      const latestRun = state.runs[0];
      const latestCommit = state.graphCommits[0];
      const ciDot = latestRun?.conclusion === "success" ? '<span class="gh-ci-dot is-ok" title="Latest CI passed"></span>' : latestRun?.conclusion === "failure" ? '<span class="gh-ci-dot is-fail" title="Latest CI failed"></span>' : latestRun ? '<span class="gh-ci-dot is-run" title="CI running"></span>' : "";
      const lenses = [
        ["overview", "Summary"],
        ["commits", "Commits"],
        ["prs", "PRs"],
        ["issues", "Issues"],
        ["actions", "CI"]
      ];
      let body = "";
      if (state.embedLens === "overview") {
        body = `
        <div class="gh-embed-summary">
          ${repo.description ? `<p class="gh-embed-desc">${escapeHtml(repo.description)}</p>` : ""}
          <div class="gh-embed-stats">
            <div class="gh-embed-stat"><span class="gh-embed-stat-v">${formatCompactNumber(repo.stargazers_count)}</span><span class="gh-embed-stat-k">Stars</span></div>
            <div class="gh-embed-stat"><span class="gh-embed-stat-v">${formatCompactNumber(repo.forks_count)}</span><span class="gh-embed-stat-k">Forks</span></div>
            <div class="gh-embed-stat"><span class="gh-embed-stat-v">${repo.open_issues_count}</span><span class="gh-embed-stat-k">Open</span></div>
            <div class="gh-embed-stat"><span class="gh-embed-stat-v">${state.branches.length}</span><span class="gh-embed-stat-k">Branches</span></div>
          </div>
          ${renderLanguageBar(state.languages)}
          <div class="gh-embed-pulse">${renderCommitPulseSvg(state.activityWeeks, 54)}</div>
          ${latestCommit ? `
            <button type="button" class="gh-embed-latest" data-ext-url="${escapeHtml(latestCommit.html_url)}">
              <code class="gh-sha">${shortSha(latestCommit.sha)}</code>
              <span class="gh-embed-latest-msg">${escapeHtml(firstLine(latestCommit.commit.message))}</span>
              <span class="taro-muted gh-small">${relativeTime(latestCommit.commit.author.date)}</span>
            </button>
          ` : ""}
        </div>
      `;
      } else if (state.embedLens === "commits") {
        body = state.graphCommits.length ? `<div class="gh-embed-list">
            ${state.graphCommits.slice(0, 8).map((c) => `
                <button type="button" class="gh-embed-row" data-ext-url="${escapeHtml(c.html_url)}">
                  <span class="gh-embed-bullet"></span>
                  <div class="gh-embed-row-main">
                    <div class="gh-embed-row-title">${escapeHtml(firstLine(c.commit.message))}</div>
                    <div class="gh-embed-row-sub"><code class="gh-sha">${shortSha(c.sha)}</code><span>${escapeHtml(c.author?.login || c.commit.author.name)}</span><span>· ${relativeTime(c.commit.author.date)}</span></div>
                  </div>
                </button>
              `).join("")}
          </div>` : '<div class="gh-empty taro-muted">No recent commits.</div>';
      } else if (state.embedLens === "prs") {
        body = state.loadingPrs ? '<div class="gh-empty taro-muted">Loading pull requests...</div>' : state.prs.length ? `<div class="gh-embed-list">${state.prs.slice(0, 8).map((pr) => `
                <button type="button" class="gh-embed-row" data-ext-url="${escapeHtml(pr.html_url)}">
                  <span class="gh-state-dot ${pr.state === "open" ? "is-open" : "is-closed"}"></span>
                  <div class="gh-embed-row-main">
                    <div class="gh-embed-row-title"><span class="gh-num">#${pr.number}</span> ${escapeHtml(pr.title)}</div>
                    <div class="gh-embed-row-sub"><code>${escapeHtml(pr.head.ref)} → ${escapeHtml(pr.base.ref)}</code><span>· ${relativeTime(pr.updated_at)}</span></div>
                  </div>
                </button>
              `).join("")}</div>` : '<div class="gh-empty taro-muted">No open pull requests.</div>';
      } else if (state.embedLens === "issues") {
        body = state.loadingIssues ? '<div class="gh-empty taro-muted">Loading issues...</div>' : state.issues.length ? `<div class="gh-embed-list">${state.issues.slice(0, 8).map((iss) => `
                <button type="button" class="gh-embed-row" data-ext-url="${escapeHtml(iss.html_url)}">
                  <span class="gh-state-dot ${iss.state === "open" ? "is-open" : "is-closed"}"></span>
                  <div class="gh-embed-row-main">
                    <div class="gh-embed-row-title"><span class="gh-num">#${iss.number}</span> ${escapeHtml(iss.title)}</div>
                    <div class="gh-embed-row-sub">${iss.labels.slice(0, 2).map((l) => renderLabelPill(l.name, l.color)).join("")}<span>${relativeTime(iss.updated_at)}</span></div>
                  </div>
                </button>
              `).join("")}</div>` : '<div class="gh-empty taro-muted">No open issues.</div>';
      } else {
        body = state.runs.length ? `<div class="gh-embed-list">${state.runs.slice(0, 8).map((r) => `
              <button type="button" class="gh-embed-row" data-ext-url="${escapeHtml(r.html_url)}">
                <div class="gh-embed-row-main">
                  <div class="gh-embed-row-title">${escapeHtml(r.display_title || r.name || "Workflow")}</div>
                  <div class="gh-embed-row-sub"><code>${escapeHtml(r.head_branch || "")}</code><span>· ${relativeTime(r.created_at)}</span></div>
                </div>
                ${ciStatusPill(r.status, r.conclusion)}
              </button>
            `).join("")}</div>` : '<div class="gh-empty taro-muted">No recent Actions runs.</div>';
      }
      return `
      <div class="gh-embed">
        <div class="gh-embed-head">
          <div class="gh-embed-title">
            ${renderGitHubMarkSvg(16)}
            <button type="button" class="gh-embed-repo-btn" data-ext-url="${escapeHtml(repo.html_url)}">
              <span class="gh-repo-owner">${escapeHtml(repo.owner.login)}/</span><span>${escapeHtml(repo.name)}</span>
            </button>
            ${repo.private ? `<span class="gh-embed-lock" title="Private repository">${uiIcon("lock", 12)}</span>` : ""}
            ${ciDot}
          </div>
          <div class="gh-row-inline">
            ${context.itemId ? `<button type="button" class="gh-icon-btn" id="gh-embed-open-full" title="Open full repository view">${uiIcon("external", 13)}</button>` : ""}
            <button type="button" class="gh-icon-btn" id="gh-refresh-all" title="Refresh">${uiIcon("refresh", 13)}</button>
          </div>
        </div>
        <div class="gh-embed-lenses">
          ${lenses.map(([id, label]) => `<button type="button" class="gh-embed-lens ${state.embedLens === id ? "is-active" : ""}" data-embed-lens="${id}">${label}</button>`).join("")}
        </div>
        <div class="gh-embed-body">${body}</div>
        <div class="gh-embed-foot">
          ${state.branches.length > 1 ? `<select id="gh-embed-branch" class="gh-embed-branch-sel" aria-label="Pinned branch">
                <option value="" ${!state.embedBranch ? "selected" : ""}>${escapeHtml(repo.default_branch)}</option>
                ${state.branches.filter((b) => b.name !== repo.default_branch).slice(0, 15).map((b) => `<option value="${escapeHtml(b.name)}" ${state.embedBranch === b.name ? "selected" : ""}>${escapeHtml(b.name)}</option>`).join("")}
              </select>` : `<span class="gh-branch-chip">${escapeHtml(state.embedBranch || repo.default_branch)}</span>`}
          <span class="taro-muted gh-small">Last push <span data-rel-time="${escapeHtml(repo.pushed_at)}">${relativeTime(repo.pushed_at)}</span></span>
        </div>
      </div>
    `;
    };
    const renderOverviewTab = (repo) => {
      const latestCommit = state.graphCommits[0];
      const latestRun = state.runs[0];
      const rl = gh2.getRateLimit();
      const rlInfo = rl ? formatRateLimitDetails(rl) : null;
      return `
      <div class="gh-overview-grid">
        <div class="gh-overview-main">
          ${latestCommit ? `
            <div class="taro-card gh-latest-strip">
              <div class="gh-latest-left">
                ${renderAvatarBadge(latestCommit.author?.login || latestCommit.commit.author.name || "user", 20)}
                <span class="gh-strong gh-small">${escapeHtml(latestCommit.author?.login || latestCommit.commit.author.name)}</span>
                <button type="button" class="gh-latest-msg" data-jump-commit="${escapeHtml(latestCommit.sha)}">${escapeHtml(firstLine(latestCommit.commit.message))}</button>
              </div>
              <div class="gh-latest-right">
                <code class="gh-sha">${shortSha(latestCommit.sha)}</code>
                <span class="taro-muted gh-small">${relativeTime(latestCommit.commit.author.date)}</span>
                <button type="button" class="gh-link-btn" data-repo-tab="graph">Graph →</button>
              </div>
            </div>
          ` : ""}

          <div class="taro-card gh-readme-card">
            <div class="gh-readme-head">
              <span class="gh-readme-label gh-row-inline">${uiIcon("book", 14)}<span>README.md</span></span>
              <button type="button" class="taro-btn gh-btn-xs" id="gh-toggle-readme">${state.showReadme ? "Collapse" : "Expand"}</button>
            </div>
            ${state.showReadme ? `<div class="gh-readme-body">${state.readmeLoaded ? state.readme ? renderMarkdown(state.readme) : '<div class="taro-muted gh-small">No README found in default branch.</div>' : '<div class="taro-muted gh-small">Loading README...</div>'}</div>` : ""}
          </div>

          <div class="gh-stats-grid">
            <div class="taro-card">
              <div class="gh-section-head">
                <h3 class="gh-section-title">Commit activity</h3>
                ${state.activityComputing ? `<button type="button" class="gh-link-btn" id="gh-retry-stats">Computing · Retry</button>` : ""}
              </div>
              ${renderCommitPulseSvg(state.activityWeeks, 86)}
            </div>
            <div class="taro-card">
              <h3 class="gh-section-title">Commits by weekday</h3>
              ${renderWeekdayHeatmap(state.activityWeeks)}
            </div>
          </div>
        </div>

        <aside class="gh-overview-side">
          <div class="taro-card gh-side-card">
            <h3 class="gh-section-title">About</h3>
            ${repo.description ? `<p class="gh-repo-desc">${escapeHtml(repo.description)}</p>` : '<p class="taro-muted gh-small gh-m0">No description provided.</p>'}
            ${repo.homepage && /^https?:\/\//i.test(repo.homepage) ? `
              <button type="button" class="gh-side-link" data-ext-url="${escapeHtml(repo.homepage)}">
                ${uiIcon("link", 13)}<span>${escapeHtml(repo.homepage.replace(/^https?:\/\//i, ""))}</span>
              </button>
            ` : ""}
            ${repo.topics?.length ? `<div class="gh-topics">${repo.topics.map((t) => `<span class="gh-topic-pill">${escapeHtml(t)}</span>`).join("")}</div>` : ""}
            <div class="gh-about-stats">
              <div class="gh-about-row"><span>${uiIcon("star", 13)} Stars</span><strong>${formatCompactNumber(repo.stargazers_count)}</strong></div>
              <div class="gh-about-row"><span>${uiIcon("fork", 13)} Forks</span><strong>${formatCompactNumber(repo.forks_count)}</strong></div>
              <div class="gh-about-row"><span>${uiIcon("issue", 13)} Open issues &amp; PRs</span><strong>${formatCompactNumber(repo.open_issues_count)}</strong></div>
              <div class="gh-about-row"><span>${uiIcon("git-branch", 13)} Branches</span><strong>${state.branches.length}</strong></div>
              <div class="gh-about-row"><span>${uiIcon("scale", 13)} Licence</span><strong>${escapeHtml(repo.license?.spdx_id || "None")}</strong></div>
              <div class="gh-about-row"><span>${uiIcon("code", 13)} Size</span><strong>${formatKb(repo.size)}</strong></div>
            </div>
            ${rlInfo ? `
              <details class="gh-rl-side">
                <summary class="gh-rl-trigger" title="${escapeHtml(rlInfo.tooltip)}">API ${escapeHtml(rlInfo.compact)} · ${escapeHtml(rlInfo.resetText)}</summary>
                <p class="gh-small taro-muted gh-m0 gh-mt-8">
                  GitHub allows 5,000 requests/hour signed in (60/hour signed out). Unchanged cached refreshes (<code>304</code>) cost 0 requests.
                </p>
              </details>
            ` : ""}
            ${context.canEdit ? `
              <div class="gh-side-actions">
                <button type="button" class="gh-link-btn" id="gh-export-sheet-btn">Export report to Sheet →</button>
              </div>
            ` : ""}
          </div>

          <div class="taro-card gh-side-card">
            <h3 class="gh-section-title">Languages</h3>
            ${renderLanguageBar(state.languages)}
          </div>

          <div class="taro-card gh-side-card">
            <h3 class="gh-section-title">Top contributors</h3>
            ${renderContributorsList(state.contributors, state.graphCommits)}
          </div>

          ${latestRun ? `
            <div class="taro-card gh-side-card">
              <div class="gh-section-head">
                <h3 class="gh-section-title">Latest CI run</h3>
                ${ciStatusPill(latestRun.status, latestRun.conclusion)}
              </div>
              <div class="gh-small gh-strong">${escapeHtml(latestRun.display_title || latestRun.name || "Workflow")}</div>
              <div class="taro-muted gh-small">${escapeHtml(latestRun.head_branch || "")} · ${relativeTime(latestRun.created_at)}</div>
              <button type="button" class="gh-link-btn gh-mt-8" data-repo-tab="actions">View all runs →</button>
            </div>
          ` : ""}
        </aside>
      </div>
    `;
    };
    const renderSearchTab = (repo) => {
      const q = state.repoSearchQuery.trim();
      const scopes = [
        ["all", "All", state.searchCodeHits.length + state.searchFileHits.length + state.searchCommitHits.length + state.searchIssueHits.length],
        ["files", "Files", state.searchFileHits.length],
        ["code", "Code", state.searchCodeHits.length],
        ["commits", "Commits", state.searchCommitHits.length],
        ["issues", "Issues & PRs", state.searchIssueHits.length]
      ];
      const show = (s) => state.repoSearchScope === "all" || state.repoSearchScope === s;
      return `
      <div class="gh-search-page">
        <div id="gh-search-page-form" class="gh-toolbar" role="search">
          <input id="gh-search-page-input" class="taro-input gh-search-sm" value="${escapeHtml(state.repoSearchQuery)}" placeholder="Search code, filenames, commits, issues and PRs in ${escapeHtml(repo.full_name)}..." />
          <button type="button" id="gh-search-page-submit" class="taro-btn taro-btn-primary gh-btn-sm" ${state.repoSearching ? "disabled" : ""}>${state.repoSearching ? "Searching..." : "Search"}</button>
        </div>

        <div class="gh-search-scopes">
          ${scopes.map(([id, label, count]) => `<button type="button" class="gh-scope-pill ${state.repoSearchScope === id ? "is-active" : ""}" data-search-scope="${id}"><span>${label}</span><span class="gh-tab-count">${count}</span></button>`).join("")}
        </div>

        ${state.repoSearchError ? `<div class="gh-alert gh-alert-danger">${escapeHtml(state.repoSearchError)}</div>` : ""}
        ${!q ? '<div class="taro-card gh-empty taro-muted">Enter a search term above (or press <code>/</code> anywhere) to search files, code, commits, issues, and pull requests across this repository.</div>' : ""}
        ${q && state.repoSearching ? `
          <div class="gh-search-progress taro-muted gh-small">
            <span class="gh-spinner"></span>
            <span>Searching GitHub (${state.searchPendingCount} source${state.searchPendingCount === 1 ? "" : "s"} remaining)... local matches shown below</span>
          </div>
        ` : ""}

        ${q ? `
          ${show("files") && state.searchFileHits.length ? `
            <div class="taro-card">
              <h3 class="gh-section-title">Matching files (${state.searchFileHits.length})</h3>
              <div class="gh-list">
                ${state.searchFileHits.slice(0, 25).map((f) => `
                    <div class="gh-list-row" role="button" tabindex="0" data-jump-file="${escapeHtml(f.path)}">
                      <div class="gh-list-main gh-row-inline">
                        ${renderFileIcon(f.path, 15)}
                        <code class="gh-strong gh-small">${highlightSearchText(f.path, q)}</code>
                      </div>
                      ${f.size ? `<span class="taro-muted gh-small">${formatBytes(f.size)}</span>` : ""}
                    </div>
                  `).join("")}
              </div>
            </div>
          ` : ""}

          ${show("code") && state.searchCodeHits.length ? `
            <div class="taro-card">
              <h3 class="gh-section-title">Code matches (${state.searchCodeHits.length})</h3>
              <div class="gh-list">
                ${state.searchCodeHits.map((hit) => `
                    <div class="gh-list-row gh-search-code-row" role="button" tabindex="0" data-jump-file="${escapeHtml(hit.path)}">
                      <div class="gh-list-main">
                        <div class="gh-row-inline">${renderFileIcon(hit.path, 14)}<code class="gh-strong gh-small">${highlightSearchText(hit.path, q)}</code></div>
                        ${hit.fragment ? `<pre class="gh-search-snippet">${highlightSearchText(hit.fragment.slice(0, 240), q)}</pre>` : ""}
                      </div>
                    </div>
                  `).join("")}
              </div>
            </div>
          ` : ""}

          ${show("commits") && state.searchCommitHits.length ? `
            <div class="taro-card">
              <h3 class="gh-section-title">Commits (${state.searchCommitHits.length})</h3>
              <div class="gh-list">
                ${state.searchCommitHits.map((c) => `
                    <div class="gh-list-row" role="button" tabindex="0" data-jump-commit="${escapeHtml(c.sha)}">
                      <div class="gh-list-main">
                        <div class="gh-strong gh-small">${highlightSearchText(firstLine(c.commit.message), q)}</div>
                        <div class="gh-row-sub taro-muted"><code class="gh-sha">${shortSha(c.sha)}</code><span>${escapeHtml(c.author?.login || c.commit.author.name)}</span><span>· ${relativeTime(c.commit.author.date)}</span></div>
                      </div>
                    </div>
                  `).join("")}
              </div>
            </div>
          ` : ""}

          ${show("issues") && state.searchIssueHits.length ? `
            <div class="taro-card">
              <h3 class="gh-section-title">Issues &amp; Pull Requests (${state.searchIssueHits.length})</h3>
              <div class="gh-list">
                ${state.searchIssueHits.map((it) => `
                    <div class="gh-list-row" role="button" tabindex="0" data-jump-issue="${it.number}" data-jump-is-pr="${it.pull_request ? "1" : "0"}">
                      <div class="gh-list-main">
                        <div class="gh-row-title">
                          <span class="gh-state-dot ${it.state === "open" ? "is-open" : "is-closed"}"></span>
                          <span class="gh-num">#${it.number}</span>
                          <span class="gh-strong">${highlightSearchText(it.title, q)}</span>
                          ${it.pull_request ? '<span class="gh-pill">PR</span>' : ""}
                        </div>
                        <div class="gh-row-sub taro-muted">
                          ${it.labels.slice(0, 3).map((l) => renderLabelPill(l.name, l.color)).join("")}
                          <span>${escapeHtml(it.user?.login || "")} · ${relativeTime(it.updated_at)}</span>
                        </div>
                      </div>
                    </div>
                  `).join("")}
              </div>
            </div>
          ` : ""}

          ${!state.repoSearching && state.searchCodeHits.length + state.searchFileHits.length + state.searchCommitHits.length + state.searchIssueHits.length === 0 ? `<div class="taro-card gh-empty taro-muted">No matches found for "${escapeHtml(q)}" in ${escapeHtml(repo.full_name)}.</div>` : ""}
        ` : ""}
      </div>
    `;
    };
    const renderGraphTab = (repo) => {
      const query = state.graphSearch.trim().toLowerCase();
      const allRows = buildGitGraph(state.graphCommits, state.branches, state.tags, repo.default_branch);
      const rows = query ? allRows.filter(
        ({ commit: c }) => c.sha.toLowerCase().includes(query) || c.commit.message.toLowerCase().includes(query) || (c.author?.login || c.commit.author.name || "").toLowerCase().includes(query)
      ) : allRows;
      const detailHtml = state.selectedCommitSha ? renderCommitInspector(repo) : "";
      return `
      <div class="gh-toolbar">
        <select id="gh-graph-branch" class="taro-input gh-select-sm">
          <option value="all" ${state.graphMode === "all" ? "selected" : ""}>All active branches (merged graph)</option>
          ${state.branches.map((b) => `<option value="${escapeHtml(b.name)}" ${state.graphMode === b.name ? "selected" : ""}>Branch: ${escapeHtml(b.name)}</option>`).join("")}
        </select>
        <input id="gh-graph-search" class="taro-input gh-search-sm" placeholder="Filter by message, author, or SHA..." value="${escapeHtml(state.graphSearch)}" />
        <button type="button" class="taro-btn gh-btn-sm" id="gh-graph-reload" ${state.loadingGraph ? "disabled" : ""}>
          ${state.loadingGraph ? "Loading..." : "Refresh graph"}
        </button>
      </div>

      <div class="gh-split ${state.selectedCommitSha ? "has-detail" : ""}">
        <div class="taro-card gh-graph-card">
          ${rows.length === 0 ? `<div class="gh-empty taro-muted">${state.loadingGraph ? "Building branch graph..." : "No matching commits."}</div>` : ""}
          <div class="gh-graph-list">
            ${rows.map((row) => {
        const c = row.commit;
        const selected = c.sha === state.selectedCommitSha;
        const compared = c.sha === state.graphCompareSha;
        const author = c.author?.login || c.commit.author.name || "unknown";
        return `
                  <div class="gh-graph-row ${selected ? "is-selected" : ""} ${compared ? "is-compared" : ""}" role="button" tabindex="0" data-commit-sha="${escapeHtml(c.sha)}" title="Click to inspect · Shift+click another commit to compare">
                    <div class="gh-graph-rail">${renderGraphRowSvg(row, 42, 14)}</div>
                    <div class="gh-graph-body">
                      <div class="gh-graph-msg">
                        ${renderRefBadges(row.refs)}
                        <span class="gh-commit-subject">${escapeHtml(firstLine(c.commit.message))}</span>
                      </div>
                      <div class="gh-row-sub taro-muted">
                        ${renderAvatarBadge(author, 16)}
                        <span>${escapeHtml(author)}</span>
                        <code class="gh-sha">${shortSha(c.sha)}</code>
                        <span>${relativeTime(c.commit.author.date)}</span>
                        ${row.isMerge ? '<span class="gh-pill">merge</span>' : ""}
                        ${compared ? '<span class="gh-pill gh-pill-ok">compare target</span>' : ""}
                      </div>
                    </div>
                  </div>
                `;
      }).join("")}
          </div>
          <div class="gh-graph-foot">
            <button type="button" class="taro-btn gh-btn-sm" id="gh-graph-more" ${state.loadingGraph ? "disabled" : ""}>Load more commits</button>
          </div>
        </div>
        ${detailHtml}
      </div>
    `;
    };
    const renderCommitInspector = (repo) => {
      if (state.graphCompareSha && state.selectedCommitSha) {
        if (state.loadingGraphCompare || !state.graphCompareResult) {
          return `<div class="taro-card gh-detail-pane"><div class="gh-empty taro-muted">Comparing ${shortSha(state.graphCompareSha)}...${shortSha(state.selectedCommitSha)}...</div></div>`;
        }
        const cmp = state.graphCompareResult;
        const files2 = cmp.files || [];
        return `
        <div class="taro-card gh-detail-pane">
          <div class="gh-detail-head">
            <div>
              <div class="gh-strong">Compare <code class="gh-sha">${shortSha(state.graphCompareSha)}</code> … <code class="gh-sha">${shortSha(state.selectedCommitSha)}</code></div>
              <div class="gh-row-sub taro-muted">
                <span>${escapeHtml(cmp.status)}</span>
                <span>· ${cmp.total_commits} commit(s)</span>
                <span>· ${files2.length} file(s) changed</span>
              </div>
            </div>
            <div class="gh-row-inline">
              <button type="button" class="taro-btn gh-btn-xs" id="gh-toggle-diff-mode">${state.diffMode === "split" ? "Unified diff" : "Split diff"}</button>
              <button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(cmp.html_url)}">GitHub</button>
              <button type="button" class="taro-btn gh-btn-xs" id="gh-clear-graph-compare">Back to commit</button>
            </div>
          </div>
          <div class="gh-files-diff-list">
            ${files2.slice(0, 30).map((f, idx) => `
                <details class="gh-file-diff" ${idx < 4 ? "open" : ""}>
                  <summary class="gh-file-diff-head">
                    <span class="gh-file-status gh-st-${escapeHtml(f.status)}">${escapeHtml(f.status)}</span>
                    ${renderFileIcon(f.filename, 14)}
                    <code class="gh-file-name">${escapeHtml(f.filename)}</code>
                    <span class="gh-file-delta"><span class="gh-add">+${f.additions}</span> <span class="gh-del">-${f.deletions}</span></span>
                  </summary>
                  ${state.diffMode === "split" ? renderSplitDiffHtml(f.patch, f.filename, 180) : renderUnifiedDiffHtml(f.patch, f.filename, 180)}
                </details>
              `).join("")}
          </div>
        </div>
      `;
      }
      if (state.loadingCommitDetail || !state.selectedCommitDetail) {
        return `<div class="taro-card gh-detail-pane"><div class="gh-empty taro-muted">Loading commit diff...</div></div>`;
      }
      const c = state.selectedCommitDetail;
      const author = c.author?.login || c.commit.author.name;
      const files = c.files || [];
      const verified = c.commit.verification?.verified;
      return `
      <div class="taro-card gh-detail-pane">
        <div class="gh-detail-head">
          <div>
            <div class="gh-strong">${escapeHtml(firstLine(c.commit.message))}</div>
            <div class="gh-row-sub taro-muted">
              ${renderAvatarBadge(author, 18)}
              <span>${escapeHtml(author)}</span>
              <code class="gh-sha">${shortSha(c.sha)}</code>
              <span>${formatShortDate(c.commit.author.date)}</span>
              ${verified ? '<span class="gh-pill gh-pill-ok">Verified</span>' : ""}
            </div>
          </div>
          <div class="gh-row-inline">
            <button type="button" class="taro-btn gh-btn-xs" id="gh-toggle-diff-mode">${state.diffMode === "split" ? "Unified" : "Split"}</button>
            ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-xs" id="gh-commit-to-board">Pin to Board</button>' : ""}
            ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-xs" id="gh-commit-to-note">Save Note</button>' : ""}
            <button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(c.html_url)}">GitHub</button>
            <button type="button" class="taro-btn gh-btn-xs" id="gh-close-commit">Close</button>
          </div>
        </div>
        <div class="taro-muted gh-small">Tip: Shift+click any other commit in the graph to compare the range.</div>
        ${c.commit.message.includes("\n") ? `<pre class="gh-commit-fullmsg">${escapeHtml(c.commit.message)}</pre>` : ""}
        <div class="gh-diff-stats">
          <span><strong>${files.length}</strong> file(s) changed</span>
          ${c.stats ? `<span class="gh-add">+${c.stats.additions}</span> <span class="gh-del">-${c.stats.deletions}</span>` : ""}
          <span class="taro-muted">Parents: ${c.parents.map((p) => shortSha(p.sha)).join(", ") || "root"}</span>
        </div>
        <div class="gh-files-diff-list">
          ${files.slice(0, 30).map((f, idx) => `
              <details class="gh-file-diff" ${idx < 4 ? "open" : ""}>
                <summary class="gh-file-diff-head">
                  <span class="gh-file-status gh-st-${escapeHtml(f.status)}">${escapeHtml(f.status)}</span>
                  ${renderFileIcon(f.filename, 14)}
                  <code class="gh-file-name">${escapeHtml(f.filename)}</code>
                  <span class="gh-file-delta"><span class="gh-add">+${f.additions}</span> <span class="gh-del">-${f.deletions}</span></span>
                </summary>
                ${state.diffMode === "split" ? renderSplitDiffHtml(f.patch, f.filename, 180) : renderUnifiedDiffHtml(f.patch, f.filename, 180)}
              </details>
            `).join("")}
        </div>
        <div class="taro-muted gh-small gh-mt-8">Repo: ${escapeHtml(repo.full_name)}</div>
      </div>
    `;
    };
    const renderBranchesTab = (repo) => {
      const refOptions = [
        ...state.branches.map((b) => b.name),
        ...state.tags.slice(0, 15).map((t) => t.name)
      ];
      return `
      <div class="gh-branches-wrap">
        <div class="taro-card">
          <h3 class="gh-section-title">Compare branches or tags</h3>
          <div class="gh-toolbar">
            <select id="gh-cmp-base" class="taro-input gh-select-sm">
              ${refOptions.map((r) => `<option value="${escapeHtml(r)}" ${state.compareBase === r ? "selected" : ""}>base: ${escapeHtml(r)}</option>`).join("")}
            </select>
            <span class="taro-muted">...</span>
            <select id="gh-cmp-head" class="taro-input gh-select-sm">
              ${refOptions.map((r) => `<option value="${escapeHtml(r)}" ${state.compareHead === r ? "selected" : ""}>head: ${escapeHtml(r)}</option>`).join("")}
            </select>
            <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-run-compare" ${state.loadingCompare ? "disabled" : ""}>
              ${state.loadingCompare ? "Comparing..." : "Compare"}
            </button>
            ${state.compareResult ? `<button type="button" class="taro-btn gh-btn-sm" id="gh-cmp-changelog">Draft changelog Note</button>` : ""}
            ${state.compareResult && state.compareResult.ahead_by > 0 && state.signedIn && state.compareBase !== state.compareHead ? `<button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-cmp-open-pr-toggle">${state.showCreatePrForm ? "Cancel PR" : "Open Pull Request"}</button>` : ""}
          </div>
          ${state.showCreatePrForm && state.compareResult ? `
            <div class="gh-form-card gh-mt-8">
              <div class="gh-small gh-strong">Create Pull Request: <code>${escapeHtml(state.compareHead)}</code> → <code>${escapeHtml(state.compareBase)}</code></div>
              <input id="gh-new-pr-title" class="taro-input" value="${escapeHtml(state.newPrDraft.title || (state.compareResult.commits[0] ? firstLine(state.compareResult.commits[state.compareResult.commits.length - 1].commit.message) : `Merge ${state.compareHead} into ${state.compareBase}`))}" placeholder="Pull request title" />
              <textarea id="gh-new-pr-body" class="taro-input" rows="4" placeholder="Description in Markdown (optional)">${escapeHtml(state.newPrDraft.body)}</textarea>
              <div class="gh-row-inline">
                <label class="gh-privacy-toggle">
                  <input type="checkbox" id="gh-new-pr-draft" ${state.newPrDraft.draft ? "checked" : ""} />
                  <span>Open as draft</span>
                </label>
                <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-new-pr-submit" ${state.creatingPr ? "disabled" : ""}>${state.creatingPr ? "Creating..." : "Create Pull Request"}</button>
              </div>
            </div>
          ` : ""}
          ${state.compareResult ? `
            <div class="gh-compare-res">
              <div class="gh-row-sub">
                <span class="gh-pill">${escapeHtml(state.compareResult.status)}</span>
                <span><strong>${state.compareResult.ahead_by}</strong> ahead, <strong>${state.compareResult.behind_by}</strong> behind</span>
                <span><strong>${state.compareResult.total_commits}</strong> commit(s), <strong>${state.compareResult.files?.length ?? 0}</strong> file(s)</span>
                <button type="button" class="gh-link-btn" data-ext-url="${escapeHtml(state.compareResult.html_url)}">Open on GitHub</button>
              </div>
              <div class="gh-list gh-mt-8">
                ${state.compareResult.commits.slice(0, 15).map((c) => `
                    <div class="gh-list-row">
                      <div class="gh-list-main">
                        <span class="gh-sha">${shortSha(c.sha)}</span>
                        <span>${escapeHtml(firstLine(c.commit.message))}</span>
                      </div>
                      <span class="taro-muted gh-small">${relativeTime(c.commit.author.date)}</span>
                    </div>
                  `).join("")}
              </div>
            </div>
          ` : ""}
        </div>

        <div class="gh-stats-grid">
          <div class="taro-card">
            <h3 class="gh-section-title">Branches (${state.branches.length})</h3>
            <div class="gh-list">
              ${state.branches.map((b) => {
        const ab = state.branchAheadBehind[b.name];
        const isDef = b.name === repo.default_branch;
        return `
                    <div class="gh-list-row">
                      <div class="gh-list-main">
                        <div class="gh-row-inline">
                          <code class="gh-strong">${escapeHtml(b.name)}</code>
                          ${isDef ? '<span class="gh-pill gh-pill-ok">default</span>' : ""}
                          ${b.protected ? '<span class="gh-pill">protected</span>' : ""}
                        </div>
                        <div class="gh-row-sub taro-muted">
                          <code class="gh-sha">${shortSha(b.commit.sha)}</code>
                          ${ab ? `<span>+${ab.ahead} / -${ab.behind} vs ${escapeHtml(repo.default_branch)}</span>` : ""}
                        </div>
                      </div>
                      <div class="gh-row-inline">
                        <button type="button" class="taro-btn gh-btn-xs" data-branch-graph="${escapeHtml(b.name)}">Graph</button>
                        <button type="button" class="taro-btn gh-btn-xs" data-branch-code="${escapeHtml(b.name)}">Code</button>
                      </div>
                    </div>
                  `;
      }).join("")}
            </div>
          </div>

          <div class="taro-card">
            <div class="gh-section-head">
              <h3 class="gh-section-title">Milestones &amp; Releases</h3>
              <button type="button" class="taro-btn gh-btn-xs" id="gh-sync-ms-btn">Sync to Calendar</button>
            </div>
            ${state.milestones.length ? `
              <div class="gh-subhead">Milestones</div>
              <div class="gh-list">
                ${state.milestones.slice(0, 8).map((m) => {
        const total = m.open_issues + m.closed_issues;
        const pct = total > 0 ? Math.round(m.closed_issues / total * 100) : 0;
        return `
                      <div class="gh-ms-row">
                        <div class="gh-ms-top">
                          <button type="button" class="gh-row-title-btn gh-strong" data-ext-url="${escapeHtml(m.html_url)}">${escapeHtml(m.title)}</button>
                          <span class="taro-muted gh-small">${pct}% (${m.closed_issues}/${total})</span>
                        </div>
                        <div class="gh-contrib-bar"><span style="width:${pct}%"></span></div>
                        <div class="taro-muted gh-small">${m.due_on ? `Due ${formatShortDate(m.due_on)}` : "No due date"} · ${escapeHtml(m.state)}</div>
                      </div>
                    `;
      }).join("")}
              </div>
            ` : '<div class="taro-muted gh-small">No milestones.</div>'}

            ${state.releases.length ? `
              <div class="gh-subhead gh-mt-10">Releases</div>
              <div class="gh-list">
                ${state.releases.slice(0, 8).map((rel) => `
                    <details class="gh-release-item">
                      <summary class="gh-list-row">
                        <div class="gh-list-main">
                          <span class="gh-strong">${escapeHtml(rel.name || rel.tag_name)}</span>
                          <span class="gh-pill">${escapeHtml(rel.tag_name)}</span>
                          ${rel.prerelease ? '<span class="gh-pill">pre</span>' : ""}
                        </div>
                        <span class="taro-muted gh-small">${formatShortDate(rel.published_at || rel.created_at)}</span>
                      </summary>
                      <div class="gh-release-body">
                        ${renderMarkdown(rel.body)}
                        <button type="button" class="gh-link-btn gh-mt-8" data-ext-url="${escapeHtml(rel.html_url)}">Open release on GitHub</button>
                      </div>
                    </details>
                  `).join("")}
              </div>
            ` : ""}
          </div>
        </div>
      </div>
    `;
    };
    const renderCodeTab = (repo) => {
      const filter = state.codeFilter.trim().toLowerCase();
      const prefix = state.codePath ? `${state.codePath}/` : "";
      let entries = [];
      if (filter) {
        entries = state.codeTree.filter((e) => e.type === "blob" && e.path.toLowerCase().includes(filter)).slice(0, 80).map((e) => ({ name: e.path, fullPath: e.path, type: "blob", size: e.size }));
      } else {
        const seen = /* @__PURE__ */ new Set();
        for (const e of state.codeTree) {
          if (!e.path.startsWith(prefix)) continue;
          const rest = e.path.slice(prefix.length);
          const slash = rest.indexOf("/");
          if (slash === -1) {
            const type = e.type === "tree" ? "tree" : "blob";
            if (!seen.has(e.path)) {
              seen.add(e.path);
              entries.push({ name: rest, fullPath: e.path, type, size: e.size });
            }
          } else {
            const dirName = rest.slice(0, slash);
            const dirFull = `${prefix}${dirName}`;
            if (!seen.has(dirFull)) {
              seen.add(dirFull);
              entries.push({ name: dirName, fullPath: dirFull, type: "tree" });
            }
          }
        }
        entries.sort((a, b) => a.type !== b.type ? a.type === "tree" ? -1 : 1 : a.name.localeCompare(b.name));
      }
      const crumbs = state.codePath ? state.codePath.split("/") : [];
      const isMd = Boolean(state.selectedFile && /\.md$/i.test(state.selectedFile));
      const currentCodeRef = state.codeRef || repo.default_branch;
      const branchNames = state.branches.map((b) => b.name);
      if (currentCodeRef && !branchNames.includes(currentCodeRef)) {
        branchNames.unshift(currentCodeRef);
      }
      const isSelImg = Boolean(state.selectedFile && isImageFile(state.selectedFile));
      const canOperateOnTextFile = !isSelImg && !state.selectedFileError && state.selectedFileContent !== null && !state.loadingFile;
      return `
      <div class="gh-toolbar">
        <select id="gh-code-ref" class="taro-input gh-select-sm" aria-label="Code branch">
          ${branchNames.map((name) => `<option value="${escapeHtml(name)}" ${currentCodeRef === name ? "selected" : ""}>${escapeHtml(name)}</option>`).join("")}
        </select>
        <input id="gh-code-filter" class="taro-input gh-search-sm" placeholder="Find file by path..." value="${escapeHtml(state.codeFilter)}" />
        ${state.signedIn ? `<button type="button" class="taro-btn gh-btn-sm" id="gh-new-file-toggle">${state.creatingNewFile ? "Cancel" : "+ New file"}</button>` : ""}
        ${state.codeTreeTruncated ? '<span class="taro-muted gh-small">Tree truncated by GitHub</span>' : ""}
      </div>

      ${state.creatingNewFile ? `
        <div class="taro-card gh-form-card">
          <div class="gh-small gh-strong">Create new file on <code>${escapeHtml(currentCodeRef)}</code></div>
          <input id="gh-new-file-path" class="taro-input" value="${escapeHtml(state.newFileDraft.path || (state.codePath ? `${state.codePath}/` : ""))}" placeholder="path/to/file.md" />
          <textarea id="gh-new-file-content" class="taro-input gh-code-editor" rows="8" spellcheck="false" placeholder="File contents...">${escapeHtml(state.newFileDraft.content)}</textarea>
          <div class="gh-row-inline">
            <input id="gh-new-file-msg" class="taro-input gh-search-sm" value="${escapeHtml(state.newFileDraft.msg)}" placeholder="Commit message (e.g. Add docs/guide.md)" />
            <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-new-file-commit" ${state.committingFile ? "disabled" : ""}>${state.committingFile ? "Creating..." : "Commit new file"}</button>
          </div>
        </div>
      ` : ""}

      <div class="gh-code-layout">
        <div class="taro-card gh-tree-pane">
          <div class="gh-breadcrumbs">
            <button type="button" class="gh-crumb" data-code-dir="">${escapeHtml(repo.name)}</button>
            ${crumbs.map((part, idx) => {
        const dir = crumbs.slice(0, idx + 1).join("/");
        return `<span>/</span><button type="button" class="gh-crumb" data-code-dir="${escapeHtml(dir)}">${escapeHtml(part)}</button>`;
      }).join("")}
          </div>
          <div class="gh-tree-list">
            ${state.codePath && !filter ? `<button type="button" class="gh-tree-item" data-code-dir="${escapeHtml(crumbs.slice(0, -1).join("/"))}">.. (up)</button>` : ""}
            ${entries.map((e) => `
                <button type="button" class="gh-tree-item ${state.selectedFile === e.fullPath ? "is-selected" : ""}" data-code-type="${e.type}" data-code-path="${escapeHtml(e.fullPath)}">
                  <span class="gh-tree-kind">${e.type === "tree" ? renderFolderIcon(e.name, 15) : renderFileIcon(e.fullPath, 15)}</span>
                  <span class="gh-tree-name">${escapeHtml(e.name)}</span>
                  ${e.size ? `<span class="taro-muted gh-small">${formatBytes(e.size)}</span>` : ""}
                </button>
              `).join("")}
            ${!entries.length ? '<div class="gh-empty taro-muted">No files match.</div>' : ""}
          </div>
        </div>

        <div class="taro-card gh-file-pane">
          ${state.selectedFile ? `
            <div class="gh-detail-head">
              <span class="gh-row-inline gh-file-title">${renderFileIcon(state.selectedFile, 15)}<code class="gh-strong">${escapeHtml(state.selectedFile)}</code></span>
              <div class="gh-row-inline">
                ${isMd && canOperateOnTextFile && !state.editingFile ? `<button type="button" class="taro-btn gh-btn-xs" id="gh-toggle-md-view">${state.renderMdPreview ? "Raw code" : "Rendered"}</button>` : ""}
                ${state.signedIn && canOperateOnTextFile ? `<button type="button" class="taro-btn gh-btn-xs ${state.editingFile ? "taro-btn-primary" : ""}" id="gh-edit-file-toggle">${state.editingFile ? "Cancel edit" : "Edit"}</button>` : ""}
                ${state.signedIn && !state.editingFile && !state.loadingFile && !state.selectedFileError ? `<button type="button" class="taro-btn gh-btn-xs gh-btn-danger" id="gh-delete-file-btn">Delete</button>` : ""}
                <button type="button" class="taro-btn gh-btn-xs ${state.showFileHistory ? "taro-btn-primary" : ""}" id="gh-toggle-file-history">History</button>
                ${canOperateOnTextFile && !state.editingFile ? `<button type="button" class="taro-btn gh-btn-xs" id="gh-copy-file">Copy</button>` : ""}
                ${context.canEdit && canOperateOnTextFile && !state.editingFile ? `<button type="button" class="taro-btn gh-btn-xs" id="gh-file-to-note">Save to Note</button>` : ""}
              </div>
            </div>
            ${state.editingFile ? (() => {
        const lineCount = state.editorDraft.split("\n").length;
        const gutterNums = Array.from({ length: Math.min(lineCount, 4e3) }, (_, idx) => idx + 1).join("\n");
        const isDirty = state.editorDraft !== (state.selectedFileContent || "");
        const activeBranch = state.codeRef || repo.default_branch;
        const langLabel = languageLabelFromPath(state.selectedFile);
        const previewPatch = state.editorTab === "diff" ? buildLocalUnifiedPatch(state.selectedFileContent || "", state.editorDraft) : "";
        const highlightedHtml = state.editorTab === "edit" ? highlightCodeBlock(state.editorDraft, state.selectedFile) : "";
        return `
                <div class="gh-editor-box ${state.editorExpanded ? "is-expanded" : ""}">
                  <div class="gh-editor-bar">
                    <div class="gh-row-inline">
                      <button type="button" class="gh-tab ${state.editorTab === "edit" ? "is-active" : ""}" data-editor-tab="edit">Edit</button>
                      <button type="button" class="gh-tab ${state.editorTab === "diff" ? "is-active" : ""}" data-editor-tab="diff">Preview diff${isDirty ? " •" : ""}</button>
                    </div>
                    <div class="gh-row-inline gh-editor-tools">
                      ${state.editorTab === "edit" ? `
                        <button type="button" class="taro-btn gh-btn-xs ${state.editorFindOpen ? "taro-btn-primary" : ""}" id="gh-editor-find-toggle" title="Find &amp; replace (Ctrl+F)">Find</button>
                        <button type="button" class="taro-btn gh-btn-xs ${state.editorWrap ? "taro-btn-primary" : ""}" id="gh-editor-wrap-toggle" title="Toggle word wrap">Wrap</button>
                        <button type="button" class="taro-btn gh-btn-xs ${state.editorExpanded ? "taro-btn-primary" : ""}" id="gh-editor-expand-toggle" title="Toggle tall editor">${state.editorExpanded ? "Compact" : "Expand"}</button>
                      ` : ""}
                      <span class="gh-editor-lang">${escapeHtml(langLabel)}</span>
                      <span class="taro-muted gh-small" id="gh-editor-status">Ln 1, Col 1 · ${lineCount} lines</span>
                    </div>
                  </div>
                  ${state.editorTab === "edit" && state.editorFindOpen ? `
                    <div class="gh-editor-find" id="gh-editor-find-bar">
                      <input id="gh-editor-find-input" class="taro-input gh-search-sm" value="${escapeHtml(state.editorFindQuery)}" placeholder="Find in file..." />
                      <button type="button" class="taro-btn gh-btn-xs ${state.editorFindCase ? "taro-btn-primary" : ""}" id="gh-editor-find-case" title="Match case">Aa</button>
                      <span class="taro-muted gh-small gh-editor-find-count" id="gh-editor-find-count"></span>
                      <button type="button" class="taro-btn gh-btn-xs" id="gh-editor-find-prev" title="Previous match (Shift+Enter)">↑</button>
                      <button type="button" class="taro-btn gh-btn-xs" id="gh-editor-find-next" title="Next match (Enter)">↓</button>
                      <input id="gh-editor-replace-input" class="taro-input gh-search-sm" value="${escapeHtml(state.editorReplaceQuery)}" placeholder="Replace with..." />
                      <button type="button" class="taro-btn gh-btn-xs" id="gh-editor-replace-one">Replace</button>
                      <button type="button" class="taro-btn gh-btn-xs" id="gh-editor-replace-all">All</button>
                      <button type="button" class="taro-btn gh-btn-xs" id="gh-editor-find-close" aria-label="Close find">✕</button>
                    </div>
                  ` : ""}
                  ${state.editorTab === "edit" ? `
                    <div class="gh-editor-surface ${state.editorWrap ? "is-wrap" : ""} ${state.editorExpanded ? "is-expanded" : ""}">
                      <pre class="gh-editor-gutter" id="gh-edit-gutter" aria-hidden="true">${gutterNums}</pre>
                      <div class="gh-editor-stage">
                        <div class="gh-editor-active-line" id="gh-edit-active-line" aria-hidden="true"></div>
                        <pre class="gh-editor-highlight" id="gh-edit-highlight" aria-hidden="true"><code id="gh-edit-highlight-code">${highlightedHtml}</code></pre>
                        <textarea id="gh-edit-file-content" class="gh-code-editor-ta" spellcheck="false" wrap="${state.editorWrap ? "soft" : "off"}" autocomplete="off" autocorrect="off" autocapitalize="off">${escapeHtml(state.editorDraft)}</textarea>
                      </div>
                    </div>
                  ` : `
                    <div class="gh-editor-preview">
                      ${isDirty ? renderUnifiedDiffHtml(previewPatch, state.selectedFile, 400) : '<div class="gh-empty taro-muted gh-small">No unsaved changes yet.</div>'}
                    </div>
                  `}
                  <div class="gh-editor-commit-box">
                    <div class="gh-row-inline">
                      <label class="gh-privacy-toggle">
                        <input type="checkbox" id="gh-commit-new-branch" ${state.commitToNewBranch ? "checked" : ""} />
                        <span>Create new branch &amp; open Pull Request</span>
                      </label>
                      ${state.commitToNewBranch ? `<input id="gh-new-branch-input" class="taro-input gh-select-sm" value="${escapeHtml(state.newBranchName)}" placeholder="patch-branch-name" />` : ""}
                    </div>
                    <div class="gh-row-inline">
                      <input id="gh-edit-file-msg" class="taro-input gh-search-sm" value="${escapeHtml(state.editFileMsg || `Update ${state.selectedFile.split("/").pop() || state.selectedFile}`)}" placeholder="Commit message" />
                      <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-edit-file-commit" ${state.committingFile || !isDirty ? "disabled" : ""}>
                        ${state.committingFile ? "Committing..." : state.commitToNewBranch ? "Propose changes (PR)" : `Commit to ${escapeHtml(activeBranch)}`}
                      </button>
                    </div>
                  </div>
                </div>
              `;
      })() : state.showFileHistory ? `
              <div class="gh-file-history">
                <div class="gh-subhead">Commit history for ${escapeHtml(state.selectedFile)}</div>
                ${state.loadingFileHistory ? '<div class="taro-muted gh-small">Loading file history...</div>' : ""}
                ${!state.loadingFileHistory && !state.fileHistoryCommits.length ? '<div class="taro-muted gh-small">No commits found.</div>' : ""}
                <div class="gh-list">
                  ${state.fileHistoryCommits.map((c) => `
                      <div class="gh-list-row" role="button" tabindex="0" data-jump-commit="${escapeHtml(c.sha)}">
                        <div class="gh-list-main">
                          <div class="gh-strong gh-small">${escapeHtml(firstLine(c.commit.message))}</div>
                          <div class="gh-row-sub taro-muted"><code class="gh-sha">${shortSha(c.sha)}</code><span>${escapeHtml(c.author?.login || c.commit.author.name)}</span><span>· ${relativeTime(c.commit.author.date)}</span></div>
                        </div>
                      </div>
                    `).join("")}
                </div>
              </div>
            ` : state.loadingFile ? '<div class="gh-empty taro-muted">Loading file...</div>' : state.selectedFileError ? `<div class="gh-alert gh-alert-danger gh-mt-8">${escapeHtml(state.selectedFileError)}</div>` : state.selectedFileImageUrl ? `<div class="gh-code-img-wrap"><img src="${escapeHtml(state.selectedFileImageUrl)}" alt="${escapeHtml(state.selectedFile)}" class="gh-code-img" /></div>` : isMd && state.renderMdPreview ? renderMarkdown(state.selectedFileContent) : renderCodeViewerHtml(state.selectedFileContent || "", state.selectedFile, 1200, state.selectedFileHighlightLine)}
          ` : '<div class="gh-empty taro-muted">Select a file from the repository tree to inspect its contents.</div>'}
        </div>
      </div>
    `;
    };
    const renderIssuesTab = (repo) => {
      const allLabels = /* @__PURE__ */ new Set();
      for (const iss of state.issues) {
        for (const l of iss.labels) allLabels.add(l.name);
      }
      const q = state.issueSearch.trim().toLowerCase();
      const filtered = state.issues.filter((iss) => {
        if (state.issueLabelFilter && !iss.labels.some((l) => l.name === state.issueLabelFilter)) return false;
        if (q && !iss.title.toLowerCase().includes(q) && !String(iss.number).includes(q)) return false;
        return true;
      });
      const selected = state.selectedIssueNum ? state.issues.find((i) => i.number === state.selectedIssueNum) || (state.selectedIssueDetail?.number === state.selectedIssueNum ? state.selectedIssueDetail : null) : null;
      return `
      <div class="gh-toolbar">
        <select id="gh-issue-state" class="taro-input gh-select-xs">
          <option value="open" ${state.issueState === "open" ? "selected" : ""}>Open</option>
          <option value="closed" ${state.issueState === "closed" ? "selected" : ""}>Closed</option>
          <option value="all" ${state.issueState === "all" ? "selected" : ""}>All</option>
        </select>
        <select id="gh-issue-label" class="taro-input gh-select-xs">
          <option value="">All labels</option>
          ${[...allLabels].sort().map((l) => `<option value="${escapeHtml(l)}" ${state.issueLabelFilter === l ? "selected" : ""}>${escapeHtml(l)}</option>`).join("")}
        </select>
        <input id="gh-issue-search" class="taro-input gh-search-sm" placeholder="Filter issues..." value="${escapeHtml(state.issueSearch)}" />
        ${state.signedIn ? `<button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-new-issue-toggle">${state.showNewIssueForm ? "Cancel" : "+ New issue"}</button>` : ""}
      </div>

      ${state.showNewIssueForm ? `
        <div id="gh-new-issue-form" class="taro-card gh-form-card">
          <input id="gh-new-issue-title" class="taro-input" placeholder="Issue title" />
          <textarea id="gh-new-issue-body" class="taro-input" rows="4" placeholder="Description in Markdown (optional)"></textarea>
          <div class="gh-row-inline">
            <input id="gh-new-issue-labels" class="taro-input" placeholder="Labels (comma-separated, optional)" />
            <button type="button" id="gh-new-issue-submit" class="taro-btn taro-btn-primary gh-btn-sm">Create issue</button>
          </div>
        </div>
      ` : ""}

      <div class="gh-split ${selected ? "has-detail" : ""}">
        <div class="taro-card">
          ${state.loadingIssues ? '<div class="gh-empty taro-muted">Loading issues...</div>' : ""}
          ${!state.loadingIssues && !filtered.length ? '<div class="gh-empty taro-muted">No matching issues.</div>' : ""}
          <div class="gh-list">
            ${filtered.map((iss) => `
                <div class="gh-list-row ${iss.number === state.selectedIssueNum ? "is-selected" : ""}" role="button" tabindex="0" data-issue-num="${iss.number}">
                  <div class="gh-list-main">
                    <div class="gh-row-title">
                      <span class="gh-state-dot ${iss.state === "open" ? "is-open" : "is-closed"}"></span>
                      <span class="gh-num">#${iss.number}</span>
                      <span class="gh-strong">${escapeHtml(iss.title)}</span>
                    </div>
                    <div class="gh-row-sub taro-muted">
                      ${iss.labels.slice(0, 4).map((l) => renderLabelPill(l.name, l.color)).join("")}
                      ${iss.milestone ? `<span class="gh-pill">${escapeHtml(iss.milestone.title)}</span>` : ""}
                      <span>${escapeHtml(iss.user?.login || "")} · ${relativeTime(iss.updated_at)}</span>
                      ${iss.comments ? `<span>${iss.comments} comments</span>` : ""}
                    </div>
                  </div>
                </div>
              `).join("")}
          </div>
        </div>

        ${selected ? `
          <div class="taro-card gh-detail-pane">
            <div class="gh-detail-head">
              <div>
                <div class="gh-strong"><span class="gh-num">#${selected.number}</span> ${escapeHtml(selected.title)}</div>
                <div class="gh-row-sub taro-muted">
                  <span class="gh-pill ${selected.state === "open" ? "gh-pill-ok" : ""}">${escapeHtml(selected.state)}</span>
                  <span>Opened by ${escapeHtml(selected.user?.login || "unknown")} · ${relativeTime(selected.created_at)}</span>
                </div>
              </div>
              <div class="gh-row-inline">
                ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-xs" id="gh-issue-to-task">+ Task</button>' : ""}
                ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-xs" id="gh-issue-to-board">Pin to Board</button>' : ""}
                ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-xs" id="gh-issue-to-note">Note</button>' : ""}
                ${state.signedIn ? `<button type="button" class="taro-btn gh-btn-xs" id="gh-issue-edit-toggle">${state.editingIssue ? "Cancel" : "Edit"}</button>` : ""}
                ${state.signedIn ? `<button type="button" class="taro-btn gh-btn-xs" id="gh-issue-toggle-state">${selected.state === "open" ? "Close" : "Reopen"}</button>` : ""}
                <button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(selected.html_url)}">GitHub</button>
                <button type="button" class="taro-btn gh-btn-xs" id="gh-close-issue-pane" aria-label="Close issue detail">✕</button>
              </div>
            </div>
            ${selected.labels.length ? `<div class="gh-topics">${selected.labels.map((l) => renderLabelPill(l.name, l.color)).join("")}</div>` : ""}
            ${state.editingIssue ? `
              <div class="gh-form-card">
                <input id="gh-edit-issue-title" class="taro-input" value="${escapeHtml(selected.title)}" />
                <textarea id="gh-edit-issue-body" class="taro-input" rows="5">${escapeHtml(selected.body || "")}</textarea>
                <div class="gh-row-inline">
                  <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-edit-issue-save">Save changes</button>
                  <button type="button" class="taro-btn gh-btn-sm" id="gh-issue-edit-cancel">Cancel</button>
                </div>
              </div>
            ` : `<div class="gh-detail-body">${renderMarkdown(selected.body)}</div>`}

            ${state.signedIn ? `
              <details class="gh-triage-box">
                <summary class="gh-triage-summary">
                  <span>Triage (labels, assignees, milestone)</span>
                  <span class="taro-muted gh-small">${selected.assignees?.map((a) => `@${escapeHtml(a.login)}`).join(", ") || "Unassigned"}${selected.milestone ? ` · ${escapeHtml(selected.milestone.title)}` : ""}</span>
                </summary>
                <div class="gh-triage-body">
                  ${state.repoLabels.length ? `
                    <div class="gh-triage-section">
                      <span class="gh-small gh-strong">Labels</span>
                      <div class="gh-topics">
                        ${state.repoLabels.slice(0, 24).map((l) => {
        const active = selected.labels.some((sl) => sl.name === l.name);
        return `<button type="button" class="gh-triage-chip ${active ? "is-on" : ""}" data-triage-label="${escapeHtml(l.name)}" style="--lbl:${normalizeHexColor(l.color, "#64748b")}">${active ? "✓ " : ""}${escapeHtml(l.name)}</button>`;
      }).join("")}
                      </div>
                    </div>
                  ` : ""}
                  ${state.repoAssignees.length ? `
                    <div class="gh-triage-section">
                      <span class="gh-small gh-strong">Assignees</span>
                      <div class="gh-topics">
                        ${state.repoAssignees.slice(0, 14).map((a) => {
        const active = Boolean(selected.assignees?.some((sa) => sa.login === a.login));
        return `<button type="button" class="gh-triage-chip ${active ? "is-on" : ""}" data-triage-assignee="${escapeHtml(a.login)}">${active ? "✓ " : ""}@${escapeHtml(a.login)}</button>`;
      }).join("")}
                      </div>
                    </div>
                  ` : ""}
                  <div class="gh-triage-section">
                    <span class="gh-small gh-strong">Milestone</span>
                    <select id="gh-triage-milestone" class="taro-input gh-select-sm">
                      <option value="">No milestone</option>
                      ${state.milestones.map((m) => `<option value="${m.number}" ${selected.milestone?.number === m.number ? "selected" : ""}>${escapeHtml(m.title)}</option>`).join("")}
                    </select>
                  </div>
                </div>
              </details>
            ` : ""}

            <div class="gh-subhead gh-mt-10">Comments (${state.selectedIssueComments.length})</div>
            ${state.loadingIssueDetail ? '<div class="taro-muted gh-small">Loading comments...</div>' : ""}
            <div class="gh-comments">
              ${state.selectedIssueComments.map((cm) => `
                  <div class="gh-comment">
                    <div class="gh-row-sub taro-muted">
                      ${renderAvatarBadge(cm.user?.login || "user", 18)}
                      <span class="gh-strong">${escapeHtml(cm.user?.login || "user")}</span>
                      <span>${relativeTime(cm.created_at)}</span>
                    </div>
                    ${renderMarkdown(cm.body)}
                  </div>
                `).join("")}
            </div>

            ${state.signedIn ? `
              <div id="gh-issue-comment-form" class="gh-mt-10">
                <textarea id="gh-issue-comment-input" class="taro-input" rows="3" placeholder="Write a comment on ${escapeHtml(repo.full_name)}#${selected.number}..."></textarea>
                <div class="gh-row-inline gh-mt-8">
                  <button type="button" id="gh-issue-comment-submit" class="taro-btn taro-btn-primary gh-btn-sm">Post comment</button>
                </div>
              </div>
            ` : ""}
          </div>
        ` : ""}
      </div>
    `;
    };
    const renderPrsTab = () => {
      const q = state.prSearch.trim().toLowerCase();
      const filtered = state.prs.filter((p) => {
        if (q && !p.title.toLowerCase().includes(q) && !String(p.number).includes(q) && !p.head.ref.toLowerCase().includes(q)) return false;
        return true;
      });
      const detail = state.selectedPrDetail;
      return `
      <div class="gh-toolbar">
        <select id="gh-pr-state" class="taro-input gh-select-xs">
          <option value="open" ${state.prState === "open" ? "selected" : ""}>Open</option>
          <option value="closed" ${state.prState === "closed" ? "selected" : ""}>Closed / Merged</option>
          <option value="all" ${state.prState === "all" ? "selected" : ""}>All</option>
        </select>
        <input id="gh-pr-search" class="taro-input gh-search-sm" placeholder="Filter pull requests or branches..." value="${escapeHtml(state.prSearch)}" />
      </div>

      <div class="gh-split ${state.selectedPrNum ? "has-detail" : ""}">
        <div class="taro-card">
          ${state.loadingPrs ? '<div class="gh-empty taro-muted">Loading pull requests...</div>' : ""}
          ${!state.loadingPrs && !filtered.length ? '<div class="gh-empty taro-muted">No matching pull requests.</div>' : ""}
          <div class="gh-list">
            ${filtered.map((pr) => {
        const badge = pr.merged_at ? '<span class="gh-pill gh-pill-merged">merged</span>' : pr.draft ? '<span class="gh-pill">draft</span>' : pr.state === "open" ? '<span class="gh-pill gh-pill-ok">open</span>' : '<span class="gh-pill">closed</span>';
        return `
                  <div class="gh-list-row ${pr.number === state.selectedPrNum ? "is-selected" : ""}" role="button" tabindex="0" data-pr-num="${pr.number}">
                    <div class="gh-list-main">
                      <div class="gh-row-title">
                        ${badge}
                        <span class="gh-num">#${pr.number}</span>
                        <span class="gh-strong">${escapeHtml(pr.title)}</span>
                      </div>
                      <div class="gh-row-sub taro-muted">
                        <code>${escapeHtml(pr.head.ref)}</code> → <code>${escapeHtml(pr.base.ref)}</code>
                        <span>· ${escapeHtml(pr.user?.login || "")} · ${relativeTime(pr.updated_at)}</span>
                      </div>
                    </div>
                  </div>
                `;
      }).join("")}
          </div>
        </div>

        ${state.selectedPrNum ? `
          <div class="taro-card gh-detail-pane">
            ${state.loadingPrDetail || !detail ? '<div class="gh-empty taro-muted">Loading pull request details...</div>' : `
              <div class="gh-detail-head">
                <div>
                  <div class="gh-strong"><span class="gh-num">#${detail.number}</span> ${escapeHtml(detail.title)}</div>
                  <div class="gh-row-sub taro-muted">
                    <code>${escapeHtml(detail.head.ref)}</code> → <code>${escapeHtml(detail.base.ref)}</code>
                    <span class="gh-add">+${detail.additions ?? 0}</span>
                    <span class="gh-del">-${detail.deletions ?? 0}</span>
                    <span>${detail.changed_files ?? state.selectedPrFiles.length} file(s)</span>
                  </div>
                </div>
                <div class="gh-row-inline">
                  ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-xs" id="gh-pr-to-task">+ Review task</button>' : ""}
                  ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-xs" id="gh-pr-to-board">Pin to Board</button>' : ""}
                  <button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(detail.html_url)}">GitHub</button>
                  <button type="button" class="taro-btn gh-btn-xs" id="gh-close-pr-pane">✕</button>
                </div>
              </div>

              ${state.selectedPrReviews.length ? `
                <div class="gh-topics">
                  ${state.selectedPrReviews.filter((r) => r.state === "APPROVED" || r.state === "CHANGES_REQUESTED").slice(-6).map((r) => `<span class="gh-pill ${r.state === "APPROVED" ? "gh-pill-ok" : "gh-pill-fail"}">${escapeHtml(r.user?.login || "reviewer")}: ${r.state === "APPROVED" ? "approved" : "changes requested"}</span>`).join("")}
                </div>
              ` : ""}

              ${state.signedIn && detail.state === "open" && !detail.merged ? `
                <div class="gh-pr-actions-bar">
                  <div class="gh-row-inline">
                    <select id="gh-pr-merge-method" class="taro-input gh-select-xs">
                      <option value="squash">Squash &amp; merge</option>
                      <option value="merge">Create merge commit</option>
                      <option value="rebase">Rebase &amp; merge</option>
                    </select>
                    <button type="button" class="taro-btn taro-btn-primary gh-btn-xs" id="gh-pr-merge-btn" ${state.prActionBusy || detail.draft ? "disabled" : ""}>${detail.draft ? "Draft PR" : "Merge PR"}</button>
                  </div>
                  <div class="gh-row-inline">
                    <button type="button" class="taro-btn gh-btn-xs" id="gh-pr-approve-btn" ${state.prActionBusy ? "disabled" : ""}>Approve</button>
                    <button type="button" class="taro-btn gh-btn-xs gh-btn-danger" id="gh-pr-reqchanges-btn" ${state.prActionBusy ? "disabled" : ""}>Request changes</button>
                  </div>
                </div>
              ` : ""}

              <div class="gh-tabs gh-tabs-compact gh-mt-8">
                <button type="button" class="gh-tab ${state.selectedPrSubTab === "overview" ? "is-active" : ""}" data-pr-sub="overview">Conversation (${state.selectedPrComments.length})</button>
                <button type="button" class="gh-tab ${state.selectedPrSubTab === "files" ? "is-active" : ""}" data-pr-sub="files">Files (${state.selectedPrFiles.length})</button>
                <button type="button" class="gh-tab ${state.selectedPrSubTab === "checks" ? "is-active" : ""}" data-pr-sub="checks">Checks (${state.selectedPrChecks.length})</button>
              </div>

              ${state.selectedPrSubTab === "overview" ? `
                <div class="gh-detail-body gh-mt-8">${renderMarkdown(detail.body)}</div>
                <div class="gh-comments gh-mt-10">
                  ${state.selectedPrComments.map((cm) => `
                      <div class="gh-comment">
                        <div class="gh-row-sub taro-muted">
                          ${renderAvatarBadge(cm.user?.login || "user", 18)}
                          <span class="gh-strong">${escapeHtml(cm.user?.login || "user")}</span>
                          <span>${relativeTime(cm.created_at)}</span>
                        </div>
                        ${renderMarkdown(cm.body)}
                      </div>
                    `).join("")}
                </div>
                ${state.signedIn ? `
                  <div id="gh-pr-comment-form" class="gh-mt-10">
                    <textarea id="gh-pr-comment-input" class="taro-input" rows="3" placeholder="Leave a review comment...">${escapeHtml(state.prCommentDraft)}</textarea>
                    <button type="button" id="gh-pr-comment-submit" class="taro-btn taro-btn-primary gh-btn-sm gh-mt-8">Post comment</button>
                  </div>
                ` : ""}
              ` : state.selectedPrSubTab === "files" ? (() => {
        const df = state.diffFileFilter.trim().toLowerCase();
        const shownFiles = df ? state.selectedPrFiles.filter((f) => f.filename.toLowerCase().includes(df)) : state.selectedPrFiles;
        return `
                <div class="gh-toolbar gh-mt-8">
                  <input id="gh-diff-file-filter" class="taro-input gh-search-sm" value="${escapeHtml(state.diffFileFilter)}" placeholder="Filter ${state.selectedPrFiles.length} changed files..." />
                  <button type="button" class="taro-btn gh-btn-xs" id="gh-diff-expand-all">Expand all</button>
                  <button type="button" class="taro-btn gh-btn-xs" id="gh-diff-collapse-all">Collapse all</button>
                  <button type="button" class="taro-btn gh-btn-xs" id="gh-toggle-diff-mode">${state.diffMode === "split" ? "Unified" : "Split"}</button>
                </div>
                <div class="gh-files-diff-list">
                  ${shownFiles.slice(0, 35).map((f, idx) => {
          const fileComments = state.selectedPrReviewComments.filter((rc) => rc.path === f.filename);
          const roots = fileComments.filter((rc) => !rc.in_reply_to_id);
          const repliesByRoot = /* @__PURE__ */ new Map();
          for (const rc of fileComments) {
            if (rc.in_reply_to_id) {
              const arr = repliesByRoot.get(rc.in_reply_to_id) || [];
              arr.push(rc);
              repliesByRoot.set(rc.in_reply_to_id, arr);
            }
          }
          const draftingHere = state.draftLineComment?.path === f.filename ? state.draftLineComment : null;
          return `
                        <details class="gh-file-diff" ${idx < 3 || fileComments.length > 0 || Boolean(draftingHere) ? "open" : ""}>
                          <summary class="gh-file-diff-head">
                            <span class="gh-file-status gh-st-${escapeHtml(f.status)}">${escapeHtml(f.status)}</span>
                            ${renderFileIcon(f.filename, 14)}
                            <code class="gh-file-name">${escapeHtml(f.filename)}</code>
                            ${fileComments.length ? `<span class="gh-pill">${fileComments.length} comment${fileComments.length > 1 ? "s" : ""}</span>` : ""}
                            <span class="gh-file-delta"><span class="gh-add">+${f.additions}</span> <span class="gh-del">-${f.deletions}</span></span>
                          </summary>
                          ${state.diffMode === "split" ? renderSplitDiffHtml(f.patch, f.filename, 180, { allowLineComment: state.signedIn }) : renderUnifiedDiffHtml(f.patch, f.filename, 180, { allowLineComment: state.signedIn })}
                          ${draftingHere ? `
                            <div class="gh-inline-composer">
                              <div class="gh-small gh-strong">Comment on <code>${escapeHtml(f.filename)}</code> line ${draftingHere.line}</div>
                              <textarea id="gh-line-comment-input" class="taro-input" rows="2" placeholder="Write an inline review comment..."></textarea>
                              <div class="gh-row-inline">
                                <button type="button" class="taro-btn taro-btn-primary gh-btn-xs" id="gh-line-comment-send">Post line comment</button>
                                <button type="button" class="taro-btn gh-btn-xs" id="gh-line-comment-cancel">Cancel</button>
                              </div>
                            </div>
                          ` : ""}
                          ${roots.length ? `
                            <div class="gh-inline-threads">
                              ${roots.map((rc) => {
            const replies = repliesByRoot.get(rc.id) || [];
            const ln = rc.line ?? rc.original_line;
            const isReplying = state.replyingThreadId === rc.id;
            return `
                                    <div class="gh-inline-thread">
                                      <div class="gh-row-sub taro-muted">
                                        ${renderAvatarBadge(rc.user?.login || "reviewer", 16)}
                                        <span class="gh-strong">${escapeHtml(rc.user?.login || "reviewer")}</span>
                                        ${ln ? `<code class="gh-sha">L${ln}</code>` : ""}
                                        <span>${relativeTime(rc.created_at)}</span>
                                      </div>
                                      <div class="gh-inline-thread-body">${renderMarkdown(rc.body)}</div>
                                      ${replies.map((rep) => `
                                        <div class="gh-inline-reply">
                                          <div class="gh-row-sub taro-muted">
                                            ${renderAvatarBadge(rep.user?.login || "user", 15)}
                                            <span class="gh-strong">${escapeHtml(rep.user?.login || "user")}</span>
                                            <span>${relativeTime(rep.created_at)}</span>
                                          </div>
                                          ${renderMarkdown(rep.body)}
                                        </div>
                                      `).join("")}
                                      ${state.signedIn ? isReplying ? `
                                        <div class="gh-row-inline gh-mt-8">
                                          <input class="taro-input gh-search-sm" data-thread-reply-input="${rc.id}" placeholder="Write a reply..." />
                                          <button type="button" class="taro-btn taro-btn-primary gh-btn-xs" data-thread-reply-send="${rc.id}">Reply</button>
                                          <button type="button" class="taro-btn gh-btn-xs" data-thread-reply-cancel="${rc.id}">Cancel</button>
                                        </div>
                                      ` : `<button type="button" class="gh-link-btn gh-mt-8" data-thread-reply-open="${rc.id}">Reply</button>` : ""}
                                    </div>
                                  `;
          }).join("")}
                            </div>
                          ` : ""}
                        </details>
                      `;
        }).join("")}
                </div>
              `;
      })() : `
                <div class="gh-list gh-mt-8">
                  ${!state.selectedPrChecks.length ? '<div class="gh-empty taro-muted">No CI check runs reported for this commit.</div>' : ""}
                  ${state.selectedPrChecks.map((ck) => `
                      <div class="gh-list-row">
                        <div class="gh-list-main">
                          <span class="gh-strong">${escapeHtml(ck.name)}</span>
                        </div>
                        <div class="gh-row-inline">
                          ${ciStatusPill(ck.status, ck.conclusion)}
                          ${ck.html_url ? `<button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(ck.html_url)}">Logs</button>` : ""}
                        </div>
                      </div>
                    `).join("")}
                </div>
              `}
            `}
          </div>
        ` : ""}
      </div>
    `;
    };
    const renderActionsTab = () => {
      return `
      <div class="gh-toolbar">
        <select id="gh-runs-branch" class="taro-input gh-select-sm">
          <option value="">All branches</option>
          ${state.branches.map((b) => `<option value="${escapeHtml(b.name)}" ${state.runsBranch === b.name ? "selected" : ""}>${escapeHtml(b.name)}</option>`).join("")}
        </select>
        <button type="button" class="taro-btn gh-btn-sm" id="gh-runs-reload" ${state.loadingRuns ? "disabled" : ""}>
          ${state.loadingRuns ? "Refreshing..." : "Refresh runs"}
        </button>
        ${state.signedIn ? `<button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-dispatch-toggle">${state.showDispatchForm ? "Cancel" : "Run workflow"}</button>` : ""}
      </div>

      ${state.showDispatchForm ? `
        <div class="taro-card gh-form-card">
          <div class="gh-strong gh-small">Trigger workflow_dispatch run</div>
          ${!state.workflowsLoaded ? '<div class="taro-muted gh-small">Loading workflows...</div>' : !state.workflows.length ? '<div class="taro-muted gh-small">No active workflows found.</div>' : `
            <div class="gh-row-inline">
              <select id="gh-dispatch-wf" class="taro-input gh-select-sm">
                ${state.workflows.map((w) => `<option value="${w.id}">${escapeHtml(w.name)} (${escapeHtml(w.path.split("/").pop() || w.path)})</option>`).join("")}
              </select>
              <select id="gh-dispatch-ref" class="taro-input gh-select-xs">
                ${state.branches.map((b) => `<option value="${escapeHtml(b.name)}" ${b.name === state.repo?.default_branch ? "selected" : ""}>${escapeHtml(b.name)}</option>`).join("")}
              </select>
              <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-dispatch-submit" ${state.dispatchingWorkflow ? "disabled" : ""}>${state.dispatchingWorkflow ? "Starting..." : "Run"}</button>
            </div>
            <input id="gh-dispatch-inputs" class="taro-input" value="${escapeHtml(state.dispatchInputsDraft)}" placeholder='Optional JSON inputs, e.g. {"environment":"staging"}' />
          `}
        </div>
      ` : ""}

      <div class="taro-card">
        ${state.loadingRuns && !state.runs.length ? '<div class="gh-empty taro-muted">Loading Actions workflow runs...</div>' : ""}
        ${!state.loadingRuns && !state.runs.length ? '<div class="gh-empty taro-muted">No workflow runs found for this repository.</div>' : ""}
        <div class="gh-list">
          ${state.runs.map((run) => {
        const expanded = state.expandedRunId === run.id;
        const jobs = state.runJobs[run.id];
        const dur = formatDurationMs(run.run_started_at || run.created_at, run.updated_at);
        return `
                <div class="gh-run-item">
                  <div class="gh-list-row" role="button" tabindex="0" data-run-id="${run.id}">
                    <div class="gh-list-main">
                      <div class="gh-row-title">
                        ${ciStatusPill(run.status, run.conclusion)}
                        <span class="gh-strong">${escapeHtml(run.display_title || run.name || "Workflow")}</span>
                      </div>
                      <div class="gh-row-sub taro-muted">
                        <span>${escapeHtml(run.name || "")} #${run.run_number}</span>
                        ${run.head_branch ? `<code>${escapeHtml(run.head_branch)}</code>` : ""}
                        <code class="gh-sha">${shortSha(run.head_sha)}</code>
                        ${run.actor?.login ? `<span>by ${escapeHtml(run.actor.login)}</span>` : ""}
                        <span>${relativeTime(run.created_at)}${dur ? ` · ${dur}` : ""}</span>
                      </div>
                    </div>
                    <div class="gh-row-inline">
                      ${state.signedIn && run.conclusion === "failure" ? `<button type="button" class="taro-btn gh-btn-xs" data-rerun-id="${run.id}">Re-run failed</button>` : ""}
                      <button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(run.html_url)}">GitHub</button>
                    </div>
                  </div>
                  ${expanded ? `
                    <div class="gh-run-jobs">
                      ${!jobs ? '<div class="taro-muted gh-small">Loading jobs...</div>' : jobs.map((j) => {
          const logOpen = state.openLogJobId === j.id;
          const logLoading = state.loadingJobLogId === j.id;
          return `
                            <div class="gh-job-row">
                              <div class="gh-job-head">
                                <div class="gh-row-inline">
                                  ${ciStatusPill(j.status, j.conclusion)}
                                  <span class="gh-strong">${escapeHtml(j.name)}</span>
                                  <span class="taro-muted gh-small">${formatDurationMs(j.started_at, j.completed_at)}</span>
                                </div>
                                <div class="gh-row-inline">
                                  <button type="button" class="taro-btn gh-btn-xs" data-view-job-log="${j.id}">${logOpen ? "Hide log" : "View log"}</button>
                                </div>
                              </div>
                              ${j.steps?.length ? `
                                <div class="gh-job-steps">
                                  ${j.steps.filter((st) => st.conclusion === "failure" || st.status === "in_progress").slice(0, 6).map((st) => `<div class="gh-step-row">${ciStatusPill(st.status, st.conclusion)} <span>${escapeHtml(st.name)}</span></div>`).join("")}
                                </div>
                              ` : ""}
                              ${logOpen ? logLoading ? '<div class="taro-muted gh-small gh-mt-8">Fetching job log...</div>' : renderJobLogsHtml(state.jobLogs[j.id] || "", j.id) : ""}
                            </div>
                          `;
        }).join("")}
                    </div>
                  ` : ""}
                </div>
              `;
      }).join("")}
        </div>
      </div>
    `;
    };
    const SCROLL_SELECTORS = [".gh-tree-list", ".gh-embed-body", ".gh-log-scroll"];
    const render = () => {
      if (unmounted) return;
      cleanupAuth?.();
      cleanupAuth = null;
      const docScrollY = window.scrollY;
      const savedScrolls = /* @__PURE__ */ new Map();
      for (const sel of SCROLL_SELECTORS) {
        const node = root.querySelector(sel);
        if (node && node.scrollTop > 0) savedScrolls.set(sel, node.scrollTop);
      }
      const finishRender = () => {
        bindEvents();
        if (!isEmbedded && docScrollY > 0) {
          window.scrollTo(0, docScrollY);
        }
        for (const [sel, top] of savedScrolls) {
          const node = root.querySelector(sel);
          if (node) node.scrollTop = top;
        }
        if (state.activeTab === "code" && state.selectedFileHighlightLine) {
          const hlRow = root.querySelector(`[data-code-line="${state.selectedFileHighlightLine}"]`);
          hlRow?.scrollIntoView({ block: "center", behavior: "smooth" });
        }
      };
      if (isEmbedded) {
        root.innerHTML = renderEmbedCard();
        finishRender();
        return;
      }
      if (state.configuring) {
        root.innerHTML = renderSetupView();
        finishRender();
        return;
      }
      if (state.noAccess) {
        root.innerHTML = renderNoAccessView();
        finishRender();
        return;
      }
      const repo = state.repo;
      if (!repo) {
        root.innerHTML = `
        <div class="gh-shell">
          <div class="taro-card gh-empty">
            ${state.loadingRepo ? '<div class="gh-auth-waiting"><span class="gh-spinner"></span><span>Loading repository from GitHub...</span></div>' : `<div class="gh-alert gh-alert-danger">${escapeHtml(state.repoError || "Could not load repository.")}</div>
                 <div class="gh-row-inline gh-mt-10">
                   <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-retry-access">Retry</button>
                   ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-sm" id="gh-change-repo-btn">Change repository</button>' : ""}
                 </div>`}
          </div>
        </div>
      `;
        finishRender();
        return;
      }
      const tabs = [
        ["overview", "Overview", "book", null],
        ["graph", "Branch Graph", "git-graph", null],
        ["branches", "Branches", "git-branch", state.branches.length || null],
        ["code", "Code", "code", null],
        ["issues", "Issues", "issue", state.issuesLoaded ? state.issues.length : null],
        ["prs", "Pull Requests", "pr", state.prsLoaded ? state.prs.length : null],
        ["actions", "Actions", "play", state.runsLoaded ? state.runs.length : null],
        ["search", "Search", "search", null]
      ];
      const isSharedPrivate = repo.private && !isPersonal;
      const rl = gh2.getRateLimit();
      const lowRateLimit = rl && rl.remaining < 100 ? formatRateLimitDetails(rl) : null;
      let tabBody = "";
      if (state.activeTab === "overview") tabBody = renderOverviewTab(repo);
      else if (state.activeTab === "graph") tabBody = renderGraphTab(repo);
      else if (state.activeTab === "branches") tabBody = renderBranchesTab(repo);
      else if (state.activeTab === "code") tabBody = renderCodeTab(repo);
      else if (state.activeTab === "issues") tabBody = renderIssuesTab(repo);
      else if (state.activeTab === "prs") tabBody = renderPrsTab();
      else if (state.activeTab === "actions") tabBody = renderActionsTab();
      else tabBody = renderSearchTab(repo);
      root.innerHTML = `
      <div class="gh-shell">
        <div class="gh-chrome">
          <header class="gh-header">
            <div class="gh-header-left">
              <div class="gh-title-row">
                ${renderGitHubMarkSvg(20)}
                <h1 class="gh-repo-title"><span class="gh-repo-owner">${escapeHtml(repo.owner.login)}</span><span class="gh-repo-slash">/</span><span>${escapeHtml(repo.name)}</span></h1>
                ${repo.private ? '<span class="gh-pill gh-pill-private">Private</span>' : '<span class="gh-pill">Public</span>'}
                ${repo.archived ? '<span class="gh-pill">Archived</span>' : ""}
                ${state.runs[0] ? ciStatusPill(state.runs[0].status, state.runs[0].conclusion) : ""}
              </div>
              <div class="gh-row-sub taro-muted">
                <span class="gh-branch-chip">${escapeHtml(repo.default_branch)}</span>
                <span>Last push <span data-rel-time="${escapeHtml(repo.pushed_at)}">${relativeTime(repo.pushed_at)}</span></span>
              </div>
            </div>
            <div class="gh-header-actions">
              <div id="gh-top-search-form" class="gh-header-search" role="search">
                ${uiIcon("search", 13)}
                <input id="gh-top-search-input" type="search" value="${escapeHtml(state.repoSearchQuery)}" placeholder="Search repo..." aria-label="Search repository" />
                <kbd class="gh-kbd-hint">/</kbd>
              </div>
              ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-sm" id="gh-sync-repo-tasks">Sync tasks</button>' : ""}
              <button type="button" class="taro-btn gh-btn-sm gh-btn-icon" id="gh-refresh-all" title="Refresh from GitHub" aria-label="Refresh from GitHub">${uiIcon("refresh", 14)}</button>
              <button type="button" class="taro-btn gh-btn-sm gh-btn-icon" id="gh-shortcuts-btn" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">?</button>
              <button type="button" class="taro-btn gh-btn-sm" data-ext-url="${escapeHtml(repo.html_url)}">GitHub ${uiIcon("external", 12)}</button>
              ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-sm" id="gh-change-repo-btn">Switch</button>' : ""}
            </div>
          </header>

          ${lowRateLimit ? `
            <div class="gh-alert gh-alert-warn">
              <strong>GitHub API rate limit running low:</strong> ${escapeHtml(lowRateLimit.short)} requests remaining (${escapeHtml(lowRateLimit.resetText)}). Unchanged cached checks (<code>304</code>) do not consume requests.
            </div>
          ` : ""}

          ${isSharedPrivate ? `
            <div class="gh-privacy-bar">
              <span><strong>Private repository (live per-member view):</strong> content is fetched with your own GitHub sign-in and is not cached in shared workspace storage.</span>
              ${context.canEdit ? `
                <label class="gh-privacy-toggle">
                  <input type="checkbox" id="gh-allow-priv-sync" ${state.allowPrivateSync ? "checked" : ""} />
                  <span>Allow my account to sync issues into shared Task List/Calendar</span>
                </label>
              ` : ""}
            </div>
          ` : ""}

          <nav class="gh-tabs gh-tabs-underline" role="tablist">
            ${tabs.map(([id, label, icon, count]) => `<button type="button" role="tab" aria-selected="${state.activeTab === id}" class="gh-tab ${state.activeTab === id ? "is-active" : ""}" data-repo-tab="${id}">${uiIcon(icon, 14)}<span>${label}</span>${count !== null ? `<span class="gh-tab-count">${count}</span>` : ""}</button>`).join("")}
          </nav>
        </div>

        <main class="gh-main">${tabBody}</main>

        ${state.showShortcuts ? `
          <div class="gh-modal-backdrop" id="gh-shortcuts-backdrop" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
            <div class="taro-card gh-shortcuts-modal">
              <div class="gh-section-head">
                <h3 class="gh-section-title">Keyboard shortcuts</h3>
                <button type="button" class="taro-btn gh-btn-xs" id="gh-shortcuts-close">Close</button>
              </div>
              <div class="gh-shortcuts-grid">
                <div class="gh-shortcut-row"><span>Search repository</span><kbd class="gh-kbd-hint">/</kbd></div>
                <div class="gh-shortcut-row"><span>Close inspector / modal</span><kbd class="gh-kbd-hint">Esc</kbd></div>
                <div class="gh-shortcut-row"><span>Next / previous item</span><span><kbd class="gh-kbd-hint">j</kbd> / <kbd class="gh-kbd-hint">k</kbd></span></div>
                <div class="gh-shortcut-row"><span>Compare commit range</span><kbd class="gh-kbd-hint">Shift + Click</kbd></div>
                <div class="gh-shortcut-row"><span>Toggle this sheet</span><kbd class="gh-kbd-hint">?</kbd></div>
                <div class="gh-shortcut-row"><span>Go to Overview</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">o</kbd></span></div>
                <div class="gh-shortcut-row"><span>Go to Branch Graph</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">g</kbd></span></div>
                <div class="gh-shortcut-row"><span>Go to Branches</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">b</kbd></span></div>
                <div class="gh-shortcut-row"><span>Go to Code</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">c</kbd></span></div>
                <div class="gh-shortcut-row"><span>Go to Issues</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">i</kbd></span></div>
                <div class="gh-shortcut-row"><span>Go to Pull Requests</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">p</kbd></span></div>
                <div class="gh-shortcut-row"><span>Go to Actions</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">a</kbd></span></div>
                <div class="gh-shortcut-row"><span>Go to Search</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">s</kbd></span></div>
              </div>
            </div>
          </div>
        ` : ""}
      </div>
    `;
      finishRender();
      void hydrateRepoImages();
    };
    const hydrateRepoImages = async () => {
      if (!state.repo) return;
      const owner = state.repo.owner.login;
      const repoName = state.repo.name;
      const ref = state.activeTab === "code" ? state.codeRef || state.repo.default_branch : state.repo.default_branch;
      const baseDir = state.activeTab === "code" && state.selectedFile && state.selectedFile.includes("/") ? state.selectedFile.slice(0, state.selectedFile.lastIndexOf("/")) : void 0;
      const slots = Array.from(root.querySelectorAll("[data-repo-img]"));
      for (const slot of slots.slice(0, 12)) {
        const imgPath = slot.dataset.repoImg || "";
        if (!imgPath) continue;
        const cacheKey = `${owner}/${repoName}@${ref}:${baseDir || ""}:${imgPath}`;
        let dataUrl = repoImgCache.get(cacheKey);
        if (dataUrl === void 0) {
          dataUrl = await gh2.getRepoImageDataUrl(owner, repoName, imgPath, ref, baseDir);
          if (dataUrl) setRepoImgCache(cacheKey, dataUrl);
        }
        if (unmounted || !slot.isConnected) return;
        if (dataUrl) {
          const img = document.createElement("img");
          img.src = dataUrl;
          img.alt = slot.dataset.imgAlt || "";
          img.className = "gh-md-img";
          const w = Number(slot.dataset.imgWidth);
          const h = Number(slot.dataset.imgHeight);
          if (Number.isFinite(w) && w > 0) img.style.width = `${w}px`;
          if (Number.isFinite(h) && h > 0) img.style.height = `${h}px`;
          slot.replaceWith(img);
        }
      }
    };
    const bindEvents = () => {
      root.querySelectorAll("[data-ext-url]").forEach((el) => {
        el.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const url = el.dataset.extUrl;
          if (url && isSafeHttpsUrl(url)) void taro2.ui.openExternal(url);
        });
      });
      const authEl = root.querySelector("#gh-setup-auth, #gh-noaccess-auth");
      if (authEl) {
        cleanupAuth = mountGitHubAuthPanel({
          taro: taro2,
          gh: gh2,
          container: authEl,
          compact: isEmbedded,
          onAuthorized: async () => {
            state.signedIn = true;
            state.viewer = await gh2.getViewer().catch(() => null);
            if (state.configuring) {
              await loadPickerRepos();
            } else {
              await loadRepoCore(true);
            }
          }
        });
      }
      const submitManualRepo = async () => {
        const raw = (root.querySelector("#gh-manual-repo-input")?.value || "").trim();
        if (!raw) return;
        const spec = parseRepoSpec(raw);
        if (!spec) {
          state.searchingPublicRepos = true;
          state.pickerSearchResults = [];
          render();
          try {
            state.pickerSearchResults = await gh2.searchRepositories(raw, 10);
            if (!state.pickerSearchResults.length) {
              await taro2.ui.toast(`No GitHub repositories found for "${raw}".`, "info");
            }
          } catch (err) {
            await taro2.ui.toast(err instanceof Error ? err.message : "Repository search failed.", "error");
          } finally {
            state.searchingPublicRepos = false;
            render();
          }
          return;
        }
        state.pickerSearchResults = [];
        state.config = { ...state.config, owner: spec.owner, repo: spec.repo, isPrivateHint: void 0, publicSnapshot: null };
        if (context.canEdit) {
          await taro2.item.setData({ owner: spec.owner, repo: spec.repo, isPrivateHint: void 0, publicSnapshot: null });
          void taro2.item.setSummary(buildPrivateRepoFallbackSummary(spec.owner, spec.repo)).catch(() => {
          });
          void taro2.item.setSearchText(`github repository ${spec.owner}/${spec.repo}`).catch(() => {
          });
        }
        resetRepoTransientState();
        await loadRepoCore(true);
      };
      root.querySelector("#gh-manual-repo-submit")?.addEventListener("click", () => {
        void submitManualRepo();
      });
      root.querySelector("#gh-manual-repo-input")?.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          void submitManualRepo();
        }
      });
      const restoreInputFocus = (selector, start, end) => {
        const restored = root.querySelector(selector);
        if (restored) {
          restored.focus();
          const s = start ?? restored.value.length;
          const e = end ?? s;
          try {
            restored.setSelectionRange(s, e);
          } catch {
          }
        }
      };
      const pickerSearch = root.querySelector("#gh-picker-search");
      pickerSearch?.addEventListener("input", (ev) => {
        if (ev.isComposing) return;
        const start = pickerSearch.selectionStart;
        const end = pickerSearch.selectionEnd;
        state.pickerFilter = pickerSearch.value;
        render();
        restoreInputFocus("#gh-picker-search", start, end);
      });
      root.querySelector("#gh-reload-picker")?.addEventListener("click", () => {
        gh2.clearCache();
        void loadPickerRepos();
      });
      root.querySelectorAll("[data-pick-repo]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const spec = parseRepoSpec(btn.dataset.pickRepo || "");
          if (!spec) return;
          const isPriv = btn.dataset.private === "1";
          state.config = {
            ...state.config,
            owner: spec.owner,
            repo: spec.repo,
            isPrivateHint: isPriv,
            publicSnapshot: null
          };
          if (context.canEdit) {
            await taro2.item.setData({
              owner: spec.owner,
              repo: spec.repo,
              isPrivateHint: isPriv,
              publicSnapshot: null
            });
            void taro2.item.setSummary(buildPrivateRepoFallbackSummary(spec.owner, spec.repo)).catch(() => {
            });
            void taro2.item.setSearchText(`github repository ${spec.owner}/${spec.repo}`).catch(() => {
            });
          }
          resetRepoTransientState();
          await loadRepoCore(true);
        });
      });
      root.querySelector("#gh-top-search-input")?.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          const q = ev.target.value || "";
          void runRepoSearch(q);
        }
      });
      const submitPageSearch = () => {
        const q = root.querySelector("#gh-search-page-input")?.value || "";
        void runRepoSearch(q);
      };
      root.querySelector("#gh-search-page-submit")?.addEventListener("click", submitPageSearch);
      const searchPageInput = root.querySelector("#gh-search-page-input");
      searchPageInput?.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          submitPageSearch();
        }
      });
      searchPageInput?.addEventListener("input", (ev) => {
        if (ev.isComposing) return;
        const start = searchPageInput.selectionStart;
        const end = searchPageInput.selectionEnd;
        const val = searchPageInput.value;
        state.repoSearchQuery = val;
        if (val.trim()) {
          computeLocalSearchHits(val.trim());
        } else {
          state.searchFileHits = [];
          state.searchCodeHits = [];
          state.searchCommitHits = [];
          state.searchIssueHits = [];
        }
        render();
        restoreInputFocus("#gh-search-page-input", start, end);
      });
      root.querySelectorAll("[data-search-scope]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const scope = btn.dataset.searchScope;
          if (scope) {
            state.repoSearchScope = scope;
            render();
          }
        });
      });
      root.querySelectorAll("[data-jump-file]").forEach((el) => {
        el.addEventListener("click", async () => {
          const filePath = el.dataset.jumpFile;
          if (!filePath || !state.repo) return;
          const ref = state.codeRef || state.repo.default_branch;
          const queryHint = state.repoSearchQuery.trim() || void 0;
          state.activeTab = "code";
          const parts = filePath.split("/");
          parts.pop();
          state.codePath = parts.join("/");
          render();
          if (state.codeLoadedRef !== ref) {
            await loadCodeTree(ref);
          }
          await loadCodeFile(filePath, queryHint);
        });
      });
      root.querySelectorAll("[data-jump-commit]").forEach((el) => {
        el.addEventListener("click", async () => {
          const sha = el.dataset.jumpCommit;
          if (!sha) return;
          state.activeTab = "graph";
          render();
          if (!state.graphCommits.length) {
            await loadGraphData();
          }
          await loadCommitDetail(sha);
        });
      });
      root.querySelectorAll("[data-jump-issue]").forEach((el) => {
        el.addEventListener("click", async () => {
          const num = Number(el.dataset.jumpIssue);
          const isPr = el.dataset.jumpIsPr === "1";
          if (!num) return;
          if (isPr) {
            state.activeTab = "prs";
            render();
            if (!state.prsLoaded) await loadPrs();
            await loadPrDetail(num);
          } else {
            state.activeTab = "issues";
            render();
            if (!state.issuesLoaded) await loadIssues();
            await loadIssueDetail(num);
          }
        });
      });
      root.querySelector("#gh-retry-access")?.addEventListener("click", () => {
        gh2.clearCache();
        void loadRepoCore(true);
      });
      root.querySelector("#gh-change-repo-btn")?.addEventListener("click", () => {
        state.configuring = true;
        render();
        if (state.signedIn && !state.pickerRepos.length) void loadPickerRepos();
      });
      root.querySelector("#gh-shortcuts-btn")?.addEventListener("click", () => {
        state.showShortcuts = !state.showShortcuts;
        render();
      });
      root.querySelector("#gh-shortcuts-close")?.addEventListener("click", () => {
        state.showShortcuts = false;
        render();
      });
      root.querySelector("#gh-shortcuts-backdrop")?.addEventListener("click", (ev) => {
        if (ev.target.id === "gh-shortcuts-backdrop") {
          state.showShortcuts = false;
          render();
        }
      });
      root.querySelector("#gh-export-sheet-btn")?.addEventListener("click", async () => {
        if (!state.repo) return;
        try {
          const res = await exportRepoToSheet(taro2, gh2, {
            owner: state.repo.owner.login,
            repo: state.repo.name
          });
          if (res) {
            await taro2.ui.toast(`Exported ${state.repo.name} report (${res.rowCount} rows) to a new Sheet.`, "success");
          }
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not export to Sheet.", "error");
        }
      });
      root.querySelector("#gh-toggle-diff-mode")?.addEventListener("click", () => {
        state.diffMode = state.diffMode === "split" ? "unified" : "split";
        render();
      });
      root.querySelector("#gh-refresh-all")?.addEventListener("click", () => {
        gh2.clearCache();
        state.branchesLoaded = false;
        state.issuesLoaded = false;
        state.prsLoaded = false;
        state.runsLoaded = false;
        state.codeLoadedRef = null;
        void loadRepoCore(true);
      });
      root.querySelector("#gh-sync-repo-tasks")?.addEventListener("click", async () => {
        if (!state.repo) return;
        try {
          const res = await syncReposToTaskList(taro2, gh2, {
            onlyRepo: { owner: state.repo.owner.login, repo: state.repo.name },
            interactive: true
          });
          if (res.skippedPrivate) {
            await taro2.ui.toast("Sync cancelled for private repository.", "info");
          } else {
            await taro2.ui.toast(`Synced ${state.repo.full_name}: +${res.created} added, ${res.updated} updated.`, "success");
          }
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Sync failed.", "error");
        }
      });
      root.querySelector("#gh-allow-priv-sync")?.addEventListener("change", async (ev) => {
        if (!state.repo) return;
        const checked = ev.target.checked;
        state.allowPrivateSync = checked;
        await setUserPrivateWorkspaceSyncOptIn(taro2, state.repo.owner.login, state.repo.name, checked);
      });
      root.querySelector("#gh-embed-open-full")?.addEventListener("click", () => {
        if (context.itemId) void taro2.ui.openItem(context.itemId);
      });
      root.querySelector("#gh-embed-branch")?.addEventListener("change", async (ev) => {
        const nextBranch = ev.target.value;
        const eGen = ++embedBranchGen;
        const rGen = repoLoadGen;
        state.embedBranch = nextBranch;
        if (state.repo && canPersistRepoContentInItemDoc(state.repo, isPersonal)) {
          if (context.canEdit) void taro2.item.setData({ embedBranch: nextBranch || void 0 }).catch(() => {
          });
        } else if (embedBranchUserKey) {
          if (nextBranch) void taro2.storage.user.set(embedBranchUserKey, nextBranch).catch(() => {
          });
          else void taro2.storage.user.delete(embedBranchUserKey).catch(() => {
          });
        }
        if (state.repo) {
          const owner = state.repo.owner.login;
          const repoName = state.repo.name;
          const [commits, runs] = await Promise.all([
            gh2.listCommits(owner, repoName, { sha: nextBranch || state.repo.default_branch, perPage: 10 }).catch(() => state.graphCommits),
            gh2.listWorkflowRuns(owner, repoName, { branch: nextBranch || void 0, perPage: 6 }).catch(() => state.runs)
          ]);
          if (unmounted || eGen !== embedBranchGen || rGen !== repoLoadGen) return;
          state.graphCommits = commits;
          state.activityWeeks = synthesizeWeeklyActivityFromCommits(commits);
          state.runs = runs;
          render();
        }
      });
      root.querySelectorAll("[data-embed-lens]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const lens = btn.dataset.embedLens;
          state.embedLens = lens;
          if (context.canEdit) void taro2.item.setData({ embedLens: lens }).catch(() => {
          });
          render();
          await ensureEmbedLensLoaded(lens);
        });
      });
      root.querySelectorAll("[data-repo-tab]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const tab = btn.dataset.repoTab;
          state.activeTab = tab;
          render();
          await ensureTabLoaded(tab);
        });
      });
      root.querySelector("#gh-toggle-readme")?.addEventListener("click", () => {
        state.showReadme = !state.showReadme;
        render();
      });
      root.querySelector("#gh-retry-stats")?.addEventListener("click", async () => {
        if (!state.repo) return;
        const rGen = repoLoadGen;
        const [act, contribs] = await Promise.all([
          gh2.getCommitActivity(state.repo.owner.login, state.repo.name),
          gh2.getContributorsStats(state.repo.owner.login, state.repo.name)
        ]);
        if (unmounted || rGen !== repoLoadGen) return;
        state.activityComputing = act.status === 202;
        if (act.weeks.length) state.activityWeeks = act.weeks;
        if (contribs.contributors.length) state.contributors = contribs.contributors;
        render();
      });
      root.querySelector("#gh-graph-branch")?.addEventListener("change", (ev) => {
        state.graphMode = ev.target.value;
        state.graphPage = 1;
        void loadGraphData();
      });
      const graphSearch = root.querySelector("#gh-graph-search");
      graphSearch?.addEventListener("input", (ev) => {
        if (ev.isComposing) return;
        const start = graphSearch.selectionStart;
        const end = graphSearch.selectionEnd;
        state.graphSearch = graphSearch.value;
        render();
        restoreInputFocus("#gh-graph-search", start, end);
      });
      root.querySelector("#gh-graph-reload")?.addEventListener("click", () => {
        gh2.clearCache();
        state.graphPage = 1;
        void loadGraphData();
      });
      root.querySelector("#gh-graph-more")?.addEventListener("click", () => {
        state.graphPage++;
        void loadGraphData();
      });
      root.querySelectorAll("[data-commit-sha]").forEach((el) => {
        el.addEventListener("click", (ev) => {
          const sha = el.dataset.commitSha;
          if (!sha) return;
          if (ev.shiftKey && state.selectedCommitSha && state.selectedCommitSha !== sha) {
            const idxA = state.graphCommits.findIndex((c) => c.sha === state.selectedCommitSha);
            const idxB = state.graphCommits.findIndex((c) => c.sha === sha);
            const [baseSha, headSha] = idxA >= 0 && idxB >= 0 && idxA > idxB ? [state.selectedCommitSha, sha] : [sha, state.selectedCommitSha];
            void loadCommitCompare(baseSha, headSha);
            return;
          }
          void loadCommitDetail(sha);
        });
      });
      root.querySelector("#gh-clear-graph-compare")?.addEventListener("click", () => {
        state.graphCompareSha = null;
        state.graphCompareResult = null;
        if (state.selectedCommitSha && (!state.selectedCommitDetail || state.selectedCommitDetail.sha !== state.selectedCommitSha)) {
          void loadCommitDetail(state.selectedCommitSha);
          return;
        }
        render();
      });
      root.querySelector("#gh-close-commit")?.addEventListener("click", () => {
        state.selectedCommitSha = null;
        state.selectedCommitDetail = null;
        state.graphCompareSha = null;
        state.graphCompareResult = null;
        render();
      });
      root.querySelector("#gh-commit-to-board")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedCommitDetail) return;
        const c = state.selectedCommitDetail;
        try {
          const pinned = await pinCardToBoard(taro2, {
            repoFullName: state.repo.full_name,
            isPrivate: state.repo.private,
            heading: `${state.repo.name} · ${shortSha(c.sha)}`,
            details: `${firstLine(c.commit.message)}
By ${c.author?.login || c.commit.author.name}${c.stats ? ` (+${c.stats.additions} / -${c.stats.deletions})` : ""}`,
            url: c.html_url,
            color: "#f1f5f9"
          });
          if (pinned) await taro2.ui.toast(`Pinned commit to "${pinned.boardTitle}".`, "success");
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not pin to Board.", "error");
        }
      });
      root.querySelector("#gh-commit-to-note")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedCommitDetail) return;
        const ok = await confirmPrivateWorkspaceExport(taro2, {
          isPrivate: state.repo.private,
          fullName: state.repo.full_name,
          targetLabel: "Note",
          interactive: true
        });
        if (!ok) return;
        const c = state.selectedCommitDetail;
        const note = await taro2.workspace.createItem({
          kind: "note",
          title: `Commit ${shortSha(c.sha)}: ${firstLine(c.commit.message).slice(0, 60)}`
        });
        const filesList = (c.files || []).map((f) => `- \`${f.filename}\` (+${f.additions} / -${f.deletions})`).join("\n");
        await taro2.workspace.notes.replaceText(
          note.id,
          `# ${firstLine(c.commit.message)}

- **Repo:** ${state.repo.full_name}
- **Commit:** [${shortSha(c.sha)}](${c.html_url})
- **Author:** ${c.author?.login || c.commit.author.name}

${c.commit.message}

## Changed files
${filesList}`
        );
        await taro2.ui.toast("Created Note from commit.", "success");
        await taro2.ui.openItem(note.id);
      });
      root.querySelector("#gh-cmp-base")?.addEventListener("change", (ev) => {
        state.compareBase = ev.target.value;
      });
      root.querySelector("#gh-cmp-head")?.addEventListener("change", (ev) => {
        state.compareHead = ev.target.value;
      });
      root.querySelector("#gh-run-compare")?.addEventListener("click", () => {
        void runCompare();
      });
      root.querySelector("#gh-cmp-changelog")?.addEventListener("click", async () => {
        if (!state.repo) return;
        await draftChangelogNote(
          taro2,
          gh2,
          { owner: state.repo.owner.login, repo: state.repo.name },
          { base: state.compareBase, head: state.compareHead }
        );
      });
      root.querySelector("#gh-cmp-open-pr-toggle")?.addEventListener("click", () => {
        state.showCreatePrForm = !state.showCreatePrForm;
        render();
      });
      root.querySelector("#gh-new-pr-title")?.addEventListener("input", (ev) => {
        state.newPrDraft.title = ev.target.value;
      });
      root.querySelector("#gh-new-pr-body")?.addEventListener("input", (ev) => {
        state.newPrDraft.body = ev.target.value;
      });
      root.querySelector("#gh-new-pr-draft")?.addEventListener("change", (ev) => {
        state.newPrDraft.draft = ev.target.checked;
      });
      root.querySelector("#gh-new-pr-submit")?.addEventListener("click", async () => {
        if (!state.repo || !state.compareBase || !state.compareHead) return;
        const title = (root.querySelector("#gh-new-pr-title")?.value || "").trim();
        const body = root.querySelector("#gh-new-pr-body")?.value || "";
        const draft = Boolean(root.querySelector("#gh-new-pr-draft")?.checked);
        state.newPrDraft = { title, body, draft };
        if (!title) {
          await taro2.ui.toast("Enter a title for the pull request.", "error");
          return;
        }
        state.creatingPr = true;
        render();
        try {
          const created = await gh2.createPullRequest(state.repo.owner.login, state.repo.name, {
            title,
            head: state.compareHead,
            base: state.compareBase,
            body,
            draft
          });
          state.showCreatePrForm = false;
          state.newPrDraft = { title: "", body: "", draft: false };
          await taro2.ui.toast(`Opened PR #${created.number}.`, "success");
          state.activeTab = "prs";
          await loadPrs();
          await loadPrDetail(created.number);
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not open pull request.", "error");
        } finally {
          state.creatingPr = false;
          render();
        }
      });
      root.querySelectorAll("[data-branch-graph]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.graphMode = btn.dataset.branchGraph || "all";
          state.graphPage = 1;
          state.activeTab = "graph";
          void loadGraphData();
        });
      });
      root.querySelectorAll("[data-branch-code]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.codeRef = btn.dataset.branchCode || state.repo?.default_branch || "main";
          state.codePath = "";
          state.selectedFile = null;
          state.activeTab = "code";
          void loadCodeTree(state.codeRef);
        });
      });
      root.querySelector("#gh-sync-ms-btn")?.addEventListener("click", async () => {
        if (!state.repo) return;
        try {
          const res = await syncMilestonesToCalendar(taro2, gh2, {
            onlyRepo: { owner: state.repo.owner.login, repo: state.repo.name },
            interactive: true
          });
          await taro2.ui.toast(`Milestones synced: +${res.created} added, ${res.updated} updated.`, "success");
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Milestone sync failed.", "error");
        }
      });
      root.querySelector("#gh-code-ref")?.addEventListener("change", (ev) => {
        state.codePath = "";
        state.selectedFile = null;
        void loadCodeTree(ev.target.value);
      });
      const codeFilter = root.querySelector("#gh-code-filter");
      codeFilter?.addEventListener("input", (ev) => {
        if (ev.isComposing) return;
        const start = codeFilter.selectionStart;
        const end = codeFilter.selectionEnd;
        state.codeFilter = codeFilter.value;
        render();
        restoreInputFocus("#gh-code-filter", start, end);
      });
      root.querySelectorAll("[data-code-dir]").forEach((el) => {
        el.addEventListener("click", () => {
          state.codePath = el.dataset.codeDir || "";
          state.codeFilter = "";
          render();
        });
      });
      root.querySelectorAll("[data-code-path]").forEach((el) => {
        el.addEventListener("click", () => {
          const p = el.dataset.codePath || "";
          if (el.dataset.codeType === "tree") {
            state.codePath = p;
            state.codeFilter = "";
            render();
          } else {
            void loadCodeFile(p);
          }
        });
      });
      root.querySelector("#gh-toggle-md-view")?.addEventListener("click", () => {
        state.renderMdPreview = !state.renderMdPreview;
        render();
      });
      root.querySelector("#gh-new-file-toggle")?.addEventListener("click", () => {
        state.creatingNewFile = !state.creatingNewFile;
        render();
        if (state.creatingNewFile) {
          root.querySelector("#gh-new-file-path")?.focus();
        }
      });
      root.querySelector("#gh-new-file-path")?.addEventListener("input", (ev) => {
        state.newFileDraft.path = ev.target.value;
      });
      root.querySelector("#gh-new-file-content")?.addEventListener("input", (ev) => {
        state.newFileDraft.content = ev.target.value;
      });
      root.querySelector("#gh-new-file-msg")?.addEventListener("input", (ev) => {
        state.newFileDraft.msg = ev.target.value;
      });
      root.querySelector("#gh-new-file-commit")?.addEventListener("click", async () => {
        if (!state.repo) return;
        const filePath = (root.querySelector("#gh-new-file-path")?.value || "").trim().replace(/^\/+/, "");
        const content = root.querySelector("#gh-new-file-content")?.value ?? "";
        const rawMsg = (root.querySelector("#gh-new-file-msg")?.value || "").trim();
        const message = rawMsg || `Create ${filePath}`;
        state.newFileDraft = { path: filePath, content, msg: rawMsg };
        if (!filePath || filePath.endsWith("/")) {
          await taro2.ui.toast("Enter a file path (e.g. docs/notes.md).", "error");
          return;
        }
        const branch = state.codeRef || state.repo.default_branch;
        state.committingFile = true;
        render();
        try {
          await gh2.updateFileContent(state.repo.owner.login, state.repo.name, filePath, {
            content,
            sha: "",
            message,
            branch
          });
          state.creatingNewFile = false;
          state.newFileDraft = { path: "", content: "", msg: "" };
          await taro2.ui.toast(`Created ${filePath} on ${branch}.`, "success");
          await loadCodeTree(branch);
          await loadCodeFile(filePath);
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not create file.", "error");
        } finally {
          state.committingFile = false;
          render();
        }
      });
      root.querySelector("#gh-delete-file-btn")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedFile) return;
        const branch = state.codeRef || state.repo.default_branch;
        const ok = await taro2.ui.confirm(`Delete "${state.selectedFile}" from branch "${branch}"?`);
        if (!ok) return;
        try {
          const fresh = await gh2.getFileWithSha(state.repo.owner.login, state.repo.name, state.selectedFile, branch);
          await gh2.deleteFileContent(state.repo.owner.login, state.repo.name, state.selectedFile, {
            sha: fresh.sha,
            message: `Delete ${state.selectedFile}`,
            branch
          });
          const deletedPath = state.selectedFile;
          state.selectedFile = null;
          state.selectedFileContent = null;
          await taro2.ui.toast(`Deleted ${deletedPath} from ${branch}.`, "success");
          await loadCodeTree(branch);
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not delete file.", "error");
        }
      });
      root.querySelector("#gh-edit-file-toggle")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedFile) return;
        if (state.editingFile) {
          if (state.editorDraft !== (state.selectedFileContent || "")) {
            const ok = await taro2.ui.confirm("Discard unsaved edits to this file?");
            if (!ok) return;
          }
          state.editingFile = false;
          render();
          return;
        }
        const rGen = repoLoadGen;
        const targetFile = state.selectedFile;
        try {
          const ref = state.codeRef || state.repo.default_branch;
          const fresh = await gh2.getFileWithSha(state.repo.owner.login, state.repo.name, targetFile, ref);
          if (unmounted || rGen !== repoLoadGen || state.selectedFile !== targetFile) return;
          state.selectedFileContent = fresh.content;
          state.editorDraft = fresh.content;
          state.editFileMsg = `Update ${targetFile.split("/").pop() || targetFile}`;
          state.editorTab = "edit";
          state.commitToNewBranch = false;
          state.newBranchName = `patch-${targetFile.split("/").pop()?.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "edit"}-${Date.now().toString(36).slice(-4)}`;
          state.editingFileSha = fresh.sha;
          state.editingFile = true;
          state.showFileHistory = false;
          render();
        } catch (err) {
          if (rGen === repoLoadGen && state.selectedFile === targetFile) {
            await taro2.ui.toast(err instanceof Error ? err.message : "Could not open file for editing.", "error");
          }
        }
      });
      root.querySelectorAll("[data-editor-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const ta = root.querySelector("#gh-edit-file-content");
          if (ta) state.editorDraft = ta.value;
          const msgInp = root.querySelector("#gh-edit-file-msg");
          if (msgInp) state.editFileMsg = msgInp.value;
          state.editorTab = btn.dataset.editorTab || "edit";
          render();
        });
      });
      root.querySelector("#gh-commit-new-branch")?.addEventListener("change", (ev) => {
        const ta = root.querySelector("#gh-edit-file-content");
        if (ta) state.editorDraft = ta.value;
        const msgInp = root.querySelector("#gh-edit-file-msg");
        if (msgInp) state.editFileMsg = msgInp.value;
        state.commitToNewBranch = ev.target.checked;
        render();
      });
      root.querySelector("#gh-edit-file-msg")?.addEventListener("input", (ev) => {
        state.editFileMsg = ev.target.value;
      });
      root.querySelector("#gh-new-branch-input")?.addEventListener("input", (ev) => {
        state.newBranchName = ev.target.value;
      });
      const editorTa = root.querySelector("#gh-edit-file-content");
      const editorGutter = root.querySelector("#gh-edit-gutter");
      const editorHighlight = root.querySelector("#gh-edit-highlight");
      const editorHighlightCode = root.querySelector("#gh-edit-highlight-code");
      const editorActiveLine = root.querySelector("#gh-edit-active-line");
      const editorStatus = root.querySelector("#gh-editor-status");
      const snapshotEditorInputs = () => {
        const ta = root.querySelector("#gh-edit-file-content");
        if (ta) state.editorDraft = ta.value;
        const msgInp = root.querySelector("#gh-edit-file-msg");
        if (msgInp) state.editFileMsg = msgInp.value;
      };
      root.querySelector("#gh-editor-wrap-toggle")?.addEventListener("click", () => {
        snapshotEditorInputs();
        state.editorWrap = !state.editorWrap;
        render();
      });
      root.querySelector("#gh-editor-expand-toggle")?.addEventListener("click", () => {
        snapshotEditorInputs();
        state.editorExpanded = !state.editorExpanded;
        render();
      });
      root.querySelector("#gh-editor-find-toggle")?.addEventListener("click", () => {
        snapshotEditorInputs();
        state.editorFindOpen = !state.editorFindOpen;
        render();
        if (state.editorFindOpen) {
          const inp = root.querySelector("#gh-editor-find-input");
          inp?.focus();
          inp?.select();
        }
      });
      root.querySelector("#gh-editor-find-close")?.addEventListener("click", () => {
        snapshotEditorInputs();
        state.editorFindOpen = false;
        render();
        root.querySelector("#gh-edit-file-content")?.focus();
      });
      root.querySelector("#gh-editor-find-case")?.addEventListener("click", () => {
        snapshotEditorInputs();
        state.editorFindCase = !state.editorFindCase;
        render();
        root.querySelector("#gh-editor-find-input")?.focus();
      });
      if (editorTa) {
        const editingFilename = state.selectedFile || "";
        const commentPrefix = lineCommentPrefixForPath(editingFilename);
        const PAIRS = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'", "`": "`" };
        const CLOSERS = new Set(Object.values(PAIRS));
        let hlRaf = 0;
        const replaceRangeUndoable = (start, end, replacement, selStart, selEnd) => {
          editorTa.focus();
          editorTa.setSelectionRange(start, end);
          let applied = false;
          try {
            applied = document.execCommand("insertText", false, replacement);
          } catch {
            applied = false;
          }
          if (!applied) {
            editorTa.setRangeText(replacement, start, end, "end");
          }
          editorTa.setSelectionRange(selStart, selEnd);
        };
        const syncScroll = () => {
          if (editorGutter) editorGutter.scrollTop = editorTa.scrollTop;
          if (editorHighlight) {
            editorHighlight.scrollTop = editorTa.scrollTop;
            editorHighlight.scrollLeft = editorTa.scrollLeft;
          }
          syncActiveLine();
        };
        const syncActiveLine = () => {
          if (!editorActiveLine || state.editorWrap) {
            if (editorActiveLine) editorActiveLine.style.display = "none";
            return;
          }
          const before = editorTa.value.slice(0, editorTa.selectionStart);
          const curLine = before.split("\n").length;
          const cs = window.getComputedStyle(editorTa);
          const lineH = parseFloat(cs.lineHeight) || 18.6;
          const padTop = parseFloat(cs.paddingTop) || 10;
          const topPx = padTop + (curLine - 1) * lineH - editorTa.scrollTop;
          editorActiveLine.style.display = "block";
          editorActiveLine.style.height = `${lineH}px`;
          editorActiveLine.style.transform = `translateY(${topPx}px)`;
        };
        const paintHighlightNow = () => {
          hlRaf = 0;
          if (editorHighlightCode) {
            editorHighlightCode.innerHTML = highlightCodeBlock(editorTa.value, editingFilename);
          }
        };
        const syncEditorChrome = (rehighlight = true) => {
          state.editorDraft = editorTa.value;
          const lines = editorTa.value.split("\n").length;
          if (editorGutter) {
            editorGutter.textContent = Array.from({ length: Math.min(lines, 4e3) }, (_, idx) => idx + 1).join("\n");
          }
          const before = editorTa.value.slice(0, editorTa.selectionStart);
          const curLine = before.split("\n").length;
          const curCol = before.length - before.lastIndexOf("\n");
          if (editorStatus) {
            editorStatus.textContent = `Ln ${curLine}, Col ${curCol} · ${lines} lines`;
          }
          const commitBtn = root.querySelector("#gh-edit-file-commit");
          if (commitBtn && !state.committingFile) {
            commitBtn.disabled = state.editorDraft === (state.selectedFileContent || "");
          }
          if (rehighlight && editorHighlightCode) {
            if (editorTa.value.length > 8e4) {
              if (!hlRaf) hlRaf = window.requestAnimationFrame(paintHighlightNow);
            } else {
              paintHighlightNow();
            }
          }
          syncActiveLine();
        };
        const findMatches = (query) => {
          if (!query) return [];
          const hay = state.editorFindCase ? editorTa.value : editorTa.value.toLowerCase();
          const needle = state.editorFindCase ? query : query.toLowerCase();
          const out = [];
          let pos = 0;
          while (pos <= hay.length - needle.length) {
            const idx = hay.indexOf(needle, pos);
            if (idx === -1) break;
            out.push(idx);
            pos = idx + Math.max(1, needle.length);
          }
          return out;
        };
        const updateFindCount = (activeIdx = -1) => {
          const countEl = root.querySelector("#gh-editor-find-count");
          if (!countEl) return;
          const q = state.editorFindQuery;
          if (!q) {
            countEl.textContent = "";
            return;
          }
          const matches = findMatches(q);
          if (!matches.length) {
            countEl.textContent = "0 matches";
          } else if (activeIdx >= 0) {
            countEl.textContent = `${activeIdx + 1} of ${matches.length}`;
          } else {
            countEl.textContent = `${matches.length} ${matches.length === 1 ? "match" : "matches"}`;
          }
        };
        const jumpToMatch = (dir) => {
          const q = state.editorFindQuery;
          const matches = findMatches(q);
          if (!matches.length) {
            updateFindCount();
            return;
          }
          const curStart = editorTa.selectionStart;
          const curEnd = editorTa.selectionEnd;
          let nextIdx = 0;
          if (dir === 1) {
            nextIdx = matches.findIndex((m) => m >= curEnd);
            if (nextIdx === -1) nextIdx = 0;
          } else {
            for (let i = matches.length - 1; i >= 0; i--) {
              if (matches[i] < curStart) {
                nextIdx = i;
                break;
              }
              if (i === 0) nextIdx = matches.length - 1;
            }
          }
          const pos = matches[nextIdx];
          editorTa.focus();
          editorTa.setSelectionRange(pos, pos + q.length);
          const lineNum = editorTa.value.slice(0, pos).split("\n").length;
          const cs = window.getComputedStyle(editorTa);
          const lineH = parseFloat(cs.lineHeight) || 18.6;
          const targetTop = Math.max(0, (lineNum - 4) * lineH);
          editorTa.scrollTop = targetTop;
          syncScroll();
          updateFindCount(nextIdx);
        };
        const findInp = root.querySelector("#gh-editor-find-input");
        const replaceInp = root.querySelector("#gh-editor-replace-input");
        findInp?.addEventListener("input", () => {
          state.editorFindQuery = findInp.value;
          updateFindCount();
        });
        findInp?.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            jumpToMatch(ev.shiftKey ? -1 : 1);
          } else if (ev.key === "Escape") {
            ev.preventDefault();
            state.editorFindOpen = false;
            render();
            root.querySelector("#gh-edit-file-content")?.focus();
          }
        });
        replaceInp?.addEventListener("input", () => {
          state.editorReplaceQuery = replaceInp.value;
        });
        root.querySelector("#gh-editor-find-next")?.addEventListener("click", () => jumpToMatch(1));
        root.querySelector("#gh-editor-find-prev")?.addEventListener("click", () => jumpToMatch(-1));
        root.querySelector("#gh-editor-replace-one")?.addEventListener("click", () => {
          const q = state.editorFindQuery;
          if (!q) return;
          const sel = editorTa.value.slice(editorTa.selectionStart, editorTa.selectionEnd);
          const matchesSel = state.editorFindCase ? sel === q : sel.toLowerCase() === q.toLowerCase();
          if (matchesSel) {
            const s = editorTa.selectionStart;
            const rep = state.editorReplaceQuery;
            replaceRangeUndoable(s, editorTa.selectionEnd, rep, s, s + rep.length);
            syncEditorChrome(true);
          }
          jumpToMatch(1);
        });
        root.querySelector("#gh-editor-replace-all")?.addEventListener("click", () => {
          const q = state.editorFindQuery;
          if (!q) return;
          const matches = findMatches(q);
          if (!matches.length) return;
          const rep = state.editorReplaceQuery;
          const src = editorTa.value;
          let out = "";
          let cursor = 0;
          for (const m of matches) {
            out += src.slice(cursor, m) + rep;
            cursor = m + q.length;
          }
          out += src.slice(cursor);
          replaceRangeUndoable(0, src.length, out, 0, 0);
          syncEditorChrome(true);
          updateFindCount();
          void taro2.ui.toast(`Replaced ${matches.length} ${matches.length === 1 ? "occurrence" : "occurrences"}.`, "info");
        });
        updateFindCount();
        editorTa.addEventListener("input", () => syncEditorChrome(true));
        editorTa.addEventListener("keyup", () => syncEditorChrome(false));
        editorTa.addEventListener("click", () => syncEditorChrome(false));
        editorTa.addEventListener("select", () => syncActiveLine());
        editorTa.addEventListener("focus", () => syncActiveLine());
        editorTa.addEventListener("scroll", syncScroll);
        syncActiveLine();
        editorTa.addEventListener("keydown", (ev) => {
          const mod = ev.ctrlKey || ev.metaKey;
          const val = editorTa.value;
          const start = editorTa.selectionStart;
          const end = editorTa.selectionEnd;
          if (mod && ev.key.toLowerCase() === "f") {
            ev.preventDefault();
            const selected = val.slice(start, end);
            if (selected && !selected.includes("\n") && selected.length <= 120) {
              state.editorFindQuery = selected;
            }
            snapshotEditorInputs();
            state.editorFindOpen = true;
            render();
            const inp = root.querySelector("#gh-editor-find-input");
            inp?.focus();
            inp?.select();
            return;
          }
          if (mod && ev.key.toLowerCase() === "s") {
            ev.preventDefault();
            root.querySelector("#gh-edit-file-msg")?.focus();
            return;
          }
          if (mod && ev.key === "/") {
            ev.preventDefault();
            const blockStart = val.lastIndexOf("\n", start - 1) + 1;
            const endLineBreak = val.indexOf("\n", end);
            const blockEnd = endLineBreak === -1 ? val.length : endLineBreak;
            const block = val.slice(blockStart, blockEnd);
            const lines = block.split("\n");
            const trimmedPrefix = commentPrefix.trim();
            const allCommented = lines.every((l) => !l.trim() || l.trimStart().startsWith(trimmedPrefix));
            const updated = lines.map((l) => {
              if (!l.trim()) return l;
              if (allCommented) {
                const idx = l.indexOf(commentPrefix);
                if (idx >= 0) return l.slice(0, idx) + l.slice(idx + commentPrefix.length);
                const tIdx = l.indexOf(trimmedPrefix);
                return tIdx >= 0 ? l.slice(0, tIdx) + l.slice(tIdx + trimmedPrefix.length) : l;
              }
              const indent = /^(\s*)/.exec(l)?.[1] || "";
              return `${indent}${commentPrefix}${l.slice(indent.length)}`;
            }).join("\n");
            replaceRangeUndoable(blockStart, blockEnd, updated, blockStart, blockStart + updated.length);
            syncEditorChrome(true);
            return;
          }
          if (mod && ev.shiftKey && ev.key.toLowerCase() === "d") {
            ev.preventDefault();
            const lineStart = val.lastIndexOf("\n", start - 1) + 1;
            const lineEndIdx = val.indexOf("\n", end);
            const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
            const chunk = val.slice(lineStart, lineEnd);
            const insertPos = lineEnd;
            replaceRangeUndoable(insertPos, insertPos, `
${chunk}`, insertPos + 1, insertPos + 1 + chunk.length);
            syncEditorChrome(true);
            return;
          }
          if (ev.altKey && !mod && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) {
            ev.preventDefault();
            const blockStart = val.lastIndexOf("\n", start - 1) + 1;
            const endNl = val.indexOf("\n", end);
            const blockEnd = endNl === -1 ? val.length : endNl;
            if (ev.key === "ArrowUp" && blockStart > 0) {
              const prevStart = val.lastIndexOf("\n", blockStart - 2) + 1;
              const prevLine = val.slice(prevStart, blockStart - 1);
              const curBlock = val.slice(blockStart, blockEnd);
              const swapped = `${curBlock}
${prevLine}`;
              const delta = prevLine.length + 1;
              replaceRangeUndoable(prevStart, blockEnd, swapped, start - delta, end - delta);
              syncEditorChrome(true);
            } else if (ev.key === "ArrowDown" && blockEnd < val.length) {
              const nextEndNl = val.indexOf("\n", blockEnd + 1);
              const nextEnd = nextEndNl === -1 ? val.length : nextEndNl;
              const curBlock = val.slice(blockStart, blockEnd);
              const nextLine = val.slice(blockEnd + 1, nextEnd);
              const swapped = `${nextLine}
${curBlock}`;
              const delta = nextLine.length + 1;
              replaceRangeUndoable(blockStart, nextEnd, swapped, start + delta, end + delta);
              syncEditorChrome(true);
            }
            return;
          }
          if (ev.key === "Tab") {
            ev.preventDefault();
            if (start !== end && val.slice(start, end).includes("\n")) {
              const blockStart = val.lastIndexOf("\n", start - 1) + 1;
              const endNl = val.indexOf("\n", end);
              const blockEnd = endNl === -1 ? val.length : endNl;
              const lines = val.slice(blockStart, blockEnd).split("\n");
              const updated = lines.map((l) => {
                if (!ev.shiftKey) return `  ${l}`;
                if (l.startsWith("  ")) return l.slice(2);
                if (l.startsWith("	") || l.startsWith(" ")) return l.slice(1);
                return l;
              }).join("\n");
              replaceRangeUndoable(blockStart, blockEnd, updated, blockStart, blockStart + updated.length);
            } else if (!ev.shiftKey) {
              replaceRangeUndoable(start, end, "  ", start + 2, start + 2);
            } else {
              const lineStart = val.lastIndexOf("\n", start - 1) + 1;
              if (val.slice(lineStart, lineStart + 2) === "  ") {
                replaceRangeUndoable(lineStart, lineStart + 2, "", Math.max(lineStart, start - 2), Math.max(lineStart, end - 2));
              } else if (val[lineStart] === " " || val[lineStart] === "	") {
                replaceRangeUndoable(lineStart, lineStart + 1, "", Math.max(lineStart, start - 1), Math.max(lineStart, end - 1));
              }
            }
            syncEditorChrome(true);
            return;
          }
          if (ev.key === "Enter" && !mod && !ev.altKey) {
            ev.preventDefault();
            const lineStart = val.lastIndexOf("\n", start - 1) + 1;
            const lineBefore = val.slice(lineStart, start);
            const indent = /^(\s*)/.exec(lineBefore)?.[1] || "";
            const prevChar = lineBefore.trimEnd().slice(-1);
            const nextChar = val[end] || "";
            const opensBlock = prevChar === "{" || prevChar === "[" || prevChar === "(" || prevChar === ":";
            const betweenBrackets = prevChar === "{" && nextChar === "}" || prevChar === "[" && nextChar === "]" || prevChar === "(" && nextChar === ")";
            if (betweenBrackets) {
              const ins = `
${indent}  
${indent}`;
              const caret = start + 1 + indent.length + 2;
              replaceRangeUndoable(start, end, ins, caret, caret);
            } else {
              const nextIndent = opensBlock ? `${indent}  ` : indent;
              const ins = `
${nextIndent}`;
              const caret = start + ins.length;
              replaceRangeUndoable(start, end, ins, caret, caret);
            }
            syncEditorChrome(true);
            return;
          }
          if (ev.key === "Backspace" && start === end && start > 0) {
            const prev = val[start - 1];
            const next = val[start];
            if (PAIRS[prev] && PAIRS[prev] === next) {
              ev.preventDefault();
              replaceRangeUndoable(start - 1, start + 1, "", start - 1, start - 1);
              syncEditorChrome(true);
              return;
            }
          }
          if (!mod && !ev.altKey && start === end && CLOSERS.has(ev.key) && val[start] === ev.key) {
            ev.preventDefault();
            editorTa.setSelectionRange(start + 1, start + 1);
            syncEditorChrome(false);
            return;
          }
          if (!mod && !ev.altKey && PAIRS[ev.key]) {
            const close = PAIRS[ev.key];
            if (start !== end) {
              ev.preventDefault();
              const wrapped = `${ev.key}${val.slice(start, end)}${close}`;
              replaceRangeUndoable(start, end, wrapped, start + 1, end + 1);
              syncEditorChrome(true);
              return;
            }
            const nextCh = val[start] || "";
            const canAutoClose = !nextCh || /[\s)\]}.,;:]/.test(nextCh);
            if (canAutoClose) {
              ev.preventDefault();
              replaceRangeUndoable(start, end, `${ev.key}${close}`, start + 1, start + 1);
              syncEditorChrome(true);
            }
          }
        });
      }
      root.querySelector("#gh-edit-file-commit")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedFile || !state.editingFileSha) return;
        const ta = root.querySelector("#gh-edit-file-content");
        const content = ta ? ta.value : state.editorDraft;
        const message = (root.querySelector("#gh-edit-file-msg")?.value || "").trim();
        if (!message) {
          await taro2.ui.toast("Enter a commit message.", "error");
          return;
        }
        const baseBranch = state.codeRef || state.repo.default_branch;
        let targetBranch = baseBranch;
        state.committingFile = true;
        render();
        try {
          if (state.commitToNewBranch) {
            const cleanBranch = state.newBranchName.trim().replace(/[^a-zA-Z0-9._/-]+/g, "-");
            if (!cleanBranch) throw new Error("Enter a name for the new branch.");
            const baseObj = state.branches.find((b) => b.name === baseBranch);
            if (!baseObj?.commit?.sha) throw new Error(`Could not resolve base SHA for ${baseBranch}.`);
            await gh2.createBranch(state.repo.owner.login, state.repo.name, cleanBranch, baseObj.commit.sha);
            targetBranch = cleanBranch;
          }
          const res = await gh2.updateFileContent(state.repo.owner.login, state.repo.name, state.selectedFile, {
            content,
            sha: state.editingFileSha,
            message,
            branch: targetBranch
          });
          state.selectedFileContent = content;
          state.editorDraft = content;
          state.editingFileSha = res.newBlobSha;
          state.editingFile = false;
          if (state.commitToNewBranch) {
            const pr = await gh2.createPullRequest(state.repo.owner.login, state.repo.name, {
              title: message,
              head: targetBranch,
              base: baseBranch,
              body: `Updated \`${state.selectedFile}\` from Taro.`
            });
            await taro2.ui.toast(`Opened PR #${pr.number} on branch ${targetBranch}.`, "success");
            state.activeTab = "prs";
            await loadPrs();
            await loadPrDetail(pr.number);
          } else {
            await taro2.ui.toast(`Committed ${state.selectedFile} to ${targetBranch} (${shortSha(res.commitSha)}).`, "success");
          }
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Commit failed.", "error");
        } finally {
          state.committingFile = false;
          render();
        }
      });
      root.querySelector("#gh-toggle-file-history")?.addEventListener("click", () => {
        if (!state.selectedFile) return;
        if (state.showFileHistory) {
          state.showFileHistory = false;
          render();
        } else {
          void loadFileHistory(state.selectedFile);
        }
      });
      root.querySelector("#gh-copy-file")?.addEventListener("click", async () => {
        if (!state.selectedFileContent) return;
        const copied = await copyTextViaHost(taro2.ui, state.selectedFileContent);
        if (copied) {
          await taro2.ui.toast("Copied file contents.", "success");
        } else {
          await taro2.ui.toast("Clipboard unavailable in this browser context.", "info");
        }
      });
      root.querySelector("#gh-file-to-note")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedFile || state.selectedFileContent === null) return;
        const ok = await confirmPrivateWorkspaceExport(taro2, {
          isPrivate: state.repo.private,
          fullName: state.repo.full_name,
          targetLabel: "Note",
          interactive: true
        });
        if (!ok) return;
        const created = await taro2.workspace.createItem({ kind: "note", title: state.selectedFile });
        const ext = state.selectedFile.split(".").pop() || "";
        const md = `# ${state.selectedFile}

Source: \`${state.repo.full_name}\` (\`${state.codeRef}\`)

\`\`\`${ext}
${state.selectedFileContent.slice(0, 3e4)}
\`\`\``;
        await taro2.workspace.notes.replaceText(created.id, md);
        await taro2.ui.toast("Saved file into a new Note.", "success");
        await taro2.ui.openItem(created.id);
      });
      root.querySelector("#gh-issue-state")?.addEventListener("change", (ev) => {
        state.issueState = ev.target.value;
        state.selectedIssueNum = null;
        void loadIssues();
      });
      root.querySelector("#gh-issue-label")?.addEventListener("change", (ev) => {
        state.issueLabelFilter = ev.target.value;
        render();
      });
      const issueSearch = root.querySelector("#gh-issue-search");
      issueSearch?.addEventListener("input", (ev) => {
        if (ev.isComposing) return;
        const start = issueSearch.selectionStart;
        const end = issueSearch.selectionEnd;
        state.issueSearch = issueSearch.value;
        render();
        restoreInputFocus("#gh-issue-search", start, end);
      });
      root.querySelector("#gh-new-issue-toggle")?.addEventListener("click", () => {
        state.showNewIssueForm = !state.showNewIssueForm;
        render();
      });
      const submitNewIssue = async () => {
        if (!state.repo) return;
        const title = (root.querySelector("#gh-new-issue-title")?.value || "").trim();
        const body = root.querySelector("#gh-new-issue-body")?.value || "";
        const labelsRaw = root.querySelector("#gh-new-issue-labels")?.value || "";
        const labels = labelsRaw.split(",").map((s) => s.trim()).filter(Boolean);
        if (!title) {
          await taro2.ui.toast("Please enter an issue title.", "error");
          return;
        }
        try {
          const created = await gh2.createIssue(state.repo.owner.login, state.repo.name, { title, body, labels });
          state.showNewIssueForm = false;
          await taro2.ui.toast(`Created issue #${created.number}.`, "success");
          await loadIssues();
          await loadIssueDetail(created.number);
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not create issue.", "error");
        }
      };
      root.querySelector("#gh-new-issue-submit")?.addEventListener("click", () => {
        void submitNewIssue();
      });
      root.querySelector("#gh-new-issue-title")?.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          void submitNewIssue();
        }
      });
      root.querySelectorAll("[data-issue-num]").forEach((el) => {
        el.addEventListener("click", () => {
          const n = Number(el.dataset.issueNum);
          if (n) void loadIssueDetail(n);
        });
      });
      root.querySelector("#gh-close-issue-pane")?.addEventListener("click", () => {
        state.selectedIssueNum = null;
        render();
      });
      root.querySelector("#gh-issue-to-task")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedIssueNum) return;
        const iss = state.issues.find((i) => i.number === state.selectedIssueNum) || state.selectedIssueDetail;
        if (!iss) return;
        const ok = await confirmPrivateWorkspaceExport(taro2, {
          isPrivate: state.repo.private,
          fullName: state.repo.full_name,
          targetLabel: "Task List",
          allowOptIn: state.allowPrivateSync,
          interactive: true
        });
        if (!ok) return;
        const wsCfg = await taro2.config.getWorkspace();
        const listId = typeof wsCfg.target_tasklist === "string" ? wsCfg.target_tasklist : "";
        if (!listId) {
          await taro2.ui.toast("Select a Target Task List in GitHub plugin settings first.", "error");
          return;
        }
        await syncIssueToTaskList(taro2, listId, state.repo.owner.login, state.repo.name, iss);
        await taro2.ui.toast(`Synced #${iss.number} to your Task List.`, "success");
      });
      root.querySelector("#gh-issue-to-board")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedIssueNum) return;
        const iss = state.issues.find((i) => i.number === state.selectedIssueNum) || state.selectedIssueDetail;
        if (!iss) return;
        try {
          const lbls = iss.labels.length ? `
Labels: ${iss.labels.map((l) => l.name).join(", ")}` : "";
          const pinned = await pinCardToBoard(taro2, {
            repoFullName: state.repo.full_name,
            isPrivate: state.repo.private,
            heading: `#${iss.number} ${iss.title}`,
            details: `${state.repo.full_name} (${iss.state})${lbls}`,
            url: iss.html_url,
            color: "#fef9c3"
          });
          if (pinned) await taro2.ui.toast(`Pinned #${iss.number} to "${pinned.boardTitle}".`, "success");
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not pin to Board.", "error");
        }
      });
      root.querySelector("#gh-issue-edit-toggle")?.addEventListener("click", () => {
        state.editingIssue = !state.editingIssue;
        render();
      });
      root.querySelector("#gh-issue-edit-cancel")?.addEventListener("click", () => {
        state.editingIssue = false;
        render();
      });
      root.querySelector("#gh-edit-issue-save")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedIssueNum) return;
        const title = (root.querySelector("#gh-edit-issue-title")?.value || "").trim();
        const body = root.querySelector("#gh-edit-issue-body")?.value || "";
        if (!title) {
          await taro2.ui.toast("Issue title cannot be empty.", "error");
          return;
        }
        try {
          const updated = await gh2.updateIssue(state.repo.owner.login, state.repo.name, state.selectedIssueNum, { title, body });
          state.issues = state.issues.map((i) => i.number === updated.number ? updated : i);
          state.selectedIssueDetail = updated;
          state.editingIssue = false;
          await taro2.ui.toast(`Updated issue #${updated.number}.`, "success");
          render();
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not update issue.", "error");
        }
      });
      root.querySelectorAll("[data-triage-label]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!state.repo || !state.selectedIssueNum) return;
          const iss = state.issues.find((i) => i.number === state.selectedIssueNum) || state.selectedIssueDetail;
          const label = btn.dataset.triageLabel;
          if (!iss || !label) return;
          const cur = iss.labels.map((l) => l.name);
          const next = cur.includes(label) ? cur.filter((x) => x !== label) : [...cur, label];
          try {
            const updated = await gh2.updateIssue(state.repo.owner.login, state.repo.name, iss.number, { labels: next });
            state.issues = state.issues.map((i) => i.number === updated.number ? updated : i);
            state.selectedIssueDetail = updated;
            render();
          } catch (err) {
            await taro2.ui.toast(err instanceof Error ? err.message : "Could not update labels.", "error");
          }
        });
      });
      root.querySelectorAll("[data-triage-assignee]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!state.repo || !state.selectedIssueNum) return;
          const iss = state.issues.find((i) => i.number === state.selectedIssueNum) || state.selectedIssueDetail;
          const login = btn.dataset.triageAssignee;
          if (!iss || !login) return;
          const cur = (iss.assignees || []).map((a) => a.login);
          const next = cur.includes(login) ? cur.filter((x) => x !== login) : [...cur, login];
          try {
            const updated = await gh2.updateIssue(state.repo.owner.login, state.repo.name, iss.number, { assignees: next });
            state.issues = state.issues.map((i) => i.number === updated.number ? updated : i);
            state.selectedIssueDetail = updated;
            render();
          } catch (err) {
            await taro2.ui.toast(err instanceof Error ? err.message : "Could not update assignees.", "error");
          }
        });
      });
      root.querySelector("#gh-triage-milestone")?.addEventListener("change", async (ev) => {
        if (!state.repo || !state.selectedIssueNum) return;
        const val = ev.target.value;
        const milestone = val ? Number(val) : null;
        try {
          const updated = await gh2.updateIssue(state.repo.owner.login, state.repo.name, state.selectedIssueNum, { milestone });
          state.issues = state.issues.map((i) => i.number === updated.number ? updated : i);
          state.selectedIssueDetail = updated;
          await taro2.ui.toast(milestone ? "Milestone assigned." : "Milestone cleared.", "success");
          render();
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not update milestone.", "error");
        }
      });
      root.querySelector("#gh-issue-to-note")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedIssueNum) return;
        const iss = state.issues.find((i) => i.number === state.selectedIssueNum) || state.selectedIssueDetail;
        if (!iss) return;
        const ok = await confirmPrivateWorkspaceExport(taro2, {
          isPrivate: state.repo.private,
          fullName: state.repo.full_name,
          targetLabel: "Note",
          interactive: true
        });
        if (!ok) return;
        const note = await taro2.workspace.createItem({ kind: "note", title: `#${iss.number} ${iss.title}` });
        await taro2.workspace.notes.replaceText(
          note.id,
          `# #${iss.number} ${iss.title}

- **Repo:** ${state.repo.full_name}
- **Link:** ${iss.html_url}
- **State:** ${iss.state}

${iss.body || ""}`
        );
        await taro2.ui.openItem(note.id);
      });
      root.querySelector("#gh-issue-toggle-state")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedIssueNum) return;
        const iss = state.issues.find((i) => i.number === state.selectedIssueNum) || state.selectedIssueDetail;
        if (!iss) return;
        const nextState = iss.state === "open" ? "closed" : "open";
        try {
          await gh2.updateIssueState(state.repo.owner.login, state.repo.name, iss.number, nextState);
          if (state.selectedIssueDetail && state.selectedIssueDetail.number === iss.number) {
            state.selectedIssueDetail = { ...state.selectedIssueDetail, state: nextState };
          }
          await taro2.ui.toast(`Marked #${iss.number} as ${nextState}.`, "success");
          await loadIssues();
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not update issue state.", "error");
        }
      });
      const submitIssueComment = async () => {
        if (!state.repo || !state.selectedIssueNum) return;
        const body = (root.querySelector("#gh-issue-comment-input")?.value || "").trim();
        if (!body) return;
        try {
          await gh2.addComment(state.repo.owner.login, state.repo.name, state.selectedIssueNum, body);
          await taro2.ui.toast("Comment posted.", "success");
          await loadIssueDetail(state.selectedIssueNum);
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not post comment.", "error");
        }
      };
      root.querySelector("#gh-issue-comment-submit")?.addEventListener("click", () => {
        void submitIssueComment();
      });
      root.querySelector("#gh-issue-comment-input")?.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) {
          ev.preventDefault();
          void submitIssueComment();
        }
      });
      root.querySelector("#gh-pr-state")?.addEventListener("change", (ev) => {
        state.prState = ev.target.value;
        state.selectedPrNum = null;
        void loadPrs();
      });
      const prSearch = root.querySelector("#gh-pr-search");
      prSearch?.addEventListener("input", (ev) => {
        if (ev.isComposing) return;
        const start = prSearch.selectionStart;
        const end = prSearch.selectionEnd;
        state.prSearch = prSearch.value;
        render();
        restoreInputFocus("#gh-pr-search", start, end);
      });
      root.querySelectorAll("[data-pr-num]").forEach((el) => {
        el.addEventListener("click", () => {
          const n = Number(el.dataset.prNum);
          if (n) void loadPrDetail(n);
        });
      });
      root.querySelector("#gh-close-pr-pane")?.addEventListener("click", () => {
        state.selectedPrNum = null;
        state.selectedPrDetail = null;
        render();
      });
      root.querySelectorAll("[data-pr-sub]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.selectedPrSubTab = btn.dataset.prSub;
          render();
        });
      });
      const diffFilter = root.querySelector("#gh-diff-file-filter");
      diffFilter?.addEventListener("input", (ev) => {
        if (ev.isComposing) return;
        const start = diffFilter.selectionStart;
        const end = diffFilter.selectionEnd;
        state.diffFileFilter = diffFilter.value;
        render();
        restoreInputFocus("#gh-diff-file-filter", start, end);
      });
      root.querySelector("#gh-diff-expand-all")?.addEventListener("click", () => {
        root.querySelectorAll(".gh-file-diff").forEach((d) => {
          d.open = true;
        });
      });
      root.querySelector("#gh-diff-collapse-all")?.addEventListener("click", () => {
        root.querySelectorAll(".gh-file-diff").forEach((d) => {
          d.open = false;
        });
      });
      root.querySelectorAll("[data-diff-comment-line]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const path = btn.dataset.diffCommentFile || "";
          const line = Number(btn.dataset.diffCommentLine || 0);
          if (!path || !line) return;
          state.draftLineComment = { path, line };
          render();
          root.querySelector("#gh-line-comment-input")?.focus();
        });
      });
      root.querySelector("#gh-line-comment-cancel")?.addEventListener("click", () => {
        state.draftLineComment = null;
        render();
      });
      root.querySelector("#gh-line-comment-send")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedPrDetail || !state.draftLineComment) return;
        const body = (root.querySelector("#gh-line-comment-input")?.value || "").trim();
        if (!body) return;
        try {
          await gh2.createPullRequestReviewComment(state.repo.owner.login, state.repo.name, state.selectedPrDetail.number, {
            body,
            commitId: state.selectedPrDetail.head.sha,
            path: state.draftLineComment.path,
            line: state.draftLineComment.line,
            side: "RIGHT"
          });
          state.draftLineComment = null;
          await taro2.ui.toast("Posted inline review comment.", "success");
          await loadPrDetail(state.selectedPrDetail.number);
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not post line comment.", "error");
        }
      });
      root.querySelectorAll("[data-thread-reply-open]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.replyingThreadId = Number(btn.dataset.threadReplyOpen) || null;
          render();
          const inp = root.querySelector(`[data-thread-reply-input="${state.replyingThreadId}"]`);
          inp?.focus();
        });
      });
      root.querySelectorAll("[data-thread-reply-cancel]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.replyingThreadId = null;
          render();
        });
      });
      const sendThreadReply = async (commentId) => {
        if (!state.repo || !state.selectedPrNum) return;
        const body = (root.querySelector(`[data-thread-reply-input="${commentId}"]`)?.value || "").trim();
        if (!body) return;
        try {
          await gh2.replyToPullRequestReviewComment(state.repo.owner.login, state.repo.name, state.selectedPrNum, commentId, body);
          state.replyingThreadId = null;
          await taro2.ui.toast("Replied to review thread.", "success");
          await loadPrDetail(state.selectedPrNum);
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not post reply.", "error");
        }
      };
      root.querySelectorAll("[data-thread-reply-send]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const cid = Number(btn.dataset.threadReplySend);
          if (cid) void sendThreadReply(cid);
        });
      });
      root.querySelectorAll("[data-thread-reply-input]").forEach((inp) => {
        inp.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            const cid = Number(inp.dataset.threadReplyInput);
            if (cid) void sendThreadReply(cid);
          }
        });
      });
      root.querySelector("#gh-pr-to-board")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedPrDetail) return;
        const pr = state.selectedPrDetail;
        try {
          const pinned = await pinCardToBoard(taro2, {
            repoFullName: state.repo.full_name,
            isPrivate: state.repo.private,
            heading: `PR #${pr.number}: ${pr.title}`,
            details: `${pr.head.ref} → ${pr.base.ref} (+${pr.additions ?? 0} / -${pr.deletions ?? 0})`,
            url: pr.html_url,
            color: "#e0e7ff"
          });
          if (pinned) await taro2.ui.toast(`Pinned PR #${pr.number} to "${pinned.boardTitle}".`, "success");
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not pin PR to Board.", "error");
        }
      });
      root.querySelector("#gh-pr-approve-btn")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedPrNum) return;
        const body = (root.querySelector("#gh-pr-comment-input")?.value || "").trim();
        state.prCommentDraft = body;
        state.prActionBusy = true;
        render();
        try {
          await gh2.submitPullRequestReview(state.repo.owner.login, state.repo.name, state.selectedPrNum, {
            event: "APPROVE",
            body
          });
          state.prCommentDraft = "";
          await taro2.ui.toast(`Approved PR #${state.selectedPrNum}.`, "success");
          await loadPrDetail(state.selectedPrNum);
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not approve PR.", "error");
        } finally {
          state.prActionBusy = false;
          render();
        }
      });
      root.querySelector("#gh-pr-reqchanges-btn")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedPrNum) return;
        const body = (root.querySelector("#gh-pr-comment-input")?.value || "").trim();
        state.prCommentDraft = body;
        if (!body) {
          await taro2.ui.toast("Write a note in the comment box first before requesting changes.", "info");
          root.querySelector("#gh-pr-comment-input")?.focus();
          return;
        }
        state.prActionBusy = true;
        render();
        try {
          await gh2.submitPullRequestReview(state.repo.owner.login, state.repo.name, state.selectedPrNum, {
            event: "REQUEST_CHANGES",
            body
          });
          state.prCommentDraft = "";
          await taro2.ui.toast(`Requested changes on PR #${state.selectedPrNum}.`, "success");
          await loadPrDetail(state.selectedPrNum);
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not submit review.", "error");
        } finally {
          state.prActionBusy = false;
          render();
        }
      });
      root.querySelector("#gh-pr-merge-btn")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedPrDetail) return;
        const pr = state.selectedPrDetail;
        const method = root.querySelector("#gh-pr-merge-method")?.value || "squash";
        const ok = await taro2.ui.confirm(`Merge PR #${pr.number} ("${pr.title}") into ${pr.base.ref} using ${method}?`);
        if (!ok) return;
        state.prActionBusy = true;
        render();
        try {
          await gh2.mergePullRequest(state.repo.owner.login, state.repo.name, pr.number, { mergeMethod: method });
          await taro2.ui.toast(`Merged PR #${pr.number}.`, "success");
          await loadPrs();
          await loadPrDetail(pr.number);
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Merge failed.", "error");
        } finally {
          state.prActionBusy = false;
          render();
        }
      });
      root.querySelector("#gh-pr-to-task")?.addEventListener("click", async () => {
        if (!state.repo || !state.selectedPrDetail) return;
        const ok = await confirmPrivateWorkspaceExport(taro2, {
          isPrivate: state.repo.private,
          fullName: state.repo.full_name,
          targetLabel: "Task List",
          allowOptIn: state.allowPrivateSync,
          interactive: true
        });
        if (!ok) return;
        const wsCfg = await taro2.config.getWorkspace();
        const listId = typeof wsCfg.target_tasklist === "string" ? wsCfg.target_tasklist : "";
        if (!listId) {
          await taro2.ui.toast("Select a Target Task List in GitHub plugin settings first.", "error");
          return;
        }
        const pr = state.selectedPrDetail;
        const asIssue = {
          id: pr.id,
          number: pr.number,
          title: `Review: ${pr.title}`,
          body: pr.body,
          state: pr.state,
          html_url: pr.html_url,
          user: pr.user,
          labels: pr.labels,
          milestone: pr.milestone,
          comments: pr.comments || 0,
          created_at: pr.created_at,
          updated_at: pr.updated_at,
          pull_request: { html_url: pr.html_url, merged_at: pr.merged_at }
        };
        await syncIssueToTaskList(taro2, listId, state.repo.owner.login, state.repo.name, asIssue);
        await taro2.ui.toast(`Added review task for PR #${pr.number}.`, "success");
      });
      const submitPrComment = async () => {
        if (!state.repo || !state.selectedPrNum) return;
        const body = (root.querySelector("#gh-pr-comment-input")?.value || "").trim();
        if (!body) return;
        try {
          await gh2.addComment(state.repo.owner.login, state.repo.name, state.selectedPrNum, body);
          await taro2.ui.toast("Comment posted on PR.", "success");
          await loadPrDetail(state.selectedPrNum);
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Could not post comment.", "error");
        }
      };
      root.querySelector("#gh-pr-comment-submit")?.addEventListener("click", () => {
        void submitPrComment();
      });
      root.querySelector("#gh-pr-comment-input")?.addEventListener("input", (ev) => {
        state.prCommentDraft = ev.target.value;
      });
      root.querySelector("#gh-pr-comment-input")?.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) {
          ev.preventDefault();
          void submitPrComment();
        }
      });
      root.querySelector("#gh-runs-branch")?.addEventListener("change", (ev) => {
        state.runsBranch = ev.target.value;
        void loadRuns();
      });
      root.querySelector("#gh-runs-reload")?.addEventListener("click", () => {
        gh2.clearCache();
        void loadRuns();
      });
      root.querySelectorAll("[data-run-id]").forEach((el) => {
        el.addEventListener("click", async () => {
          if (!state.repo) return;
          const rGen = repoLoadGen;
          const id = Number(el.dataset.runId);
          if (!id) return;
          if (state.expandedRunId === id) {
            state.expandedRunId = null;
            render();
            return;
          }
          state.expandedRunId = id;
          render();
          if (!state.runJobs[id]) {
            const jobs = await gh2.listWorkflowRunJobs(state.repo.owner.login, state.repo.name, id).catch(() => []);
            if (unmounted || rGen !== repoLoadGen) return;
            state.runJobs[id] = jobs;
            render();
          }
        });
      });
      root.querySelector("#gh-dispatch-inputs")?.addEventListener("input", (ev) => {
        state.dispatchInputsDraft = ev.target.value;
      });
      root.querySelector("#gh-dispatch-toggle")?.addEventListener("click", () => {
        state.showDispatchForm = !state.showDispatchForm;
        render();
        if (state.showDispatchForm && !state.workflowsLoaded) {
          void loadWorkflows();
        }
      });
      root.querySelector("#gh-dispatch-submit")?.addEventListener("click", async () => {
        if (!state.repo) return;
        const rGen = repoLoadGen;
        const wfId = Number(root.querySelector("#gh-dispatch-wf")?.value || 0);
        const ref = root.querySelector("#gh-dispatch-ref")?.value || state.repo.default_branch;
        const rawInputs = (root.querySelector("#gh-dispatch-inputs")?.value || "").trim();
        state.dispatchInputsDraft = rawInputs;
        let inputs;
        if (rawInputs) {
          try {
            const parsedInputs = JSON.parse(rawInputs);
            if (!parsedInputs || typeof parsedInputs !== "object" || Array.isArray(parsedInputs)) {
              await taro2.ui.toast('Workflow inputs must be a JSON object (e.g. {"env":"staging"}).', "error");
              return;
            }
            inputs = parsedInputs;
          } catch {
            await taro2.ui.toast('Workflow inputs must be valid JSON (e.g. {"env":"staging"}).', "error");
            return;
          }
        }
        if (!wfId) return;
        state.dispatchingWorkflow = true;
        render();
        try {
          await gh2.dispatchWorkflow(state.repo.owner.login, state.repo.name, wfId, ref, inputs);
          if (unmounted || rGen !== repoLoadGen) return;
          state.showDispatchForm = false;
          state.dispatchInputsDraft = "";
          await taro2.ui.toast(`Dispatched workflow on ${ref}.`, "success");
          if (dispatchRefreshTimer) clearTimeout(dispatchRefreshTimer);
          dispatchRefreshTimer = setTimeout(() => {
            dispatchRefreshTimer = null;
            if (unmounted || rGen !== repoLoadGen) return;
            gh2.clearCache();
            void loadRuns();
          }, 1500);
        } catch (err) {
          if (rGen === repoLoadGen) {
            await taro2.ui.toast(err instanceof Error ? err.message : "Could not dispatch workflow (check it supports workflow_dispatch).", "error");
          }
        } finally {
          if (rGen === repoLoadGen) {
            state.dispatchingWorkflow = false;
            render();
          }
        }
      });
      root.querySelectorAll("[data-view-job-log]").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const jobId = Number(btn.dataset.viewJobLog);
          if (jobId) void loadJobLogs(jobId);
        });
      });
      root.querySelectorAll("[data-log-jump-err]").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const line = btn.dataset.errLine;
          const jobId = btn.dataset.logJumpErr;
          const box = root.querySelector(`[data-log-job="${jobId}"]`);
          const target = box?.querySelector(`[data-log-line="${line}"]`);
          target?.scrollIntoView({ block: "center", behavior: "smooth" });
        });
      });
      root.querySelectorAll("[data-log-copy]").forEach((btn) => {
        btn.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          const jobId = Number(btn.dataset.logCopy);
          const text = state.jobLogs[jobId];
          if (!text) return;
          const copied = await copyTextViaHost(taro2.ui, text);
          if (copied) {
            await taro2.ui.toast("Copied job log.", "success");
          } else {
            await taro2.ui.toast("Clipboard unavailable.", "info");
          }
        });
      });
      root.querySelectorAll("[data-log-close]").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          state.openLogJobId = null;
          render();
        });
      });
      root.querySelectorAll("[data-rerun-id]").forEach((btn) => {
        btn.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          if (!state.repo) return;
          const id = Number(btn.dataset.rerunId);
          if (!id) return;
          try {
            await gh2.rerunFailedJobs(state.repo.owner.login, state.repo.name, id);
            await taro2.ui.toast("Triggered re-run of failed jobs.", "success");
            await loadRuns();
          } catch (err) {
            await taro2.ui.toast(err instanceof Error ? err.message : "Could not re-run jobs.", "error");
          }
        });
      });
    };
    const unsubItemData = taro2.item.onDataChange((next) => {
      if (unmounted) return;
      const incoming = next || {};
      const repoChanged = incoming.owner !== state.config.owner || incoming.repo !== state.config.repo;
      const lensChanged = Boolean(incoming.embedLens && incoming.embedLens !== state.embedLens);
      const branchChanged = (incoming.embedBranch || "") !== state.embedBranch;
      state.config = incoming;
      if (incoming.embedLens) state.embedLens = incoming.embedLens;
      if (branchChanged) state.embedBranch = incoming.embedBranch || "";
      if (repoChanged) {
        resetRepoTransientState();
        void loadRepoCore(false);
      } else if (branchChanged && isEmbedded) {
        void loadRepoCore(false);
      } else if (lensChanged) {
        render();
        if (isEmbedded) void ensureEmbedLensLoaded(state.embedLens);
      }
    });
    const isUserTypingOrInspectingPopover = () => {
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA" || activeEl.tagName === "SELECT")) {
        return true;
      }
      if (root.querySelector(".gh-rl-pop[open], .gh-rl-side[open]")) return true;
      return false;
    };
    const buildSilentSnapshotKey = () => {
      const r = state.repo;
      const latestRun = state.runs[0];
      const latestCommit = state.graphCommits[0];
      const latestIssue = state.issues[0];
      const latestPr = state.prs[0];
      return JSON.stringify([
        r?.pushed_at,
        r?.stargazers_count,
        r?.forks_count,
        r?.open_issues_count,
        r?.description,
        r?.default_branch,
        state.branches.length,
        state.branches[0]?.commit?.sha,
        state.runs.length,
        latestRun?.id,
        latestRun?.status,
        latestRun?.conclusion,
        state.graphCommits.length,
        latestCommit?.sha,
        state.issues.length,
        latestIssue?.number,
        latestIssue?.updated_at,
        state.prs.length,
        latestPr?.number,
        latestPr?.updated_at
      ]);
    };
    const refreshRelativeTimestampsInPlace = () => {
      root.querySelectorAll("[data-rel-time]").forEach((el) => {
        const iso = el.dataset.relTime;
        if (iso) {
          const nextText = relativeTime(iso);
          if (el.textContent !== nextText) el.textContent = nextText;
        }
      });
    };
    const silentRefresh = async () => {
      if (unmounted || silentRefreshing || state.loadingRepo || state.configuring || state.noAccess || !state.repo) return;
      if (document.visibilityState !== "visible") return;
      if (isUserTypingOrInspectingPopover()) return;
      silentRefreshing = true;
      const rGen = repoLoadGen;
      const owner = state.repo.owner.login;
      const repoName = state.repo.name;
      const beforeKey = buildSilentSnapshotKey();
      try {
        gh2.expireTtl();
        const [repo, runs] = await Promise.all([
          gh2.getRepo(owner, repoName),
          gh2.listWorkflowRuns(owner, repoName, { branch: (isEmbedded ? state.embedBranch : state.runsBranch) || void 0, perPage: isEmbedded ? 6 : 25 }).catch(() => state.runs)
        ]);
        if (unmounted || rGen !== repoLoadGen) return;
        state.repo = repo;
        state.runs = runs;
        state.runsLoaded = true;
        if (!isEmbedded) {
          if (state.activeTab === "overview") {
            const [branches, commits] = await Promise.all([
              gh2.listBranches(owner, repoName, 40).catch(() => state.branches),
              gh2.listCommits(owner, repoName, { sha: repo.default_branch, perPage: 35 }).catch(() => state.graphCommits)
            ]);
            if (unmounted || rGen !== repoLoadGen) return;
            state.branches = branches;
            state.graphCommits = commits;
          } else if (state.activeTab === "graph" && !state.selectedCommitSha) {
            const branches = await gh2.listBranches(owner, repoName, 40).catch(() => state.branches);
            if (unmounted || rGen !== repoLoadGen) return;
            state.branches = branches;
            if (state.graphMode === "all") {
              const sorted = [
                ...branches.filter((b) => b.name === repo.default_branch),
                ...branches.filter((b) => b.name !== repo.default_branch)
              ].slice(0, 6);
              const lists = await Promise.all(
                sorted.map((b) => gh2.listCommits(owner, repoName, { sha: b.name, perPage: sorted.length > 2 ? 25 : 40 }).catch(() => []))
              );
              if (unmounted || rGen !== repoLoadGen) return;
              state.graphCommits = mergeBranchCommits(lists, 90);
            } else {
              const commits = await gh2.listCommits(owner, repoName, { sha: state.graphMode, perPage: 45 }).catch(() => state.graphCommits);
              if (unmounted || rGen !== repoLoadGen) return;
              state.graphCommits = commits;
            }
          } else if (state.activeTab === "issues" && !state.showNewIssueForm) {
            const raw = await gh2.listIssues(owner, repoName, { state: state.issueState, perPage: 60 }).catch(() => null);
            if (unmounted || rGen !== repoLoadGen) return;
            if (raw) state.issues = raw.filter((it) => !it.pull_request);
          } else if (state.activeTab === "prs") {
            const prs = await gh2.listPullRequests(owner, repoName, { state: state.prState, perPage: 40 }).catch(() => null);
            if (unmounted || rGen !== repoLoadGen) return;
            if (prs) state.prs = prs;
          }
        } else {
          if (state.embedLens === "commits") {
            const commits = await gh2.listCommits(owner, repoName, { sha: state.embedBranch || repo.default_branch, perPage: 10 }).catch(() => state.graphCommits);
            if (unmounted || rGen !== repoLoadGen) return;
            state.graphCommits = commits;
          } else if (state.embedLens === "issues") {
            const raw = await gh2.listIssues(owner, repoName, { state: "open", perPage: 15 }).catch(() => null);
            if (unmounted || rGen !== repoLoadGen) return;
            if (raw) state.issues = raw.filter((it) => !it.pull_request);
          } else if (state.embedLens === "prs") {
            const prs = await gh2.listPullRequests(owner, repoName, { state: "open", perPage: 15 }).catch(() => null);
            if (unmounted || rGen !== repoLoadGen) return;
            if (prs) state.prs = prs;
          }
        }
        if (unmounted || rGen !== repoLoadGen) return;
        lastRefreshMs = Date.now();
        const afterKey = buildSilentSnapshotKey();
        if (!unmounted && !isUserTypingOrInspectingPopover()) {
          if (afterKey !== beforeKey) {
            render();
          } else {
            refreshRelativeTimestampsInPlace();
          }
        }
      } catch {
      } finally {
        silentRefreshing = false;
      }
    };
    const CHORD_TAB_MAP = {
      o: "overview",
      g: "graph",
      b: "branches",
      c: "code",
      i: "issues",
      p: "prs",
      a: "actions",
      s: "search"
    };
    const onKeyDown = (ev) => {
      if (unmounted || isEmbedded || state.configuring || !state.repo) return;
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const active = document.activeElement;
      const isTyping = Boolean(active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT"));
      if ((ev.key === "Enter" || ev.key === " ") && active?.getAttribute("role") === "button" && !isTyping) {
        ev.preventDefault();
        active.click();
        return;
      }
      if (ev.key === "Escape") {
        if (isTyping) {
          active?.blur();
          return;
        }
        if (state.showShortcuts) {
          state.showShortcuts = false;
          render();
          return;
        }
        if (state.activeTab === "prs") {
          if (state.draftLineComment) {
            state.draftLineComment = null;
            render();
          } else if (state.replyingThreadId) {
            state.replyingThreadId = null;
            render();
          } else if (state.selectedPrNum) {
            state.selectedPrNum = null;
            state.selectedPrDetail = null;
            render();
          }
        } else if (state.activeTab === "code") {
          if (state.editingFile) {
            if (state.editorDraft !== (state.selectedFileContent || "")) {
              void taro2.ui.confirm("Discard unsaved edits to this file?").then((ok) => {
                if (ok && !unmounted) {
                  state.editingFile = false;
                  render();
                }
              });
            } else {
              state.editingFile = false;
              render();
            }
          } else if (state.creatingNewFile) {
            state.creatingNewFile = false;
            render();
          }
        } else if (state.activeTab === "branches") {
          if (state.showCreatePrForm) {
            state.showCreatePrForm = false;
            render();
          }
        } else if (state.activeTab === "graph") {
          if (state.graphCompareSha) {
            state.graphCompareSha = null;
            state.graphCompareResult = null;
            render();
          } else if (state.selectedCommitSha) {
            state.selectedCommitSha = null;
            state.selectedCommitDetail = null;
            render();
          }
        } else if (state.activeTab === "issues") {
          if (state.showNewIssueForm) {
            state.showNewIssueForm = false;
            render();
          } else if (state.editingIssue) {
            state.editingIssue = false;
            render();
          } else if (state.selectedIssueNum) {
            state.selectedIssueNum = null;
            state.selectedIssueDetail = null;
            render();
          }
        } else if (state.activeTab === "actions") {
          if (state.showDispatchForm) {
            state.showDispatchForm = false;
            render();
          } else if (state.openLogJobId) {
            state.openLogJobId = null;
            render();
          }
        }
        return;
      }
      if (isTyping) return;
      if (ev.key === "?") {
        ev.preventDefault();
        state.showShortcuts = !state.showShortcuts;
        render();
        return;
      }
      if (ev.key === "/") {
        const input = root.querySelector("#gh-top-search-input, #gh-search-page-input");
        if (input) {
          ev.preventDefault();
          input.focus();
          input.select();
        }
        return;
      }
      const lower = ev.key.toLowerCase();
      if (pendingChordG) {
        pendingChordG = false;
        if (chordTimer) {
          clearTimeout(chordTimer);
          chordTimer = null;
        }
        const nextTab = CHORD_TAB_MAP[lower];
        if (nextTab) {
          ev.preventDefault();
          state.activeTab = nextTab;
          render();
          void ensureTabLoaded(nextTab);
          return;
        }
      }
      if (lower === "g") {
        pendingChordG = true;
        if (chordTimer) clearTimeout(chordTimer);
        chordTimer = setTimeout(() => {
          pendingChordG = false;
        }, 800);
        return;
      }
      if (lower === "j" || lower === "k") {
        const dir = lower === "j" ? 1 : -1;
        if (state.activeTab === "graph" && state.graphCommits.length) {
          const q = state.graphSearch.trim().toLowerCase();
          const visible = q ? state.graphCommits.filter(
            (c) => c.sha.toLowerCase().includes(q) || c.commit.message.toLowerCase().includes(q) || (c.author?.login || c.commit.author.name || "").toLowerCase().includes(q)
          ) : state.graphCommits;
          if (visible.length) {
            ev.preventDefault();
            const idx = visible.findIndex((c) => c.sha === state.selectedCommitSha);
            const nextIdx = idx < 0 ? 0 : Math.max(0, Math.min(visible.length - 1, idx + dir));
            if (nextIdx !== idx) void loadCommitDetail(visible[nextIdx].sha);
          }
        } else if (state.activeTab === "issues" && state.issues.length) {
          const q = state.issueSearch.trim().toLowerCase();
          const visible = state.issues.filter((iss) => {
            if (state.issueLabelFilter && !iss.labels.some((l) => l.name === state.issueLabelFilter)) return false;
            if (q && !iss.title.toLowerCase().includes(q) && !String(iss.number).includes(q)) return false;
            return true;
          });
          if (visible.length) {
            ev.preventDefault();
            const idx = visible.findIndex((i) => i.number === state.selectedIssueNum);
            const nextIdx = idx < 0 ? 0 : Math.max(0, Math.min(visible.length - 1, idx + dir));
            if (nextIdx !== idx) void loadIssueDetail(visible[nextIdx].number);
          }
        } else if (state.activeTab === "prs" && state.prs.length) {
          const q = state.prSearch.trim().toLowerCase();
          const visible = q ? state.prs.filter(
            (p) => p.title.toLowerCase().includes(q) || String(p.number).includes(q) || p.head.ref.toLowerCase().includes(q)
          ) : state.prs;
          if (visible.length) {
            ev.preventDefault();
            const idx = visible.findIndex((p) => p.number === state.selectedPrNum);
            const nextIdx = idx < 0 ? 0 : Math.max(0, Math.min(visible.length - 1, idx + dir));
            if (nextIdx !== idx) void loadPrDetail(visible[nextIdx].number);
          }
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const restartAutoRefreshTimer = () => {
      if (autoRefreshTimer) {
        clearInterval(autoRefreshTimer);
        autoRefreshTimer = null;
      }
      if (!unmounted && autoRefreshSec >= 15) {
        autoRefreshTimer = setInterval(() => {
          void silentRefresh();
        }, autoRefreshSec * 1e3);
      }
    };
    const loadUserAutoRefreshSetting = async () => {
      try {
        const u = await taro2.config.getUser();
        if (typeof u.auto_refresh_sec === "number" && Number.isFinite(u.auto_refresh_sec)) {
          autoRefreshSec = Math.max(0, Math.min(900, Math.round(u.auto_refresh_sec)));
        }
      } catch {
      }
      restartAutoRefreshTimer();
    };
    const onVisibilityChange = () => {
      if (!unmounted && document.visibilityState === "visible" && autoRefreshSec > 0 && Date.now() - lastRefreshMs > Math.max(25e3, autoRefreshSec * 500)) {
        void silentRefresh();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    const unsubConfig = taro2.config.onChange(async ({ scope }) => {
      if (unmounted) return;
      if (scope === "user") {
        await loadUserAutoRefreshSetting();
        const nextSignedIn = await gh2.hasToken();
        if (nextSignedIn !== state.signedIn) {
          state.signedIn = nextSignedIn;
          state.viewer = null;
          gh2.clearCache();
          repoImgCache.clear();
          if (state.configuring) {
            if (state.signedIn) await loadPickerRepos();
            else render();
          } else {
            await loadRepoCore(true);
          }
        }
      }
    });
    rootAny[CLEANUP_KEY] = () => {
      unmounted = true;
      cleanupAuth?.();
      cleanupAuth = null;
      if (autoRefreshTimer) {
        clearInterval(autoRefreshTimer);
        autoRefreshTimer = null;
      }
      if (statsRetryTimer) {
        clearTimeout(statsRetryTimer);
        statsRetryTimer = null;
      }
      if (dispatchRefreshTimer) {
        clearTimeout(dispatchRefreshTimer);
        dispatchRefreshTimer = null;
      }
      if (chordTimer) {
        clearTimeout(chordTimer);
        chordTimer = null;
      }
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      unsubItemData();
      unsubConfig();
    };
    await loadUserAutoRefreshSetting();
    if (state.configuring) {
      render();
      if (state.signedIn) void loadPickerRepos();
    } else {
      void loadRepoCore(false);
    }
  }

  // plugins/github/src/settingsView.ts
  var CLEANUP_KEY2 = "__ghSettingsCleanup";
  async function mountSettingsView(root, taro2, gh2) {
    const rootAny = root;
    rootAny[CLEANUP_KEY2]?.();
    let signedIn = await gh2.hasToken();
    let viewer = null;
    let viewerError = null;
    let userRepos = [];
    let repoSearch = "";
    let loadingRepos = false;
    let wsRepos = [];
    let wsCfg = {};
    let userCfg = {};
    let lastSyncAt = null;
    let taskMapCount = 0;
    let calMapCount = 0;
    let syncing = false;
    let advOpen = false;
    let cleanupAuth = null;
    let unmounted = false;
    const updateHeight = () => {
      if (unmounted) return;
      requestAnimationFrame(() => {
        if (!unmounted) taro2.ui.setHeight(Math.max(150, root.scrollHeight + 12));
      });
    };
    const loadDiagnostics = async () => {
      wsCfg = await taro2.config.getWorkspace();
      userCfg = await taro2.config.getUser();
      wsRepos = await listWorkspaceRepoItems(taro2);
      lastSyncAt = await taro2.storage.user.get(STORAGE_LAST_SYNC_KEY);
      const tMap = await taro2.storage.workspace.get(STORAGE_TASK_MAP_KEY) || {};
      const cMap = await taro2.storage.workspace.get(STORAGE_CAL_MAP_KEY) || {};
      taskMapCount = Object.keys(tMap).length;
      calMapCount = Object.keys(cMap).length;
    };
    const testConnection = async () => {
      signedIn = await gh2.hasToken();
      viewer = null;
      viewerError = null;
      if (!signedIn) {
        userRepos = [];
        render();
        return;
      }
      try {
        viewer = await gh2.getViewer();
        loadingRepos = true;
        render();
        userRepos = await gh2.listUserRepos(1, 50);
      } catch (err) {
        viewerError = err instanceof Error ? err.message : "Connection failed.";
      } finally {
        loadingRepos = false;
        render();
      }
    };
    const renderPickerRowsHtml = () => {
      const existingSlugs = new Set(wsRepos.map((r) => r.fullName.toLowerCase()));
      const filteredRepos = userRepos.filter((r) => {
        if (!repoSearch.trim()) return true;
        const q = repoSearch.trim().toLowerCase();
        return r.full_name.toLowerCase().includes(q) || (r.description || "").toLowerCase().includes(q);
      });
      if (loadingRepos) return `<div class="gh-empty taro-muted">Loading repositories...</div>`;
      if (filteredRepos.length === 0) return `<div class="gh-empty taro-muted">No matching repositories.</div>`;
      return filteredRepos.slice(0, 12).map((r) => {
        const added = existingSlugs.has(r.full_name.toLowerCase());
        return `
          <div class="gh-picker-row">
            <div class="gh-picker-main">
              <div class="gh-strong gh-small">
                ${escapeHtml(r.full_name)}
                ${r.private ? '<span class="gh-pill gh-pill-private">Private</span>' : ""}
              </div>
              <div class="taro-muted gh-small">
                ${r.language ? `${escapeHtml(r.language)} · ` : ""}${formatCompactNumber(r.stargazers_count)} stars · ${relativeTime(r.pushed_at)}
              </div>
            </div>
            ${added ? `<span class="gh-pill gh-pill-ok">Added</span>` : `<button type="button" class="taro-btn gh-btn-xs" data-add-repo="${escapeHtml(r.full_name)}" data-private="${r.private ? "1" : "0"}">+ Add</button>`}
          </div>
        `;
      }).join("");
    };
    const bindPickerButtons = (container) => {
      container?.querySelectorAll("[data-add-repo]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const slug = btn.dataset.addRepo || "";
          const [owner, repo] = slug.split("/");
          if (!owner || !repo) return;
          const isPriv = btn.dataset.private === "1";
          btn.disabled = true;
          try {
            const created = await taro2.workspace.createItem({ kind: "repo", title: repo });
            await taro2.workspace.pluginItems.setData(created.id, {
              owner,
              repo,
              defaultTab: "overview",
              embedLens: "overview",
              isPrivateHint: isPriv
            });
            await loadDiagnostics();
            await taro2.ui.toast(`Added ${slug} to workspace.`, "success");
            render();
          } catch (err) {
            await taro2.ui.toast(err instanceof Error ? err.message : "Could not add repository item.", "error");
            btn.disabled = false;
          }
        });
      });
    };
    const render = () => {
      if (unmounted) return;
      cleanupAuth?.();
      cleanupAuth = null;
      const rl = gh2.getRateLimit();
      const rlInfo = rl ? formatRateLimitDetails(rl) : null;
      const rlText = rlInfo ? `${rlInfo.short} GitHub API requests left · ${rlInfo.resetText}` : "";
      const sectionMode = String(wsCfg.sync_section_mode || "repo");
      const includePrs = Boolean(wsCfg.sync_include_prs);
      const includeReleases = wsCfg.sync_include_releases !== false;
      const closeOnComplete = Boolean(wsCfg.close_on_complete);
      const defaultRepo = String(wsCfg.default_repo || "");
      const priorityLabels = String(
        wsCfg.priority_labels || "urgent:urgent,p0:urgent,critical:urgent,high:high,p1:high,bug:medium,p2:medium,low:low,p3:low"
      );
      const customClientId = String(userCfg.oauth_client_id || "");
      const autoRefreshSec = typeof userCfg.auto_refresh_sec === "number" && Number.isFinite(userCfg.auto_refresh_sec) ? Math.round(userCfg.auto_refresh_sec) : 60;
      const enableAlerts = userCfg.enable_alerts !== false;
      root.innerHTML = `
      <div class="gh-settings gh-settings-pad">
        ${signedIn ? `
          <div class="taro-card gh-conn-card">
            <div class="gh-conn-row">
              <div class="gh-conn-id">
                ${viewer ? renderAvatarBadge(viewer.login, 28) : renderGitHubMarkSvg(22)}
                <div>
                  <div class="gh-strong">${viewer ? `Connected as @${escapeHtml(viewer.login)}` : "Signed in to GitHub"}</div>
                  <div class="taro-muted gh-small">
                    ${rlText || "Personal token encrypted in your personal workspace"}
                  </div>
                </div>
              </div>
              <div class="gh-row-inline">
                <button type="button" class="taro-btn gh-btn-xs" id="gh-test-btn">Refresh</button>
                <button type="button" class="taro-btn gh-btn-xs gh-btn-danger" id="gh-signout-btn">Sign out</button>
              </div>
            </div>
            ${viewerError ? `<div class="gh-alert gh-alert-danger gh-mt-8">${escapeHtml(viewerError)}</div>` : ""}
          </div>
        ` : `<div id="gh-settings-auth"></div>`}

        ${signedIn && taro2.context.canEdit ? `
          <div class="taro-card">
            <div class="gh-section-head">
              <span class="gh-strong gh-small">Quick-add repository to workspace</span>
              <span class="taro-muted gh-small">${wsRepos.length} linked</span>
            </div>
            <input id="gh-repo-filter" class="taro-input" placeholder="Search your GitHub repositories..." value="${escapeHtml(repoSearch)}" />
            <div id="gh-picker-list" class="gh-picker-list gh-picker-compact">
              ${renderPickerRowsHtml()}
            </div>
          </div>
        ` : ""}

        <details class="taro-card gh-adv-details" ${advOpen ? "open" : ""}>
          <summary class="gh-adv-summary">
            <span>Sync options &amp; advanced</span>
            <span class="taro-muted gh-small">${taskMapCount} synced · ${lastSyncAt ? relativeTime(lastSyncAt) : "never synced"}</span>
          </summary>
          <div class="gh-adv-body">
            <label class="gh-field">
              <span class="gh-small gh-strong">Live auto-refresh (personal)</span>
              <select id="gh-adv-autorefresh" class="taro-input">
                <option value="30" ${autoRefreshSec === 30 ? "selected" : ""}>Every 30 seconds</option>
                <option value="60" ${autoRefreshSec === 60 ? "selected" : ""}>Every 1 minute (default)</option>
                <option value="120" ${autoRefreshSec === 120 ? "selected" : ""}>Every 2 minutes</option>
                <option value="300" ${autoRefreshSec === 300 ? "selected" : ""}>Every 5 minutes</option>
                <option value="0" ${autoRefreshSec === 0 ? "selected" : ""}>Off (manual refresh only)</option>
              </select>
              <span class="taro-muted gh-small">Uses GitHub ETag checks so unchanged refreshes (304) cost 0 API requests.</span>
            </label>
            <label class="gh-privacy-toggle">
              <input type="checkbox" id="gh-adv-alerts" ${enableAlerts ? "checked" : ""} />
              <span>Show toast alerts for new default-branch CI failures and PR review requests</span>
            </label>
            <label class="gh-field">
              <span class="gh-small gh-strong">Personal GitHub OAuth Client ID (optional override)</span>
              <input id="gh-adv-cid" class="taro-input" value="${escapeHtml(customClientId)}" placeholder="Leave blank to use Taro's built-in GitHub app" />
              <span class="taro-muted gh-small">Stored per user only so workspace collaborators cannot override your sign-in app.</span>
            </label>
            ${taro2.context.canEdit ? `
              <label class="gh-field">
                <span class="gh-small gh-strong">Default repository (for Note/Board actions)</span>
                <input id="gh-adv-default-repo" class="taro-input" value="${escapeHtml(defaultRepo)}" placeholder="owner/repo" />
              </label>
              <label class="gh-field">
                <span class="gh-small gh-strong">Group synced tasks by</span>
                <select id="gh-adv-section" class="taro-input">
                  <option value="repo" ${sectionMode === "repo" ? "selected" : ""}>Repository</option>
                  <option value="milestone" ${sectionMode === "milestone" ? "selected" : ""}>Milestone</option>
                  <option value="type" ${sectionMode === "type" ? "selected" : ""}>Issue vs Pull Request</option>
                  <option value="none" ${sectionMode === "none" ? "selected" : ""}>No sections</option>
                </select>
              </label>
              <label class="gh-privacy-toggle">
                <input type="checkbox" id="gh-adv-prs" ${includePrs ? "checked" : ""} />
                <span>Include Pull Requests in Task List sync</span>
              </label>
              <label class="gh-privacy-toggle">
                <input type="checkbox" id="gh-adv-releases" ${includeReleases ? "checked" : ""} />
                <span>Include GitHub Releases when syncing to Calendar</span>
              </label>
              <label class="gh-privacy-toggle">
                <input type="checkbox" id="gh-adv-close" ${closeOnComplete ? "checked" : ""} />
                <span>Close GitHub issue when its synced Taro task is completed</span>
              </label>
              <label class="gh-field">
                <span class="gh-small gh-strong">Label-to-priority mapping</span>
                <input id="gh-adv-prio" class="taro-input" value="${escapeHtml(priorityLabels)}" />
              </label>
            ` : ""}
            <div class="gh-row-inline gh-mt-8">
              <button type="button" class="taro-btn taro-btn-primary gh-btn-xs" id="gh-sync-now-btn" ${syncing || !taro2.context.canEdit ? "disabled" : ""}>
                ${syncing ? "Syncing..." : "Sync now"}
              </button>
              <button type="button" class="taro-btn gh-btn-xs" id="gh-save-adv-btn">Save options</button>
              ${taro2.context.canEdit ? `<button type="button" class="taro-btn gh-btn-xs" id="gh-reset-map-btn">Reset sync cache (${taskMapCount + calMapCount})</button>` : ""}
            </div>
          </div>
        </details>
      </div>
    `;
      const authMount = root.querySelector("#gh-settings-auth");
      if (authMount) {
        cleanupAuth = mountGitHubAuthPanel({
          taro: taro2,
          gh: gh2,
          container: authMount,
          onAuthorized: async () => {
            await testConnection();
            await loadDiagnostics();
            render();
          },
          onHeightChange: updateHeight
        });
      }
      const advDetails = root.querySelector(".gh-adv-details");
      advDetails?.addEventListener("toggle", () => {
        advOpen = Boolean(advDetails.open);
        updateHeight();
      });
      root.querySelector("#gh-test-btn")?.addEventListener("click", () => {
        gh2.clearCache();
        void testConnection();
      });
      root.querySelector("#gh-signout-btn")?.addEventListener("click", async () => {
        const ok = await taro2.ui.confirm("Sign out of GitHub in this plugin on your devices?");
        if (!ok) return;
        await taro2.auth.clearSecret(GITHUB_SECRET_KEY);
        await clearAllGitHubUserCaches(taro2, gh2);
        signedIn = false;
        viewer = null;
        userRepos = [];
        lastSyncAt = null;
        await taro2.ui.toast("Signed out of GitHub.", "info");
        render();
      });
      const filterInput = root.querySelector("#gh-repo-filter");
      const pickerList = root.querySelector("#gh-picker-list");
      bindPickerButtons(pickerList);
      filterInput?.addEventListener("input", () => {
        repoSearch = filterInput.value;
        if (pickerList) {
          pickerList.innerHTML = renderPickerRowsHtml();
          bindPickerButtons(pickerList);
          updateHeight();
        }
      });
      root.querySelector("#gh-adv-autorefresh")?.addEventListener("change", async (ev) => {
        const val = Number(ev.target.value);
        userCfg = { ...userCfg, auto_refresh_sec: val };
        await taro2.config.setUser({ auto_refresh_sec: val });
        await taro2.ui.toast(val > 0 ? `Auto-refresh set to every ${val}s.` : "Auto-refresh turned off.", "success");
      });
      root.querySelector("#gh-adv-alerts")?.addEventListener("change", async (ev) => {
        const checked = ev.target.checked;
        userCfg = { ...userCfg, enable_alerts: checked };
        await taro2.config.setUser({ enable_alerts: checked });
        await taro2.ui.toast(checked ? "GitHub CI & review alerts enabled." : "GitHub alerts paused.", "info");
      });
      root.querySelector("#gh-save-adv-btn")?.addEventListener("click", async () => {
        const cidVal = (root.querySelector("#gh-adv-cid")?.value || "").trim();
        await taro2.config.setUser({ oauth_client_id: cidVal });
        userCfg = { ...userCfg, oauth_client_id: cidVal };
        if (taro2.context.canEdit) {
          const patch = {
            default_repo: (root.querySelector("#gh-adv-default-repo")?.value || "").trim(),
            sync_section_mode: root.querySelector("#gh-adv-section")?.value || "repo",
            sync_include_prs: Boolean(root.querySelector("#gh-adv-prs")?.checked),
            sync_include_releases: Boolean(root.querySelector("#gh-adv-releases")?.checked),
            close_on_complete: Boolean(root.querySelector("#gh-adv-close")?.checked),
            priority_labels: (root.querySelector("#gh-adv-prio")?.value || "").trim()
          };
          await taro2.config.setWorkspace(patch);
          wsCfg = { ...wsCfg, ...patch };
        }
        await taro2.ui.toast("Saved GitHub options.", "success");
      });
      root.querySelector("#gh-sync-now-btn")?.addEventListener("click", async () => {
        syncing = true;
        render();
        try {
          const cfg = await taro2.config.getWorkspace();
          const msgs = [];
          if (cfg.target_tasklist) {
            const r = await syncReposToTaskList(taro2, gh2, { interactive: true });
            msgs.push(`Tasks: +${r.created}, ${r.updated} updated`);
          }
          if (cfg.target_calendar) {
            const c = await syncMilestonesToCalendar(taro2, gh2, { interactive: true });
            msgs.push(`Milestones: +${c.created}, ${c.updated} updated`);
          }
          if (!msgs.length) {
            await taro2.ui.toast("Select a Task List or Calendar below first.", "info");
          } else {
            await taro2.ui.toast(msgs.join(" · "), "success");
          }
          await loadDiagnostics();
        } catch (err) {
          await taro2.ui.toast(err instanceof Error ? err.message : "Sync failed.", "error");
        } finally {
          syncing = false;
          render();
        }
      });
      root.querySelector("#gh-reset-map-btn")?.addEventListener("click", async () => {
        const ok = await taro2.ui.confirm("Reset the GitHub sync cache? Existing Taro tasks will not be deleted.");
        if (!ok) return;
        await taro2.storage.workspace.delete(STORAGE_TASK_MAP_KEY);
        await taro2.storage.workspace.delete(STORAGE_CAL_MAP_KEY);
        await loadDiagnostics();
        await taro2.ui.toast("Sync cache cleared.", "info");
        render();
      });
      updateHeight();
    };
    const unsubConfig = taro2.config.onChange(async ({ scope }) => {
      if (unmounted) return;
      if (scope === "user") {
        userCfg = await taro2.config.getUser();
        const nextSignedIn = await gh2.hasToken();
        if (nextSignedIn !== signedIn) {
          await testConnection();
        } else {
          render();
        }
      } else {
        wsCfg = await taro2.config.getWorkspace();
        render();
      }
    });
    rootAny[CLEANUP_KEY2] = () => {
      unmounted = true;
      cleanupAuth?.();
      cleanupAuth = null;
      unsubConfig();
    };
    await loadDiagnostics();
    render();
    if (signedIn) {
      void testConnection();
    }
  }

  // plugins/github/src/widgetView.ts
  var CLEANUP_KEY3 = "__ghWidgetCleanup";
  async function mountWidgetView(root, taro2, gh2) {
    const rootAny = root;
    rootAny[CLEANUP_KEY3]?.();
    let activeTab = "repos";
    let signedIn = await gh2.hasToken();
    let inbox = signedIn ? await taro2.storage.user.get(STORAGE_INBOX_CACHE_KEY) : null;
    let wsRepos = [];
    let loading = false;
    let errorMsg = null;
    let cleanupAuth = null;
    let autoRefreshSec = 60;
    let autoRefreshTimer = null;
    let lastRefreshMs = Date.now();
    let refreshGen = 0;
    let unmounted = false;
    const updateHeight = () => {
      if (unmounted) return;
      requestAnimationFrame(() => {
        if (!unmounted) taro2.ui.setHeight(Math.max(180, root.scrollHeight + 10));
      });
    };
    const loadWorkspaceRepos = async () => {
      const entries = await listWorkspaceRepoItems(taro2);
      const slice = entries.slice(0, 12);
      const rows = await runWithConcurrency(slice, 4, async (entry) => {
        try {
          const live = await gh2.getRepo(entry.owner, entry.repo);
          let latestCi = null;
          try {
            const runs = await gh2.listWorkflowRuns(entry.owner, entry.repo, { perPage: 1 });
            if (runs[0]) latestCi = runs[0].conclusion || runs[0].status;
          } catch {
          }
          return { entry, live, noAccess: false, latestCi };
        } catch (err) {
          const noAccess = err instanceof GitHubApiError && (err.isNotFound || err.isAuthError || err.isForbidden);
          return { entry, live: null, noAccess, latestCi: null };
        }
      });
      if (!unmounted) wsRepos = rows;
    };
    const refreshAll = async (forceInbox = false) => {
      if (unmounted) return;
      const gen = ++refreshGen;
      loading = true;
      errorMsg = null;
      signedIn = await gh2.hasToken();
      if (unmounted || gen !== refreshGen) return;
      if (!signedIn) inbox = null;
      render();
      try {
        await loadWorkspaceRepos();
        if (unmounted || gen !== refreshGen) return;
        if (signedIn && (forceInbox || !inbox)) {
          const nextInbox = await refreshPersonalInbox(taro2, gh2);
          if (unmounted || gen !== refreshGen) return;
          inbox = nextInbox;
        }
        if (wsRepos.length === 0 && signedIn && activeTab === "repos") {
          activeTab = "reviews";
        }
      } catch (err) {
        if (gen === refreshGen) {
          errorMsg = err instanceof Error ? err.message : "Could not refresh GitHub.";
        }
      } finally {
        if (gen === refreshGen && !unmounted) {
          loading = false;
          render();
        }
      }
    };
    const renderIssueRows = (items, emptyText) => {
      if (!signedIn) {
        return `<div id="gh-widget-auth"></div>`;
      }
      if (!items.length) {
        return `<div class="gh-empty taro-muted">${escapeHtml(emptyText)}</div>`;
      }
      return `
      <div class="gh-list">
        ${items.slice(0, 8).map((it) => {
        const slug = repoFromApiUrl(it.repository_url);
        return `
              <div class="gh-list-row">
                <div class="gh-list-main">
                  <button type="button" class="gh-row-title-btn" data-open-url="${escapeHtml(it.html_url)}">
                    <span class="gh-num">#${it.number}</span>
                    <span>${escapeHtml(it.title)}</span>
                  </button>
                  <div class="gh-row-sub taro-muted">
                    ${slug ? `<span>${escapeHtml(slug)}</span>` : ""}
                    ${it.user?.login ? `<span>by ${escapeHtml(it.user.login)}</span>` : ""}
                    <span>${relativeTime(it.updated_at)}</span>
                  </div>
                </div>
                ${taro2.context.canEdit ? `<button type="button" class="taro-btn gh-btn-xs" data-send-task="${it.id}" title="Add to configured Task List">+ Task</button>` : ""}
              </div>
            `;
      }).join("")}
      </div>
    `;
    };
    const renderReposTab = () => {
      if (!wsRepos.length) {
        return `
        <div class="gh-empty">
          <div class="taro-muted gh-small">No GitHub Repository items in this workspace yet.</div>
          ${taro2.context.canEdit ? `<button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-add-repo-btn">Add GitHub repository</button>` : ""}
        </div>
      `;
      }
      return `
      <div class="gh-list">
        ${wsRepos.map(({ entry, live, noAccess, latestCi }) => {
        const ciDot = renderCiDot(latestCi);
        const meta = live ? `${live.private ? "Private · " : ""}${live.language ? `${escapeHtml(live.language)} · ` : ""}${formatCompactNumber(live.stargazers_count)} stars · ${live.open_issues_count} open` : noAccess ? signedIn ? "Private repo (no GitHub access on your account)" : "Private repo (sign in with GitHub to view)" : "Offline / unavailable";
        return `
              <div class="gh-list-row">
                <div class="gh-list-main">
                  <button type="button" class="gh-row-title-btn" data-open-item="${escapeHtml(entry.itemId)}">
                    ${ciDot}
                    <span>${escapeHtml(entry.fullName)}</span>
                  </button>
                  <div class="gh-row-sub taro-muted">${meta}</div>
                </div>
                <button type="button" class="taro-btn gh-btn-xs" data-open-item="${escapeHtml(entry.itemId)}">Open</button>
              </div>
            `;
      }).join("")}
      </div>
    `;
    };
    const render = () => {
      if (unmounted) return;
      cleanupAuth?.();
      cleanupAuth = null;
      const revCount = signedIn ? inbox?.reviews?.length ?? 0 : 0;
      const asgCount = signedIn ? inbox?.assigned?.length ?? 0 : 0;
      const prCount = signedIn ? inbox?.myPrs?.length ?? 0 : 0;
      let bodyHtml = "";
      if (activeTab === "repos") bodyHtml = renderReposTab();
      else if (activeTab === "reviews") bodyHtml = renderIssueRows(inbox?.reviews || [], "No open review requests.");
      else if (activeTab === "assigned") bodyHtml = renderIssueRows(inbox?.assigned || [], "No open issues or PRs assigned to you.");
      else bodyHtml = renderIssueRows(inbox?.myPrs || [], "No open pull requests authored by you.");
      root.innerHTML = `
      <div class="gh-widget">
        <div class="gh-widget-head">
          <div class="gh-row-inline">
            ${renderGitHubMarkSvg(16)}
            <div class="gh-tabs gh-tabs-compact" role="tablist" aria-label="GitHub widget views">
              <button type="button" role="tab" aria-selected="${activeTab === "repos"}" class="gh-tab ${activeTab === "repos" ? "is-active" : ""}" data-tab="repos">Repos (${wsRepos.length})</button>
              <button type="button" role="tab" aria-selected="${activeTab === "reviews"}" class="gh-tab ${activeTab === "reviews" ? "is-active" : ""}" data-tab="reviews">Reviews (${revCount})</button>
              <button type="button" role="tab" aria-selected="${activeTab === "assigned"}" class="gh-tab ${activeTab === "assigned" ? "is-active" : ""}" data-tab="assigned">Assigned (${asgCount})</button>
              <button type="button" role="tab" aria-selected="${activeTab === "myPrs"}" class="gh-tab ${activeTab === "myPrs" ? "is-active" : ""}" data-tab="myPrs">My PRs (${prCount})</button>
            </div>
          </div>
          <button type="button" class="taro-btn gh-btn-xs" id="gh-widget-refresh" ${loading ? "disabled" : ""}>
            ${loading ? "Syncing..." : "Refresh"}
          </button>
        </div>
        ${errorMsg ? `<div class="gh-alert gh-alert-danger">${escapeHtml(errorMsg)}</div>` : ""}
        <div class="gh-widget-body">${bodyHtml}</div>
        ${signedIn && inbox?.updatedAt ? `<div class="gh-widget-foot taro-muted">Signed in as @${escapeHtml(inbox.login)} · updated ${relativeTime(inbox.updatedAt)}</div>` : ""}
      </div>
    `;
      root.querySelectorAll("[data-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeTab = btn.dataset.tab;
          render();
        });
      });
      root.querySelector("#gh-widget-refresh")?.addEventListener("click", () => {
        gh2.clearCache();
        void refreshAll(true);
      });
      root.querySelector("#gh-add-repo-btn")?.addEventListener("click", async () => {
        const created = await taro2.workspace.createItem({ kind: "repo", title: "GitHub Repository" });
        await taro2.ui.openItem(created.id);
      });
      root.querySelectorAll("[data-open-item]").forEach((el) => {
        el.addEventListener("click", () => {
          const id = el.dataset.openItem;
          if (id) void taro2.ui.openItem(id);
        });
      });
      root.querySelectorAll("[data-open-url]").forEach((el) => {
        el.addEventListener("click", () => {
          const u = el.dataset.openUrl;
          if (u && isSafeHttpsUrl(u)) void taro2.ui.openExternal(u);
        });
      });
      const currentItems = activeTab === "reviews" ? inbox?.reviews || [] : activeTab === "assigned" ? inbox?.assigned || [] : activeTab === "myPrs" ? inbox?.myPrs || [] : [];
      root.querySelectorAll("[data-send-task]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const idNum = Number(btn.dataset.sendTask);
          const item = currentItems.find((x) => x.id === idNum);
          if (!item) return;
          const wsCfg = await taro2.config.getWorkspace();
          const listId = typeof wsCfg.target_tasklist === "string" ? wsCfg.target_tasklist : "";
          if (!listId) {
            await taro2.ui.toast("Set a Target Task List in GitHub plugin settings first.", "error");
            return;
          }
          const spec = parseRepoSpec(repoFromApiUrl(item.repository_url));
          if (!spec) return;
          btn.disabled = true;
          try {
            let isPrivate = true;
            let fullName = `${spec.owner}/${spec.repo}`;
            try {
              const repoMeta = await gh2.getRepo(spec.owner, spec.repo);
              isPrivate = Boolean(repoMeta.private);
              fullName = repoMeta.full_name;
            } catch {
            }
            const ok = await confirmPrivateWorkspaceExport(taro2, {
              isPrivate,
              fullName,
              targetLabel: "Task List",
              interactive: true
            });
            if (!ok) return;
            await syncIssueToTaskList(taro2, listId, spec.owner, spec.repo, item);
            await taro2.ui.toast(`Added #${item.number} to your Task List.`, "success");
          } catch (err) {
            await taro2.ui.toast(err instanceof Error ? err.message : "Could not add task.", "error");
          } finally {
            btn.disabled = false;
          }
        });
      });
      const authMount = root.querySelector("#gh-widget-auth");
      if (authMount) {
        cleanupAuth = mountGitHubAuthPanel({
          taro: taro2,
          gh: gh2,
          container: authMount,
          compact: true,
          heading: "Sign in with GitHub",
          subtitle: "Connect your personal GitHub account to view review requests, assigned issues, and private workspace repos.",
          onAuthorized: async () => {
            signedIn = true;
            await refreshAll(true);
          },
          onHeightChange: updateHeight
        });
      }
      updateHeight();
    };
    const unsubStorage = taro2.storage.onChange(async ({ scope }) => {
      if (unmounted) return;
      if (scope === "user") {
        const before = widgetSnapshotKey();
        const prevSignedIn = signedIn;
        signedIn = await gh2.hasToken();
        inbox = signedIn ? await taro2.storage.user.get(STORAGE_INBOX_CACHE_KEY) : null;
        if (!unmounted && (signedIn !== prevSignedIn || widgetSnapshotKey() !== before)) {
          render();
        }
      }
    });
    const widgetSnapshotKey = () => JSON.stringify([
      wsRepos.map((r) => [r.entry.itemId, r.live?.pushed_at, r.live?.stargazers_count, r.live?.open_issues_count, r.latestCi, r.noAccess]),
      inbox?.reviews?.length ?? 0,
      inbox?.reviews?.[0]?.updated_at ?? "",
      inbox?.assigned?.length ?? 0,
      inbox?.assigned?.[0]?.updated_at ?? "",
      inbox?.myPrs?.length ?? 0,
      inbox?.myPrs?.[0]?.updated_at ?? ""
    ]);
    const silentRefreshWidget = async () => {
      if (unmounted || loading || document.visibilityState !== "visible") return;
      const before = widgetSnapshotKey();
      gh2.expireTtl();
      try {
        await loadWorkspaceRepos();
        if (signedIn) {
          inbox = await refreshPersonalInbox(taro2, gh2);
        }
        lastRefreshMs = Date.now();
        if (!unmounted && widgetSnapshotKey() !== before) {
          render();
        }
      } catch {
      }
    };
    const syncWidgetAutoTimer = async () => {
      if (autoRefreshTimer) {
        clearInterval(autoRefreshTimer);
        autoRefreshTimer = null;
      }
      try {
        const u = await taro2.config.getUser();
        if (typeof u.auto_refresh_sec === "number" && Number.isFinite(u.auto_refresh_sec)) {
          autoRefreshSec = Math.max(0, Math.min(900, Math.round(u.auto_refresh_sec)));
        }
      } catch {
      }
      if (!unmounted && autoRefreshSec >= 15) {
        const ms = Math.max(6e4, autoRefreshSec * 1e3);
        autoRefreshTimer = setInterval(() => {
          void silentRefreshWidget();
        }, ms);
      }
    };
    const onVisibilityChange = () => {
      if (!unmounted && document.visibilityState === "visible" && autoRefreshSec > 0 && Date.now() - lastRefreshMs > 45e3) {
        void silentRefreshWidget();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    const unsubConfig = taro2.config.onChange(async () => {
      if (unmounted) return;
      await syncWidgetAutoTimer();
      signedIn = await gh2.hasToken();
      if (!signedIn) inbox = null;
      gh2.clearCache();
      void refreshAll(true);
    });
    rootAny[CLEANUP_KEY3] = () => {
      unmounted = true;
      cleanupAuth?.();
      cleanupAuth = null;
      if (autoRefreshTimer) {
        clearInterval(autoRefreshTimer);
        autoRefreshTimer = null;
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
      unsubStorage();
      unsubConfig();
    };
    await syncWidgetAutoTimer();
    render();
    void refreshAll(false);
  }

  // plugins/github/src/index.ts
  var taro = window.taro;
  var gh = new GitHubClient(taro);
  taro.register.onCommand("sync_now", async () => {
    const wsCfg = await taro.config.getWorkspace();
    const summary = [];
    if (wsCfg.target_tasklist) {
      const t = await syncReposToTaskList(taro, gh, { interactive: true });
      summary.push(`Tasks: +${t.created}, ${t.updated} updated`);
    }
    if (wsCfg.target_calendar) {
      const c = await syncMilestonesToCalendar(taro, gh, { interactive: true });
      summary.push(`Milestones: +${c.created}, ${c.updated} updated`);
    }
    if (!summary.length) {
      await taro.ui.toast("Configure a Target Task List or Calendar in GitHub plugin settings first.", "info");
      return { ok: false };
    }
    await taro.ui.toast(`GitHub sync: ${summary.join(" · ")}`, "success");
    return { ok: true, summary };
  });
  taro.register.onCommand("new_repo_item", async () => {
    const created = await taro.workspace.createItem({ kind: "repo", title: "GitHub Repository" });
    await taro.ui.openItem(created.id);
    return created;
  });
  taro.register.onCommand("sync_milestones", async () => {
    const res = await syncMilestonesToCalendar(taro, gh, { interactive: true });
    await taro.ui.toast(`GitHub milestones: +${res.created} added, ${res.updated} updated.`, "success");
    return res;
  });
  taro.register.onCommand("draft_changelog", async () => {
    const res = await draftChangelogNote(taro, gh);
    if (res) {
      await taro.ui.toast("Drafted GitHub changelog Note.", "success");
    }
    return res;
  });
  taro.register.onCommand("export_to_sheet", async () => {
    const res = await exportRepoToSheet(taro, gh);
    if (res) {
      await taro.ui.toast(`Exported GitHub report (${res.rowCount} rows) to a new Sheet.`, "success");
    }
    return res;
  });
  taro.register.onItemAction("sync_list", async ({ itemId }) => {
    const res = await syncReposToTaskList(taro, gh, { listId: itemId, interactive: true });
    await taro.ui.toast(`Synced GitHub issues: +${res.created} added, ${res.updated} updated.`, "success");
    return res;
  });
  taro.register.onItemAction("sync_calendar", async ({ itemId }) => {
    const res = await syncMilestonesToCalendar(taro, gh, { calendarId: itemId, interactive: true });
    await taro.ui.toast(`Synced GitHub milestones: +${res.created} added, ${res.updated} updated.`, "success");
    return res;
  });
  taro.register.onItemAction("create_issue_from_note", async ({ itemId }) => {
    await createIssueFromNoteAction(taro, gh, itemId);
    return { ok: true };
  });
  taro.register.onItemAction("issues_to_board", async ({ itemId }) => {
    await dropIssuesOntoBoardAction(taro, gh, itemId);
    return { ok: true };
  });
  taro.register.onEvent("task.completed", async (payload) => {
    await handleTaskCompletedEvent(taro, gh, payload);
  });
  taro.register.onSchedule("refresh_inbox", async () => {
    const signedIn = await gh.hasToken();
    if (signedIn) {
      await refreshPersonalInbox(taro, gh).catch(() => {
      });
    }
    await checkWorkspaceAlerts(taro, gh).catch(() => {
    });
    const wsCfg = await taro.config.getWorkspace();
    if (wsCfg.target_tasklist && taro.context.canEdit) {
      await syncReposToTaskList(taro, gh, { interactive: false }).catch(() => {
      });
    }
    return { ok: true };
  });
  registerSproutTools(taro, gh);
  taro.register.onRender(async ({ root, context }) => {
    if (context.mode === "widget") {
      await mountWidgetView(root, taro, gh);
      return;
    }
    if (context.mode === "settings") {
      await mountSettingsView(root, taro, gh);
      return;
    }
    if (context.mode === "item") {
      await mountRepoView(root, context, taro, gh);
    }
  });
})();
