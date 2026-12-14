import type { TaroPluginSdk } from '../../../sdk/index';
import type { GitHubCommit, GitHubIssue, GitHubRepo, RepoItemConfig } from './types';
import { firstLine, repoFullName } from './utils';

/**
 * Shared-workspace privacy boundary for GitHub repositories.
 *
 * Rules:
 * 1. Every workspace member authenticates with their own personal GitHub token
 *    (stored encrypted in their personal workspace, never shared).
 * 2. When a repository is private (`repo.private === true`) OR when we do not
 *    yet know its visibility in a shared workspace, NEVER write repository
 *    content (descriptions, issue titles, commit messages, PRs, code, stats)
 *    into shared workspace Yjs fields (`item.setData`, `item.setSearchText`,
 *    `item.setSummary`, or `storage.workspace`).
 * 3. In a personal workspace (`isPersonalWorkspace === true`), only that single
 *    user can ever see the workspace, so indexing and summary snapshots are safe.
 */

export const STORAGE_PRIVATE_SYNC_PREFIX = 'github_priv_sync_v1:';

export function privateSyncOptInKey(workspaceId: string, owner: string, repo: string): string {
  return `${STORAGE_PRIVATE_SYNC_PREFIX}${workspaceId}:${owner}/${repo}`.toLowerCase();
}

/**
 * Per-user private workspace sync opt-in stored strictly in `taro.storage.user`
 * so workspace collaborators without GitHub access can never flip it to exfiltrate
 * another member's private repository data into shared Task Lists or Calendars.
 */
export async function getUserPrivateWorkspaceSyncOptIn(
  taro: Pick<TaroPluginSdk, 'context' | 'storage'>,
  owner: string,
  repo: string
): Promise<boolean> {
  try {
    const val = await taro.storage.user.get<boolean>(
      privateSyncOptInKey(taro.context.workspaceId, owner, repo)
    );
    return val === true;
  } catch {
    return false;
  }
}

export async function setUserPrivateWorkspaceSyncOptIn(
  taro: Pick<TaroPluginSdk, 'context' | 'storage'>,
  owner: string,
  repo: string,
  enabled: boolean
): Promise<void> {
  const key = privateSyncOptInKey(taro.context.workspaceId, owner, repo);
  if (enabled) {
    await taro.storage.user.set(key, true);
  } else {
    await taro.storage.user.delete(key);
  }
}

export function canPersistRepoContentInItemDoc(repo: Pick<GitHubRepo, 'private'>, isPersonalWorkspace: boolean): boolean {
  if (isPersonalWorkspace) return true;
  return !repo.private;
}

export function buildSafeItemConfigPatch(
  repo: GitHubRepo,
  isPersonalWorkspace: boolean
): Partial<RepoItemConfig> {
  const allowContent = canPersistRepoContentInItemDoc(repo, isPersonalWorkspace);
  return {
    owner: repo.owner.login,
    repo: repo.name,
    isPrivateHint: repo.private,
    publicSnapshot: allowContent
      ? {
          description: (repo.description || '').slice(0, 200),
          stars: repo.stargazers_count,
          forks: repo.forks_count,
          openIssues: repo.open_issues_count,
          defaultBranch: repo.default_branch,
          language: repo.language,
          updatedAt: repo.updated_at,
        }
      : null,
  };
}

export function buildSafeItemSummary(
  repo: GitHubRepo,
  isPersonalWorkspace: boolean,
  openPrCount?: number
): string {
  const slug = repo.full_name;
  if (!canPersistRepoContentInItemDoc(repo, isPersonalWorkspace)) {
    return `Private GitHub repository: ${slug} (sign in with GitHub to view)`;
  }
  const bits: string[] = [slug];
  if (repo.language) bits.push(repo.language);
  bits.push(`${repo.stargazers_count} stars`);
  if (typeof openPrCount === 'number') {
    const pureIssues = Math.max(0, repo.open_issues_count - openPrCount);
    bits.push(`${pureIssues} issues`, `${openPrCount} PRs`);
  } else {
    bits.push(`${repo.open_issues_count} open`);
  }
  return bits.join(' · ').slice(0, 240);
}

export function buildSafeItemSearchText(
  repo: GitHubRepo,
  isPersonalWorkspace: boolean,
  issues: GitHubIssue[] = [],
  commits: GitHubCommit[] = []
): string {
  const slug = repo.full_name;
  if (!canPersistRepoContentInItemDoc(repo, isPersonalWorkspace)) {
    // Only index the repository pointer so Cmd/Ctrl+K can locate the item
    // without leaking any private titles, descriptions, or commit messages.
    return `github repository private ${slug} ${repo.owner.login} ${repo.name}`;
  }
  const lines: string[] = [
    `GitHub ${slug}`,
    repo.description || '',
    repo.language || '',
    (repo.topics || []).join(' '),
  ];
  for (const iss of issues.slice(0, 80)) {
    lines.push(`#${iss.number} ${iss.title}`);
  }
  for (const c of commits.slice(0, 60)) {
    lines.push(`${c.sha.slice(0, 7)} ${firstLine(c.commit.message)}`);
  }
  return lines.filter(Boolean).join('\n').slice(0, 38_000);
}

export function buildPrivateRepoFallbackSummary(owner: string, repo: string): string {
  return `Private GitHub repository: ${repoFullName(owner, repo)} (sign in with GitHub to view)`;
}

export function buildPrivateRepoSyncWarning(fullName: string, targetLabel: string): string {
  return (
    `${fullName} is a private GitHub repository. Continuing will copy repository content into ` +
    `this shared workspace's ${targetLabel}, where other members who can view that item will be able to see it. Continue?`
  );
}

/**
 * Centralised shared-workspace privacy gate for any export of private repository
 * data (issues, PRs, commits, source files, changelogs, milestones, metrics)
 * into a shared Taro Task List, Calendar, Note, Board, or Spreadsheet.
 */
export async function confirmPrivateWorkspaceExport(
  taro: Pick<TaroPluginSdk, 'context' | 'ui'>,
  opts: {
    isPrivate: boolean;
    fullName: string;
    targetLabel: string;
    allowOptIn?: boolean;
    interactive?: boolean;
  }
): Promise<boolean> {
  if (!opts.isPrivate) return true;
  if (taro.context.isPersonalWorkspace) return true;
  if (opts.allowOptIn) return true;
  if (opts.interactive === false) return false;
  return taro.ui.confirm(buildPrivateRepoSyncWarning(opts.fullName, opts.targetLabel));
}
