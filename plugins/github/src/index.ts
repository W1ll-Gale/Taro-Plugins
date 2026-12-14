/// <reference path="../../../sdk/index.d.ts" />
import { GitHubClient } from './githubApi';
import { mountRepoView } from './repoView';
import { mountSettingsView } from './settingsView';
import {
  checkWorkspaceAlerts,
  createIssueFromNoteAction,
  draftChangelogNote,
  dropIssuesOntoBoardAction,
  exportRepoToSheet,
  handleTaskCompletedEvent,
  refreshPersonalInbox,
  registerSproutTools,
  syncMilestonesToCalendar,
  syncReposToTaskList,
} from './sync';
import { mountWidgetView } from './widgetView';

const taro = window.taro;
const gh = new GitHubClient(taro);

// ---- Commands ----

taro.register.onCommand('sync_now', async () => {
  const wsCfg = await taro.config.getWorkspace();
  const summary: string[] = [];
  if (wsCfg.target_tasklist) {
    const t = await syncReposToTaskList(taro, gh, { interactive: true });
    summary.push(`Tasks: +${t.created}, ${t.updated} updated`);
  }
  if (wsCfg.target_calendar) {
    const c = await syncMilestonesToCalendar(taro, gh, { interactive: true });
    summary.push(`Milestones: +${c.created}, ${c.updated} updated`);
  }
  if (!summary.length) {
    await taro.ui.toast('Configure a Target Task List or Calendar in GitHub plugin settings first.', 'info');
    return { ok: false };
  }
  await taro.ui.toast(`GitHub sync: ${summary.join(' · ')}`, 'success');
  return { ok: true, summary };
});

taro.register.onCommand('new_repo_item', async () => {
  const created = await taro.workspace.createItem({ kind: 'repo', title: 'GitHub Repository' });
  await taro.ui.openItem(created.id);
  return created;
});

taro.register.onCommand('sync_milestones', async () => {
  const res = await syncMilestonesToCalendar(taro, gh, { interactive: true });
  await taro.ui.toast(`GitHub milestones: +${res.created} added, ${res.updated} updated.`, 'success');
  return res;
});

taro.register.onCommand('draft_changelog', async () => {
  const res = await draftChangelogNote(taro, gh);
  if (res) {
    await taro.ui.toast('Drafted GitHub changelog Note.', 'success');
  }
  return res;
});

taro.register.onCommand('export_to_sheet', async () => {
  const res = await exportRepoToSheet(taro, gh);
  if (res) {
    await taro.ui.toast(`Exported GitHub report (${res.rowCount} rows) to a new Sheet.`, 'success');
  }
  return res;
});

// ---- Item context actions ----

taro.register.onItemAction('sync_list', async ({ itemId }) => {
  const res = await syncReposToTaskList(taro, gh, { listId: itemId, interactive: true });
  await taro.ui.toast(`Synced GitHub issues: +${res.created} added, ${res.updated} updated.`, 'success');
  return res;
});

taro.register.onItemAction('sync_calendar', async ({ itemId }) => {
  const res = await syncMilestonesToCalendar(taro, gh, { calendarId: itemId, interactive: true });
  await taro.ui.toast(`Synced GitHub milestones: +${res.created} added, ${res.updated} updated.`, 'success');
  return res;
});

taro.register.onItemAction('create_issue_from_note', async ({ itemId }) => {
  await createIssueFromNoteAction(taro, gh, itemId);
  return { ok: true };
});

taro.register.onItemAction('issues_to_board', async ({ itemId }) => {
  await dropIssuesOntoBoardAction(taro, gh, itemId);
  return { ok: true };
});

// ---- Events & Schedules ----

taro.register.onEvent('task.completed', async (payload) => {
  await handleTaskCompletedEvent(taro, gh, payload);
});

taro.register.onSchedule('refresh_inbox', async () => {
  const signedIn = await gh.hasToken();
  if (signedIn) {
    await refreshPersonalInbox(taro, gh).catch(() => {});
  }
  await checkWorkspaceAlerts(taro, gh).catch(() => {});
  const wsCfg = await taro.config.getWorkspace();
  if (wsCfg.target_tasklist && taro.context.canEdit) {
    await syncReposToTaskList(taro, gh, { interactive: false }).catch(() => {});
  }
  return { ok: true };
});

// ---- Sprout AI Tools ----

registerSproutTools(taro, gh);

// ---- UI Surfaces ----

taro.register.onRender(async ({ root, context }) => {
  if (context.mode === 'widget') {
    await mountWidgetView(root, taro, gh);
    return;
  }
  if (context.mode === 'settings') {
    await mountSettingsView(root, taro, gh);
    return;
  }
  if (context.mode === 'item') {
    await mountRepoView(root, context, taro, gh);
  }
});
