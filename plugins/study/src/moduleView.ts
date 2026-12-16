import type { TaroPluginSdk } from '../../../sdk/index';
import type {
  EnrichedFlashcard,
  EnrichedQuestion,
  MasteryTier,
  StudyDailyActivity,
  StudyGlossaryTerm,
  StudyModule,
  StudyProfile,
  StudyProgress,
  WorkspaceStudyModuleSummary,
} from './types';
import { createSampleBundle } from './importer';
import {
  buildHeatmapDays,
  DAILY_QUESTS,
  defaultStudyProfile,
  getTodayActivity,
  isQuestRequirementMet,
} from './profile';
import { ensureTooltipListeners, escapeHtml } from './rich';
import { soundEngine } from './sound';
import {
  collectLessonNotesMap,
  collectModuleGlossary,
  collectModuleItems,
  collectModuleTags,
  computeLevelFromXp,
  computeWeeklyRecap,
  countModuleTotals,
  createEmptyProgress,
  getLessonMastery,
  getModuleMastery,
  getUnitMastery,
  isItemDue,
  isItemMistake,
  prioritizeItems,
} from './srs';
import {
  claimQuestAndSave,
  listWorkspaceStudyModules,
  loadModuleProgress,
  loadUserStudyState,
  loadWorkspaceDuePool,
  makeId,
  mergeImportBundleIntoModule,
  parseModuleFromDocData,
  persistCrossModuleReviewBatch,
  persistReviewBatch,
  saveCurrentModuleDoc,
  saveModuleProgress,
  STUDY_ITEM_KIND,
} from './store';
import {
  LessonNotesEntry,
  renderFlashcardSession,
  renderMockExamSession,
  renderQuestSession,
} from './sessionViews';
import { renderCramView, renderStudyGuideView } from './guideAndCram';
import { renderImportExportView, renderLessonEditorView, renderModuleSettingsView } from './editors';

const TIER_LABEL: Record<MasteryTier, string> = {
  unstarted: 'Unstarted',
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  crowned: 'Mastered',
};

type ActiveTab = 'path' | 'guide' | 'cram' | 'overview';
type SubView =
  | { kind: 'main' }
  | { kind: 'import_export' }
  | { kind: 'settings' }
  | { kind: 'edit_lesson'; unitId: string; lessonId: string }
  | {
      kind: 'quest';
      title: string;
      unitId?: string;
      unitIds?: string[];
      lessonId?: string;
      tag?: string;
      order?: 'smart' | 'random';
      filter?: 'all' | 'due' | 'weak' | 'starred';
      limit?: number;
    }
  | {
      kind: 'flashcards';
      title: string;
      unitId?: string;
      unitIds?: string[];
      lessonId?: string;
      tag?: string;
      order?: 'smart' | 'random';
      filter?: 'all' | 'due' | 'starred';
      limit?: number;
    }
  | {
      kind: 'cross_quest';
      title: string;
      questions: EnrichedQuestion[];
      progressByItemId: Record<string, StudyProgress>;
      moduleIdByItemId: Record<string, string>;
      glossary: StudyGlossaryTerm[];
      lessonNotesById: Record<string, LessonNotesEntry>;
    }
  | {
      kind: 'cross_flashcards';
      title: string;
      cards: EnrichedFlashcard[];
      progressByItemId: Record<string, StudyProgress>;
      moduleIdByItemId: Record<string, string>;
      glossary: StudyGlossaryTerm[];
      lessonNotesById: Record<string, LessonNotesEntry>;
    }
  | { kind: 'mock_exam'; title: string; unitId?: string; unitIds?: string[]; tag?: string }
  | { kind: 'lesson_guide'; unitId: string; lessonId: string };

export async function mountStudyModuleView(root: HTMLElement, taro: TaroPluginSdk): Promise<void> {
  ensureTooltipListeners();
  const itemId = taro.context.itemId || 'module';
  const canEdit = Boolean(taro.context.canEdit);
  const embedded = Boolean(taro.context.embedded);

  let docKeys: string[] = [];
  let itemTitle = 'Study Module';
  let dailyGoal = 50;
  let soundOn = true;
  let launcherUnitIds = new Set<string>();
  let launcherTag = '';
  let launcherOrder: 'smart' | 'random' = 'smart';
  let launcherLimit = 15;
  let mod: StudyModule = parseModuleFromDocData(itemId, null, itemTitle);
  let progressMap: Record<string, StudyProgress> = {};
  let profile: StudyProfile = defaultStudyProfile(dailyGoal);
  let activityMap: Record<string, StudyDailyActivity> = {};
  let workspaceModules: WorkspaceStudyModuleSummary[] = [];
  let activeTab: ActiveTab = 'path';
  let subView: SubView = { kind: 'main' };
  let cleanupSubView: (() => void) | null = null;

  const syncSettings = async () => {
    const cfg = await taro.config.getUser().catch(() => ({}));
    dailyGoal = Number(cfg.daily_xp_goal) || 50;
    soundOn = cfg.sound_enabled !== false;
    soundEngine.enabled = soundOn;
  };

  const loadAll = async () => {
    await syncSettings();
    const [itemInfo, rawData, prog, userState] = await Promise.all([
      taro.workspace.getItem(itemId).catch(() => null),
      taro.item.getData().catch(() => ({})),
      loadModuleProgress(taro, itemId),
      loadUserStudyState(taro, dailyGoal),
    ]);
    if (itemInfo?.title) itemTitle = itemInfo.title;
    docKeys = Object.keys(rawData || {});
    mod = parseModuleFromDocData(itemId, rawData, itemTitle);
    progressMap = prog;
    profile = userState.profile;
    activityMap = userState.activityMap;
  };

  const saveModule = async (next: StudyModule) => {
    mod = next;
    docKeys = await saveCurrentModuleDoc(taro, mod, docKeys);
  };

  const updateItemMeta = async (
    targetId: string,
    targetType: 'flashcard' | 'question',
    patch: { bookmarked?: boolean; user_note?: string | null }
  ) => {
    const cur = progressMap[targetId] ?? createEmptyProgress(targetId, targetType);
    const updated: StudyProgress = { ...cur, ...patch };
    progressMap = { ...progressMap, [targetId]: updated };
    await saveModuleProgress(taro, itemId, progressMap);
  };

  const recordReview = async (opts: {
    progressUpdates: Record<string, StudyProgress>;
    xpEarned: number;
    answeredCount: number;
    correctCount: number;
    sessionCompleted: boolean;
    maxCombo: number;
  }) => {
    const res = await persistReviewBatch(taro, itemId, { ...opts, dailyGoal });
    progressMap = res.progressMap;
    profile = res.profile;
    activityMap = res.activityMap;
  };

  const closeSubView = () => {
    if (cleanupSubView) {
      cleanupSubView();
      cleanupSubView = null;
    }
    subView = { kind: 'main' };
    render();
  };

  const renderEmbeddedCard = () => {
    const mastery = getModuleMastery(mod, progressMap);
    const totals = countModuleTotals(mod);
    root.innerHTML = `
      <div class="study-embed-card">
        <div class="study-embed-head">
          <span class="study-color-dot" style="background:${escapeHtml(mod.color)}"></span>
          <div class="study-embed-titles">
            ${mod.code ? `<span class="study-code-badge">${escapeHtml(mod.code)}</span>` : ''}
            <strong>${escapeHtml(mod.title)}</strong>
          </div>
          <button type="button" class="taro-btn" data-open-full>Open</button>
        </div>
        <div class="study-progress-track"><div class="study-progress-fill" style="width:${mastery.masteryPct}%;background:${escapeHtml(mod.color)}"></div></div>
        <div class="study-embed-stats taro-muted">
          <span>${mastery.masteryPct}% mastered</span>
          <span>${mastery.dueItems} due</span>
          <span>${totals.lessons} lessons · ${totals.flashcards} cards · ${totals.questions} Qs</span>
        </div>
      </div>
    `;
    root.querySelector('[data-open-full]')?.addEventListener('click', () => {
      void taro.ui.openItem(itemId);
    });
  };

  const renderOverviewTab = (mount: HTMLElement) => {
    const today = getTodayActivity(activityMap);
    const level = computeLevelFromXp(profile.xp_total);
    const goalPct = Math.min(100, Math.round((profile.xp_today / Math.max(1, profile.daily_xp_goal)) * 100));
    const recap = computeWeeklyRecap(Object.values(activityMap), progressMap);
    const heatmap = buildHeatmapDays(activityMap, 12);
    const totalDueAll = workspaceModules.reduce((acc, m) => acc + m.dueItems, 0);

    mount.innerHTML = `
      <div class="study-overview-grid">
        <div class="taro-card study-overview-card">
          <div class="study-section-label">Your Study Progress</div>
          <div class="study-stat-row">
            <div class="study-stat-box"><div class="study-stat-num">${profile.streak_count}d</div><div class="study-stat-label">Streak (best ${profile.longest_streak}d)</div></div>
            <div class="study-stat-box"><div class="study-stat-num">${profile.streak_freezes}</div><div class="study-stat-label">Streak freezes</div></div>
            <div class="study-stat-box"><div class="study-stat-num">${level.title}</div><div class="study-stat-label">${profile.xp_total} total XP</div></div>
            <div class="study-stat-box"><div class="study-stat-num">${totalDueAll}</div><div class="study-stat-label">Due across workspace</div></div>
          </div>
          <div class="study-goal-bar-wrap">
            <div class="study-goal-bar-head">
              <span>Daily XP goal</span>
              <div class="study-goal-controls">
                <strong>${profile.xp_today} / ${profile.daily_xp_goal} XP (${goalPct}%)</strong>
                <select class="taro-input study-goal-select" aria-label="Daily XP goal" data-goal-select>
                  ${[20, 30, 50, 75, 100, 150, 200]
                    .map(
                      (g) =>
                        `<option value="${g}" ${profile.daily_xp_goal === g ? 'selected' : ''}>Goal: ${g} XP</option>`
                    )
                    .join('')}
                </select>
              </div>
            </div>
            <div class="study-progress-track"><div class="study-progress-fill" style="width:${goalPct}%"></div></div>
          </div>
          ${
            totalDueAll > 0
              ? `<div class="study-btn-group" style="margin-top:4px">
                  <button type="button" class="taro-btn taro-btn-primary" data-review-all-due-q>Review all due questions</button>
                  <button type="button" class="taro-btn" data-review-all-due-fc>Review all due flashcards</button>
                </div>`
              : ''
          }
        </div>

        <div class="taro-card study-overview-card">
          <div class="study-section-label">Daily Quests</div>
          <div class="study-quest-list">
            ${DAILY_QUESTS.map((q) => {
              const cur = q.progress(today);
              const pct = Math.round((cur / q.target) * 100);
              const met = isQuestRequirementMet(q.id, today);
              const claimed = today.quests_claimed.includes(q.id);
              return `<div class="study-quest-row">
                <div class="study-quest-info">
                  <div><strong>${escapeHtml(q.title)}</strong> <span class="taro-muted">(+${q.rewardXp} XP)</span></div>
                  <div class="taro-muted">${escapeHtml(q.description)} · ${cur}/${q.target}</div>
                  <div class="study-progress-track"><div class="study-progress-fill" style="width:${pct}%"></div></div>
                </div>
                ${
                  claimed
                    ? `<span class="study-badge is-good">Claimed</span>`
                    : met
                      ? `<button type="button" class="taro-btn taro-btn-primary" data-claim-quest="${q.id}">Claim +${q.rewardXp}</button>`
                      : `<span class="study-badge">${cur}/${q.target}</span>`
                }
              </div>`;
            }).join('')}
          </div>
        </div>

        <div class="taro-card study-overview-card">
          <div class="study-section-label">Last 7 Days</div>
          <div class="study-stat-row">
            <div class="study-stat-box"><div class="study-stat-num">${recap.xp}</div><div class="study-stat-label">XP (${recap.xp >= recap.prevXp ? '+' : ''}${recap.xp - recap.prevXp} vs prior)</div></div>
            <div class="study-stat-box"><div class="study-stat-num">${recap.reviewed}</div><div class="study-stat-label">Items reviewed</div></div>
            <div class="study-stat-box"><div class="study-stat-num">${recap.activeDays}/7</div><div class="study-stat-label">Active days</div></div>
            <div class="study-stat-box"><div class="study-stat-num">${recap.nowStrong}</div><div class="study-stat-label">Now strong (70%+)</div></div>
          </div>
          <div class="study-section-label" style="margin-top:14px">12-Week Activity Heatmap</div>
          <div class="study-heatmap">
            ${heatmap
              .map(
                (d) =>
                  `<div class="study-heat-cell is-l${d.level}" title="${escapeHtml(d.date)}: ${d.xp} XP, ${d.reviewed} reviewed"></div>`
              )
              .join('')}
          </div>
        </div>

        <div class="taro-card study-overview-card">
          <div class="study-editor-head" style="margin-bottom:8px">
            <div class="study-section-label" style="margin:0">Study Modules in This Workspace (${workspaceModules.length})</div>
            ${canEdit ? `<button type="button" class="taro-btn" data-new-ws-mod>+ New module</button>` : ''}
          </div>
          <div class="study-widget-list">
            ${workspaceModules
              .map(
                (m) => `<button type="button" class="study-widget-row${m.itemId === itemId ? ' is-current-mod' : ''}" data-open-ws-mod="${escapeHtml(m.itemId)}">
                  <span class="study-color-dot" style="background:${escapeHtml(m.color)}"></span>
                  <span class="study-widget-row-main">
                    <span class="study-widget-row-title">${m.code ? `<strong>${escapeHtml(m.code)}</strong> · ` : ''}${escapeHtml(m.title)}</span>
                    <span class="taro-muted">${m.masteryPct}% mastered · ${m.units} units · ${m.lessons} lessons</span>
                  </span>
                  <span class="study-badge ${m.dueItems > 0 ? 'is-warn' : 'is-good'}">${m.dueItems > 0 ? `${m.dueItems} due` : 'Caught up'}</span>
                </button>`
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    mount.querySelector<HTMLSelectElement>('[data-goal-select]')?.addEventListener('change', async (e) => {
      const nextGoal = Math.max(10, Math.min(500, Number((e.target as HTMLSelectElement).value) || 50));
      dailyGoal = nextGoal;
      profile = { ...profile, daily_xp_goal: nextGoal };
      await taro.config.setUser({ daily_xp_goal: nextGoal }).catch(() => {});
      await taro.ui.toast(`Daily goal set to ${nextGoal} XP`, 'success');
      render();
    });

    mount.querySelector('[data-review-all-due-q]')?.addEventListener('click', async () => {
      const pool = await loadWorkspaceDuePool(taro);
      if (pool.dueQuestions.length === 0) {
        await taro.ui.toast('No due questions across workspace modules', 'info');
        return;
      }
      const queue = prioritizeItems(pool.dueQuestions, pool.progressByItemId, 'smart').slice(0, 20);
      subView = {
        kind: 'cross_quest',
        title: 'Workspace Due Review',
        questions: queue,
        progressByItemId: pool.progressByItemId,
        moduleIdByItemId: pool.moduleIdByItemId,
        glossary: pool.glossary,
        lessonNotesById: pool.lessonNotesById,
      };
      render();
    });

    mount.querySelector('[data-review-all-due-fc]')?.addEventListener('click', async () => {
      const pool = await loadWorkspaceDuePool(taro);
      if (pool.dueFlashcards.length === 0) {
        await taro.ui.toast('No due flashcards across workspace modules', 'info');
        return;
      }
      const queue = prioritizeItems(pool.dueFlashcards, pool.progressByItemId, 'smart').slice(0, 25);
      subView = {
        kind: 'cross_flashcards',
        title: 'Workspace Due Flashcards',
        cards: queue,
        progressByItemId: pool.progressByItemId,
        moduleIdByItemId: pool.moduleIdByItemId,
        glossary: pool.glossary,
        lessonNotesById: pool.lessonNotesById,
      };
      render();
    });

    mount.querySelectorAll<HTMLButtonElement>('[data-claim-quest]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const qId = btn.dataset.claimQuest || '';
        const res = await claimQuestAndSave(taro, qId, dailyGoal);
        if (res.claimed) {
          profile = res.profile;
          activityMap = res.activityMap;
          soundEngine.playCorrect(4);
          await taro.ui.toast(`Claimed +${res.rewardXp} XP`, 'success');
          render();
        }
      });
    });

    mount.querySelector('[data-new-ws-mod]')?.addEventListener('click', async () => {
      const created = await taro.workspace.createItem({ kind: STUDY_ITEM_KIND, title: 'New Study Module' });
      await taro.ui.openItem(created.id);
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-open-ws-mod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.openWsMod;
        if (id && id !== itemId) void taro.ui.openItem(id);
      });
    });
  };

  const renderPathTab = (mount: HTMLElement) => {
    const totals = countModuleTotals(mod);
    // Drop any selected unit IDs that no longer exist
    const validUnitIds = new Set(mod.units.map((u) => u.id));
    for (const id of Array.from(launcherUnitIds)) {
      if (!validUnitIds.has(id)) launcherUnitIds.delete(id);
    }
    const selectedUnitList = Array.from(launcherUnitIds);
    const availableTags = collectModuleTags(mod, selectedUnitList);
    if (launcherTag && !availableTags.includes(launcherTag)) {
      launcherTag = '';
    }
    const scopeOpts = {
      unitIds: selectedUnitList.length > 0 ? selectedUnitList : undefined,
      tag: launcherTag || undefined,
    };
    const { flashcards, questions } = collectModuleItems(mod, { ...scopeOpts, synthesizeIfEmpty: true });
    const dueQs = questions.filter((q) => !q.synthesized && isItemDue(progressMap[q.id]));
    const weakQs = questions.filter((q) => !q.synthesized && isItemMistake(progressMap[q.id]));
    const starredQs = questions.filter((q) => !q.synthesized && Boolean(progressMap[q.id]?.bookmarked));

    if (mod.units.length === 0) {
      mount.innerHTML = `
        <div class="taro-card study-empty-hero">
          <h3>This Study Module is empty</h3>
          <p class="taro-muted">Import AI-generated JSON from your lecture notes, try the built-in sample module, or add your first unit manually.</p>
          <div class="study-btn-group">
            ${canEdit ? `<button type="button" class="taro-btn taro-btn-primary" data-empty-import>Import JSON</button>` : ''}
            ${canEdit ? `<button type="button" class="taro-btn" data-empty-sample>Load sample module</button>` : ''}
            ${canEdit ? `<button type="button" class="taro-btn" data-empty-add-unit>+ Add unit</button>` : ''}
          </div>
        </div>
      `;
      mount.querySelector('[data-empty-import]')?.addEventListener('click', () => {
        subView = { kind: 'import_export' };
        render();
      });
      mount.querySelector('[data-empty-sample]')?.addEventListener('click', async () => {
        const merged = mergeImportBundleIntoModule(mod, createSampleBundle(), 'replace');
        await saveModule(merged);
        await taro.ui.toast('Loaded sample Study module', 'success');
        render();
      });
      mount.querySelector('[data-empty-add-unit]')?.addEventListener('click', async () => {
        const nextUnit = {
          id: makeId('unit'),
          slug: 'unit-1',
          title: 'Unit 1',
          position: 0,
          lessons: [
            {
              id: makeId('les'),
              unit_id: '',
              slug: 'lesson-1',
              title: 'Lesson 1',
              position: 0,
              flashcards: [],
              questions: [],
            },
          ],
        };
        nextUnit.lessons[0].unit_id = nextUnit.id;
        await saveModule({ ...mod, units: [nextUnit] });
        render();
      });
      return;
    }

    mount.innerHTML = `
      <div class="study-launcher taro-card">
        <div class="study-launcher-head">
          <div>
            <strong>Practice Launcher</strong>
            <span class="taro-muted"> · ${totals.units} units · ${totals.lessons} lessons · ${totals.flashcards} cards · ${totals.questions} questions</span>
          </div>
          <div class="study-launcher-filters">
            <select class="taro-input study-select study-limit-select" aria-label="Question order" data-launcher-order>
              <option value="smart" ${launcherOrder === 'smart' ? 'selected' : ''}>Smart order</option>
              <option value="random" ${launcherOrder === 'random' ? 'selected' : ''}>Random order</option>
            </select>
            ${
              availableTags.length > 0
                ? `<select class="taro-input study-select study-limit-select" aria-label="Filter by tag" data-launcher-tag>
                    <option value="">All tags</option>
                    ${availableTags
                      .map((t) => `<option value="${escapeHtml(t)}" ${launcherTag === t ? 'selected' : ''}>#${escapeHtml(t)}</option>`)
                      .join('')}
                  </select>`
                : ''
            }
            <select class="taro-input study-select study-limit-select" aria-label="Session length" data-launcher-limit>
              <option value="10" ${launcherLimit === 10 ? 'selected' : ''}>10 items</option>
              <option value="15" ${launcherLimit === 15 ? 'selected' : ''}>15 items</option>
              <option value="25" ${launcherLimit === 25 ? 'selected' : ''}>25 items</option>
              <option value="0" ${launcherLimit === 0 ? 'selected' : ''}>All items</option>
            </select>
          </div>
        </div>
        ${
          mod.units.length > 1
            ? `<div class="study-launcher-units">
                <button type="button" class="study-filter-pill${selectedUnitList.length === 0 ? ' is-active' : ''}" data-unit-chip="all">All units</button>
                ${mod.units
                  .map(
                    (u) =>
                      `<button type="button" class="study-filter-pill${launcherUnitIds.has(u.id) ? ' is-active' : ''}" data-unit-chip="${escapeHtml(u.id)}">${escapeHtml(u.title)}</button>`
                  )
                  .join('')}
              </div>`
            : ''
        }
        <div class="study-btn-group">
          <button type="button" class="taro-btn taro-btn-primary" data-launch-quest="all" ${questions.length === 0 ? 'disabled' : ''}>Smart Quest (${questions.length})</button>
          <button type="button" class="taro-btn" data-launch-quest="due" ${dueQs.length === 0 ? 'disabled' : ''}>Due Only (${dueQs.length})</button>
          <button type="button" class="taro-btn" data-launch-quest="weak" ${weakQs.length === 0 ? 'disabled' : ''}>Weak Spots (${weakQs.length})</button>
          <button type="button" class="taro-btn" data-launch-quest="starred" ${starredQs.length === 0 ? 'disabled' : ''}>Starred (${starredQs.length})</button>
          <button type="button" class="taro-btn" data-launch-cards="all" ${flashcards.length === 0 ? 'disabled' : ''}>Flashcards (${flashcards.length})</button>
          <button type="button" class="taro-btn" data-launch-exam ${questions.length === 0 ? 'disabled' : ''}>Timed Mock Exam</button>
        </div>
      </div>

      <div class="study-units-list">
        ${mod.units
          .map((unit) => {
            const uStats = getUnitMastery(unit, progressMap);
            const uColor = unit.color || mod.color;
            return `<section class="study-unit-block taro-card">
              <div class="study-unit-head">
                <div class="study-unit-title-wrap">
                  <span class="study-color-dot" style="background:${escapeHtml(uColor)}"></span>
                  <div>
                    <h3 class="study-unit-title">${escapeHtml(unit.title)}</h3>
                    ${unit.description ? `<div class="taro-muted">${escapeHtml(unit.description)}</div>` : ''}
                  </div>
                </div>
                <div class="study-unit-actions">
                  <span class="study-badge">${uStats.masteryPct}% · ${uStats.dueItems} due</span>
                  <button type="button" class="taro-btn" data-unit-quest="${escapeHtml(unit.id)}">Practice unit</button>
                  ${canEdit ? `<button type="button" class="taro-btn" data-add-lesson="${escapeHtml(unit.id)}">+ Lesson</button>` : ''}
                </div>
              </div>
              <div class="study-lessons-grid">
                ${
                  unit.lessons.length === 0
                    ? `<div class="taro-muted">No lessons in this unit yet.</div>`
                    : unit.lessons
                        .map((lesson) => {
                          const lStats = getLessonMastery(lesson, progressMap);
                          const playableQs = lesson.questions.length > 0 || lesson.flashcards.length >= 2;
                          return `<div class="study-lesson-card">
                            <div class="study-lesson-top">
                              <div>
                                <div class="study-lesson-title">${escapeHtml(lesson.title)}</div>
                                ${lesson.subtitle ? `<div class="study-lesson-sub taro-muted">${escapeHtml(lesson.subtitle)}</div>` : ''}
                              </div>
                              <span class="study-tier-pill is-${lStats.tier}">${TIER_LABEL[lStats.tier]} · ${lStats.masteryPct}%</span>
                            </div>
                            <div class="study-progress-track"><div class="study-progress-fill" style="width:${lStats.masteryPct}%;background:${escapeHtml(uColor)}"></div></div>
                            <div class="study-lesson-meta taro-muted">
                              <span>${lesson.flashcards.length} cards · ${lesson.questions.length} Qs · ${lStats.dueItems} due</span>
                            </div>
                            <div class="study-lesson-actions">
                              <button type="button" class="taro-btn taro-btn-primary" data-les-quest="${escapeHtml(unit.id)}|${escapeHtml(lesson.id)}" ${playableQs ? '' : 'disabled'}>Quest</button>
                              <button type="button" class="taro-btn" data-les-cards="${escapeHtml(unit.id)}|${escapeHtml(lesson.id)}" ${lesson.flashcards.length === 0 ? 'disabled' : ''}>Cards</button>
                              <button type="button" class="taro-btn" data-les-guide="${escapeHtml(unit.id)}|${escapeHtml(lesson.id)}">Notes</button>
                              ${canEdit ? `<button type="button" class="taro-btn" data-les-edit="${escapeHtml(unit.id)}|${escapeHtml(lesson.id)}">Edit</button>` : ''}
                            </div>
                          </div>`;
                        })
                        .join('')
                }
              </div>
            </section>`;
          })
          .join('')}
      </div>
    `;

    mount.querySelector<HTMLSelectElement>('[data-launcher-order]')?.addEventListener('change', (e) => {
      launcherOrder = (e.target as HTMLSelectElement).value === 'random' ? 'random' : 'smart';
    });
    mount.querySelector<HTMLSelectElement>('[data-launcher-tag]')?.addEventListener('change', (e) => {
      launcherTag = (e.target as HTMLSelectElement).value;
      render();
    });
    mount.querySelector<HTMLSelectElement>('[data-launcher-limit]')?.addEventListener('change', (e) => {
      launcherLimit = Number((e.target as HTMLSelectElement).value) || 0;
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-unit-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.unitChip || 'all';
        if (val === 'all') {
          launcherUnitIds.clear();
        } else if (launcherUnitIds.has(val)) {
          launcherUnitIds.delete(val);
        } else {
          launcherUnitIds.add(val);
        }
        render();
      });
    });

    const scopeLabel = () => {
      if (selectedUnitList.length === 1) {
        return mod.units.find((u) => u.id === selectedUnitList[0])?.title || mod.title;
      }
      if (selectedUnitList.length > 1) {
        return `${mod.title} (${selectedUnitList.length} units)`;
      }
      return mod.title;
    };

    mount.querySelectorAll<HTMLButtonElement>('[data-launch-quest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = btn.dataset.launchQuest as 'all' | 'due' | 'weak' | 'starred';
        const label = f === 'due' ? 'Due Review' : f === 'weak' ? 'Weak Spots' : f === 'starred' ? 'Starred Items' : 'Smart Quest';
        subView = {
          kind: 'quest',
          title: `${scopeLabel()}: ${label}`,
          unitIds: selectedUnitList.length > 0 ? selectedUnitList : undefined,
          tag: launcherTag || undefined,
          order: launcherOrder,
          filter: f,
          limit: launcherLimit,
        };
        render();
      });
    });
    mount.querySelector('[data-launch-cards]')?.addEventListener('click', () => {
      subView = {
        kind: 'flashcards',
        title: `${scopeLabel()}: Flashcards`,
        unitIds: selectedUnitList.length > 0 ? selectedUnitList : undefined,
        tag: launcherTag || undefined,
        order: launcherOrder,
        filter: 'all',
        limit: launcherLimit,
      };
      render();
    });
    mount.querySelector('[data-launch-exam]')?.addEventListener('click', () => {
      subView = {
        kind: 'mock_exam',
        title: `${scopeLabel()}: Mock Exam`,
        unitIds: selectedUnitList.length > 0 ? selectedUnitList : undefined,
        tag: launcherTag || undefined,
      };
      render();
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-unit-quest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const u = mod.units.find((x) => x.id === btn.dataset.unitQuest);
        if (!u) return;
        subView = { kind: 'quest', title: u.title, unitId: u.id, filter: 'all' };
        render();
      });
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-add-lesson]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uId = btn.dataset.addLesson || '';
        const u = mod.units.find((x) => x.id === uId);
        if (!u) return;
        const n = u.lessons.length + 1;
        const newLessonId = makeId('les');
        const nextMod: StudyModule = {
          ...mod,
          units: mod.units.map((x) =>
            x.id !== uId
              ? x
              : {
                  ...x,
                  lessons: [
                    ...x.lessons,
                    {
                      id: newLessonId,
                      unit_id: uId,
                      slug: `lesson-${n}`,
                      title: `Lesson ${n}`,
                      position: x.lessons.length,
                      flashcards: [],
                      questions: [],
                    },
                  ],
                }
          ),
        };
        await saveModule(nextMod);
        subView = { kind: 'edit_lesson', unitId: uId, lessonId: newLessonId };
        render();
      });
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-les-quest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [uId, lId] = (btn.dataset.lesQuest || '').split('|');
        const l = mod.units.find((u) => u.id === uId)?.lessons.find((x) => x.id === lId);
        if (!l) return;
        subView = { kind: 'quest', title: l.title, unitId: uId, lessonId: lId, filter: 'all' };
        render();
      });
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-les-cards]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [uId, lId] = (btn.dataset.lesCards || '').split('|');
        const l = mod.units.find((u) => u.id === uId)?.lessons.find((x) => x.id === lId);
        if (!l) return;
        subView = { kind: 'flashcards', title: l.title, unitId: uId, lessonId: lId, filter: 'all' };
        render();
      });
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-les-guide]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [uId, lId] = (btn.dataset.lesGuide || '').split('|');
        subView = { kind: 'lesson_guide', unitId: uId, lessonId: lId };
        render();
      });
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-les-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [uId, lId] = (btn.dataset.lesEdit || '').split('|');
        subView = { kind: 'edit_lesson', unitId: uId, lessonId: lId };
        render();
      });
    });
  };

  const render = () => {
    if (cleanupSubView) {
      cleanupSubView();
      cleanupSubView = null;
    }

    if (embedded) {
      renderEmbeddedCard();
      return;
    }

    const glossary = collectModuleGlossary(mod);

    // Full-screen subviews
    if (subView.kind === 'import_export') {
      renderImportExportView(root, {
        taro,
        mod,
        progressMap,
        canEdit,
        onSaveModule: saveModule,
        onClose: closeSubView,
      });
      return;
    }
    if (subView.kind === 'settings') {
      renderModuleSettingsView(root, {
        taro,
        mod,
        onSaveModule: saveModule,
        onClose: closeSubView,
      });
      return;
    }
    if (subView.kind === 'edit_lesson') {
      renderLessonEditorView(root, {
        taro,
        mod,
        unitId: subView.unitId,
        lessonId: subView.lessonId,
        onSaveModule: saveModule,
        onClose: closeSubView,
      });
      return;
    }
    if (subView.kind === 'lesson_guide') {
      renderStudyGuideView(root, {
        taro,
        mod,
        glossary,
        initialUnitId: subView.unitId,
        initialLessonId: subView.lessonId,
        onBack: closeSubView,
      });
      return;
    }
    if (subView.kind === 'quest') {
      const { questions } = collectModuleItems(mod, {
        unitId: subView.unitId,
        unitIds: subView.unitIds,
        lessonId: subView.lessonId,
        tag: subView.tag,
        synthesizeIfEmpty: true,
      });
      let pool = questions;
      if (subView.filter === 'due') pool = pool.filter((q) => !q.synthesized && isItemDue(progressMap[q.id]));
      else if (subView.filter === 'weak') pool = pool.filter((q) => !q.synthesized && isItemMistake(progressMap[q.id]));
      else if (subView.filter === 'starred') pool = pool.filter((q) => !q.synthesized && Boolean(progressMap[q.id]?.bookmarked));

      const ordered = prioritizeItems(pool, progressMap, subView.order || 'smart');
      const queue = subView.limit === 0 ? ordered : ordered.slice(0, subView.limit ?? 15);
      if (queue.length === 0) {
        void taro.ui.toast('No matching questions for this session', 'info');
        closeSubView();
        return;
      }
      cleanupSubView = renderQuestSession(root, {
        title: subView.title,
        questions: queue,
        progressMap,
        glossary,
        lessonNotesById: collectLessonNotesMap(mod),
        callbacks: {
          onRecordReview: recordReview,
          onUpdateItemMeta: updateItemMeta,
          onClose: closeSubView,
        },
      });
      return;
    }
    if (subView.kind === 'cross_quest') {
      const sv = subView;
      cleanupSubView = renderQuestSession(root, {
        title: sv.title,
        questions: sv.questions,
        progressMap: sv.progressByItemId,
        glossary: sv.glossary,
        lessonNotesById: sv.lessonNotesById,
        callbacks: {
          onRecordReview: async (opts) => {
            const res = await persistCrossModuleReviewBatch(taro, {
              ...opts,
              moduleIdByItemId: sv.moduleIdByItemId,
              fallbackModuleId: itemId,
              dailyGoal,
            });
            profile = res.profile;
            activityMap = res.activityMap;
            progressMap = await loadModuleProgress(taro, itemId);
            workspaceModules = await listWorkspaceStudyModules(taro);
          },
          onUpdateItemMeta: async (targetId, targetType, patch) => {
            const targetModId = sv.moduleIdByItemId[targetId] || itemId;
            const existing = await loadModuleProgress(taro, targetModId);
            const cur = existing[targetId] ?? createEmptyProgress(targetId, targetType);
            const updated: StudyProgress = { ...cur, ...patch };
            sv.progressByItemId[targetId] = updated;
            await saveModuleProgress(taro, targetModId, { ...existing, [targetId]: updated });
            if (targetModId === itemId) progressMap = { ...progressMap, [targetId]: updated };
          },
          onClose: closeSubView,
        },
      });
      return;
    }
    if (subView.kind === 'cross_flashcards') {
      const sv = subView;
      cleanupSubView = renderFlashcardSession(root, {
        title: sv.title,
        cards: sv.cards,
        progressMap: sv.progressByItemId,
        glossary: sv.glossary,
        lessonNotesById: sv.lessonNotesById,
        callbacks: {
          onRecordReview: async (opts) => {
            const res = await persistCrossModuleReviewBatch(taro, {
              ...opts,
              moduleIdByItemId: sv.moduleIdByItemId,
              fallbackModuleId: itemId,
              dailyGoal,
            });
            profile = res.profile;
            activityMap = res.activityMap;
            progressMap = await loadModuleProgress(taro, itemId);
            workspaceModules = await listWorkspaceStudyModules(taro);
          },
          onUpdateItemMeta: async (targetId, targetType, patch) => {
            const targetModId = sv.moduleIdByItemId[targetId] || itemId;
            const existing = await loadModuleProgress(taro, targetModId);
            const cur = existing[targetId] ?? createEmptyProgress(targetId, targetType);
            const updated: StudyProgress = { ...cur, ...patch };
            sv.progressByItemId[targetId] = updated;
            await saveModuleProgress(taro, targetModId, { ...existing, [targetId]: updated });
            if (targetModId === itemId) progressMap = { ...progressMap, [targetId]: updated };
          },
          onClose: closeSubView,
        },
      });
      return;
    }
    if (subView.kind === 'flashcards') {
      const { flashcards } = collectModuleItems(mod, {
        unitId: subView.unitId,
        unitIds: subView.unitIds,
        lessonId: subView.lessonId,
        tag: subView.tag,
      });
      let pool = flashcards;
      if (subView.filter === 'due') pool = pool.filter((c) => isItemDue(progressMap[c.id]));
      else if (subView.filter === 'starred') pool = pool.filter((c) => Boolean(progressMap[c.id]?.bookmarked));

      const ordered = prioritizeItems(pool, progressMap, subView.order || 'smart');
      const queue = subView.limit === 0 ? ordered : ordered.slice(0, subView.limit ?? 25);
      if (queue.length === 0) {
        void taro.ui.toast('No matching flashcards for this deck', 'info');
        closeSubView();
        return;
      }
      cleanupSubView = renderFlashcardSession(root, {
        title: subView.title,
        cards: queue,
        progressMap,
        glossary,
        lessonNotesById: collectLessonNotesMap(mod),
        callbacks: {
          onRecordReview: recordReview,
          onUpdateItemMeta: updateItemMeta,
          onClose: closeSubView,
        },
      });
      return;
    }
    if (subView.kind === 'mock_exam') {
      const { questions } = collectModuleItems(mod, {
        unitId: subView.unitId,
        unitIds: subView.unitIds,
        tag: subView.tag,
        synthesizeIfEmpty: true,
      });
      if (questions.length === 0) {
        void taro.ui.toast('Add questions or flashcards first to take a mock exam', 'info');
        closeSubView();
        return;
      }
      cleanupSubView = renderMockExamSession(root, {
        taro,
        title: subView.title,
        allQuestions: questions,
        progressMap,
        glossary,
        callbacks: {
          onRecordReview: recordReview,
          onUpdateItemMeta: updateItemMeta,
          onClose: closeSubView,
        },
      });
      return;
    }

    // Main tabbed shell
    const mastery = getModuleMastery(mod, progressMap);
    root.innerHTML = `
      <div class="study-app">
        <header class="study-header taro-card">
          <div class="study-header-main">
            <div class="study-header-title-row">
              <span class="study-color-dot" style="background:${escapeHtml(mod.color)}"></span>
              ${mod.code ? `<span class="study-code-badge">${escapeHtml(mod.code)}</span>` : ''}
              <h1 class="study-title">${escapeHtml(mod.title)}</h1>
            </div>
            ${mod.description ? `<p class="study-desc taro-muted">${escapeHtml(mod.description)}</p>` : ''}
            <div class="study-header-progress">
              <div class="study-progress-track"><div class="study-progress-fill" style="width:${mastery.masteryPct}%;background:${escapeHtml(mod.color)}"></div></div>
              <span class="taro-muted">${mastery.masteryPct}% mastered · ${mastery.dueItems} due</span>
            </div>
          </div>
          <div class="study-header-right">
            <div class="study-pill-row">
              <span class="study-pill is-accent">${profile.streak_count}d streak</span>
              <span class="study-pill">${profile.xp_today}/${profile.daily_xp_goal} XP</span>
            </div>
            <div class="study-btn-group">
              <button type="button" class="taro-btn" data-toggle-sound title="Toggle study sound effects">
                ${soundOn ? 'Sound: On' : 'Sound: Off'}
              </button>
              <button type="button" class="taro-btn" data-open-io>Import / Export</button>
              ${canEdit ? `<button type="button" class="taro-btn" data-open-settings>Settings</button>` : ''}
            </div>
          </div>
        </header>

        <nav class="study-tabs" role="tablist">
          <button type="button" class="study-tab${activeTab === 'path' ? ' is-active' : ''}" data-tab="path">Path</button>
          <button type="button" class="study-tab${activeTab === 'guide' ? ' is-active' : ''}" data-tab="guide">Study Guide</button>
          <button type="button" class="study-tab${activeTab === 'cram' ? ' is-active' : ''}" data-tab="cram">Cram &amp; Search</button>
          <button type="button" class="study-tab${activeTab === 'overview' ? ' is-active' : ''}" data-tab="overview">Overview &amp; Due</button>
        </nav>

        <main class="study-main" data-main-mount></main>
      </div>
    `;

    root.querySelector('[data-toggle-sound]')?.addEventListener('click', async () => {
      soundOn = !soundOn;
      soundEngine.enabled = soundOn;
      if (soundOn) soundEngine.playSelect();
      await taro.config.setUser({ sound_enabled: soundOn }).catch(() => {});
      render();
    });
    root.querySelector('[data-open-io]')?.addEventListener('click', () => {
      subView = { kind: 'import_export' };
      render();
    });
    root.querySelector('[data-open-settings]')?.addEventListener('click', () => {
      subView = { kind: 'settings' };
      render();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        activeTab = btn.dataset.tab as ActiveTab;
        if (activeTab === 'overview') {
          workspaceModules = await listWorkspaceStudyModules(taro);
        }
        render();
      });
    });

    const mount = root.querySelector<HTMLElement>('[data-main-mount]')!;
    if (activeTab === 'path') {
      renderPathTab(mount);
    } else if (activeTab === 'guide') {
      renderStudyGuideView(mount, { taro, mod, glossary });
    } else if (activeTab === 'cram') {
      renderCramView(mount, {
        mod,
        progressMap,
        glossary,
        onToggleStar: async (targetId, targetType) => {
          const next = !Boolean(progressMap[targetId]?.bookmarked);
          await updateItemMeta(targetId, targetType, { bookmarked: next });
        },
      });
    } else if (activeTab === 'overview') {
      renderOverviewTab(mount);
    }
  };

  await loadAll();
  render();

  taro.item.onDataChange((rawData) => {
    docKeys = Object.keys(rawData || {});
    mod = parseModuleFromDocData(itemId, rawData, itemTitle);
    if (subView.kind === 'main') render();
  });

  taro.storage.onChange(async () => {
    const [prog, userState] = await Promise.all([
      loadModuleProgress(taro, itemId),
      loadUserStudyState(taro, dailyGoal),
    ]);
    progressMap = prog;
    profile = userState.profile;
    activityMap = userState.activityMap;
    if (subView.kind === 'main') render();
  });

  taro.config.onChange(async () => {
    await syncSettings();
    profile.daily_xp_goal = dailyGoal;
    if (subView.kind === 'main') render();
  });
}
