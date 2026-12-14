export type RepoTabId = 'overview' | 'graph' | 'branches' | 'code' | 'issues' | 'prs' | 'actions' | 'search';
export type EmbedLensId = 'overview' | 'commits' | 'prs' | 'issues' | 'actions';

/**
 * Stored in the custom item's encrypted Yjs `data` map.
 * IMPORTANT (shared workspace privacy):
 * Never store private repository content (issue titles, commits, code, stats)
 * here. Only store the repo pointer, display preferences, and public-only
 * summary snapshots when `isPrivateHint === false`.
 */
export interface RepoItemConfig {
  owner: string;
  repo: string;
  defaultTab?: RepoTabId;
  embedLens?: EmbedLensId;
  embedBranch?: string;
  branch?: string;
  /** Hint cached from the last fetch; true prevents writing any content to shared Yjs. */
  isPrivateHint?: boolean;
  /** Explicit per-item opt-in to copy private repo issues into a shared Task List/Calendar. */
  allowPrivateWorkspaceSync?: boolean;
  /** Lightweight summary ONLY populated for public repos (`private === false`). */
  publicSnapshot?: {
    description: string;
    stars: number;
    forks: number;
    openIssues: number;
    defaultBranch: string;
    language: string | null;
    updatedAt: string;
  } | null;
}

export interface GitHubUser {
  login: string;
  name?: string | null;
  html_url: string;
  public_repos?: number;
  total_private_repos?: number;
}

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  archived: boolean;
  fork: boolean;
  description: string | null;
  html_url: string;
  clone_url: string;
  ssh_url?: string;
  homepage?: string | null;
  default_branch: string;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  watchers_count: number;
  subscribers_count?: number;
  open_issues_count: number;
  size: number;
  license?: { spdx_id?: string; name?: string } | null;
  topics?: string[];
  pushed_at: string;
  updated_at: string;
  created_at: string;
  owner: { login: string; type?: string };
  permissions?: { admin?: boolean; push?: boolean; pull?: boolean };
}

export interface GitHubBranch {
  name: string;
  protected: boolean;
  commit: { sha: string; url?: string };
}

export interface GitHubTag {
  name: string;
  commit: { sha: string };
}

export interface GitHubCommit {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author: { name: string; email?: string; date: string };
    committer?: { name: string; date: string };
    verification?: { verified: boolean; reason?: string };
  };
  author?: { login: string } | null;
  committer?: { login: string } | null;
  parents: Array<{ sha: string }>;
  stats?: { total: number; additions: number; deletions: number };
  files?: GitHubDiffFile[];
}

export interface GitHubDiffFile {
  filename: string;
  previous_filename?: string;
  status: 'added' | 'removed' | 'modified' | 'renamed' | 'copied' | 'changed' | 'unchanged' | string;
  additions: number;
  deletions: number;
  changes: number;
  patch?: string;
  blob_url?: string;
}

export interface GitHubCompareResult {
  status: string;
  ahead_by: number;
  behind_by: number;
  total_commits: number;
  html_url: string;
  commits: GitHubCommit[];
  files?: GitHubDiffFile[];
}

export interface GitHubLabel {
  id?: number;
  name: string;
  color: string;
  description?: string | null;
}

export interface GitHubMilestone {
  id: number;
  number: number;
  title: string;
  description: string | null;
  state: 'open' | 'closed';
  open_issues: number;
  closed_issues: number;
  due_on: string | null;
  html_url: string;
  updated_at: string;
}

export interface GitHubRelease {
  id: number;
  tag_name: string;
  name: string | null;
  body: string | null;
  draft: boolean;
  prerelease: boolean;
  published_at: string | null;
  created_at: string;
  html_url: string;
  author?: { login: string } | null;
}

export interface GitHubIssue {
  id: number;
  number: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  state_reason?: string | null;
  html_url: string;
  repository_url?: string;
  user?: { login: string } | null;
  assignee?: { login: string } | null;
  assignees?: Array<{ login: string }>;
  labels: GitHubLabel[];
  milestone?: GitHubMilestone | null;
  comments: number;
  created_at: string;
  updated_at: string;
  closed_at?: string | null;
  draft?: boolean;
  pull_request?: { url?: string; html_url?: string; merged_at?: string | null };
}

export interface GitHubPullRequest {
  id: number;
  number: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  draft: boolean;
  merged?: boolean;
  merged_at?: string | null;
  mergeable?: boolean | null;
  mergeable_state?: string;
  html_url: string;
  user?: { login: string } | null;
  assignees?: Array<{ login: string }>;
  requested_reviewers?: Array<{ login: string }>;
  labels: GitHubLabel[];
  milestone?: GitHubMilestone | null;
  comments?: number;
  review_comments?: number;
  commits?: number;
  additions?: number;
  deletions?: number;
  changed_files?: number;
  head: { ref: string; sha: string; label?: string };
  base: { ref: string; sha: string; label?: string };
  created_at: string;
  updated_at: string;
}

export interface GitHubComment {
  id: number;
  body: string;
  html_url: string;
  user?: { login: string } | null;
  created_at: string;
  updated_at: string;
}

export interface GitHubTreeEntry {
  path: string;
  mode: string;
  type: 'blob' | 'tree' | 'commit';
  sha: string;
  size?: number;
}

export interface GitHubWorkflowRun {
  id: number;
  name: string | null;
  display_title?: string;
  head_branch: string | null;
  head_sha: string;
  event: string;
  status: string;
  conclusion: string | null;
  html_url: string;
  run_number: number;
  created_at: string;
  updated_at: string;
  run_started_at?: string;
  actor?: { login: string } | null;
}

export interface GitHubWorkflowJob {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  html_url?: string;
  steps?: Array<{
    name: string;
    status: string;
    conclusion: string | null;
    number: number;
  }>;
}

export interface GitHubCheckRun {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  html_url?: string;
}

export interface GitHubWeeklyActivity {
  total: number;
  week: number;
  days: number[];
}

export interface GitHubContributorStat {
  total: number;
  author: { login: string } | null;
  weeks: Array<{ w: number; a: number; d: number; c: number }>;
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  reset: number;
  updatedAt: number;
}

export interface SyncTaskRecord {
  taskId: string;
  listId: string;
  repo: string;
  number: number;
  isPr: boolean;
  state: 'open' | 'closed';
  updatedAt: string;
}

export interface SyncCalendarRecord {
  eventId: string;
  calendarId: string;
  sourceId: string;
  repo: string;
  kind: 'milestone' | 'release';
  key: string;
}

export interface GitHubPullRequestReview {
  id: number;
  state: 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED' | 'PENDING' | string;
  body: string | null;
  user?: { login: string } | null;
  submitted_at?: string;
  html_url?: string;
}

export interface GitHubPullRequestReviewComment {
  id: number;
  path: string;
  line?: number | null;
  original_line?: number | null;
  side?: 'LEFT' | 'RIGHT' | string;
  body: string;
  user?: { login: string } | null;
  created_at: string;
  html_url: string;
  in_reply_to_id?: number;
  diff_hunk?: string;
}

export interface GitHubWorkflow {
  id: number;
  name: string;
  path: string;
  state: string;
  html_url: string;
}

export interface WarmRepoCache {
  savedAt: number;
  repo: GitHubRepo;
  languages?: Record<string, number>;
  branches?: GitHubBranch[];
  runs?: GitHubWorkflowRun[];
  latestCommits?: GitHubCommit[];
  readme?: string | null;
  etags?: Record<string, string>;
}

export interface InboxCache {
  updatedAt: string;
  login: string;
  reviews: GitHubIssue[];
  assigned: GitHubIssue[];
  myPrs: GitHubIssue[];
}
