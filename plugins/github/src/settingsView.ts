import type { TaroPluginSdk } from '../../../sdk/index';
import { mountGitHubAuthPanel } from './authUi';
import { GITHUB_SECRET_KEY, GitHubClient } from './githubApi';
import {
  listWorkspaceRepoItems,
  STORAGE_CAL_MAP_KEY,
  STORAGE_LAST_SYNC_KEY,
  STORAGE_TASK_MAP_KEY,
  syncMilestonesToCalendar,
  syncReposToTaskList,
  type WorkspaceRepoEntry,
} from './sync';
import type { GitHubRepo, GitHubUser, SyncCalendarRecord, SyncTaskRecord } from './types';
import { escapeHtml, formatCompactNumber, relativeTime, renderAvatarBadge, renderGitHubMarkSvg } from './utils';

export async function mountSettingsView(root: HTMLElement, taro: TaroPluginSdk, gh: GitHubClient): Promise<void> {
  let signedIn = await gh.hasToken();
  let viewer: GitHubUser | null = null;
  let viewerError: string | null = null;
  let userRepos: GitHubRepo[] = [];
  let repoSearch = '';
  let loadingRepos = false;
  let wsRepos: WorkspaceRepoEntry[] = [];
  let lastSyncAt: string | null = null;
  let taskMapCount = 0;
  let calMapCount = 0;
  let syncing = false;
  let cleanupAuth: (() => void) | null = null;

  const updateHeight = () => {
    requestAnimationFrame(() => {
      taro.ui.setHeight(Math.max(240, root.scrollHeight + 12));
    });
  };

  const loadDiagnostics = async () => {
    wsRepos = await listWorkspaceRepoItems(taro);
    lastSyncAt = await taro.storage.user.get<string>(STORAGE_LAST_SYNC_KEY);
    const tMap = (await taro.storage.workspace.get<Record<string, SyncTaskRecord>>(STORAGE_TASK_MAP_KEY)) || {};
    const cMap = (await taro.storage.workspace.get<Record<string, SyncCalendarRecord>>(STORAGE_CAL_MAP_KEY)) || {};
    taskMapCount = Object.keys(tMap).length;
    calMapCount = Object.keys(cMap).length;
  };

  const testConnection = async () => {
    signedIn = await gh.hasToken();
    viewer = null;
    viewerError = null;
    if (!signedIn) {
      userRepos = [];
      render();
      return;
    }
    try {
      viewer = await gh.getViewer();
      loadingRepos = true;
      render();
      userRepos = await gh.listUserRepos(1, 50);
    } catch (err) {
      viewerError = err instanceof Error ? err.message : 'Connection failed.';
    } finally {
      loadingRepos = false;
      render();
    }
  };

  const render = () => {
    cleanupAuth?.();
    cleanupAuth = null;

    const rl = gh.getRateLimit();
    const rlText = rl
      ? `${rl.remaining.toLocaleString()} / ${rl.limit.toLocaleString()} API calls remaining`
      : 'Rate limit updates after first request';
    const rlPct = rl && rl.limit > 0 ? Math.round((rl.remaining / rl.limit) * 100) : 100;

    const existingSlugs = new Set(wsRepos.map((r) => r.fullName.toLowerCase()));
    const filteredRepos = userRepos.filter((r) => {
      if (!repoSearch.trim()) return true;
      const q = repoSearch.trim().toLowerCase();
      return r.full_name.toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q);
    });

    root.innerHTML = `
      <div class="gh-settings">
        <section class="gh-section">
          <h3 class="gh-section-title gh-row-inline">${renderGitHubMarkSvg(14)}<span>GitHub Account (Personal)</span></h3>
          ${signedIn ? `
            <div class="taro-card gh-conn-card">
              <div class="gh-conn-row">
                <div class="gh-conn-id">
                  ${viewer ? renderAvatarBadge(viewer.login, 28) : ''}
                  <div>
                    <div class="gh-strong">${viewer ? `Connected as @${escapeHtml(viewer.login)}` : 'GitHub token saved'}</div>
                    <div class="taro-muted gh-small">
                      ${viewer?.name ? `${escapeHtml(viewer.name)} · ` : ''}${escapeHtml(rlText)}
                    </div>
                  </div>
                </div>
                <div class="gh-row-inline">
                  <button type="button" class="taro-btn gh-btn-sm" id="gh-test-btn">Test connection</button>
                  <button type="button" class="taro-btn gh-btn-sm gh-btn-danger" id="gh-signout-btn">Sign out</button>
                </div>
              </div>
              ${rl ? `<div class="gh-rate-bar"><span style="width:${rlPct}%"></span></div>` : ''}
              ${viewerError ? `<div class="gh-alert gh-alert-danger">${escapeHtml(viewerError)}</div>` : ''}
              <p class="taro-muted gh-small gh-mt-8">
                Your GitHub token is encrypted inside your personal workspace only. In shared workspaces, private repositories are always fetched live using each member's own GitHub sign-in and are never cached into shared workspace storage.
              </p>
            </div>
          ` : `<div id="gh-settings-auth"></div>`}
        </section>

        ${signedIn && taro.context.canEdit ? `
          <section class="gh-section">
            <div class="gh-section-head">
              <h3 class="gh-section-title">Add repositories to this workspace</h3>
              <span class="taro-muted gh-small">${wsRepos.length} linked</span>
            </div>
            <div class="taro-card">
              <input id="gh-repo-filter" class="taro-input" placeholder="Filter your repositories..." value="${escapeHtml(repoSearch)}" />
              <div class="gh-picker-list">
                ${loadingRepos ? `<div class="gh-empty taro-muted">Loading your repositories...</div>` : ''}
                ${!loadingRepos && filteredRepos.length === 0 ? `<div class="gh-empty taro-muted">No matching repositories.</div>` : ''}
                ${filteredRepos
                  .slice(0, 18)
                  .map((r) => {
                    const added = existingSlugs.has(r.full_name.toLowerCase());
                    return `
                      <div class="gh-picker-row">
                        <div class="gh-picker-main">
                          <div class="gh-strong">
                            ${escapeHtml(r.full_name)}
                            ${r.private ? '<span class="gh-pill gh-pill-private">Private</span>' : '<span class="gh-pill">Public</span>'}
                          </div>
                          <div class="taro-muted gh-small">
                            ${r.language ? `${escapeHtml(r.language)} · ` : ''}${formatCompactNumber(r.stargazers_count)} stars · pushed ${relativeTime(r.pushed_at)}
                          </div>
                        </div>
                        ${added
                          ? `<span class="gh-pill gh-pill-ok">In workspace</span>`
                          : `<button type="button" class="taro-btn gh-btn-sm" data-add-repo="${escapeHtml(r.full_name)}" data-private="${r.private ? '1' : '0'}">Add item</button>`}
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          </section>
        ` : ''}

        <section class="gh-section">
          <h3 class="gh-section-title">Workspace Sync &amp; Diagnostics</h3>
          <div class="taro-card">
            <div class="gh-diag-grid">
              <div><div class="gh-diag-val">${wsRepos.length}</div><div class="taro-muted gh-small">Repo items</div></div>
              <div><div class="gh-diag-val">${taskMapCount}</div><div class="taro-muted gh-small">Synced tasks</div></div>
              <div><div class="gh-diag-val">${calMapCount}</div><div class="taro-muted gh-small">Synced milestones</div></div>
              <div><div class="gh-diag-val">${lastSyncAt ? relativeTime(lastSyncAt) : 'Never'}</div><div class="taro-muted gh-small">Last sync</div></div>
            </div>
            <div class="gh-row-inline gh-mt-10">
              <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-sync-now-btn" ${syncing ? 'disabled' : ''}>
                ${syncing ? 'Syncing...' : 'Sync tasks & milestones now'}
              </button>
              ${taro.context.canEdit ? `<button type="button" class="taro-btn gh-btn-sm" id="gh-reset-map-btn">Reset sync map</button>` : ''}
            </div>
          </div>
        </section>
      </div>
    `;

    const authMount = root.querySelector<HTMLElement>('#gh-settings-auth');
    if (authMount) {
      cleanupAuth = mountGitHubAuthPanel({
        taro,
        gh,
        container: authMount,
        onAuthorized: async () => {
          await testConnection();
          await loadDiagnostics();
          render();
        },
        onHeightChange: updateHeight,
      });
    }

    root.querySelector('#gh-test-btn')?.addEventListener('click', () => {
      gh.clearCache();
      void testConnection();
    });

    root.querySelector('#gh-signout-btn')?.addEventListener('click', async () => {
      const ok = await taro.ui.confirm('Disconnect your GitHub account from this plugin on your devices?');
      if (!ok) return;
      await taro.auth.clearSecret(GITHUB_SECRET_KEY);
      gh.clearCache();
      signedIn = false;
      viewer = null;
      userRepos = [];
      await taro.ui.toast('Signed out of GitHub.', 'info');
      render();
    });

    const filterInput = root.querySelector<HTMLInputElement>('#gh-repo-filter');
    filterInput?.addEventListener('input', () => {
      repoSearch = filterInput.value;
      render();
      const restored = root.querySelector<HTMLInputElement>('#gh-repo-filter');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(repoSearch.length, repoSearch.length);
      }
    });

    root.querySelectorAll<HTMLButtonElement>('[data-add-repo]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const slug = btn.dataset.addRepo || '';
        const [owner, repo] = slug.split('/');
        if (!owner || !repo) return;
        const isPriv = btn.dataset.private === '1';
        btn.disabled = true;
        try {
          const created = await taro.workspace.createItem({ kind: 'repo', title: repo });
          await taro.workspace.pluginItems.setData(created.id, {
            owner,
            repo,
            defaultTab: 'overview',
            embedLens: 'overview',
            isPrivateHint: isPriv,
          });
          await loadDiagnostics();
          await taro.ui.toast(`Added ${slug} to workspace.`, 'success');
          render();
        } catch (err) {
          await taro.ui.toast(err instanceof Error ? err.message : 'Could not add repository item.', 'error');
          btn.disabled = false;
        }
      });
    });

    root.querySelector('#gh-sync-now-btn')?.addEventListener('click', async () => {
      syncing = true;
      render();
      try {
        const wsCfg = await taro.config.getWorkspace();
        const msgs: string[] = [];
        if (wsCfg.target_tasklist) {
          const r = await syncReposToTaskList(taro, gh, { interactive: true });
          msgs.push(`Tasks: +${r.created}, ${r.updated} updated`);
        }
        if (wsCfg.target_calendar) {
          const c = await syncMilestonesToCalendar(taro, gh, { interactive: true });
          msgs.push(`Milestones: +${c.created}, ${c.updated} updated`);
        }
        if (!msgs.length) {
          await taro.ui.toast('Select a Target Task List or Target Calendar in settings above first.', 'info');
        } else {
          await taro.ui.toast(msgs.join(' · '), 'success');
        }
        await loadDiagnostics();
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Sync failed.', 'error');
      } finally {
        syncing = false;
        render();
      }
    });

    root.querySelector('#gh-reset-map-btn')?.addEventListener('click', async () => {
      const ok = await taro.ui.confirm('Reset the GitHub sync deduplication map? Existing Taro tasks will not be deleted.');
      if (!ok) return;
      await taro.storage.workspace.delete(STORAGE_TASK_MAP_KEY);
      await taro.storage.workspace.delete(STORAGE_CAL_MAP_KEY);
      await loadDiagnostics();
      await taro.ui.toast('Sync map cleared.', 'info');
      render();
    });

    updateHeight();
  };

  taro.config.onChange(async ({ scope }) => {
    if (scope === 'user') {
      await testConnection();
    }
  });

  await loadDiagnostics();
  render();
  if (signedIn) {
    void testConnection();
  }
}
