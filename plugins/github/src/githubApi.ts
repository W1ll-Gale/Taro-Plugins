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
  GitHubRelease,
  GitHubRepo,
  GitHubTag,
  GitHubTreeEntry,
  GitHubUser,
  GitHubWeeklyActivity,
  GitHubWorkflowJob,
  GitHubWorkflowRun,
  RateLimitInfo,
} from './types';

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
  data: T;
  fetchedAt: number;
}

export class GitHubApiError extends Error {
  status: number;
  url: string;
  isAuthError: boolean;
  isNotFound: boolean;
  isRateLimited: boolean;

  constructor(message: string, status: number, url: string) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.url = url;
    this.isAuthError = status === 401;
    this.isNotFound = status === 404;
    this.isRateLimited = status === 403 || status === 429;
  }
}

export function parseNextLink(linkHeader?: string): string | null {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(',')) {
    const match = /<([^>]+)>;\s*rel="next"/i.exec(part.trim());
    if (match) return match[1];
  }
  return null;
}

export class GitHubClient {
  private cache = new Map<string, CacheEntry<unknown>>();
  private rateLimit: RateLimitInfo | null = null;
  private maxCacheEntries = 180;

  constructor(private taro: TaroPluginSdk) {}

  getRateLimit(): RateLimitInfo | null {
    return this.rateLimit;
  }

  clearCache(): void {
    this.cache.clear();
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

  async hasToken(): Promise<boolean> {
    return this.taro.config.hasSecret(GITHUB_SECRET_KEY);
  }

  async getOAuthClientId(): Promise<string> {
    const ws = await this.taro.config.getWorkspace();
    const user = await this.taro.config.getUser();
    const configured = String(user.oauth_client_id || ws.oauth_client_id || DEFAULT_GITHUB_OAUTH_CLIENT_ID).trim();
    return configured;
  }

  private updateRateLimit(headers: Record<string, string>): void {
    const remaining = Number(headers['x-ratelimit-remaining'] ?? headers['x-rate-limit-remaining']);
    const limit = Number(headers['x-ratelimit-limit'] ?? headers['x-rate-limit-limit']);
    const reset = Number(headers['x-ratelimit-reset'] ?? headers['x-rate-limit-reset']);
    if (Number.isFinite(remaining) && Number.isFinite(limit) && limit > 0) {
      this.rateLimit = {
        limit,
        remaining,
        reset: Number.isFinite(reset) ? reset : 0,
        updatedAt: Date.now(),
      };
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
    } = {}
  ): Promise<{ data: T; status: number; headers: Record<string, string>; fromCache: boolean }> {
    const method = opts.method || 'GET';
    const url = /^https:\/\//i.test(pathOrUrl) ? pathOrUrl : `${GITHUB_API_BASE}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
    const cacheKey = `${opts.accept || 'json'}:${url}`;
    const existing = method === 'GET' ? (this.cache.get(cacheKey) as CacheEntry<T> | undefined) : undefined;

    if (
      method === 'GET' &&
      !opts.bypassCache &&
      existing &&
      opts.cacheTtlMs &&
      Date.now() - existing.fetchedAt < opts.cacheTtlMs
    ) {
      return { data: existing.data, status: 200, headers: {}, fromCache: true };
    }

    const signedIn = await this.hasToken();
    const headers: Record<string, string> = {
      Accept: opts.accept || 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (signedIn) {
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
      mode: 'auto',
    });

    this.updateRateLimit(res.headers || {});

    if (res.status === 304 && existing) {
      existing.fetchedAt = Date.now();
      return { data: existing.data, status: 304, headers: res.headers || {}, fromCache: true };
    }

    if (res.status === 202 && opts.allow202) {
      return { data: null as unknown as T, status: 202, headers: res.headers || {}, fromCache: false };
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
      if (res.status === 401) {
        msg = 'GitHub token is invalid or expired. Sign in again in GitHub settings.';
      } else if (res.status === 403 && this.rateLimit && this.rateLimit.remaining === 0) {
        const mins = Math.max(1, Math.ceil((this.rateLimit.reset * 1000 - Date.now()) / 60_000));
        msg = signedIn
          ? `GitHub API rate limit reached. Resets in ~${mins} min.`
          : `Unauthenticated GitHub rate limit (60 req/hr) reached. Sign in with GitHub for 5,000 req/hr (resets in ~${mins} min).`;
      }
      throw new GitHubApiError(msg, res.status, url);
    }

    const data = opts.rawText
      ? (res.body as unknown as T)
      : (res.body ? (JSON.parse(res.body) as T) : (null as unknown as T));

    if (method === 'GET') {
      this.setCache(cacheKey, {
        etag: res.headers?.etag,
        data,
        fetchedAt: Date.now(),
      });
    } else {
      // Mutating call: clear cached reads so UI reflects fresh server state.
      this.clearCache();
    }

    return { data, status: res.status, headers: res.headers || {}, fromCache: false };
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
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`,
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
  async getRepoImageDataUrl(owner: string, repo: string, filePath: string, ref?: string): Promise<string | null> {
    const clean = filePath.replace(/^\.?\//, '').split(/[?#]/)[0];
    if (!clean || clean.includes('..')) return null;
    const ext = (clean.split('.').pop() || '').toLowerCase();
    const mime =
      ext === 'png' ? 'image/png'
        : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
          : ext === 'gif' ? 'image/gif'
            : ext === 'webp' ? 'image/webp'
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
      return `data:${mime};base64,${data.content.replace(/\s+/g, '')}`;
    } catch {
      return null;
    }
  }

  // ---- Issues, PRs, Comments, Labels, Milestones, Releases ----

  async listIssues(
    owner: string,
    repo: string,
    opts: { state?: 'open' | 'closed' | 'all'; labels?: string; perPage?: number; page?: number } = {}
  ): Promise<GitHubIssue[]> {
    const q = new URLSearchParams();
    q.set('state', opts.state || 'open');
    q.set('per_page', String(opts.perPage ?? 50));
    if (opts.page) q.set('page', String(opts.page));
    if (opts.labels) q.set('labels', opts.labels);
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

  async listIssueComments(owner: string, repo: string, number: number, perPage = 40): Promise<GitHubComment[]> {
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
    const { data } = await this.request<GitHubIssue>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${number}`,
      { method: 'PATCH', body: { state } }
    );
    return data;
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
