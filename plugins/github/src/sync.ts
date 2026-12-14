import type { TaroPluginSdk } from '../../../sdk/index';
import { GitHubApiError, GitHubClient } from './githubApi';
import {
  confirmPrivateWorkspaceExport,
  getUserPrivateWorkspaceSyncOptIn,
  STORAGE_PRIVATE_SYNC_PREFIX,
} from './privacy';
import type {
  GitHubIssue,
  InboxCache,
  RepoItemConfig,
  SyncCalendarRecord,
  SyncTaskRecord,
  WarmRepoCache,
} from './types';
import {
  firstLine,
  normalizeHexColor,
  parsePriorityRules,
  parseRepoSpec,
  repoFullName,
  resolveIssuePriority,
  runWithConcurrency,
} from './utils';

export const REPO_ITEM_FULL_KIND = 'plugin:org.taro.github:repo';
export const STORAGE_TASK_MAP_KEY = 'github_task_sync_map_v1';
export const STORAGE_CAL_MAP_KEY = 'github_calendar_sync_map_v1';
export const STORAGE_INBOX_CACHE_KEY = 'github_inbox_cache_v1';
export const STORAGE_LAST_SYNC_KEY = 'github_last_sync_at';
export const STORAGE_ALERT_SEEN_KEY = 'github_alert_seen_v1';
const WARM_CACHE_PREFIX = 'github_warm_v1:';
const WARM_CACHE_MAX_AGE_MS = 1000 * 60 * 60 * 12; // 12h

let taskSyncQueue: Promise<unknown> = Promise.resolve();
let calSyncQueue: Promise<unknown> = Promise.resolve();

function taskSyncKey(listId: string, fullName: string, num: number): string {
  return `${listId}:${fullName.toLowerCase()}#${num}`;
}

function findTaskSyncEntry(
  syncMap: Record<string, SyncTaskRecord>,
  listId: string,
  fullName: string,
  num: number
): { key: string; record: SyncTaskRecord } | null {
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

function calSyncKey(calendarId: string, fullName: string, kind: 'milestone' | 'release', id: string | number): string {
  return `${calendarId}:${fullName.toLowerCase()}:${kind}:${id}`;
}

/** Escape user-authored strings before writing into Spreadsheet cells to prevent formula evaluation/injection. */
export function escapeSheetTextCell(value: string): string {
  const s = String(value ?? '');
  if (/^[\s]*[=+\-@]|^[\t\r\n]/.test(s)) return `'${s}`;
  return s;
}

/**
 * Clears all per-user GitHub caches (inbox, alerts, warm repo snapshots, private sync opt-ins, and API memory cache).
 * Called on Sign out so private repo data never lingers in user storage.
 */
export async function clearAllGitHubUserCaches(taro: TaroPluginSdk, gh: GitHubClient): Promise<void> {
  gh.clearCache();
  await Promise.all([
    taro.storage.user.delete(STORAGE_INBOX_CACHE_KEY).catch(() => {}),
    taro.storage.user.delete(STORAGE_ALERT_SEEN_KEY).catch(() => {}),
    taro.storage.user.delete(STORAGE_LAST_SYNC_KEY).catch(() => {}),
  ]);
  try {
    const keys = await taro.storage.user.list();
    const userKeys = keys.filter(
      (k) => k.startsWith(WARM_CACHE_PREFIX) || k.startsWith(STORAGE_PRIVATE_SYNC_PREFIX)
    );
    await Promise.all(userKeys.map((k) => taro.storage.user.delete(k).catch(() => {})));
  } catch {
    // Non-fatal.
  }
}

/** Read per-user encrypted warm cache for a repository (never stored in shared workspace storage). */
export async function loadWarmRepoCache(
  taro: TaroPluginSdk,
  owner: string,
  repo: string
): Promise<WarmRepoCache | null> {
  try {
    const cached = await taro.storage.user.get<WarmRepoCache>(`${WARM_CACHE_PREFIX}${owner}/${repo}`.toLowerCase());
    if (!cached || !cached.repo || Date.now() - Number(cached.savedAt || 0) > WARM_CACHE_MAX_AGE_MS) {
      return null;
    }
    return cached;
  } catch {
    return null;
  }
}

/** Persist a compact per-user encrypted warm snapshot for fast reopening + 304 revalidation. */
export async function saveWarmRepoCache(
  taro: TaroPluginSdk,
  owner: string,
  repo: string,
  payload: WarmRepoCache
): Promise<void> {
  try {
    const compact: WarmRepoCache = {
      savedAt: Date.now(),
      repo: payload.repo,
      languages: payload.languages,
      branches: payload.branches?.slice(0, 30),
      runs: payload.runs?.slice(0, 10),
      latestCommits: payload.latestCommits?.slice(0, 12),
      readme: typeof payload.readme === 'string' ? payload.readme.slice(0, 28_000) : payload.readme,
      etags: payload.etags,
    };
    await taro.storage.user.set(`${WARM_CACHE_PREFIX}${owner}/${repo}`.toLowerCase(), compact);
  } catch {
    // Non-fatal: warm cache is purely an optimisation.
  }
}

export interface WorkspaceRepoEntry {
  itemId: string;
  title: string;
  owner: string;
  repo: string;
  fullName: string;
  config: RepoItemConfig;
}

export async function listWorkspaceRepoItems(taro: TaroPluginSdk): Promise<WorkspaceRepoEntry[]> {
  const items = await taro.workspace.listItems({ kind: REPO_ITEM_FULL_KIND });
  const out: WorkspaceRepoEntry[] = [];
  for (const it of items) {
    try {
      const raw = (await taro.workspace.pluginItems.getData(it.id)) as Partial<RepoItemConfig>;
      if (raw?.owner && raw?.repo) {
        out.push({
          itemId: it.id,
          title: it.title,
          owner: String(raw.owner),
          repo: String(raw.repo),
          fullName: repoFullName(String(raw.owner), String(raw.repo)),
          config: raw as RepoItemConfig,
        });
      }
    } catch {
      // Ignore items the current user cannot read.
    }
  }
  return out;
}

export async function resolveDefaultRepoSpec(
  taro: TaroPluginSdk,
  explicitRepo?: string
): Promise<{ owner: string; repo: string } | null> {
  if (explicitRepo) {
    const parsed = parseRepoSpec(explicitRepo);
    if (parsed) return parsed;
  }
  const wsCfg = await taro.config.getWorkspace();
  if (typeof wsCfg.default_repo === 'string') {
    const parsed = parseRepoSpec(wsCfg.default_repo);
    if (parsed) return parsed;
  }
  const items = await listWorkspaceRepoItems(taro);
  if (items.length > 0) {
    return { owner: items[0].owner, repo: items[0].repo };
  }
  return null;
}

export async function refreshPersonalInbox(taro: TaroPluginSdk, gh: GitHubClient): Promise<InboxCache | null> {
  const signedIn = await gh.hasToken();
  if (!signedIn) return null;
  const viewer = await gh.getViewer();
  const [reviewsRes, assignedRes, myPrsRes] = await Promise.all([
    gh.searchIssues('is:open is:pr review-requested:@me', 20),
    gh.searchIssues('is:open assignee:@me', 20),
    gh.searchIssues('is:open is:pr author:@me', 20),
  ]);
  const cache: InboxCache = {
    updatedAt: new Date().toISOString(),
    login: viewer.login,
    reviews: reviewsRes.items,
    assigned: assignedRes.items,
    myPrs: myPrsRes.items,
  };
  await taro.storage.user.set(STORAGE_INBOX_CACHE_KEY, cache);
  return cache;
}

async function ensureSectionId(
  taro: TaroPluginSdk,
  listId: string,
  sectionName: string,
  cache: Map<string, string>
): Promise<string | null> {
  const clean = sectionName.trim();
  if (!clean) return null;
  const key = clean.toLowerCase();
  if (cache.has(key)) return cache.get(key)!;
  const existing = await taro.workspace.tasks.listSections(listId);
  for (const s of existing) {
    cache.set(s.name.trim().toLowerCase(), s.id);
  }
  if (cache.has(key)) return cache.get(key)!;
  const created = await taro.workspace.tasks.addSection(listId, clean);
  cache.set(key, created.id);
  return created.id;
}

export async function syncIssueToTaskList(
  taro: TaroPluginSdk,
  listId: string,
  owner: string,
  repo: string,
  issue: GitHubIssue,
  opts: {
    sectionMode?: string;
    priorityRules?: ReturnType<typeof parsePriorityRules>;
    sectionCache?: Map<string, string>;
    syncMap?: Record<string, SyncTaskRecord>;
  } = {}
): Promise<'created' | 'updated'> {
  const fullName = repoFullName(owner, repo);
  const isPr = Boolean(issue.pull_request);
  const normKey = taskSyncKey(listId, fullName, issue.number);
  const syncMap =
    opts.syncMap ||
    ((await taro.storage.workspace.get<Record<string, SyncTaskRecord>>(STORAGE_TASK_MAP_KEY)) || {});
  const sectionCache = opts.sectionCache || new Map<string, string>();
  let priorityRules = opts.priorityRules;
  let sectionMode = opts.sectionMode;
  if (!priorityRules || sectionMode === undefined) {
    const wsCfg = await taro.config.getWorkspace();
    priorityRules = priorityRules || parsePriorityRules(wsCfg.priority_labels);
    sectionMode = sectionMode ?? String(wsCfg.sync_section_mode || 'repo');
  }

  let sectionName = '';
  if (sectionMode === 'repo') sectionName = fullName;
  else if (sectionMode === 'milestone') sectionName = issue.milestone?.title || 'No milestone';
  else if (sectionMode === 'type') sectionName = isPr ? 'Pull Requests' : 'Issues';
  const sectionId = sectionName ? await ensureSectionId(taro, listId, sectionName, sectionCache) : null;

  const titlePrefix = isPr ? `[PR #${issue.number}] ` : `[#${issue.number}] `;
  const title = `${titlePrefix}${issue.title}`;
  const dueDate = issue.milestone?.due_on ? issue.milestone.due_on.slice(0, 10) : undefined;
  const priority = resolveIssuePriority(issue.labels || [], priorityRules);
  const labels = (issue.labels || []).slice(0, 6).map((l) => ({
    name: l.name,
    color: normalizeHexColor(l.color, '#64748b'),
  }));
  const bodySnippet = issue.body ? `\n\n${issue.body.slice(0, 400)}` : '';
  const description = `${fullName}#${issue.number}\n${issue.html_url}${bodySnippet}`;

  const found = findTaskSyncEntry(syncMap, listId, fullName, issue.number);
  if (found) {
    const existing = found.record;
    const stateChanged = existing.state !== issue.state;
    try {
      await taro.workspace.tasks.update(listId, existing.taskId, {
        title,
        description,
        dueDate: dueDate ?? null,
        priority,
        sectionId,
        labels,
      });
      if (found.key !== normKey) delete syncMap[found.key];
      syncMap[normKey] = {
        ...existing,
        repo: fullName,
        state: issue.state,
        updatedAt: issue.updated_at,
      };
      // Persist updated state BEFORE toggling task completion so a reactive `task.completed`
      // event never echoes back to GitHub with a stale `state: 'open'`.
      if (stateChanged) {
        await taro.storage.workspace.set(STORAGE_TASK_MAP_KEY, syncMap);
        await taro.workspace.tasks.complete(listId, existing.taskId, issue.state === 'closed');
      } else if (!opts.syncMap) {
        await taro.storage.workspace.set(STORAGE_TASK_MAP_KEY, syncMap);
      }
      return 'updated';
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      // Only recreate if the mapped task was deleted; propagate permission/quota errors.
      if (msg && !/not found|missing|deleted/i.test(msg)) {
        throw err;
      }
      if (found.key !== normKey) delete syncMap[found.key];
    }
  }

  const created = await taro.workspace.tasks.add(listId, {
    title,
    description,
    dueDate,
    priority,
    sectionId,
    labels,
  });
  syncMap[normKey] = {
    taskId: created.id,
    listId,
    repo: fullName,
    number: issue.number,
    isPr,
    state: issue.state,
    updatedAt: issue.updated_at,
  };
  if (issue.state === 'closed') {
    await taro.storage.workspace.set(STORAGE_TASK_MAP_KEY, syncMap);
    await taro.workspace.tasks.complete(listId, created.id, true);
  } else if (!opts.syncMap) {
    await taro.storage.workspace.set(STORAGE_TASK_MAP_KEY, syncMap);
  }
  return 'created';
}

export async function syncReposToTaskList(
  taro: TaroPluginSdk,
  gh: GitHubClient,
  opts: {
    listId?: string;
    onlyRepo?: { owner: string; repo: string };
    interactive?: boolean;
  } = {}
): Promise<{ created: number; updated: number; skippedPrivate: number; reposSynced: number }> {
  const run = async () => {
    if (!taro.context.canEdit) {
      throw new Error('You need edit permissions in this workspace to sync GitHub issues.');
    }
    const wsCfg = await taro.config.getWorkspace();
    const listId = opts.listId || (typeof wsCfg.target_tasklist === 'string' ? wsCfg.target_tasklist : '');
    if (!listId) {
      throw new Error('Select a Target Task List in GitHub plugin settings first.');
    }

    const includePrs = Boolean(wsCfg.sync_include_prs);
    const sectionMode = String(wsCfg.sync_section_mode || 'repo');
    const priorityRules = parsePriorityRules(wsCfg.priority_labels);
    const wsRepos = await listWorkspaceRepoItems(taro);

    const targets: Array<{ owner: string; repo: string }> = [];
    if (opts.onlyRepo) {
      targets.push({ owner: opts.onlyRepo.owner, repo: opts.onlyRepo.repo });
    } else {
      for (const r of wsRepos) {
        targets.push({ owner: r.owner, repo: r.repo });
      }
      if (targets.length === 0 && typeof wsCfg.default_repo === 'string') {
        const parsed = parseRepoSpec(wsCfg.default_repo);
        if (parsed) targets.push(parsed);
      }
    }

    if (targets.length === 0) {
      throw new Error('Add a GitHub Repository item or set a Default repository in settings first.');
    }

    const syncMap = (await taro.storage.workspace.get<Record<string, SyncTaskRecord>>(STORAGE_TASK_MAP_KEY)) || {};
    const sectionCache = new Map<string, string>();
    let created = 0;
    let updated = 0;
    let skippedPrivate = 0;
    let reposSynced = 0;

    for (const target of targets) {
      let repoMeta;
      try {
        repoMeta = await gh.getRepo(target.owner, target.repo);
      } catch (err) {
        if (err instanceof GitHubApiError && (err.isNotFound || err.isAuthError || err.isForbidden)) continue;
        throw err;
      }

      const allowPrivate = repoMeta.private
        ? await getUserPrivateWorkspaceSyncOptIn(taro, repoMeta.owner.login, repoMeta.name)
        : false;
      const allowed = await confirmPrivateWorkspaceExport(taro, {
        isPrivate: repoMeta.private,
        fullName: repoMeta.full_name,
        targetLabel: 'Task List',
        allowOptIn: allowPrivate,
        interactive: Boolean(opts.interactive),
      });
      if (!allowed) {
        skippedPrivate++;
        continue;
      }

      const canonOwner = repoMeta.owner.login;
      const canonRepo = repoMeta.name;
      const canonLower = repoMeta.full_name.toLowerCase();

      // Paginate open issues (sorted by most recently updated) so busy or PR-heavy repos don't miss older open issues.
      const rawOpen = await gh.paginate<GitHubIssue>(
        `/repos/${encodeURIComponent(canonOwner)}/${encodeURIComponent(canonRepo)}/issues?state=open&sort=updated&direction=desc&per_page=50`,
        4
      );
      const openFiltered = rawOpen.filter((it) => includePrs || !it.pull_request);
      const seenNumbers = new Set<number>();

      for (const issue of openFiltered) {
        seenNumbers.add(issue.number);
        const outcome = await syncIssueToTaskList(taro, listId, canonOwner, canonRepo, issue, {
          sectionMode,
          priorityRules,
          sectionCache,
          syncMap,
        });
        if (outcome === 'created') created++;
        else updated++;
      }

      // Reconcile any previously tracked open issues for this repo/list that are no longer in the open list.
      // Fetch issues concurrently, then apply task mutations sequentially so ensureSectionId never races.
      const trackedOpen = Object.values(syncMap).filter(
        (rec) =>
          rec.listId === listId &&
          rec.repo.toLowerCase() === canonLower &&
          rec.state === 'open' &&
          !seenNumbers.has(rec.number) &&
          (includePrs || !rec.isPr)
      );
      if (trackedOpen.length > 0) {
        const fetched = await runWithConcurrency(trackedOpen.slice(0, 40), 4, async (rec) => {
          try {
            return await gh.getIssue(canonOwner, canonRepo, rec.number);
          } catch {
            return null;
          }
        });
        for (const latest of fetched) {
          if (!latest) continue;
          const outcome = await syncIssueToTaskList(taro, listId, canonOwner, canonRepo, latest, {
            sectionMode,
            priorityRules,
            sectionCache,
            syncMap,
          });
          if (outcome === 'created') created++;
          else updated++;
        }
      }

      // Persist after each repository so a later repo failure never loses created task mappings.
      await taro.storage.workspace.set(STORAGE_TASK_MAP_KEY, syncMap);
      reposSynced++;
    }

    await taro.storage.user.set(STORAGE_LAST_SYNC_KEY, new Date().toISOString());
    return { created, updated, skippedPrivate, reposSynced };
  };

  const next = taskSyncQueue.then(run, run);
  taskSyncQueue = next.catch(() => {});
  return next;
}

export async function syncMilestonesToCalendar(
  taro: TaroPluginSdk,
  gh: GitHubClient,
  opts: { calendarId?: string; onlyRepo?: { owner: string; repo: string }; interactive?: boolean; includeReleases?: boolean } = {}
): Promise<{ created: number; updated: number; skippedPrivate: number }> {
  const run = async () => {
    if (!taro.context.canEdit) {
      throw new Error('You need edit permissions in this workspace to sync GitHub milestones.');
    }
    const wsCfg = await taro.config.getWorkspace();
    const calendarId = opts.calendarId || (typeof wsCfg.target_calendar === 'string' ? wsCfg.target_calendar : '');
    if (!calendarId) {
      throw new Error('Select a Target Calendar in GitHub plugin settings first.');
    }

    const includeReleases = opts.includeReleases ?? (wsCfg.sync_include_releases !== false);
    const wsRepos = await listWorkspaceRepoItems(taro);
    const targets: Array<{ owner: string; repo: string }> = [];
    if (opts.onlyRepo) {
      targets.push({ owner: opts.onlyRepo.owner, repo: opts.onlyRepo.repo });
    } else {
      for (const r of wsRepos) {
        targets.push({ owner: r.owner, repo: r.repo });
      }
      if (targets.length === 0 && typeof wsCfg.default_repo === 'string') {
        const parsed = parseRepoSpec(wsCfg.default_repo);
        if (parsed) targets.push(parsed);
      }
    }
    if (!targets.length) throw new Error('No GitHub repositories configured to sync.');

    const sources = await taro.workspace.calendar.listCalendars(calendarId);
    let layer = sources.find((c) => c.name === 'GitHub Milestones');
    if (!layer) {
      const added = await taro.workspace.calendar.addCalendar(calendarId, {
        name: 'GitHub Milestones',
        colour: '#2563eb',
      });
      layer = { ...added, kind: 'local', readOnly: false };
    }
    let relLayer = sources.find((c) => c.name === 'GitHub Releases');
    if (includeReleases && !relLayer) {
      const added = await taro.workspace.calendar.addCalendar(calendarId, {
        name: 'GitHub Releases',
        colour: '#159a5f',
      });
      relLayer = { ...added, kind: 'local', readOnly: false };
    }

    const calMap = (await taro.storage.workspace.get<Record<string, SyncCalendarRecord>>(STORAGE_CAL_MAP_KEY)) || {};
    let created = 0;
    let updated = 0;
    let skippedPrivate = 0;

    for (const target of targets) {
      let repoMeta;
      try {
        repoMeta = await gh.getRepo(target.owner, target.repo);
      } catch (err) {
        if (err instanceof GitHubApiError && (err.isNotFound || err.isAuthError || err.isForbidden)) continue;
        throw err;
      }

      const allowPrivate = repoMeta.private
        ? await getUserPrivateWorkspaceSyncOptIn(taro, repoMeta.owner.login, repoMeta.name)
        : false;
      const allowed = await confirmPrivateWorkspaceExport(taro, {
        isPrivate: repoMeta.private,
        fullName: repoMeta.full_name,
        targetLabel: 'Calendar',
        allowOptIn: allowPrivate,
        interactive: Boolean(opts.interactive),
      });
      if (!allowed) {
        skippedPrivate++;
        continue;
      }

      const milestones = await gh.listMilestones(repoMeta.owner.login, repoMeta.name, 'all');
      for (const ms of milestones) {
        const mapKey = calSyncKey(calendarId, repoMeta.full_name, 'milestone', ms.number);
        const legacyKey = `${calendarId}:${repoMeta.full_name}:ms:${ms.number}`;
        const prev = calMap[mapKey] || calMap[legacyKey];
        if (!ms.due_on) continue;
        if (ms.state === 'closed' && !prev) continue;
        const day = ms.due_on.slice(0, 10);
        const closedBadge = ms.state === 'closed' ? ' [Closed]' : '';
        const title = `${repoMeta.name}: ${ms.title}${closedBadge}`;
        const notes = `Milestone #${ms.number} (${ms.state}, ${ms.closed_issues}/${ms.open_issues + ms.closed_issues} closed)\n${ms.html_url}${ms.description ? `\n\n${ms.description}` : ''}`;

        if (prev) {
          try {
            await taro.workspace.calendar.updateEvent(calendarId, prev.eventId, {
              title,
              start: day,
              end: day,
              allDay: true,
              notes,
              calendarId: layer.id,
            });
            if (legacyKey !== mapKey && calMap[legacyKey]) {
              calMap[mapKey] = { ...prev, key: mapKey };
              delete calMap[legacyKey];
            }
            updated++;
            continue;
          } catch (err) {
            const msg = err instanceof Error ? err.message : '';
            if (msg && !/not found|missing|deleted/i.test(msg)) throw err;
          }
        }

        const added = await taro.workspace.calendar.addEvent(calendarId, {
          title,
          start: day,
          end: day,
          allDay: true,
          notes,
          calendarId: layer.id,
          colour: layer.colour,
        });
        if (legacyKey !== mapKey) delete calMap[legacyKey];
        calMap[mapKey] = {
          eventId: added.id,
          calendarId,
          sourceId: layer.id,
          repo: repoMeta.full_name,
          kind: 'milestone',
          key: mapKey,
        };
        created++;
      }

      if (includeReleases && relLayer) {
        const releases = await gh.listReleases(repoMeta.owner.login, repoMeta.name, 20).catch(() => []);
        for (const rel of releases) {
          if (rel.draft) continue;
          const dateIso = rel.published_at || rel.created_at;
          if (!dateIso) continue;
          const day = dateIso.slice(0, 10);
          const mapKey = calSyncKey(calendarId, repoMeta.full_name, 'release', rel.tag_name);
          const legacyKey = `${calendarId}:${repoMeta.full_name}:rel:${rel.tag_name}`;
          const title = `${repoMeta.name} ${rel.tag_name}${rel.prerelease ? ' (pre)' : ''}`;
          const notes = `Release ${rel.name || rel.tag_name}\n${rel.html_url}${rel.body ? `\n\n${rel.body.slice(0, 500)}` : ''}`;
          const prev = calMap[mapKey] || calMap[legacyKey];
          if (prev) {
            try {
              await taro.workspace.calendar.updateEvent(calendarId, prev.eventId, {
                title,
                start: day,
                end: day,
                allDay: true,
                notes,
                calendarId: relLayer.id,
              });
              if (legacyKey !== mapKey && calMap[legacyKey]) {
                calMap[mapKey] = { ...prev, key: mapKey };
                delete calMap[legacyKey];
              }
              updated++;
              continue;
            } catch (err) {
              const msg = err instanceof Error ? err.message : '';
              if (msg && !/not found|missing|deleted/i.test(msg)) throw err;
            }
          }
          const added = await taro.workspace.calendar.addEvent(calendarId, {
            title,
            start: day,
            end: day,
            allDay: true,
            notes,
            calendarId: relLayer.id,
            colour: relLayer.colour,
          });
          if (legacyKey !== mapKey) delete calMap[legacyKey];
          calMap[mapKey] = {
            eventId: added.id,
            calendarId,
            sourceId: relLayer.id,
            repo: repoMeta.full_name,
            kind: 'release',
            key: mapKey,
          };
          created++;
        }
      }

      // Persist per repository so later failures never duplicate already-created events.
      await taro.storage.workspace.set(STORAGE_CAL_MAP_KEY, calMap);
    }

    return { created, updated, skippedPrivate };
  };

  const next = calSyncQueue.then(run, run);
  calSyncQueue = next.catch(() => {});
  return next;
}

/** Pin a single GitHub issue, PR, or commit summary card onto a Taro Board. */
export async function pinCardToBoard(
  taro: TaroPluginSdk,
  opts: {
    repoFullName: string;
    isPrivate: boolean;
    heading: string;
    details: string;
    url: string;
    color?: string;
    boardId?: string;
  }
): Promise<{ boardId: string; boardTitle: string; noteId: string } | null> {
  if (!taro.context.canEdit) {
    throw new Error('You need edit permissions in this workspace to pin cards to a Board.');
  }
  const ok = await confirmPrivateWorkspaceExport(taro, {
    isPrivate: opts.isPrivate,
    fullName: opts.repoFullName,
    targetLabel: 'Board',
    interactive: true,
  });
  if (!ok) return null;

  const wsCfg = await taro.config.getWorkspace();
  const boards = await taro.workspace.listItems({ kind: 'board' });
  const preferredId = opts.boardId || (typeof wsCfg.target_board === 'string' ? wsCfg.target_board : '');
  const board = preferredId ? boards.find((b) => b.id === preferredId) : boards[0];
  if (!board) {
    throw new Error(
      preferredId
        ? 'The configured Target Board was not found. Pick another Target Board in GitHub settings.'
        : 'No Board found in this workspace. Create a Board or set a Target Board in GitHub settings first.'
    );
  }

  const existing = await taro.workspace.boards.listElements(board.id);
  const baseY = existing.reduce((max, el) => Math.max(max, (el.y || 0) + (el.h || 0)), 0) + 32;
  const text = `**${opts.heading}**\n\n${opts.details}\n\n[Open on GitHub](${opts.url})`;
  const added = await taro.workspace.boards.addNote(board.id, {
    text,
    x: 40,
    y: baseY,
    w: 288,
    h: 168,
    color: opts.color || '#f8fafc',
  });
  return { boardId: board.id, boardTitle: board.title || 'Board', noteId: added.id };
}

/**
 * Export a repository's summary metrics, open issues/PRs, and recent commits into a new Taro Sheet.
 * Respects the shared-workspace private-repo confirmation guard.
 */
export async function exportRepoToSheet(
  taro: TaroPluginSdk,
  gh: GitHubClient,
  spec?: { owner: string; repo: string }
): Promise<{ sheetItemId: string; rowCount: number } | null> {
  if (!taro.context.canEdit) {
    throw new Error('You need edit permissions in this workspace to export to a Spreadsheet.');
  }
  const target = spec || (await resolveDefaultRepoSpec(taro));
  if (!target) {
    throw new Error('Add a GitHub Repository item or set a Default repository in settings first.');
  }
  const repo = await gh.getRepo(target.owner, target.repo);
  if (!taro.context.canEdit) {
    throw new Error('You need edit permissions in this workspace to pin cards to a Board.');
  }
  const ok = await confirmPrivateWorkspaceExport(taro, {
    isPrivate: repo.private,
    fullName: repo.full_name,
    targetLabel: 'Spreadsheet',
    interactive: true,
  });
  if (!ok) return null;

  const [rawIssues, contributors] = await Promise.all([
    gh.listIssues(target.owner, target.repo, { state: 'all', perPage: 40 }).catch(() => []),
    gh.getContributorsStats(target.owner, target.repo).catch(() => ({ status: 0, contributors: [] })),
  ]);

  const created = await taro.workspace.createItem({
    kind: 'sheet',
    title: `${repo.name} · GitHub Report`,
  });
  const sheets = await taro.workspace.sheets.listSheets(created.id);
  const tabName = sheets[0]?.name || 'Sheet1';

  const itemsSlice = rawIssues.slice(0, 35);
  const issueStartRow = 4; // 1-based Excel row for first item (row index 3)
  const issueEndRow = issueStartRow + Math.max(0, itemsSlice.length - 1);

  const rows: string[][] = [
    ['Repository', escapeSheetTextCell(repo.full_name), 'Stars', String(repo.stargazers_count), 'Forks', String(repo.forks_count), 'Open', String(repo.open_issues_count)],
    itemsSlice.length
      ? [
          'Open items',
          `=COUNTIF(C${issueStartRow}:C${issueEndRow},"open")`,
          'Closed items',
          `=COUNTIF(C${issueStartRow}:C${issueEndRow},"closed")`,
          'PRs',
          `=COUNTIF(B${issueStartRow}:B${issueEndRow},"PR")`,
          'Issues',
          `=COUNTIF(B${issueStartRow}:B${issueEndRow},"Issue")`,
        ]
      : [],
    ['#', 'Type', 'State', 'Title', 'Author', 'Labels', 'Updated', 'URL'],
  ];

  for (const it of itemsSlice) {
    rows.push([
      `#${it.number}`,
      it.pull_request ? 'PR' : 'Issue',
      it.state,
      escapeSheetTextCell(it.title),
      escapeSheetTextCell(it.user?.login || ''),
      escapeSheetTextCell(it.labels.map((l) => l.name).join(', ')),
      it.updated_at.slice(0, 10),
      escapeSheetTextCell(it.html_url),
    ]);
  }

  if (contributors.contributors.length) {
    rows.push([]);
    rows.push(['Contributor', 'Total Commits', 'Additions', 'Deletions']);
    const contribStartRow = rows.length + 1; // 1-based Excel row
    const sorted = [...contributors.contributors].sort((a, b) => b.total - a.total).slice(0, 15);
    for (const c of sorted) {
      const adds = c.weeks.reduce((s, w) => s + w.a, 0);
      const dels = c.weeks.reduce((s, w) => s + w.d, 0);
      rows.push([escapeSheetTextCell(c.author?.login || 'unknown'), String(c.total), String(adds), String(dels)]);
    }
    const contribEndRow = rows.length;
    rows.push([
      'Total',
      `=SUM(B${contribStartRow}:B${contribEndRow})`,
      `=SUM(C${contribStartRow}:C${contribEndRow})`,
      `=SUM(D${contribStartRow}:D${contribEndRow})`,
    ]);
  }

  // Batch cell writes in parallel chunks for snappy export speed.
  const writes: Array<[number, number, string]> = [];
  for (let r = 0; r < rows.length; r++) {
    const line = rows[r];
    for (let c = 0; c < line.length; c++) {
      if (line[c] !== '') writes.push([r, c, line[c]]);
    }
  }
  const BATCH_SIZE = 24;
  for (let i = 0; i < writes.length; i += BATCH_SIZE) {
    await Promise.all(
      writes.slice(i, i + BATCH_SIZE).map(([r, c, val]) => taro.workspace.sheets.setCell(created.id, tabName, r, c, val))
    );
  }

  await taro.ui.openItem(created.id);
  return { sheetItemId: created.id, rowCount: rows.length };
}

interface AlertSeenState {
  initialised: boolean;
  failedRunIds: number[];
  reviewPrIds: number[];
}

/**
 * Quiet background watcher for newly failed default-branch CI runs and newly assigned PR reviews.
 * Stores seen IDs strictly in per-user encrypted storage and establishes a silent baseline on first run.
 */
export async function checkWorkspaceAlerts(
  taro: TaroPluginSdk,
  gh: GitHubClient
): Promise<{ newFailures: number; newReviews: number }> {
  const userCfg = await taro.config.getUser();
  if (userCfg.enable_alerts === false) return { newFailures: 0, newReviews: 0 };

  const signedIn = await gh.hasToken();
  const prev = (await taro.storage.user.get<AlertSeenState>(STORAGE_ALERT_SEEN_KEY)) || {
    initialised: false,
    failedRunIds: [],
    reviewPrIds: [],
  };
  const seenRuns = new Set<number>(prev.failedRunIds || []);
  const seenReviews = new Set<number>(prev.reviewPrIds || []);

  const newFailureMsgs: string[] = [];
  const newReviewMsgs: string[] = [];

  const wsRepos = await listWorkspaceRepoItems(taro);
  await runWithConcurrency(wsRepos.slice(0, 8), 4, async (r) => {
    try {
      const repo = await gh.getRepo(r.owner, r.repo);
      const runs = await gh.listWorkflowRuns(r.owner, r.repo, { branch: repo.default_branch, perPage: 6 });
      // Check the latest run of each distinct workflow so a fast passing workflow never masks a failed main workflow.
      const seenWorkflows = new Set<string>();
      for (const run of runs) {
        const wfKey = run.name || String(run.id);
        if (seenWorkflows.has(wfKey)) continue;
        seenWorkflows.add(wfKey);
        if (run.conclusion === 'failure' && !seenRuns.has(run.id)) {
          seenRuns.add(run.id);
          if (prev.initialised) {
            newFailureMsgs.push(`${r.repo}: ${run.display_title || run.name || 'Workflow'} failed`);
          }
        }
      }
    } catch {
      // Ignore unreachable or inaccessible repos.
    }
  });

  if (signedIn) {
    try {
      const viewer = await gh.getViewer();
      if (viewer?.login) {
        const revRes = await gh.searchIssues(`is:open is:pr review-requested:${viewer.login}`, 10);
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
      // Ignore search errors.
    }
  }

  await taro.storage.user.set(STORAGE_ALERT_SEEN_KEY, {
    initialised: true,
    failedRunIds: [...seenRuns].slice(-60),
    reviewPrIds: [...seenReviews].slice(-60),
  });

  if (newFailureMsgs.length) {
    await taro.ui.toast(`GitHub CI failed: ${newFailureMsgs[0]}${newFailureMsgs.length > 1 ? ` (+${newFailureMsgs.length - 1} more)` : ''}`, 'error');
  }
  if (newReviewMsgs.length) {
    await taro.ui.toast(`New GitHub review request: ${newReviewMsgs[0]}${newReviewMsgs.length > 1 ? ` (+${newReviewMsgs.length - 1} more)` : ''}`, 'info');
  }

  return { newFailures: newFailureMsgs.length, newReviews: newReviewMsgs.length };
}

export async function createIssueFromNoteAction(taro: TaroPluginSdk, gh: GitHubClient, noteId: string): Promise<void> {
  const signedIn = await gh.hasToken();
  if (!signedIn) {
    await taro.ui.toast('Sign in with GitHub in plugin settings first.', 'error');
    return;
  }
  const target = await resolveDefaultRepoSpec(taro);
  if (!target) {
    await taro.ui.toast('Add a GitHub Repository item or set a Default repository in settings.', 'error');
    return;
  }
  const item = await taro.workspace.getItem(noteId);
  const title = item?.title?.trim() || 'Issue from Taro Note';
  const body = await taro.workspace.notes.readText(noteId);
  const ok = await taro.ui.confirm(`Create GitHub issue "${title}" in ${repoFullName(target.owner, target.repo)}?`);
  if (!ok) return;

  const created = await gh.createIssue(target.owner, target.repo, { title, body });
  await taro.workspace.notes.appendText(noteId, `\n\n---\nGitHub Issue: [#${created.number}](${created.html_url})`);
  await taro.ui.toast(`Created ${repoFullName(target.owner, target.repo)}#${created.number}.`, 'success');
}

export async function dropIssuesOntoBoardAction(taro: TaroPluginSdk, gh: GitHubClient, boardId: string): Promise<void> {
  if (!taro.context.canEdit) {
    await taro.ui.toast('You need edit permissions in this workspace to add cards to a Board.', 'error');
    return;
  }
  const target = await resolveDefaultRepoSpec(taro);
  if (!target) {
    await taro.ui.toast('Add a GitHub Repository item or set a Default repository first.', 'error');
    return;
  }
  const repoMeta = await gh.getRepo(target.owner, target.repo);
  if (!taro.context.canEdit) {
    throw new Error('You need edit permissions in this workspace to pin cards to a Board.');
  }
  const ok = await confirmPrivateWorkspaceExport(taro, {
    isPrivate: repoMeta.private,
    fullName: repoMeta.full_name,
    targetLabel: 'Board',
    interactive: true,
  });
  if (!ok) return;
  const issues = (await gh.listIssues(target.owner, target.repo, { state: 'open', perPage: 30 }))
    .filter((i) => !i.pull_request)
    .slice(0, 9);
  if (!issues.length) {
    await taro.ui.toast(`No open issues found in ${repoMeta.full_name}.`, 'info');
    return;
  }
  const existing = await taro.workspace.boards.listElements(boardId);
  const baseY = existing.reduce((max, el) => Math.max(max, (el.y || 0) + (el.h || 0)), 0) + 40;
  for (let i = 0; i < issues.length; i++) {
    const iss = issues[i];
    const col = i % 3;
    const row = Math.floor(i / 3);
    const labelStr = iss.labels.length ? `\nLabels: ${iss.labels.map((l) => l.name).join(', ')}` : '';
    const color = iss.labels[0]?.color ? normalizeHexColor(iss.labels[0].color, '#fef08a') : '#fef08a';
    await taro.workspace.boards.addNote(boardId, {
      text: `**#${iss.number} ${iss.title}**\n${repoMeta.full_name}${labelStr}\n${iss.html_url}`,
      x: 40 + col * 270,
      y: baseY + row * 185,
      w: 250,
      h: 165,
      color,
    });
  }
  await taro.ui.toast(`Added ${issues.length} issue card(s) from ${repoMeta.full_name} to Board.`, 'success');
}

export async function draftChangelogNote(
  taro: TaroPluginSdk,
  gh: GitHubClient,
  explicitRepo?: { owner: string; repo: string },
  compare?: { base: string; head: string }
): Promise<{ itemId: string } | null> {
  if (!taro.context.canEdit) {
    throw new Error('You need edit permissions in this workspace to create a changelog Note.');
  }
  const target = explicitRepo || (await resolveDefaultRepoSpec(taro));
  if (!target) throw new Error('No repository configured for changelog generation.');
  const repoMeta = await gh.getRepo(target.owner, target.repo);
  if (!taro.context.canEdit) {
    throw new Error('You need edit permissions in this workspace to pin cards to a Board.');
  }
  const ok = await confirmPrivateWorkspaceExport(taro, {
    isPrivate: repoMeta.private,
    fullName: repoMeta.full_name,
    targetLabel: 'Note',
    interactive: true,
  });
  if (!ok) return null;
  const fullName = repoMeta.full_name;

  let title = `${target.repo} changelog`;
  const lines: string[] = [];

  if (compare) {
    const diff = await gh.compareRefs(target.owner, target.repo, compare.base, compare.head);
    title = `${target.repo}: ${compare.base}...${compare.head}`;
    lines.push(`# ${fullName} (${compare.base}...${compare.head})`);
    lines.push('');
    lines.push(`- **Commits:** ${diff.total_commits} (ahead by ${diff.ahead_by}, behind by ${diff.behind_by})`);
    lines.push(`- **Compare:** ${diff.html_url}`);
    lines.push('');
    lines.push('## Commits');
    for (const c of diff.commits.slice(0, 80)) {
      const author = c.author?.login ? ` (@${c.author.login})` : '';
      lines.push(`- \`${c.sha.slice(0, 7)}\` ${firstLine(c.commit.message)}${author}`);
    }
  } else {
    const prs = await gh.listPullRequests(target.owner, target.repo, { state: 'closed', perPage: 30 });
    const merged = prs.filter((p) => Boolean(p.merged_at)).slice(0, 25);
    const today = new Date().toISOString().slice(0, 10);
    title = `${target.repo} changelog (${today})`;
    lines.push(`# ${fullName} changelog (${today})`);
    lines.push('');
    if (merged.length > 0) {
      lines.push('## Recently merged pull requests');
      for (const pr of merged) {
        const who = pr.user?.login ? ` by @${pr.user.login}` : '';
        lines.push(`- [#${pr.number}](${pr.html_url}) ${pr.title}${who}`);
      }
    } else {
      const commits = await gh.listCommits(target.owner, target.repo, { perPage: 25 });
      lines.push('## Recent commits');
      for (const c of commits) {
        lines.push(`- \`${c.sha.slice(0, 7)}\` ${firstLine(c.commit.message)}`);
      }
    }
  }

  const created = await taro.workspace.createItem({ kind: 'note', title });
  await taro.workspace.notes.replaceText(created.id, lines.join('\n'));
  await taro.ui.openItem(created.id);
  return { itemId: created.id };
}

export async function handleTaskCompletedEvent(
  taro: TaroPluginSdk,
  gh: GitHubClient,
  payload: Record<string, unknown>
): Promise<void> {
  if (payload.done === false) return;
  const wsCfg = await taro.config.getWorkspace();
  if (!wsCfg.close_on_complete) return;
  const taskId = String(payload.taskId || '');
  const listId = String(payload.listId || '');
  if (!taskId || !listId) return;
  const signedIn = await gh.hasToken();
  if (!signedIn) return;

  const syncMap = (await taro.storage.workspace.get<Record<string, SyncTaskRecord>>(STORAGE_TASK_MAP_KEY)) || {};
  const matchEntry = Object.entries(syncMap).find(
    ([, rec]) => rec.taskId === taskId && rec.listId === listId && !rec.isPr && rec.state === 'open'
  );
  if (!matchEntry) return;
  const [key, rec] = matchEntry;
  const parsed = parseRepoSpec(rec.repo);
  if (!parsed) return;
  try {
    await gh.updateIssueState(parsed.owner, parsed.repo, rec.number, 'closed');
    syncMap[key] = { ...rec, state: 'closed', updatedAt: new Date().toISOString() };
    await taro.storage.workspace.set(STORAGE_TASK_MAP_KEY, syncMap);
    await taro.ui.toast(`Closed GitHub issue ${rec.repo}#${rec.number}.`, 'success');
  } catch (err) {
    await taro.ui.toast(
      `Could not close ${rec.repo}#${rec.number} on GitHub: ${err instanceof Error ? err.message : 'permission denied'}`,
      'error'
    );
  }
}

export function registerSproutTools(taro: TaroPluginSdk, gh: GitHubClient): void {
  const requireRepo = async (argRepo: unknown) => {
    const spec = await resolveDefaultRepoSpec(taro, typeof argRepo === 'string' ? argRepo : undefined);
    if (!spec) throw new Error('Specify a repository in owner/repo format or add a GitHub Repository item to this workspace.');
    return spec;
  };

  taro.register.onSproutTool('repo_overview', async (args) => {
    const { owner, repo } = await requireRepo(args.repo);
    const [info, languages, branches, commits, runs] = await Promise.all([
      gh.getRepo(owner, repo),
      gh.getLanguages(owner, repo),
      gh.listBranches(owner, repo, 20),
      gh.listCommits(owner, repo, { perPage: 10 }),
      gh.listWorkflowRuns(owner, repo, { perPage: 5 }).catch(() => []),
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
        date: c.commit.author.date,
      })),
      recentCiRuns: runs.map((r) => ({
        name: r.name,
        branch: r.head_branch,
        status: r.status,
        conclusion: r.conclusion,
      })),
    };
  });

  taro.register.onSproutTool('search_issues', async (args) => {
    const rawQ = String(args.query || 'is:open').trim();
    const spec = args.repo ? parseRepoSpec(String(args.repo)) : await resolveDefaultRepoSpec(taro);
    const fullQuery = spec && !rawQ.includes('repo:') ? `repo:${repoFullName(spec.owner, spec.repo)} ${rawQ}` : rawQ;
    const limit = Math.min(30, Math.max(1, Number(args.limit) || 15));
    const res = await gh.searchIssues(fullQuery, limit);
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
        updatedAt: it.updated_at,
      })),
    };
  });

  taro.register.onSproutTool('get_issue', async (args) => {
    const { owner, repo } = await requireRepo(args.repo);
    const num = Number(args.number);
    if (!Number.isFinite(num) || num <= 0) throw new Error('Provide a valid issue number.');
    const [issue, comments] = await Promise.all([
      gh.getIssue(owner, repo, num),
      gh.listIssueComments(owner, repo, num, 20),
    ]);
    return {
      number: issue.number,
      title: issue.title,
      state: issue.state,
      author: issue.user?.login,
      labels: issue.labels.map((l) => l.name),
      milestone: issue.milestone?.title || null,
      body: (issue.body || '').slice(0, 8000),
      url: issue.html_url,
      comments: comments.map((c) => ({
        author: c.user?.login,
        createdAt: c.created_at,
        body: c.body.slice(0, 2000),
      })),
    };
  });

  taro.register.onSproutTool('get_pr_diff', async (args) => {
    const { owner, repo } = await requireRepo(args.repo);
    const num = Number(args.number);
    if (!Number.isFinite(num) || num <= 0) throw new Error('Provide a valid pull request number.');
    const [pr, files] = await Promise.all([
      gh.getPullRequest(owner, repo, num),
      gh.listPullRequestFiles(owner, repo, num),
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
      body: (pr.body || '').slice(0, 4000),
      files: files.slice(0, 25).map((f) => ({
        filename: f.filename,
        status: f.status,
        additions: f.additions,
        deletions: f.deletions,
        patch: f.patch ? f.patch.slice(0, 2500) : null,
      })),
    };
  });

  taro.register.onSproutTool('compare_refs', async (args) => {
    const { owner, repo } = await requireRepo(args.repo);
    const base = String(args.base || '').trim();
    const head = String(args.head || '').trim();
    if (!base || !head) throw new Error('Provide both base and head refs.');
    const cmp = await gh.compareRefs(owner, repo, base, head);
    return {
      status: cmp.status,
      aheadBy: cmp.ahead_by,
      behindBy: cmp.behind_by,
      totalCommits: cmp.total_commits,
      url: cmp.html_url,
      commits: cmp.commits.slice(0, 50).map((c) => ({
        sha: c.sha.slice(0, 7),
        message: firstLine(c.commit.message),
        author: c.author?.login || c.commit.author.name,
      })),
      files: (cmp.files || []).slice(0, 30).map((f) => ({
        filename: f.filename,
        status: f.status,
        additions: f.additions,
        deletions: f.deletions,
      })),
    };
  });

  taro.register.onSproutTool('read_file', async (args) => {
    const { owner, repo } = await requireRepo(args.repo);
    const filePath = String(args.path || '').trim();
    if (!filePath) throw new Error('Provide a repository file path.');
    const ref = typeof args.ref === 'string' && args.ref.trim() ? args.ref.trim() : undefined;
    const content = await gh.getRawFile(owner, repo, filePath, ref);
    return {
      repo: repoFullName(owner, repo),
      path: filePath,
      ref: ref || 'default',
      truncated: content.length > 20_000,
      content: content.slice(0, 20_000),
    };
  });

  taro.register.onSproutTool('list_actions', async (args) => {
    const { owner, repo } = await requireRepo(args.repo);
    const limit = Math.min(20, Math.max(1, Number(args.limit) || 10));
    const runs = await gh.listWorkflowRuns(owner, repo, { perPage: limit });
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
        url: r.html_url,
      })),
    };
  });

  taro.register.onSproutTool('create_issue', async (args) => {
    const { owner, repo } = await requireRepo(args.repo);
    const title = String(args.title || '').trim();
    if (!title) throw new Error('Issue title is required.');
    const body = typeof args.body === 'string' ? args.body : undefined;
    const labels = Array.isArray(args.labels) ? args.labels.map(String) : undefined;
    const created = await gh.createIssue(owner, repo, { title, body, labels });
    return { number: created.number, title: created.title, url: created.html_url };
  });

  taro.register.onSproutTool('comment_issue', async (args) => {
    const { owner, repo } = await requireRepo(args.repo);
    const num = Number(args.number);
    const body = String(args.body || '').trim();
    if (!Number.isFinite(num) || num <= 0 || !body) throw new Error('Provide valid issue number and body.');
    const c = await gh.addComment(owner, repo, num, body);
    return { id: c.id, url: c.html_url };
  });

  taro.register.onSproutTool('sync_now', async (args) => {
    const spec = args.repo ? parseRepoSpec(String(args.repo)) : null;
    const result = await syncReposToTaskList(taro, gh, { onlyRepo: spec || undefined, interactive: false });
    return result;
  });
}
