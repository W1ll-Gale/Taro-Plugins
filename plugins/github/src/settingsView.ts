import type { TaroPluginSdk } from '../../../sdk/index';
import { mountGitHubAuthPanel } from './authUi';
import { GITHUB_SECRET_KEY, GitHubClient } from './githubApi';
import {
  clearAllGitHubUserCaches,
  listWorkspaceRepoItems,
  STORAGE_CAL_MAP_KEY,
  STORAGE_LAST_SYNC_KEY,
  STORAGE_TASK_MAP_KEY,
  syncMilestonesToCalendar,
  syncReposToTaskList,
  type WorkspaceRepoEntry,
} from './sync';
import type { GitHubRepo, GitHubUser, SyncCalendarRecord, SyncTaskRecord } from './types';
import { escapeHtml, formatCompactNumber, formatRateLimitDetails, relativeTime, renderAvatarBadge, renderGitHubMarkSvg } from './utils';

const CLEANUP_KEY = '__ghSettingsCleanup';

export async function mountSettingsView(root: HTMLElement, taro: TaroPluginSdk, gh: GitHubClient): Promise<void> {
  const rootAny = root as HTMLElement & { [CLEANUP_KEY]?: () => void };
  rootAny[CLEANUP_KEY]?.();

  let signedIn = await gh.hasToken();
  let viewer: GitHubUser | null = null;
  let viewerError: string | null = null;
  let userRepos: GitHubRepo[] = [];
  let repoSearch = '';
  let loadingRepos = false;
  let wsRepos: WorkspaceRepoEntry[] = [];
  let wsCfg: Record<string, unknown> = {};
  let userCfg: Record<string, unknown> = {};
  let lastSyncAt: string | null = null;
  let taskMapCount = 0;
  let calMapCount = 0;
  let syncing = false;
  let advOpen = false;
  let cleanupAuth: (() => void) | null = null;
  let unmounted = false;

  const updateHeight = () => {
    if (unmounted) return;
    requestAnimationFrame(() => {
      if (!unmounted) taro.ui.setHeight(Math.max(150, root.scrollHeight + 12));
    });
  };

  const loadDiagnostics = async () => {
    wsCfg = await taro.config.getWorkspace();
    userCfg = await taro.config.getUser();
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

  const renderPickerRowsHtml = (): string => {
    const existingSlugs = new Set(wsRepos.map((r) => r.fullName.toLowerCase()));
    const filteredRepos = userRepos.filter((r) => {
      if (!repoSearch.trim()) return true;
      const q = repoSearch.trim().toLowerCase();
      return r.full_name.toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q);
    });
    if (loadingRepos) return `<div class="gh-empty taro-muted">Loading repositories...</div>`;
    if (filteredRepos.length === 0) return `<div class="gh-empty taro-muted">No matching repositories.</div>`;
    return filteredRepos
      .slice(0, 12)
      .map((r) => {
        const added = existingSlugs.has(r.full_name.toLowerCase());
        return `
          <div class="gh-picker-row">
            <div class="gh-picker-main">
              <div class="gh-strong gh-small">
                ${escapeHtml(r.full_name)}
                ${r.private ? '<span class="gh-pill gh-pill-private">Private</span>' : ''}
              </div>
              <div class="taro-muted gh-small">
                ${r.language ? `${escapeHtml(r.language)} · ` : ''}${formatCompactNumber(r.stargazers_count)} stars · ${relativeTime(r.pushed_at)}
              </div>
            </div>
            ${added
              ? `<span class="gh-pill gh-pill-ok">Added</span>`
              : `<button type="button" class="taro-btn gh-btn-xs" data-add-repo="${escapeHtml(r.full_name)}" data-private="${r.private ? '1' : '0'}">+ Add</button>`}
          </div>
        `;
      })
      .join('');
  };

  const bindPickerButtons = (container: HTMLElement | null) => {
    container?.querySelectorAll<HTMLButtonElement>('[data-add-repo]').forEach((btn) => {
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
  };

  const render = () => {
    if (unmounted) return;
    cleanupAuth?.();
    cleanupAuth = null;

    const rl = gh.getRateLimit();
    const rlInfo = rl ? formatRateLimitDetails(rl) : null;
    const rlText = rlInfo ? `${rlInfo.short} GitHub API requests left · ${rlInfo.resetText}` : '';

    const sectionMode = String(wsCfg.sync_section_mode || 'repo');
    const includePrs = Boolean(wsCfg.sync_include_prs);
    const includeReleases = wsCfg.sync_include_releases !== false;
    const closeOnComplete = Boolean(wsCfg.close_on_complete);
    const defaultRepo = String(wsCfg.default_repo || '');
    const priorityLabels = String(
      wsCfg.priority_labels || 'urgent:urgent,p0:urgent,critical:urgent,high:high,p1:high,bug:medium,p2:medium,low:low,p3:low'
    );
    // Custom OAuth Client ID is strictly per-user so workspace collaborators cannot override Device Flow.
    const customClientId = String(userCfg.oauth_client_id || '');
    const autoRefreshSec =
      typeof userCfg.auto_refresh_sec === 'number' && Number.isFinite(userCfg.auto_refresh_sec)
        ? Math.round(userCfg.auto_refresh_sec)
        : 60;
    const enableAlerts = userCfg.enable_alerts !== false;

    root.innerHTML = `
      <div class="gh-settings gh-settings-pad">
        ${signedIn ? `
          <div class="taro-card gh-conn-card">
            <div class="gh-conn-row">
              <div class="gh-conn-id">
                ${viewer ? renderAvatarBadge(viewer.login, 28) : renderGitHubMarkSvg(22)}
                <div>
                  <div class="gh-strong">${viewer ? `Connected as @${escapeHtml(viewer.login)}` : 'Signed in to GitHub'}</div>
                  <div class="taro-muted gh-small">
                    ${rlText || 'Personal token encrypted in your personal workspace'}
                  </div>
                </div>
              </div>
              <div class="gh-row-inline">
                <button type="button" class="taro-btn gh-btn-xs" id="gh-test-btn">Refresh</button>
                <button type="button" class="taro-btn gh-btn-xs gh-btn-danger" id="gh-signout-btn">Sign out</button>
              </div>
            </div>
            ${viewerError ? `<div class="gh-alert gh-alert-danger gh-mt-8">${escapeHtml(viewerError)}</div>` : ''}
          </div>
        ` : `<div id="gh-settings-auth"></div>`}

        ${signedIn && taro.context.canEdit ? `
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
        ` : ''}

        <details class="taro-card gh-adv-details" ${advOpen ? 'open' : ''}>
          <summary class="gh-adv-summary">
            <span>Sync options &amp; advanced</span>
            <span class="taro-muted gh-small">${taskMapCount} synced · ${lastSyncAt ? relativeTime(lastSyncAt) : 'never synced'}</span>
          </summary>
          <div class="gh-adv-body">
            <label class="gh-field">
              <span class="gh-small gh-strong">Live auto-refresh (personal)</span>
              <select id="gh-adv-autorefresh" class="taro-input">
                <option value="30" ${autoRefreshSec === 30 ? 'selected' : ''}>Every 30 seconds</option>
                <option value="60" ${autoRefreshSec === 60 ? 'selected' : ''}>Every 1 minute (default)</option>
                <option value="120" ${autoRefreshSec === 120 ? 'selected' : ''}>Every 2 minutes</option>
                <option value="300" ${autoRefreshSec === 300 ? 'selected' : ''}>Every 5 minutes</option>
                <option value="0" ${autoRefreshSec === 0 ? 'selected' : ''}>Off (manual refresh only)</option>
              </select>
              <span class="taro-muted gh-small">Uses GitHub ETag checks so unchanged refreshes (304) cost 0 API requests.</span>
            </label>
            <label class="gh-privacy-toggle">
              <input type="checkbox" id="gh-adv-alerts" ${enableAlerts ? 'checked' : ''} />
              <span>Show toast alerts for new default-branch CI failures and PR review requests</span>
            </label>
            <label class="gh-field">
              <span class="gh-small gh-strong">Personal GitHub OAuth Client ID (optional override)</span>
              <input id="gh-adv-cid" class="taro-input" value="${escapeHtml(customClientId)}" placeholder="Leave blank to use Taro's built-in GitHub app" />
              <span class="taro-muted gh-small">Stored per user only so workspace collaborators cannot override your sign-in app.</span>
            </label>
            ${taro.context.canEdit ? `
              <label class="gh-field">
                <span class="gh-small gh-strong">Default repository (for Note/Board actions)</span>
                <input id="gh-adv-default-repo" class="taro-input" value="${escapeHtml(defaultRepo)}" placeholder="owner/repo" />
              </label>
              <label class="gh-field">
                <span class="gh-small gh-strong">Group synced tasks by</span>
                <select id="gh-adv-section" class="taro-input">
                  <option value="repo" ${sectionMode === 'repo' ? 'selected' : ''}>Repository</option>
                  <option value="milestone" ${sectionMode === 'milestone' ? 'selected' : ''}>Milestone</option>
                  <option value="type" ${sectionMode === 'type' ? 'selected' : ''}>Issue vs Pull Request</option>
                  <option value="none" ${sectionMode === 'none' ? 'selected' : ''}>No sections</option>
                </select>
              </label>
              <label class="gh-privacy-toggle">
                <input type="checkbox" id="gh-adv-prs" ${includePrs ? 'checked' : ''} />
                <span>Include Pull Requests in Task List sync</span>
              </label>
              <label class="gh-privacy-toggle">
                <input type="checkbox" id="gh-adv-releases" ${includeReleases ? 'checked' : ''} />
                <span>Include GitHub Releases when syncing to Calendar</span>
              </label>
              <label class="gh-privacy-toggle">
                <input type="checkbox" id="gh-adv-close" ${closeOnComplete ? 'checked' : ''} />
                <span>Close GitHub issue when its synced Taro task is completed</span>
              </label>
              <label class="gh-field">
                <span class="gh-small gh-strong">Label-to-priority mapping</span>
                <input id="gh-adv-prio" class="taro-input" value="${escapeHtml(priorityLabels)}" />
              </label>
            ` : ''}
            <div class="gh-row-inline gh-mt-8">
              <button type="button" class="taro-btn taro-btn-primary gh-btn-xs" id="gh-sync-now-btn" ${syncing || !taro.context.canEdit ? 'disabled' : ''}>
                ${syncing ? 'Syncing...' : 'Sync now'}
              </button>
              <button type="button" class="taro-btn gh-btn-xs" id="gh-save-adv-btn">Save options</button>
              ${taro.context.canEdit ? `<button type="button" class="taro-btn gh-btn-xs" id="gh-reset-map-btn">Reset sync cache (${taskMapCount + calMapCount})</button>` : ''}
            </div>
          </div>
        </details>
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

    const advDetails = root.querySelector<HTMLDetailsElement>('.gh-adv-details');
    advDetails?.addEventListener('toggle', () => {
      advOpen = Boolean(advDetails.open);
      updateHeight();
    });

    root.querySelector('#gh-test-btn')?.addEventListener('click', () => {
      gh.clearCache();
      void testConnection();
    });

    root.querySelector('#gh-signout-btn')?.addEventListener('click', async () => {
      const ok = await taro.ui.confirm('Sign out of GitHub in this plugin on your devices?');
      if (!ok) return;
      await taro.auth.clearSecret(GITHUB_SECRET_KEY);
      await clearAllGitHubUserCaches(taro, gh);
      signedIn = false;
      viewer = null;
      userRepos = [];
      lastSyncAt = null;
      await taro.ui.toast('Signed out of GitHub.', 'info');
      render();
    });

    // Update only the picker rows subtree on filter input so caret & IME composition stay intact.
    const filterInput = root.querySelector<HTMLInputElement>('#gh-repo-filter');
    const pickerList = root.querySelector<HTMLElement>('#gh-picker-list');
    bindPickerButtons(pickerList);
    filterInput?.addEventListener('input', () => {
      repoSearch = filterInput.value;
      if (pickerList) {
        pickerList.innerHTML = renderPickerRowsHtml();
        bindPickerButtons(pickerList);
        updateHeight();
      }
    });

    root.querySelector<HTMLSelectElement>('#gh-adv-autorefresh')?.addEventListener('change', async (ev) => {
      const val = Number((ev.target as HTMLSelectElement).value);
      userCfg = { ...userCfg, auto_refresh_sec: val };
      await taro.config.setUser({ auto_refresh_sec: val });
      await taro.ui.toast(val > 0 ? `Auto-refresh set to every ${val}s.` : 'Auto-refresh turned off.', 'success');
    });

    root.querySelector<HTMLInputElement>('#gh-adv-alerts')?.addEventListener('change', async (ev) => {
      const checked = (ev.target as HTMLInputElement).checked;
      userCfg = { ...userCfg, enable_alerts: checked };
      await taro.config.setUser({ enable_alerts: checked });
      await taro.ui.toast(checked ? 'GitHub CI & review alerts enabled.' : 'GitHub alerts paused.', 'info');
    });

    root.querySelector('#gh-save-adv-btn')?.addEventListener('click', async () => {
      const cidVal = (root.querySelector<HTMLInputElement>('#gh-adv-cid')?.value || '').trim();
      await taro.config.setUser({ oauth_client_id: cidVal });
      userCfg = { ...userCfg, oauth_client_id: cidVal };

      if (taro.context.canEdit) {
        const patch = {
          default_repo: (root.querySelector<HTMLInputElement>('#gh-adv-default-repo')?.value || '').trim(),
          sync_section_mode: root.querySelector<HTMLSelectElement>('#gh-adv-section')?.value || 'repo',
          sync_include_prs: Boolean(root.querySelector<HTMLInputElement>('#gh-adv-prs')?.checked),
          sync_include_releases: Boolean(root.querySelector<HTMLInputElement>('#gh-adv-releases')?.checked),
          close_on_complete: Boolean(root.querySelector<HTMLInputElement>('#gh-adv-close')?.checked),
          priority_labels: (root.querySelector<HTMLInputElement>('#gh-adv-prio')?.value || '').trim(),
        };
        await taro.config.setWorkspace(patch);
        wsCfg = { ...wsCfg, ...patch };
      }
      await taro.ui.toast('Saved GitHub options.', 'success');
    });

    root.querySelector('#gh-sync-now-btn')?.addEventListener('click', async () => {
      syncing = true;
      render();
      try {
        const cfg = await taro.config.getWorkspace();
        const msgs: string[] = [];
        if (cfg.target_tasklist) {
          const r = await syncReposToTaskList(taro, gh, { interactive: true });
          msgs.push(`Tasks: +${r.created}, ${r.updated} updated`);
        }
        if (cfg.target_calendar) {
          const c = await syncMilestonesToCalendar(taro, gh, { interactive: true });
          msgs.push(`Milestones: +${c.created}, ${c.updated} updated`);
        }
        if (!msgs.length) {
          await taro.ui.toast('Select a Task List or Calendar below first.', 'info');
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
      const ok = await taro.ui.confirm('Reset the GitHub sync cache? Existing Taro tasks will not be deleted.');
      if (!ok) return;
      await taro.storage.workspace.delete(STORAGE_TASK_MAP_KEY);
      await taro.storage.workspace.delete(STORAGE_CAL_MAP_KEY);
      await loadDiagnostics();
      await taro.ui.toast('Sync cache cleared.', 'info');
      render();
    });

    updateHeight();
  };

  const unsubConfig = taro.config.onChange(async ({ scope }) => {
    if (unmounted) return;
    if (scope === 'user') {
      userCfg = await taro.config.getUser();
      const nextSignedIn = await gh.hasToken();
      if (nextSignedIn !== signedIn) {
        await testConnection();
      } else {
        render();
      }
    } else {
      wsCfg = await taro.config.getWorkspace();
      render();
    }
  });

  rootAny[CLEANUP_KEY] = () => {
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
