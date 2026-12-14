import type { TaroPluginSdk } from '../../../sdk/index';
import { mountGitHubAuthPanel } from './authUi';
import { GitHubApiError, GitHubClient } from './githubApi';
import { confirmPrivateWorkspaceExport } from './privacy';
import {
  listWorkspaceRepoItems,
  refreshPersonalInbox,
  STORAGE_INBOX_CACHE_KEY,
  syncIssueToTaskList,
  type WorkspaceRepoEntry,
} from './sync';
import type { GitHubIssue, GitHubRepo, InboxCache } from './types';
import {
  escapeHtml,
  formatCompactNumber,
  isSafeHttpsUrl,
  parseRepoSpec,
  relativeTime,
  renderCiDot,
  renderGitHubMarkSvg,
  repoFromApiUrl,
  runWithConcurrency,
} from './utils';

type WidgetTab = 'repos' | 'reviews' | 'assigned' | 'myPrs';

interface RepoPulseRow {
  entry: WorkspaceRepoEntry;
  live: GitHubRepo | null;
  noAccess: boolean;
  latestCi: string | null;
}

const CLEANUP_KEY = '__ghWidgetCleanup';

export async function mountWidgetView(root: HTMLElement, taro: TaroPluginSdk, gh: GitHubClient): Promise<void> {
  const rootAny = root as HTMLElement & { [CLEANUP_KEY]?: () => void };
  rootAny[CLEANUP_KEY]?.();

  let activeTab: WidgetTab = 'repos';
  let signedIn = await gh.hasToken();
  let inbox: InboxCache | null = signedIn ? await taro.storage.user.get<InboxCache>(STORAGE_INBOX_CACHE_KEY) : null;
  let wsRepos: RepoPulseRow[] = [];
  let loading = false;
  let errorMsg: string | null = null;
  let cleanupAuth: (() => void) | null = null;
  let autoRefreshSec = 60;
  let autoRefreshTimer: ReturnType<typeof setInterval> | null = null;
  let lastRefreshMs = Date.now();
  let refreshGen = 0;
  let unmounted = false;

  const updateHeight = () => {
    if (unmounted) return;
    requestAnimationFrame(() => {
      if (!unmounted) taro.ui.setHeight(Math.max(180, root.scrollHeight + 10));
    });
  };

  const loadWorkspaceRepos = async () => {
    const entries = await listWorkspaceRepoItems(taro);
    const slice = entries.slice(0, 12);
    const rows = await runWithConcurrency(slice, 4, async (entry): Promise<RepoPulseRow> => {
      try {
        const live = await gh.getRepo(entry.owner, entry.repo);
        let latestCi: string | null = null;
        try {
          const runs = await gh.listWorkflowRuns(entry.owner, entry.repo, { perPage: 1 });
          if (runs[0]) latestCi = runs[0].conclusion || runs[0].status;
        } catch {
          // Actions might be disabled.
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
    signedIn = await gh.hasToken();
    if (unmounted || gen !== refreshGen) return;
    if (!signedIn) inbox = null;
    render();
    try {
      await loadWorkspaceRepos();
      if (unmounted || gen !== refreshGen) return;
      if (signedIn && (forceInbox || !inbox)) {
        const nextInbox = await refreshPersonalInbox(taro, gh);
        if (unmounted || gen !== refreshGen) return;
        inbox = nextInbox;
      }
      if (wsRepos.length === 0 && signedIn && activeTab === 'repos') {
        activeTab = 'reviews';
      }
    } catch (err) {
      if (gen === refreshGen) {
        errorMsg = err instanceof Error ? err.message : 'Could not refresh GitHub.';
      }
    } finally {
      if (gen === refreshGen && !unmounted) {
        loading = false;
        render();
      }
    }
  };

  const renderIssueRows = (items: GitHubIssue[], emptyText: string): string => {
    if (!signedIn) {
      return `<div id="gh-widget-auth"></div>`;
    }
    if (!items.length) {
      return `<div class="gh-empty taro-muted">${escapeHtml(emptyText)}</div>`;
    }
    return `
      <div class="gh-list">
        ${items
          .slice(0, 8)
          .map((it) => {
            const slug = repoFromApiUrl(it.repository_url);
            return `
              <div class="gh-list-row">
                <div class="gh-list-main">
                  <button type="button" class="gh-row-title-btn" data-open-url="${escapeHtml(it.html_url)}">
                    <span class="gh-num">#${it.number}</span>
                    <span>${escapeHtml(it.title)}</span>
                  </button>
                  <div class="gh-row-sub taro-muted">
                    ${slug ? `<span>${escapeHtml(slug)}</span>` : ''}
                    ${it.user?.login ? `<span>by ${escapeHtml(it.user.login)}</span>` : ''}
                    <span>${relativeTime(it.updated_at)}</span>
                  </div>
                </div>
                ${taro.context.canEdit ? `<button type="button" class="taro-btn gh-btn-xs" data-send-task="${it.id}" title="Add to configured Task List">+ Task</button>` : ''}
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  };

  const renderReposTab = (): string => {
    if (!wsRepos.length) {
      return `
        <div class="gh-empty">
          <div class="taro-muted gh-small">No GitHub Repository items in this workspace yet.</div>
          ${taro.context.canEdit ? `<button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-add-repo-btn">Add GitHub repository</button>` : ''}
        </div>
      `;
    }
    return `
      <div class="gh-list">
        ${wsRepos
          .map(({ entry, live, noAccess, latestCi }) => {
            const ciDot = renderCiDot(latestCi);
            const meta = live
              ? `${live.private ? 'Private · ' : ''}${live.language ? `${escapeHtml(live.language)} · ` : ''}${formatCompactNumber(live.stargazers_count)} stars · ${live.open_issues_count} open`
              : noAccess
                ? (signedIn ? 'Private repo (no GitHub access on your account)' : 'Private repo (sign in with GitHub to view)')
                : 'Offline / unavailable';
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
          })
          .join('')}
      </div>
    `;
  };

  const render = () => {
    if (unmounted) return;
    cleanupAuth?.();
    cleanupAuth = null;

    const revCount = signedIn ? (inbox?.reviews?.length ?? 0) : 0;
    const asgCount = signedIn ? (inbox?.assigned?.length ?? 0) : 0;
    const prCount = signedIn ? (inbox?.myPrs?.length ?? 0) : 0;

    let bodyHtml = '';
    if (activeTab === 'repos') bodyHtml = renderReposTab();
    else if (activeTab === 'reviews') bodyHtml = renderIssueRows(inbox?.reviews || [], 'No open review requests.');
    else if (activeTab === 'assigned') bodyHtml = renderIssueRows(inbox?.assigned || [], 'No open issues or PRs assigned to you.');
    else bodyHtml = renderIssueRows(inbox?.myPrs || [], 'No open pull requests authored by you.');

    root.innerHTML = `
      <div class="gh-widget">
        <div class="gh-widget-head">
          <div class="gh-row-inline">
            ${renderGitHubMarkSvg(16)}
            <div class="gh-tabs gh-tabs-compact" role="tablist" aria-label="GitHub widget views">
              <button type="button" role="tab" aria-selected="${activeTab === 'repos'}" class="gh-tab ${activeTab === 'repos' ? 'is-active' : ''}" data-tab="repos">Repos (${wsRepos.length})</button>
              <button type="button" role="tab" aria-selected="${activeTab === 'reviews'}" class="gh-tab ${activeTab === 'reviews' ? 'is-active' : ''}" data-tab="reviews">Reviews (${revCount})</button>
              <button type="button" role="tab" aria-selected="${activeTab === 'assigned'}" class="gh-tab ${activeTab === 'assigned' ? 'is-active' : ''}" data-tab="assigned">Assigned (${asgCount})</button>
              <button type="button" role="tab" aria-selected="${activeTab === 'myPrs'}" class="gh-tab ${activeTab === 'myPrs' ? 'is-active' : ''}" data-tab="myPrs">My PRs (${prCount})</button>
            </div>
          </div>
          <button type="button" class="taro-btn gh-btn-xs" id="gh-widget-refresh" ${loading ? 'disabled' : ''}>
            ${loading ? 'Syncing...' : 'Refresh'}
          </button>
        </div>
        ${errorMsg ? `<div class="gh-alert gh-alert-danger">${escapeHtml(errorMsg)}</div>` : ''}
        <div class="gh-widget-body">${bodyHtml}</div>
        ${signedIn && inbox?.updatedAt ? `<div class="gh-widget-foot taro-muted">Signed in as @${escapeHtml(inbox.login)} · updated ${relativeTime(inbox.updatedAt)}</div>` : ''}
      </div>
    `;

    root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab as WidgetTab;
        render();
      });
    });

    root.querySelector('#gh-widget-refresh')?.addEventListener('click', () => {
      gh.clearCache();
      void refreshAll(true);
    });

    root.querySelector('#gh-add-repo-btn')?.addEventListener('click', async () => {
      const created = await taro.workspace.createItem({ kind: 'repo', title: 'GitHub Repository' });
      await taro.ui.openItem(created.id);
    });

    root.querySelectorAll<HTMLElement>('[data-open-item]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.dataset.openItem;
        if (id) void taro.ui.openItem(id);
      });
    });

    root.querySelectorAll<HTMLElement>('[data-open-url]').forEach((el) => {
      el.addEventListener('click', () => {
        const u = el.dataset.openUrl;
        if (u && isSafeHttpsUrl(u)) void taro.ui.openExternal(u);
      });
    });

    const currentItems =
      activeTab === 'reviews' ? (inbox?.reviews || [])
        : activeTab === 'assigned' ? (inbox?.assigned || [])
          : activeTab === 'myPrs' ? (inbox?.myPrs || [])
            : [];
    root.querySelectorAll<HTMLButtonElement>('[data-send-task]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idNum = Number(btn.dataset.sendTask);
        const item = currentItems.find((x) => x.id === idNum);
        if (!item) return;
        const wsCfg = await taro.config.getWorkspace();
        const listId = typeof wsCfg.target_tasklist === 'string' ? wsCfg.target_tasklist : '';
        if (!listId) {
          await taro.ui.toast('Set a Target Task List in GitHub plugin settings first.', 'error');
          return;
        }
        const spec = parseRepoSpec(repoFromApiUrl(item.repository_url));
        if (!spec) return;
        btn.disabled = true;
        try {
          // Verify repository visibility before copying a personal inbox item into a shared workspace Task List.
          let isPrivate = true;
          let fullName = `${spec.owner}/${spec.repo}`;
          try {
            const repoMeta = await gh.getRepo(spec.owner, spec.repo);
            isPrivate = Boolean(repoMeta.private);
            fullName = repoMeta.full_name;
          } catch {
            // Default to treating inaccessible/unknown repos as private in shared workspaces.
          }
          const ok = await confirmPrivateWorkspaceExport(taro, {
            isPrivate,
            fullName,
            targetLabel: 'Task List',
            interactive: true,
          });
          if (!ok) return;
          await syncIssueToTaskList(taro, listId, spec.owner, spec.repo, item);
          await taro.ui.toast(`Added #${item.number} to your Task List.`, 'success');
        } catch (err) {
          await taro.ui.toast(err instanceof Error ? err.message : 'Could not add task.', 'error');
        } finally {
          btn.disabled = false;
        }
      });
    });

    const authMount = root.querySelector<HTMLElement>('#gh-widget-auth');
    if (authMount) {
      cleanupAuth = mountGitHubAuthPanel({
        taro,
        gh,
        container: authMount,
        compact: true,
        heading: 'Sign in with GitHub',
        subtitle: 'Connect your personal GitHub account to view review requests, assigned issues, and private workspace repos.',
        onAuthorized: async () => {
          signedIn = true;
          await refreshAll(true);
        },
        onHeightChange: updateHeight,
      });
    }

    updateHeight();
  };

  const unsubStorage = taro.storage.onChange(async ({ scope }) => {
    if (unmounted) return;
    if (scope === 'user') {
      const before = widgetSnapshotKey();
      const prevSignedIn = signedIn;
      signedIn = await gh.hasToken();
      inbox = signedIn ? await taro.storage.user.get<InboxCache>(STORAGE_INBOX_CACHE_KEY) : null;
      if (!unmounted && (signedIn !== prevSignedIn || widgetSnapshotKey() !== before)) {
        render();
      }
    }
  });

  const widgetSnapshotKey = (): string =>
    JSON.stringify([
      wsRepos.map((r) => [r.entry.itemId, r.live?.pushed_at, r.live?.stargazers_count, r.live?.open_issues_count, r.latestCi, r.noAccess]),
      inbox?.reviews?.length ?? 0,
      inbox?.reviews?.[0]?.updated_at ?? '',
      inbox?.assigned?.length ?? 0,
      inbox?.assigned?.[0]?.updated_at ?? '',
      inbox?.myPrs?.length ?? 0,
      inbox?.myPrs?.[0]?.updated_at ?? '',
    ]);

  const silentRefreshWidget = async () => {
    if (unmounted || loading || document.visibilityState !== 'visible') return;
    const before = widgetSnapshotKey();
    gh.expireTtl();
    try {
      await loadWorkspaceRepos();
      if (signedIn) {
        inbox = await refreshPersonalInbox(taro, gh);
      }
      lastRefreshMs = Date.now();
      if (!unmounted && widgetSnapshotKey() !== before) {
        render();
      }
    } catch {
      // Quietly ignore transient errors on background refresh.
    }
  };

  const syncWidgetAutoTimer = async () => {
    if (autoRefreshTimer) {
      clearInterval(autoRefreshTimer);
      autoRefreshTimer = null;
    }
    try {
      const u = await taro.config.getUser();
      if (typeof u.auto_refresh_sec === 'number' && Number.isFinite(u.auto_refresh_sec)) {
        autoRefreshSec = Math.max(0, Math.min(900, Math.round(u.auto_refresh_sec)));
      }
    } catch {
      // Keep default.
    }
    if (!unmounted && autoRefreshSec >= 15) {
      const ms = Math.max(60_000, autoRefreshSec * 1000);
      autoRefreshTimer = setInterval(() => {
        void silentRefreshWidget();
      }, ms);
    }
  };

  const onVisibilityChange = () => {
    if (!unmounted && document.visibilityState === 'visible' && autoRefreshSec > 0 && Date.now() - lastRefreshMs > 45_000) {
      void silentRefreshWidget();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const unsubConfig = taro.config.onChange(async () => {
    if (unmounted) return;
    await syncWidgetAutoTimer();
    signedIn = await gh.hasToken();
    if (!signedIn) inbox = null;
    gh.clearCache();
    void refreshAll(true);
  });

  rootAny[CLEANUP_KEY] = () => {
    unmounted = true;
    cleanupAuth?.();
    cleanupAuth = null;
    if (autoRefreshTimer) {
      clearInterval(autoRefreshTimer);
      autoRefreshTimer = null;
    }
    document.removeEventListener('visibilitychange', onVisibilityChange);
    unsubStorage();
    unsubConfig();
  };

  await syncWidgetAutoTimer();
  render();
  void refreshAll(false);
}
