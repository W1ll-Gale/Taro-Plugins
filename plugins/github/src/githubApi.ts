import type { TaroPluginSdk } from '../../../sdk/index';
import type {
  GitHubBranch,
  GitHubCheckRun,
  GitHubComment,
  GitHubCommit,
  GitHubCompareResult,
  GitHubContributorStat,
  GitHubDiffFile,
  GitHubIssue,
  GitHubLabel,
  GitHubMilestone,
  GitHubPullRequest,
  GitHubPullRequestReview,
  GitHubPullRequestReviewComment,
  GitHubRelease,
  GitHubRepo,
  GitHubTag,
  GitHubTreeEntry,
  GitHubUser,
  GitHubWeeklyActivity,
  GitHubWorkflow,
  GitHubWorkflowJob,
  GitHubWorkflowRun,
  RateLimitInfo,
} from './types';
import { decodeBase64Utf8, encodeBase64Utf8 } from './utils';

export const GITHUB_API_BASE = 'https://api.github.com';
export const GITHUB_DEVICE_CODE_URL = 'https://github.com/login/device/code';
export const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
export const GITHUB_SECRET_KEY = 'github_token';

/**
 * Optional built-in public OAuth App Client ID (Device Flow enabled, no secret).
 * Can be overridden in Workspace Settings > GitHub OAuth App Client ID.
 */
export const DEFAULT_GITHUB_OAUTH_CLIENT_ID = "Ov23ct7tNcE8EK7PCNJD";

interface CacheEntry<T> {
  etag?: string;
  headers?: Record<string, string>;
  data: T;
  fetchedAt: number;
}

const MAX_CACHED_RAW_TEXT_BYTES = 512 * 1024;

function normalizeHeaders(headers?: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headers) return out;
  for (const [k, v] of Object.entries(headers)) {
    out[k.toLowerCase()] = v;
  }
  return out;
}

function encodeRefPath(ref: string): string {
  return ref
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

/**
 * Resolves a relative repository file path (optionally relative to `baseDir`, e.g. `docs/`)
 * and returns null if the normalised path escapes above the repository root.
 */
export function resolveRepoRelativePath(filePath: string, baseDir?: string): string | null {
  const clean = String(filePath || '').split(/[?#]/)[0].trim();
  if (!clean) return null;
  const combined = clean.startsWith('/')
    ? clean.slice(1)
    : baseDir
      ? `${baseDir.replace(/\/+$/, '')}/${clean}`
      : clean;
  const out: string[] = [];
  for (const seg of combined.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (out.length === 0) return null;
      out.pop();
    } else {
      out.push(seg);
    }
  }
  return out.length > 0 ? out.join('/') : null;
}

function isSafeInlineSvg(raw: string): boolean {
  const cleaned = raw.replace(/<!--[\s\S]*?-->/g, '').trim();
  if (!cleaned || cleaned.length > 256_000) return false;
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

export class GitHubApiError extends Error {
  status: number;
  url: string;
  isAuthError: boolean;
  isForbidden: boolean;
  isNotFound: boolean;
  isRateLimited: boolean;

  constructor(message: string, status: number, url: string, opts: { isRateLimited?: boolean } = {}) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.url = url;
    this.isAuthError = status === 401;
    this.isNotFound = status === 404;
    this.isRateLimited = opts.isRateLimited ?? status === 429;
    this.isForbidden = status === 403 && !this.isRateLimited;
  }
}

export function parseNextLink(linkHeader?: string): string | null {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(',')) {
    const match = /<([^>]+)>;\s*rel="next"/i.exec(part.trim());
    if (match && match[1].startsWith(`${GITHUB_API_BASE}/`)) return match[1];
  }
  return null;
}

export class GitHubClient {
  private cache = new Map<string, CacheEntry<unknown>>();
  private inFlight = new Map<string, Promise<{ data: unknown; status: number; headers: Record<string, string>; fromCache: boolean }>>();
  private cacheEpoch = 0;
  private rateLimit: RateLimitInfo | null = null;
  private searchRateLimit: RateLimitInfo | null = null;
  private maxCacheEntries = 180;

  constructor(private taro: TaroPluginSdk) {}

  getRateLimit(): RateLimitInfo | null {
    return this.rateLimit;
  }

  getSearchRateLimit(): RateLimitInfo | null {
    return this.searchRateLimit;
  }

  clearCache(): void {
    this.cacheEpoch++;
    this.cache.clear();
    this.inFlight.clear();
  }

  /**
   * Expires in-memory TTL timers while keeping ETags intact so the next GET
   * sends `If-None-Match` and receives a free `304 Not Modified` when unchanged.
   */
  expireTtl(): void {
    for (const entry of this.cache.values()) {
      entry.fetchedAt = 0;
    }
  }

  /** Seed cached response + ETag from per-user encrypted warm cache so reopening a repo paints instantly. */
  seedWarmEntry<T>(pathOrUrl: string, data: T, etag?: string, accept?: string): void {
    const url = /^https:\/\//i.test(pathOrUrl) ? pathOrUrl : `${GITHUB_API_BASE}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
    const cacheKey = `${accept || 'json'}:${url}`;
    if (!this.cache.has(cacheKey)) {
      this.setCache(cacheKey, { data, etag, fetchedAt: 0 });
    }
  }

  /** Export ETags for a set of API paths (stored only in per-user encrypted storage). */
  exportEtags(paths: string[]): Record<string, string> {
    const out: Record<string, string> = {};
    for (const p of paths) {
      const url = /^https:\/\//i.test(p) ? p : `${GITHUB_API_BASE}${p.startsWith('/') ? '' : '/'}${p}`;
      const entry = this.cache.get(`json:${url}`);
      if (entry?.etag) out[p] = entry.etag;
    }
    return out;
  }

  async hasToken(): Promise<boolean> {
    return this.taro.config.hasSecret(GITHUB_SECRET_KEY);
  }

  /**
   * Resolves the OAuth Client ID strictly from personal user config (or the built-in default).
   * Shared workspace config is deliberately ignored so collaborators cannot hijack Device Flow.
   */
  async getOAuthClientId(): Promise<string> {
    const user = await this.taro.config.getUser();
    const configured = String(user.oauth_client_id || DEFAULT_GITHUB_OAUTH_CLIENT_ID).trim();
    return configured;
  }

  private updateRateLimit(headers: Record<string, string>, url: string): void {
    const remaining = Number(headers['x-ratelimit-remaining'] ?? headers['x-rate-limit-remaining']);
    const limit = Number(headers['x-ratelimit-limit'] ?? headers['x-rate-limit-limit']);
    const reset = Number(headers['x-ratelimit-reset'] ?? headers['x-rate-limit-reset']);
    if (!Number.isFinite(remaining) || !Number.isFinite(limit) || limit <= 0) return;
    const info: RateLimitInfo = {
      limit,
      remaining,
      reset: Number.isFinite(reset) ? reset : 0,
      updatedAt: Date.now(),
    };
    const resource = (headers['x-ratelimit-resource'] || '').toLowerCase();
    const isSearch = resource === 'search' || /\/search\//i.test(url);
    if (isSearch) {
      this.searchRateLimit = info;
    } else {
      this.rateLimit = info;
    }
  }

  private setCache<T>(key: string, entry: CacheEntry<T>): void {
    if (this.cache.has(key)) this.cache.delete(key);
    this.cache.set(key, entry);
    while (this.cache.size > this.maxCacheEntries) {
      const oldest = this.cache.keys().next().value;
      if (!oldest) break;
      this.cache.delete(oldest);
    }
  }

  async request<T>(
    pathOrUrl: string,
    opts: {
      method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
      body?: unknown;
      accept?: string;
      rawText?: boolean;
      cacheTtlMs?: number;
      bypassCache?: boolean;
      allow202?: boolean;
      mode?: 'auto' | 'direct' | 'relay';
    } = {}
  ): Promise<{ data: T; status: number; headers: Record<string, string>; fromCache: boolean }> {
    const method = opts.method || 'GET';
    const url = /^https:\/\//i.test(pathOrUrl) ? pathOrUrl : `${GITHUB_API_BASE}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
    const isGitHubApiOrigin = url.startsWith(`${GITHUB_API_BASE}/`);
    const cacheKey = `${opts.rawText ? 'raw:' : ''}${opts.accept || 'json'}:${url}`;
    const existing = method === 'GET' ? (this.cache.get(cacheKey) as CacheEntry<T> | undefined) : undefined;

    if (
      method === 'GET' &&
      !opts.bypassCache &&
      existing &&
      opts.cacheTtlMs &&
      Date.now() - existing.fetchedAt < opts.cacheTtlMs
    ) {
      return { data: existing.data, status: 200, headers: existing.headers || {}, fromCache: true };
    }

    // Coalesce concurrent identical GET requests into a single network fetch.
    if (method === 'GET' && !opts.bypassCache) {
      const pending = this.inFlight.get(cacheKey);
      if (pending) {
        return pending as Promise<{ data: T; status: number; headers: Record<string, string>; fromCache: boolean }>;
      }
    }

    const requestEpoch = this.cacheEpoch;

    const run = async (): Promise<{ data: T; status: number; headers: Record<string, string>; fromCache: boolean }> => {
      const signedIn = await this.hasToken();
      const headers: Record<string, string> = {
        Accept: opts.accept || 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      };
      if (signedIn && isGitHubApiOrigin) {
        headers.Authorization = `Bearer {{secret:${GITHUB_SECRET_KEY}}}`;
      }
      if (method === 'GET' && existing?.etag && !opts.bypassCache) {
        headers['If-None-Match'] = existing.etag;
      }
      if (opts.body !== undefined) {
        headers['Content-Type'] = 'application/json';
      }

      const res = await this.taro.net.fetch(url, {
        method,
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        mode: opts.mode || 'auto',
      });

      const respHeaders = normalizeHeaders(res.headers);
      this.updateRateLimit(respHeaders, url);

      if (res.status === 304 && existing) {
        if (requestEpoch === this.cacheEpoch) {
          existing.fetchedAt = Date.now();
          if (respHeaders.link) existing.headers = { ...(existing.headers || {}), ...respHeaders };
        }
        return { data: existing.data, status: 304, headers: existing.headers || respHeaders, fromCache: true };
      }

      if (res.status === 202 && opts.allow202) {
        return { data: null as unknown as T, status: 202, headers: respHeaders, fromCache: false };
      }

      if (!res.ok) {
        let msg = `GitHub API returned ${res.status}`;
        try {
          const errObj = JSON.parse(res.body);
          if (errObj && typeof errObj.message === 'string') {
            msg = errObj.message;
          }
        } catch {
          // Ignore non-JSON error body.
        }
        const remHeader = respHeaders['x-ratelimit-remaining'] ?? respHeaders['x-rate-limit-remaining'];
        const retryAfterSec = Number(respHeaders['retry-after']);
        const isSecondaryRateLimit = /secondary rate limit|abuse detection/i.test(msg);
        const isRateLimited =
          res.status === 429 ||
          isSecondaryRateLimit ||
          (res.status === 403 && (remHeader === '0' || (Number.isFinite(retryAfterSec) && retryAfterSec > 0)));

        if (res.status === 401) {
          msg = 'GitHub token is invalid or expired. Sign in again in GitHub settings.';
        } else if (isRateLimited) {
          const resetTs = Number(respHeaders['x-ratelimit-reset'] ?? respHeaders['x-rate-limit-reset']);
          const mins = Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? Math.max(1, Math.ceil(retryAfterSec / 60))
            : Number.isFinite(resetTs) && resetTs > 0
              ? Math.max(1, Math.ceil((resetTs * 1000 - Date.now()) / 60_000))
              : 1;
          msg = signedIn
            ? `GitHub API rate limit reached. Try again in ~${mins} min.`
            : `Unauthenticated GitHub rate limit (60 req/hr) reached. Sign in with GitHub for 5,000 req/hr (resets in ~${mins} min).`;
        }
        throw new GitHubApiError(msg, res.status, url, { isRateLimited });
      }

      let data: T;
      if (opts.rawText) {
        data = res.body as unknown as T;
      } else if (!res.body) {
        data = null as unknown as T;
      } else {
        try {
          data = JSON.parse(res.body) as T;
        } catch {
          throw new GitHubApiError('Unexpected non-JSON response from GitHub API.', res.status, url);
        }
      }

      if (method === 'GET') {
        const isOversizedRaw = opts.rawText && typeof data === 'string' && data.length > MAX_CACHED_RAW_TEXT_BYTES;
        if (requestEpoch === this.cacheEpoch && !isOversizedRaw) {
          this.setCache(cacheKey, {
            etag: respHeaders.etag,
            headers: respHeaders.link ? { link: respHeaders.link } : undefined,
            data,
            fetchedAt: Date.now(),
          });
        }
      } else {
        // Mutating call: clear cached reads and bump epoch so in-flight reads cannot write stale data.
        this.clearCache();
      }

      return { data, status: res.status, headers: respHeaders, fromCache: false };
    };

    if (method === 'GET' && !opts.bypassCache) {
      const p = run().finally(() => {
        if (this.inFlight.get(cacheKey) === p) this.inFlight.delete(cacheKey);
      });
      this.inFlight.set(cacheKey, p);
      return p;
    }

    return run();
  }

  async paginate<T>(path: string, maxPages = 3): Promise<T[]> {
    const items: T[] = [];
    let url: string | null = path;
    let pages = 0;
    while (url && pages < maxPages) {
      const { data, headers } = await this.request<T[]>(url, { cacheTtlMs: 30_000 });
      if (Array.isArray(data)) items.push(...data);
      url = parseNextLink(headers.link);
      pages++;
    }
    return items;
  }

  // ---- Identity & User Repos ----

  async getViewer(): Promise<GitHubUser> {
    const { data } = await this.request<GitHubUser>('/user', { cacheTtlMs: 60_000 });
    return data;
  }

  async listUserRepos(page = 1, perPage = 50): Promise<GitHubRepo[]> {
    const { data } = await this.request<GitHubRepo[]>(
      `/user/repos?sort=pushed&direction=desc&affiliation=owner,collaborator,organization_member&per_page=${perPage}&page=${page}`,
      { cacheTtlMs: 60_000 }
    );
    return Array.isArray(data) ? data : [];
  }

  // ---- Repository Core ----

  async getRepo(owner: string, repo: string, bypassCache = false): Promise<GitHubRepo> {
    const { data } = await this.request<GitHubRepo>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
      cacheTtlMs: 60_000,
      bypassCache,
    });
    return data;
  }

  async getLanguages(owner: string, repo: string): Promise<Record<string, number>> {
    const { data } = await this.request<Record<string, number>>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/languages`,
      { cacheTtlMs: 300_000 }
    );
    return data || {};
  }

  async getReadme(owner: string, repo: string, ref?: string): Promise<string | null> {
    try {
      const qs = ref ? `?ref=${encodeURIComponent(ref)}` : '';
      const { data } = await this.request<string>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme${qs}`,
        { accept: 'application/vnd.github.raw+json', rawText: true, cacheTtlMs: 120_000 }
      );
      return data;
    } catch (err) {
      if (err instanceof GitHubApiError && err.isNotFound) return null;
      throw err;
    }
  }

  // ---- Stats (with graceful 202 handling) ----

  async getCommitActivity(owner: string, repo: string): Promise<{ status: number; weeks: GitHubWeeklyActivity[] }> {
    const res = await this.request<GitHubWeeklyActivity[] | null>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/stats/commit_activity`,
      { cacheTtlMs: 300_000, allow202: true }
    );
    if (res.status === 202 || !Array.isArray(res.data)) {
      return { status: res.status, weeks: [] };
    }
    return { status: res.status, weeks: res.data };
  }

  async getContributorsStats(owner: string, repo: string): Promise<{ status: number; contributors: GitHubContributorStat[] }> {
    const res = await this.request<GitHubContributorStat[] | null>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/stats/contributors`,
      { cacheTtlMs: 300_000, allow202: true }
    );
    if (res.status === 202 || !Array.isArray(res.data)) {
      return { status: res.status, contributors: [] };
    }
    return { status: res.status, contributors: res.data };
  }

  // ---- Branches, Tags, Commits, Compare ----

  async listBranches(owner: string, repo: string, perPage = 60): Promise<GitHubBranch[]> {
    const { data } = await this.request<GitHubBranch[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=${perPage}`,
      { cacheTtlMs: 45_000 }
    );
    return Array.isArray(data) ? data : [];
  }

  async listTags(owner: string, repo: string, perPage = 40): Promise<GitHubTag[]> {
    const { data } = await this.request<GitHubTag[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/tags?per_page=${perPage}`,
      { cacheTtlMs: 60_000 }
    );
    return Array.isArray(data) ? data : [];
  }

  async listCommits(
    owner: string,
    repo: string,
    opts: { sha?: string; perPage?: number; page?: number; path?: string; author?: string } = {}
  ): Promise<GitHubCommit[]> {
    const q = new URLSearchParams();
    q.set('per_page', String(opts.perPage ?? 40));
    if (opts.page) q.set('page', String(opts.page));
    if (opts.sha) q.set('sha', opts.sha);
    if (opts.path) q.set('path', opts.path);
    if (opts.author) q.set('author', opts.author);
    const { data } = await this.request<GitHubCommit[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?${q.toString()}`,
      { cacheTtlMs: 30_000 }
    );
    return Array.isArray(data) ? data : [];
  }

  async getCommit(owner: string, repo: string, sha: string): Promise<GitHubCommit> {
    const { data } = await this.request<GitHubCommit>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(sha)}`,
      { cacheTtlMs: 300_000 }
    );
    return data;
  }

  async compareRefs(owner: string, repo: string, base: string, head: string): Promise<GitHubCompareResult> {
    const { data } = await this.request<GitHubCompareResult>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/compare/${encodeRefPath(base)}...${encodeRefPath(head)}`,
      { cacheTtlMs: 45_000 }
    );
    return data;
  }

  // ---- Code / Tree ----

  async getRepoTree(owner: string, repo: string, ref: string): Promise<{ truncated: boolean; tree: GitHubTreeEntry[] }> {
    const { data } = await this.request<{ truncated: boolean; tree: GitHubTreeEntry[] }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
      { cacheTtlMs: 120_000 }
    );
    return { truncated: Boolean(data?.truncated), tree: Array.isArray(data?.tree) ? data.tree : [] };
  }

  async getFileWithSha(owner: string, repo: string, filePath: string, ref?: string): Promise<{ content: string; sha: string }> {
    const encodedPath = filePath.split('/').map((s) => encodeURIComponent(s)).join('/');
    const q = ref ? `?ref=${encodeURIComponent(ref)}` : '';
    const { data } = await this.request<{ content?: string; encoding?: string; size?: number; sha: string } | unknown[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}${q}`,
      { bypassCache: true }
    );
    if (!data || Array.isArray(data) || typeof data.sha !== 'string') {
      throw new Error('This path is a directory or unsupported file and cannot be edited inline.');
    }
    if (data.encoding === 'none' || (!data.content && Number(data.size || 0) > 1_000_000)) {
      throw new Error('This file is larger than 1 MB and cannot be edited inline via the GitHub Contents API.');
    }
    const content = data.content && data.encoding === 'base64' ? decodeBase64Utf8(data.content) : '';
    return { content, sha: data.sha };
  }

  async updateFileContent(
    owner: string,
    repo: string,
    filePath: string,
    input: { content: string; sha: string; message: string; branch: string }
  ): Promise<{ commitSha: string; newBlobSha: string }> {
    const encodedPath = filePath.split('/').map((s) => encodeURIComponent(s)).join('/');
    const b64 = encodeBase64Utf8(input.content);
    const { data } = await this.request<{ commit?: { sha?: string }; content?: { sha?: string } }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`,
      {
        method: 'PUT',
        body: {
          message: input.message,
          content: b64,
          ...(input.sha ? { sha: input.sha } : {}),
          branch: input.branch,
        },
      }
    );
    return {
      commitSha: data?.commit?.sha || '',
      newBlobSha: data?.content?.sha || input.sha,
    };
  }

  async deleteFileContent(
    owner: string,
    repo: string,
    filePath: string,
    input: { sha: string; message: string; branch: string }
  ): Promise<void> {
    const encodedPath = filePath.split('/').map((s) => encodeURIComponent(s)).join('/');
    await this.request(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`,
      {
        method: 'DELETE',
        body: {
          message: input.message,
          sha: input.sha,
          branch: input.branch,
        },
      }
    );
  }

  async createBranch(owner: string, repo: string, branchName: string, fromSha: string): Promise<void> {
    await this.request(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/refs`,
      {
        method: 'POST',
        body: {
          ref: `refs/heads/${branchName}`,
          sha: fromSha,
        },
      }
    );
  }

  async getRawFile(owner: string, repo: string, filePath: string, ref?: string): Promise<string> {
    const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
    const qs = ref ? `?ref=${encodeURIComponent(ref)}` : '';
    const { data } = await this.request<string>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}${qs}`,
      { accept: 'application/vnd.github.raw+json', rawText: true, cacheTtlMs: 120_000 }
    );
    return data;
  }

  /**
   * Fetches a relative image file from the repository as a CSP-safe data URL
   * (`data:image/...;base64,...`) so README/Markdown images render inside Taro's
   * `img-src data: blob:` sandbox.
   */
  async getRepoImageDataUrl(
    owner: string,
    repo: string,
    filePath: string,
    ref?: string,
    baseDir?: string
  ): Promise<string | null> {
    const clean = resolveRepoRelativePath(filePath, baseDir);
    if (!clean) return null;
    const ext = (clean.split('.').pop() || '').toLowerCase();
    const mime =
      ext === 'png' ? 'image/png'
        : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
          : ext === 'gif' ? 'image/gif'
            : ext === 'webp' ? 'image/webp'
              : ext === 'ico' ? 'image/x-icon'
                : ext === 'svg' ? 'image/svg+xml'
                  : null;
    if (!mime) return null;
    try {
      const encodedPath = clean.split('/').map(encodeURIComponent).join('/');
      const qs = ref ? `?ref=${encodeURIComponent(ref)}` : '';
      const { data } = await this.request<{ content?: string; encoding?: string; size?: number }>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}${qs}`,
        { cacheTtlMs: 300_000 }
      );
      if (!data || data.encoding !== 'base64' || !data.content || (data.size && data.size > 1_000_000)) {
        return null;
      }
      const cleanB64 = data.content.replace(/\s+/g, '');
      if (!/^[A-Za-z0-9+/=]+$/.test(cleanB64)) return null;
      if (mime === 'image/svg+xml') {
        const decodedSvg = decodeBase64Utf8(cleanB64);
        if (!isSafeInlineSvg(decodedSvg)) return null;
      }
      return `data:${mime};base64,${cleanB64}`;
    } catch {
      return null;
    }
  }

  // ---- Issues, PRs, Comments, Labels, Milestones, Releases ----

  async listIssues(
    owner: string,
    repo: string,
    opts: {
      state?: 'open' | 'closed' | 'all';
      labels?: string;
      sort?: 'created' | 'updated' | 'comments';
      direction?: 'asc' | 'desc';
      perPage?: number;
      page?: number;
    } = {}
  ): Promise<GitHubIssue[]> {
    const q = new URLSearchParams();
    q.set('state', opts.state || 'open');
    q.set('per_page', String(opts.perPage ?? 50));
    if (opts.page) q.set('page', String(opts.page));
    if (opts.labels) q.set('labels', opts.labels);
    if (opts.sort) q.set('sort', opts.sort);
    if (opts.direction) q.set('direction', opts.direction);
    const { data } = await this.request<GitHubIssue[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?${q.toString()}`,
      { cacheTtlMs: 25_000 }
    );
    return Array.isArray(data) ? data : [];
  }

  async getIssue(owner: string, repo: string, number: number): Promise<GitHubIssue> {
    const { data } = await this.request<GitHubIssue>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${number}`,
      { cacheTtlMs: 20_000 }
    );
    return data;
  }

  async listIssueComments(owner: string, repo: string, number: number, perPage = 100): Promise<GitHubComment[]> {
    const { data } = await this.request<GitHubComment[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${number}/comments?per_page=${perPage}`,
      { cacheTtlMs: 20_000 }
    );
    return Array.isArray(data) ? data : [];
  }

  async createIssue(
    owner: string,
    repo: string,
    input: { title: string; body?: string; labels?: string[] }
  ): Promise<GitHubIssue> {
    const { data } = await this.request<GitHubIssue>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues`,
      {
        method: 'POST',
        body: {
          title: input.title,
          ...(input.body ? { body: input.body } : {}),
          ...(input.labels && input.labels.length ? { labels: input.labels } : {}),
        },
      }
    );
    return data;
  }

  async updateIssueState(owner: string, repo: string, number: number, state: 'open' | 'closed'): Promise<GitHubIssue> {
    return this.updateIssue(owner, repo, number, { state });
  }

  async updateIssue(
    owner: string,
    repo: string,
    number: number,
    patch: {
      title?: string;
      body?: string;
      state?: 'open' | 'closed';
      labels?: string[];
      assignees?: string[];
      milestone?: number | null;
    }
  ): Promise<GitHubIssue> {
    const { data } = await this.request<GitHubIssue>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${number}`,
      { method: 'PATCH', body: patch }
    );
    return data;
  }

  async listAssignees(owner: string, repo: string): Promise<Array<{ login: string }>> {
    try {
      const { data } = await this.request<Array<{ login: string }>>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/assignees?per_page=50`,
        { cacheTtlMs: 120_000 }
      );
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  async addComment(owner: string, repo: string, number: number, body: string): Promise<GitHubComment> {
    const { data } = await this.request<GitHubComment>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${number}/comments`,
      { method: 'POST', body: { body } }
    );
    return data;
  }

  async listLabels(owner: string, repo: string): Promise<GitHubLabel[]> {
    const { data } = await this.request<GitHubLabel[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/labels?per_page=100`,
      { cacheTtlMs: 120_000 }
    );
    return Array.isArray(data) ? data : [];
  }

  async listPullRequests(
    owner: string,
    repo: string,
    opts: { state?: 'open' | 'closed' | 'all'; perPage?: number; page?: number } = {}
  ): Promise<GitHubPullRequest[]> {
    const q = new URLSearchParams();
    q.set('state', opts.state || 'open');
    q.set('sort', 'updated');
    q.set('direction', 'desc');
    q.set('per_page', String(opts.perPage ?? 40));
    if (opts.page) q.set('page', String(opts.page));
    const { data } = await this.request<GitHubPullRequest[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls?${q.toString()}`,
      { cacheTtlMs: 25_000 }
    );
    return Array.isArray(data) ? data : [];
  }

  async getPullRequest(owner: string, repo: string, number: number): Promise<GitHubPullRequest> {
    const { data } = await this.request<GitHubPullRequest>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}`,
      { cacheTtlMs: 20_000 }
    );
    return data;
  }

  async listPullRequestFiles(owner: string, repo: string, number: number): Promise<GitHubDiffFile[]> {
    const { data } = await this.request<GitHubDiffFile[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/files?per_page=60`,
      { cacheTtlMs: 45_000 }
    );
    return Array.isArray(data) ? data : [];
  }

  async createPullRequest(
    owner: string,
    repo: string,
    input: { title: string; head: string; base: string; body?: string; draft?: boolean }
  ): Promise<GitHubPullRequest> {
    const { data } = await this.request<GitHubPullRequest>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`,
      {
        method: 'POST',
        body: {
          title: input.title,
          head: input.head,
          base: input.base,
          ...(input.body ? { body: input.body } : {}),
          ...(input.draft ? { draft: true } : {}),
        },
      }
    );
    return data;
  }

  async listPullRequestReviewComments(
    owner: string,
    repo: string,
    number: number
  ): Promise<GitHubPullRequestReviewComment[]> {
    try {
      const { data } = await this.request<GitHubPullRequestReviewComment[]>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/comments?per_page=80`,
        { cacheTtlMs: 25_000 }
      );
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  async createPullRequestReviewComment(
    owner: string,
    repo: string,
    number: number,
    input: { body: string; commitId: string; path: string; line: number; side?: 'LEFT' | 'RIGHT' }
  ): Promise<GitHubPullRequestReviewComment> {
    const { data } = await this.request<GitHubPullRequestReviewComment>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/comments`,
      {
        method: 'POST',
        body: {
          body: input.body,
          commit_id: input.commitId,
          path: input.path,
          line: input.line,
          side: input.side || 'RIGHT',
        },
      }
    );
    return data;
  }

  async replyToPullRequestReviewComment(
    owner: string,
    repo: string,
    number: number,
    commentId: number,
    body: string
  ): Promise<GitHubPullRequestReviewComment> {
    const { data } = await this.request<GitHubPullRequestReviewComment>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/comments/${commentId}/replies`,
      { method: 'POST', body: { body } }
    );
    return data;
  }

  async listPullRequestReviews(owner: string, repo: string, number: number): Promise<GitHubPullRequestReview[]> {
    try {
      const { data } = await this.request<GitHubPullRequestReview[]>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/reviews?per_page=30`,
        { cacheTtlMs: 25_000 }
      );
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  async submitPullRequestReview(
    owner: string,
    repo: string,
    number: number,
    input: { event: 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT'; body?: string }
  ): Promise<GitHubPullRequestReview> {
    const { data } = await this.request<GitHubPullRequestReview>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/reviews`,
      {
        method: 'POST',
        body: {
          event: input.event,
          ...(input.body?.trim() ? { body: input.body.trim() } : {}),
        },
      }
    );
    return data;
  }

  async mergePullRequest(
    owner: string,
    repo: string,
    number: number,
    input: { mergeMethod: 'merge' | 'squash' | 'rebase'; commitTitle?: string }
  ): Promise<{ sha: string; merged: boolean; message: string }> {
    const { data } = await this.request<{ sha: string; merged: boolean; message: string }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/merge`,
      {
        method: 'PUT',
        body: {
          merge_method: input.mergeMethod,
          ...(input.commitTitle?.trim() ? { commit_title: input.commitTitle.trim() } : {}),
        },
      }
    );
    return data;
  }

  async listCheckRuns(owner: string, repo: string, ref: string): Promise<GitHubCheckRun[]> {
    try {
      const { data } = await this.request<{ check_runs: GitHubCheckRun[] }>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(ref)}/check-runs?per_page=40`,
        { cacheTtlMs: 25_000 }
      );
      return Array.isArray(data?.check_runs) ? data.check_runs : [];
    } catch {
      return [];
    }
  }

  async listMilestones(owner: string, repo: string, state: 'open' | 'closed' | 'all' = 'open'): Promise<GitHubMilestone[]> {
    const { data } = await this.request<GitHubMilestone[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/milestones?state=${state}&per_page=50`,
      { cacheTtlMs: 60_000 }
    );
    return Array.isArray(data) ? data : [];
  }

  async listReleases(owner: string, repo: string, perPage = 20): Promise<GitHubRelease[]> {
    const { data } = await this.request<GitHubRelease[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases?per_page=${perPage}`,
      { cacheTtlMs: 60_000 }
    );
    return Array.isArray(data) ? data : [];
  }

  // ---- Actions / CI ----

  async listWorkflowRuns(owner: string, repo: string, opts: { branch?: string; perPage?: number } = {}): Promise<GitHubWorkflowRun[]> {
    const q = new URLSearchParams();
    q.set('per_page', String(opts.perPage ?? 25));
    if (opts.branch) q.set('branch', opts.branch);
    const { data } = await this.request<{ workflow_runs: GitHubWorkflowRun[] }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs?${q.toString()}`,
      { cacheTtlMs: 25_000 }
    );
    return Array.isArray(data?.workflow_runs) ? data.workflow_runs : [];
  }

  async listWorkflowRunJobs(owner: string, repo: string, runId: number): Promise<GitHubWorkflowJob[]> {
    const { data } = await this.request<{ jobs: GitHubWorkflowJob[] }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs/${runId}/jobs?per_page=40`,
      { cacheTtlMs: 25_000 }
    );
    return Array.isArray(data?.jobs) ? data.jobs : [];
  }

  async rerunFailedJobs(owner: string, repo: string, runId: number): Promise<void> {
    await this.request(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs/${runId}/rerun-failed-jobs`,
      { method: 'POST', rawText: true }
    );
  }

  async getWorkflowJobLogs(owner: string, repo: string, jobId: number): Promise<string> {
    // GitHub responds with a 302 redirect to a signed blob URL that rarely sends CORS headers,
    // so route through Taro's stateless relay (which strips Authorization on cross-origin redirect).
    const { data } = await this.request<string>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/jobs/${jobId}/logs`,
      { rawText: true, mode: 'relay', cacheTtlMs: 60_000 }
    );
    return typeof data === 'string' ? data : '';
  }

  async listWorkflows(owner: string, repo: string): Promise<GitHubWorkflow[]> {
    try {
      const { data } = await this.request<{ workflows: GitHubWorkflow[] }>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows?per_page=40`,
        { cacheTtlMs: 60_000 }
      );
      return Array.isArray(data?.workflows) ? data.workflows.filter((w) => w.state === 'active') : [];
    } catch {
      return [];
    }
  }

  async dispatchWorkflow(
    owner: string,
    repo: string,
    workflowId: number,
    ref: string,
    inputs?: Record<string, string>
  ): Promise<void> {
    await this.request(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${workflowId}/dispatches`,
      {
        method: 'POST',
        rawText: true,
        body: {
          ref,
          ...(inputs && Object.keys(inputs).length ? { inputs } : {}),
        },
      }
    );
  }

  // ---- Search ----

  async searchIssues(query: string, perPage = 25): Promise<{ totalCount: number; items: GitHubIssue[] }> {
    const q = new URLSearchParams();
    q.set('q', query);
    q.set('sort', 'updated');
    q.set('order', 'desc');
    q.set('per_page', String(Math.min(50, Math.max(1, perPage))));
    const { data } = await this.request<{ total_count: number; items: GitHubIssue[] }>(
      `/search/issues?${q.toString()}`,
      { cacheTtlMs: 30_000 }
    );
    return {
      totalCount: Number(data?.total_count || 0),
      items: Array.isArray(data?.items) ? data.items : [],
    };
  }

  async searchCode(
    owner: string,
    repo: string,
    query: string,
    perPage = 20
  ): Promise<{
    totalCount: number;
    items: Array<{
      name: string;
      path: string;
      html_url: string;
      text_matches?: Array<{ fragment: string; matches?: Array<{ text: string; indices: [number, number] }> }>;
    }>;
  }> {
    const q = new URLSearchParams();
    q.set('q', `${query.trim()} repo:${owner}/${repo}`);
    q.set('per_page', String(Math.min(30, Math.max(1, perPage))));
    const { data } = await this.request<{
      total_count: number;
      items: Array<{
        name: string;
        path: string;
        html_url: string;
        text_matches?: Array<{ fragment: string; matches?: Array<{ text: string; indices: [number, number] }> }>;
      }>;
    }>(`/search/code?${q.toString()}`, {
      accept: 'application/vnd.github.text-match+json',
      cacheTtlMs: 30_000,
    });
    return {
      totalCount: Number(data?.total_count || 0),
      items: Array.isArray(data?.items) ? data.items : [],
    };
  }

  async searchCommits(
    owner: string,
    repo: string,
    query: string,
    perPage = 20
  ): Promise<{ totalCount: number; items: GitHubCommit[] }> {
    const q = new URLSearchParams();
    q.set('q', `${query.trim()} repo:${owner}/${repo}`);
    q.set('per_page', String(Math.min(30, Math.max(1, perPage))));
    const { data } = await this.request<{ total_count: number; items: GitHubCommit[] }>(
      `/search/commits?${q.toString()}`,
      { cacheTtlMs: 30_000 }
    );
    return {
      totalCount: Number(data?.total_count || 0),
      items: Array.isArray(data?.items) ? data.items : [],
    };
  }

  async searchRepositories(query: string, perPage = 15): Promise<GitHubRepo[]> {
    const q = new URLSearchParams();
    q.set('q', query.trim());
    q.set('per_page', String(Math.min(30, Math.max(1, perPage))));
    const { data } = await this.request<{ items: GitHubRepo[] }>(
      `/search/repositories?${q.toString()}`,
      { cacheTtlMs: 30_000 }
    );
    return Array.isArray(data?.items) ? data.items : [];
  }
}
