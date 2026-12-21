import type { TaroPluginSdk } from '../../../sdk/index';
import type {
  EnrichedFlashcard,
  EnrichedQuestion,
  MasteryTier,
  QuestionDifficulty,
  QuestionType,
  StudyAnalytics,
  StudyDailyActivity,
  StudyGlossaryTerm,
  StudyLesson,
  StudyMockExamRecord,
  StudyModule,
  StudyProfile,
  StudyProgress,
  WorkspaceStudyModuleSummary,
} from './types';
import { createCodingSampleBundle, createSampleBundle, STUDY_COLOR_PALETTE } from './importer';
import { QUESTION_TYPE_GROUPS, QUESTION_TYPE_LABELS } from './grading';
import {
  buildHeatmapDays,
  DAILY_QUESTS,
  defaultStudyProfile,
  getTodayActivity,
  isQuestRequirementMet,
} from './profile';
import { ensureTooltipListeners, escapeHtml, renderRichHtml } from './rich';
import { soundEngine, type SoundTheme } from './sound';
import { TIER_LABELS, TIER_RING_COLORS } from './juice';
import {
  buildWeakAreasPrompt,
  collectLessonNotesMap,
  collectModuleGlossary,
  collectModuleItems,
  collectModuleTags,
  computeExamPlan,
  computeLevelFromXp,
  computeMaturityBreakdown,
  computeReviewForecast,
  computeWeeklyRecap,
  countModuleTotals,
  createEmptyProgress,
  getLessonMastery,
  getModuleMastery,
  getUnitMastery,
  interleaveByUnit,
  isItemDue,
  isItemMistake,
  prioritizeItems,
  resolveMasteryConfig,
} from './srs';
import {
  claimQuestAndSave,
  defaultStudyAnalytics,
  listWorkspaceStudyModules,
  loadModuleProgress,
  loadStudyAnalytics,
  loadUserStudyState,
  loadWorkspaceDuePool,
  logStudyMinutes,
  makeId,
  mergeImportBundleIntoModule,
  parseModuleFromDocData,
  persistCrossModuleReviewBatch,
  persistReviewBatch,
  recordStudyAnalyticsBatch,
  saveCurrentModuleDoc,
  saveModuleProgress,
  STUDY_ITEM_KIND,
} from './store';
import {
  LessonNotesEntry,
  renderFeynmanSession,
  renderFlashcardSession,
  renderMatchRaceSession,
  renderMockExamSession,
  renderQuestSession,
} from './sessionViews';
import { renderCramView, renderStudyGuideView } from './guideAndCram';
import { renderCodingLabsView, stopAllLabLoops } from './codingTools';
import { renderImportExportView, renderLessonEditorView, renderModuleSettingsView } from './editors';

type ActiveTab = 'path' | 'guide' | 'cram' | 'labs' | 'overview';
type PathLayoutMode = 'path' | 'grid';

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
      difficulty?: QuestionDifficulty | '';
      qType?: QuestionType | '';
      order?: 'smart' | 'random' | 'interleaved';
      filter?: 'all' | 'due' | 'weak' | 'starred';
      limit?: number;
      masteryChallenge?: boolean;
      blitzSeconds?: number;
      learnMode?: boolean;
    }
  | {
      kind: 'feynman';
      unitId?: string;
      unitIds?: string[];
      lessonId?: string;
    }
  | {
      kind: 'match_race';
      title: string;
      unitIds?: string[];
      tag?: string;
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
  | { kind: 'lesson_guide'; unitId: string; lessonId?: string };

const PATH_OFFSETS = [0, 46, 72, 46, 0, -46, -72, -46];

function getNodeOffsetPx(index: number): number {
  return PATH_OFFSETS[index % PATH_OFFSETS.length];
}

function tierIconSvg(tier: MasteryTier): string {
  if (tier === 'crowned') {
    return `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 18h20l-2-11-5 5-3-7-3 7-5-5-2 11z"/></svg>`;
  }
  if (tier === 'gold' || tier === 'silver') {
    return `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
}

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
  let pickUnitsOpen = false;
  let filtersDrawerOpen = false;
  let launcherTag = '';
  let launcherDifficulty: QuestionDifficulty | '' = '';
  let launcherQType: QuestionType | '' = '';
  let launcherOrder: 'smart' | 'random' = 'smart';
  let launcherLimit = 12;
  interface StudyDrillPreset {
    id: string;
    name: string;
    tag?: string;
    difficulty?: QuestionDifficulty | '';
    qType?: QuestionType | '';
    unitIds?: string[];
    limit?: number;
  }
  let savedPresets: StudyDrillPreset[] = [];
  let mod: StudyModule = parseModuleFromDocData(itemId, null, itemTitle);
  let progressMap: Record<string, StudyProgress> = {};
  let profile: StudyProfile = defaultStudyProfile(dailyGoal);
  let activityMap: Record<string, StudyDailyActivity> = {};
  let analytics: StudyAnalytics = defaultStudyAnalytics();
  let workspaceModules: WorkspaceStudyModuleSummary[] = [];
  let activeTab: ActiveTab = 'path';
  let subView: SubView = { kind: 'main' };
  let cleanupSubView: (() => void) | null = null;

  // Path UX state (1-1 parity with built-in ModulePathView)
  let pathLayout: PathLayoutMode = 'path';
  let activeLessonId: string | null = null;
  let cheatSheetLessonId: string | null = null;
  let directoryOpen = false;
  let directoryFilter = '';
  let collapsedUnits = new Set<string>();
  let editingUnitId: string | null = null;
  let editUnitTitle = '';
  let editUnitDesc = '';

  try {
    const savedLayout = localStorage.getItem('taro_study_path_layout');
    if (savedLayout === 'grid' || savedLayout === 'path') pathLayout = savedLayout;
    const rawCollapsed = localStorage.getItem(`taro_study_collapsed_${itemId}`);
    if (rawCollapsed) {
      const parsed = JSON.parse(rawCollapsed);
      if (Array.isArray(parsed)) collapsedUnits = new Set(parsed.filter((x) => typeof x === 'string'));
    }
    const rawPresets = localStorage.getItem(`taro_study_presets_${itemId}`);
    if (rawPresets) {
      const parsed = JSON.parse(rawPresets);
      if (Array.isArray(parsed)) savedPresets = parsed.filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string');
    }
  } catch {}

  const persistPresets = () => {
    try {
      localStorage.setItem(`taro_study_presets_${itemId}`, JSON.stringify(savedPresets.slice(0, 12)));
    } catch {}
  };

  const persistCollapsed = () => {
    try {
      localStorage.setItem(`taro_study_collapsed_${itemId}`, JSON.stringify([...collapsedUnits]));
    } catch {}
  };

  const syncSettings = async () => {
    const cfg = await taro.config.getUser().catch((): Record<string, unknown> => ({}));
    dailyGoal = Number(cfg.daily_xp_goal) || 50;
    soundOn = cfg.sound_enabled !== false;
    soundEngine.enabled = soundOn;
  };

  const loadAll = async () => {
    await syncSettings();
    const [itemInfo, rawData, prog, userState, loadedAnalytics] = await Promise.all([
      taro.workspace.getItem(itemId).catch(() => null),
      taro.item.getData().catch(() => ({})),
      loadModuleProgress(taro, itemId),
      loadUserStudyState(taro, dailyGoal),
      loadStudyAnalytics(taro),
    ]);
    if (itemInfo?.title) itemTitle = itemInfo.title;
    docKeys = Object.keys(rawData || {});
    mod = parseModuleFromDocData(itemId, rawData, itemTitle);
    progressMap = prog;
    profile = userState.profile;
    activityMap = userState.activityMap;
    analytics = loadedAnalytics;
  };

  const saveModule = async (next: StudyModule) => {
    mod = next;
    docKeys = await saveCurrentModuleDoc(taro, mod, docKeys);
  };

  const updateItemMeta = async (
    targetId: string,
    targetType: 'flashcard' | 'question',
    patch: { bookmarked?: boolean; user_note?: string | null; suspended?: boolean; buried_until?: string | null }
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
    questionOutcomes?: Array<{ type: string; tags: string[]; correct: boolean }>;
    examRecord?: StudyMockExamRecord;
  }) => {
    const res = await persistReviewBatch(taro, itemId, { ...opts, dailyGoal });
    progressMap = res.progressMap;
    profile = res.profile;
    activityMap = res.activityMap;
    if ((opts.questionOutcomes && opts.questionOutcomes.length > 0) || opts.examRecord) {
      analytics = await recordStudyAnalyticsBatch(taro, {
        questionOutcomes: opts.questionOutcomes,
        examRecord: opts.examRecord,
      });
    }
  };

  const handleLogStudyMinutes = async (minutes: number) => {
    activityMap = await logStudyMinutes(taro, minutes, dailyGoal);
  };

  const closeSubView = () => {
    if (cleanupSubView) {
      cleanupSubView();
      cleanupSubView = null;
    }
    subView = { kind: 'main' };
    render();
  };

  const findNextSuggestedLesson = (currentLessonId?: string): { unitId: string; lesson: StudyLesson } | null => {
    const flat: Array<{ unitId: string; lesson: StudyLesson }> = [];
    for (const u of mod.units) {
      for (const l of u.lessons) flat.push({ unitId: u.id, lesson: l });
    }
    if (flat.length === 0) return null;
    if (currentLessonId) {
      const idx = flat.findIndex((x) => x.lesson.id === currentLessonId);
      if (idx >= 0 && idx + 1 < flat.length) return flat[idx + 1];
    }
    // Otherwise pick first lesson with due items or lowest mastery
    const withDue = flat.find((x) => getLessonMastery(x.lesson, progressMap).dueItems > 0);
    if (withDue) return withDue;
    return flat.find((x) => getLessonMastery(x.lesson, progressMap).masteryPct < 90) || null;
  };

  const renderEmbeddedCard = () => {
    const mastery = getModuleMastery(mod, progressMap);
    const totals = countModuleTotals(mod);
    const circ = 2 * Math.PI * 20;
    const dashOffset = circ * (1 - mastery.masteryPct / 100);
    const ringColor = TIER_RING_COLORS[mastery.tier];
    const previewUnits = mod.units.slice(0, 3);
    const remainingUnits = Math.max(0, mod.units.length - previewUnits.length);
    const canQuiz = totals.questions > 0 || totals.flashcards >= 2;
    const hasReviewReady = mastery.dueItems > 0 && mastery.startedItems > 0;

    root.innerHTML = `
      <div class="study-embed-card">
        <div class="study-embed-top">
          <div class="study-embed-id">
            <span class="study-embed-icon" style="background:${escapeHtml(mod.color)}22;color:${escapeHtml(mod.color)}">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
            </span>
            <div class="study-embed-titles">
              <div class="study-embed-title-row">
                ${mod.code ? `<span class="study-code-badge">${escapeHtml(mod.code)}</span>` : ''}
                <strong class="study-embed-title">${escapeHtml(mod.title)}</strong>
              </div>
              <div class="study-embed-sub taro-muted">
                ${totals.units} ${totals.units === 1 ? 'unit' : 'units'} · ${totals.lessons} ${totals.lessons === 1 ? 'lesson' : 'lessons'} · ${totals.flashcards} cards · ${totals.questions} Qs
              </div>
            </div>
          </div>
          <div class="study-embed-ring-wrap" title="${TIER_LABELS[mastery.tier]} · ${mastery.masteryPct}% mastered">
            <svg viewBox="0 0 48 48" width="44" height="44" class="study-embed-ring-svg">
              <circle cx="24" cy="24" r="20" fill="none" stroke="var(--taro-border)" stroke-width="4" opacity="0.55" />
              <circle cx="24" cy="24" r="20" fill="none" stroke="${ringColor}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}" />
            </svg>
            <span class="study-embed-ring-pct">${mastery.masteryPct}%</span>
          </div>
        </div>

        <div class="study-embed-kpis">
          <div class="study-embed-kpi">
            <div class="study-embed-kpi-val${hasReviewReady ? ' is-warn' : ' is-good'}">${hasReviewReady ? 'Ready' : mastery.startedItems > 0 ? 'Caught up' : 'Fresh'}</div>
            <div class="study-embed-kpi-lbl">Review status</div>
          </div>
          <div class="study-embed-kpi">
            <div class="study-embed-kpi-val">${mastery.startedItems}/${mastery.totalItems}</div>
            <div class="study-embed-kpi-lbl">Items started</div>
          </div>
          <div class="study-embed-kpi">
            <div class="study-embed-kpi-val">${TIER_LABELS[mastery.tier]}</div>
            <div class="study-embed-kpi-lbl">${profile.streak_count}d streak</div>
          </div>
        </div>

        ${
          previewUnits.length > 0
            ? `<div class="study-embed-units">
                ${previewUnits
                  .map((u, uIdx) => {
                    const uColor = u.color || STUDY_COLOR_PALETTE[uIdx % STUDY_COLOR_PALETTE.length];
                    const uStat = getUnitMastery(u, progressMap);
                    const shortLabel = u.title.replace(/^Lecture\s+0?(\d+)\s*:\s*/i, 'L$1: ');
                    return `<div class="study-embed-unit-row">
                      <span class="study-color-dot" style="background:${escapeHtml(uColor)};width:7px;height:7px"></span>
                      <span class="study-embed-unit-name" title="${escapeHtml(u.title)}">${escapeHtml(shortLabel)}</span>
                      <div class="study-embed-unit-bar"><div class="study-progress-fill" style="width:${uStat.masteryPct}%;background:${escapeHtml(uColor)}"></div></div>
                      <span class="study-embed-unit-pct taro-muted">${uStat.masteryPct}%</span>
                    </div>`;
                  })
                  .join('')}
                ${remainingUnits > 0 ? `<div class="study-embed-more taro-muted">+${remainingUnits} more ${remainingUnits === 1 ? 'unit' : 'units'}</div>` : ''}
              </div>`
            : `<div class="study-embed-empty taro-muted">Empty module: open to import JSON or add lessons.</div>`
        }

        <div class="study-embed-actions">
          ${
            canQuiz
              ? `<button type="button" class="taro-btn taro-btn-primary study-btn-pop" data-embed-quiz>${hasReviewReady ? 'Quick Review' : 'Quick Quiz'}</button>`
              : ''
          }
          ${
            totals.flashcards > 0
              ? `<button type="button" class="taro-btn study-btn-pop" data-embed-cards>Flashcards</button>`
              : ''
          }
          <button type="button" class="taro-btn${canQuiz ? '' : ' taro-btn-primary'}" data-open-full>Open</button>
        </div>
      </div>
    `;

    root.querySelector('[data-embed-quiz]')?.addEventListener('click', () => {
      subView = {
        kind: 'quest',
        title: `${mod.title}: Quick Review`,
        filter: hasReviewReady ? 'due' : 'all',
        order: 'smart',
        limit: 8,
      };
      render();
    });
    root.querySelector('[data-embed-cards]')?.addEventListener('click', () => {
      subView = {
        kind: 'flashcards',
        title: `${mod.title}: Flashcards`,
        filter: 'all',
        order: 'smart',
        limit: 10,
      };
      render();
    });
    root.querySelector('[data-open-full]')?.addEventListener('click', () => {
      void taro.ui.openItem(itemId);
    });

    requestAnimationFrame(() => {
      const card = root.querySelector<HTMLElement>('.study-embed-card');
      const h = card ? Math.ceil(card.getBoundingClientRect().height) + 4 : root.scrollHeight;
      taro.ui.setHeight(Math.max(200, h));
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
            <div class="study-stat-box"><div class="study-stat-num">Lv.${level.level} · ${level.title}</div><div class="study-stat-label">${profile.xp_total} total XP</div></div>
            <div class="study-stat-box"><div class="study-stat-num">${totalDueAll > 0 ? 'Ready' : 'Caught up'}</div><div class="study-stat-label">Workspace review</div></div>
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
          <div class="study-sound-bar">
            <span class="taro-muted" style="font-size:12px;font-weight:600">Audio feedback</span>
            <div class="study-sound-controls">
              <select class="taro-input study-select study-limit-select" aria-label="Sound theme" data-sound-theme>
                <option value="chime" ${soundEngine.theme === 'chime' ? 'selected' : ''}>Theme: Chime</option>
                <option value="arcade" ${soundEngine.theme === 'arcade' ? 'selected' : ''}>Theme: Arcade</option>
                <option value="bubble" ${soundEngine.theme === 'bubble' ? 'selected' : ''}>Theme: Bubble</option>
              </select>
              <label class="study-volume-wrap" title="Sound volume">
                <span>Vol</span>
                <input type="range" min="0" max="100" value="${Math.round(soundEngine.volume * 100)}" data-sound-volume />
              </label>
            </div>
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
            <div class="study-stat-box"><div class="study-stat-num">${today.study_minutes || 0}m</div><div class="study-stat-label">Focus today</div></div>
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

        ${(() => {
          const examPlan = computeExamPlan(mod, progressMap);
          if (!examPlan) return '';
          return `<div class="taro-card study-overview-card">
            <div class="study-editor-head" style="margin-bottom:8px">
              <div class="study-section-label" style="margin:0">Exam Readiness · ${escapeHtml(examPlan.examDate)}</div>
              <span class="study-badge is-${examPlan.tone}">${escapeHtml(examPlan.statusLabel)}</span>
            </div>
            <div class="study-stat-row">
              <div class="study-stat-box"><div class="study-stat-num">${examPlan.daysLeft >= 0 ? `${examPlan.daysLeft}d` : 'Past'}</div><div class="study-stat-label">Days left</div></div>
              <div class="study-stat-box"><div class="study-stat-num">${examPlan.readinessPct}%</div><div class="study-stat-label">Readiness (goal ${examPlan.targetPct}%)</div></div>
              <div class="study-stat-box"><div class="study-stat-num">${examPlan.recommendedDailyItems}</div><div class="study-stat-label">Recommended items/day</div></div>
            </div>
            ${
              examPlan.recommendedDailyItems > 0
                ? `<div class="study-btn-group" style="margin-top:10px">
                    <button type="button" class="taro-btn taro-btn-primary" data-start-exam-plan="${examPlan.recommendedDailyItems}">Start Today's Plan (${Math.min(25, examPlan.recommendedDailyItems)} items)</button>
                  </div>`
                : ''
            }
          </div>`;
        })()}

        ${(() => {
          const typeRows = Object.entries(analytics.byType)
            .filter(([, s]) => s.answered > 0)
            .map(([t, s]) => ({
              label: QUESTION_TYPE_LABELS[t as QuestionType] || t,
              answered: s.answered,
              pct: Math.round((s.correct / s.answered) * 100),
            }))
            .sort((a, b) => a.pct - b.pct);
          const tagRows = Object.entries(analytics.byTag)
            .filter(([, s]) => s.answered >= 2)
            .map(([tag, s]) => ({
              tag,
              answered: s.answered,
              pct: Math.round((s.correct / s.answered) * 100),
            }))
            .sort((a, b) => a.pct - b.pct)
            .slice(0, 8);
          return `<div class="taro-card study-overview-card">
            <div class="study-section-label">Anki-Style Maturity &amp; 14-Day Review Forecast</div>
            ${(() => {
              const mat = computeMaturityBreakdown(mod, progressMap);
              const forecast = computeReviewForecast(mod, progressMap, 14);
              const maxDue = Math.max(1, ...forecast.map((d) => d.due));
              const pct = (n: number) => (mat.total > 0 ? Math.round((n / mat.total) * 100) : 0);
              return `
                <div class="study-maturity-bar" title="Mature ${mat.mature} · Young ${mat.young} · Learning ${mat.learning} · Unseen ${mat.unseen}">
                  <div style="width:${pct(mat.mature)}%;background:#1FBB74"></div>
                  <div style="width:${pct(mat.young)}%;background:#2E97F5"></div>
                  <div style="width:${pct(mat.learning)}%;background:#FFB700"></div>
                  <div style="width:${pct(mat.unseen)}%;background:var(--taro-border)"></div>
                </div>
                <div class="study-pill-row" style="margin:6px 0 12px">
                  <span class="study-badge is-good">Mature: ${mat.mature}</span>
                  <span class="study-badge">Young: ${mat.young}</span>
                  <span class="study-badge is-warn">Learning: ${mat.learning}</span>
                  <span class="study-badge">Unseen: ${mat.unseen}</span>
                  ${mat.suspended > 0 ? `<span class="study-badge">Suspended: ${mat.suspended}</span>` : ''}
                </div>
                <div class="study-forecast-bars">
                  ${forecast
                    .map((d) => {
                      const h = d.due > 0 ? Math.max(14, Math.round((d.due / maxDue) * 100)) : 4;
                      return `<div class="study-forecast-col" title="${escapeHtml(d.date)}: ${d.due} due">
                        <div class="study-forecast-bar-wrap"><div class="study-forecast-bar${d.due > 0 ? ' has-due' : ''}" style="height:${h}%"></div></div>
                        <span class="study-forecast-lbl">${escapeHtml(d.label)}</span>
                      </div>`;
                    })
                    .join('')}
                </div>
              `;
            })()}
          </div>
          ${
            typeRows.length > 0 || tagRows.length > 0 || analytics.examHistory.length > 0
              ? `<div class="taro-card study-overview-card">
            <div class="study-section-label">Accuracy Breakdown (Weakest First)</div>
            ${
              typeRows.length > 0
                ? `<div class="study-breakdown-box">
                    ${typeRows
                      .map((r) => {
                        const col = r.pct >= 80 ? '#1FBB74' : r.pct >= 55 ? '#FFB700' : '#FA5130';
                        return `<div class="study-breakdown-row">
                          <div class="study-breakdown-info">
                            <div class="study-breakdown-title">${escapeHtml(r.label)} <span class="taro-muted">(${r.answered} answered)</span></div>
                            <div class="study-progress-track"><div class="study-progress-fill" style="width:${r.pct}%;background:${col}"></div></div>
                          </div>
                          <span class="study-breakdown-pct" style="color:${col}">${r.pct}%</span>
                        </div>`;
                      })
                      .join('')}
                  </div>`
                : ''
            }
            ${
              tagRows.length > 0
                ? `<div class="study-section-label" style="margin-top:12px">By Tag</div>
                  <div class="study-pill-row">
                    ${tagRows
                      .map(
                        (r) =>
                          `<span class="study-badge ${r.pct >= 80 ? 'is-good' : r.pct >= 55 ? 'is-warn' : 'is-danger'}">#${escapeHtml(r.tag)} · ${r.pct}%</span>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
            ${
              analytics.examHistory.length > 0
                ? `<div class="study-section-label" style="margin-top:12px">Recent Mock Exams (${analytics.examHistory.length})</div>
                  <div class="study-manage-list">
                    ${analytics.examHistory
                      .slice(0, 6)
                      .map(
                        (ex) => `<div class="study-manage-row">
                          <span class="study-badge ${ex.passed ? 'is-good' : 'is-danger'}">${ex.pct}%</span>
                          <span>${escapeHtml(ex.moduleTitle)}</span>
                          <span class="taro-muted">${ex.correct}/${ex.total} · ${escapeHtml(ex.date.slice(0, 10))}</span>
                        </div>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </div>`
              : ''
          }`;
        })()}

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
                  <span class="study-badge ${m.dueItems > 0 ? 'is-warn' : 'is-good'}">${m.dueItems > 0 ? 'Ready' : 'Caught up'}</span>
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

    mount.querySelector<HTMLSelectElement>('[data-sound-theme]')?.addEventListener('change', (e) => {
      const theme = (e.target as HTMLSelectElement).value as SoundTheme;
      soundEngine.setTheme(theme);
      soundEngine.playCorrect(2);
    });

    mount.querySelector<HTMLInputElement>('[data-sound-volume]')?.addEventListener('input', (e) => {
      const pct = Number((e.target as HTMLInputElement).value);
      soundEngine.setVolume(pct / 100);
    });
    mount.querySelector<HTMLInputElement>('[data-sound-volume]')?.addEventListener('change', () => {
      soundEngine.playSelect();
    });

    mount.querySelector('[data-review-all-due-q]')?.addEventListener('click', async () => {
      const pool = await loadWorkspaceDuePool(taro);
      const dueQuestions = pool.dueQuestions.slice(0, 25);
      if (dueQuestions.length === 0) {
        await taro.ui.toast('No due questions across workspace modules', 'info');
        return;
      }
      subView = {
        kind: 'cross_quest',
        title: `All Workspace Modules: Due Questions (${dueQuestions.length})`,
        questions: dueQuestions,
        progressByItemId: pool.progressByItemId,
        moduleIdByItemId: pool.moduleIdByItemId,
        glossary: pool.glossary,
        lessonNotesById: pool.lessonNotesById,
      };
      render();
    });

    mount.querySelector('[data-review-all-due-fc]')?.addEventListener('click', async () => {
      const pool = await loadWorkspaceDuePool(taro);
      const dueFlashcards = pool.dueFlashcards.slice(0, 25);
      if (dueFlashcards.length === 0) {
        await taro.ui.toast('No due flashcards across workspace modules', 'info');
        return;
      }
      subView = {
        kind: 'cross_flashcards',
        title: `All Workspace Modules: Due Flashcards (${dueFlashcards.length})`,
        cards: dueFlashcards,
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
        profile = res.profile;
        activityMap = res.activityMap;
        if (res.rewardXp > 0) {
          soundEngine.playTierUp();
          await taro.ui.toast(`Claimed +${res.rewardXp} XP!`, 'success');
        }
        render();
      });
    });

    mount.querySelector('[data-start-exam-plan]')?.addEventListener('click', (e) => {
      const lim = Math.min(25, Number((e.currentTarget as HTMLButtonElement).dataset.startExamPlan) || 15);
      subView = { kind: 'quest', title: `${mod.title}: Today's Exam Plan`, filter: 'all', order: 'smart', limit: lim };
      render();
    });

    mount.querySelector('[data-new-ws-mod]')?.addEventListener('click', async () => {
      const created = await taro.workspace.createItem({
        kind: STUDY_ITEM_KIND,
        title: 'New Study Module',
      });
      await taro.ui.openItem(created.id);
    });

    mount.querySelectorAll<HTMLButtonElement>('[data-open-ws-mod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.openWsMod;
        if (target && target !== itemId) void taro.ui.openItem(target);
      });
    });
  };

  const renderLessonPathCardHtml = (
    unitId: string,
    unitColor: string,
    lesson: StudyLesson,
    glossary: StudyGlossaryTerm[]
  ): string => {
    const lStats = getLessonMastery(lesson, progressMap);
    const masteryCfg = resolveMasteryConfig(mod.mastery);
    const playableQs = lesson.questions.length > 0 || lesson.flashcards.length >= 2;
    const canMasteryTest = masteryCfg.allowMasteryChallenge && lStats.tier !== 'crowned' && playableQs;
    const hasCheat = Boolean(lesson.summary_md?.trim());
    const showCheat = cheatSheetLessonId === lesson.id;

    return `
      <div class="study-path-card animate-pop-in">
        <div class="study-path-card-head">
          <div class="study-path-card-titles">
            <div class="study-path-card-badges">
              <span class="study-tier-pill is-${lStats.tier}">${TIER_LABELS[lStats.tier]} · ${lStats.masteryPct}%</span>
              ${lStats.needsRefresh ? `<span class="study-badge is-warn">Needs refresh</span>` : ''}
              ${lStats.retentionPct > 0 && lStats.startedItems > 0 ? `<span class="study-badge">${lStats.retentionPct}% retention</span>` : ''}
              ${!lStats.needsRefresh && lStats.dueItems > 0 && lStats.startedItems > 0 ? `<span class="study-ready-badge">Ready to review</span>` : ''}
            </div>
            <h4 class="study-path-card-title">${escapeHtml(lesson.title)}</h4>
            ${lesson.subtitle ? `<p class="study-path-card-sub taro-muted">${escapeHtml(lesson.subtitle)}</p>` : ''}
            ${
              lesson.linked_items && lesson.linked_items.length > 0
                ? `<div class="study-linked-row">
                    ${lesson.linked_items
                      .map(
                        (li) =>
                          `<button type="button" class="study-filter-pill" data-open-linked="${escapeHtml(li.itemId)}" title="Open linked ${escapeHtml(li.kind)}">${escapeHtml(li.title)}</button>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </div>
          ${
            canEdit
              ? `<button type="button" class="study-icon-btn" data-les-edit="${escapeHtml(unitId)}|${escapeHtml(lesson.id)}" title="Inspect or edit cards and questions">Edit</button>`
              : ''
          }
        </div>
        <div class="study-path-card-counts taro-muted">
          <span>${lesson.questions.length} questions</span>
          <span>·</span>
          <span>${lesson.flashcards.length} flashcards</span>
          ${(lesson.glossary?.length || 0) > 0 ? `<span>·</span><span>${lesson.glossary!.length} terms</span>` : ''}
        </div>
        <div class="study-path-card-actions">
          <button type="button" class="study-card-act-btn is-notes" data-les-guide="${escapeHtml(unitId)}|${escapeHtml(lesson.id)}">Notes</button>
          <button type="button" class="study-card-act-btn is-cards" data-les-cards="${escapeHtml(unitId)}|${escapeHtml(lesson.id)}" ${lesson.flashcards.length === 0 ? 'disabled' : ''}>Flashcards</button>
          <button type="button" class="study-card-act-btn is-quiz" style="--unit-accent:${escapeHtml(unitColor)}" data-les-quest="${escapeHtml(unitId)}|${escapeHtml(lesson.id)}" ${playableQs ? '' : 'disabled'}>Quiz</button>
        </div>
        ${
          canMasteryTest
            ? `<button type="button" class="study-mastery-challenge-btn${lStats.masteryPct >= 40 ? ' is-ready' : ''}" data-les-mastery="${escapeHtml(unitId)}|${escapeHtml(lesson.id)}" title="Score ${masteryCfg.challengePassPct}%+ with no hints to jump straight to Mastered">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 18h20l-2-11-5 5-3-7-3 7-5-5-2 11z"/></svg>
                <span>${lStats.masteryPct >= 40 ? 'Mastery Test · Crown this lesson' : 'Test out · Jump to Mastered'}</span>
                <span class="study-mastery-pass-tag">${masteryCfg.challengePassPct}%+</span>
              </button>`
            : ''
        }
        ${
          hasCheat
            ? `<button type="button" class="study-cheat-toggle" data-toggle-cheat="${escapeHtml(lesson.id)}">
                ${showCheat ? 'Hide cheat sheet preview ▲' : 'Peek at cheat sheet ▼'}
              </button>
              ${
                showCheat
                  ? `<div class="study-inline-cheat study-prose">${renderRichHtml(lesson.summary_md || '', { inline: false, glossary })}</div>`
                  : ''
              }`
            : ''
        }
      </div>
    `;
  };

  const renderPathTab = (mount: HTMLElement, glossary: StudyGlossaryTerm[]) => {
    const totals = countModuleTotals(mod);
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
            ${canEdit ? `<button type="button" class="taro-btn" data-empty-coding-sample>Load C++ &amp; Graphics starter</button>` : ''}
            ${canEdit ? `<button type="button" class="taro-btn" data-empty-sample>Load general sample</button>` : ''}
            ${canEdit ? `<button type="button" class="taro-btn" data-empty-add-unit>+ Add unit</button>` : ''}
          </div>
        </div>
      `;
      mount.querySelector('[data-empty-import]')?.addEventListener('click', () => {
        subView = { kind: 'import_export' };
        render();
      });
      mount.querySelector('[data-empty-coding-sample]')?.addEventListener('click', async () => {
        const merged = mergeImportBundleIntoModule(mod, createCodingSampleBundle(), 'replace');
        await saveModule(merged);
        await taro.ui.toast('Loaded C++ & Graphics starter module', 'success');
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
          color: STUDY_COLOR_PALETTE[0],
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

    const allFolded = mod.units.length > 0 && mod.units.every((u) => collapsedUnits.has(u.id));
    const dirFilterLower = directoryFilter.trim().toLowerCase();
    const filteredDirUnits = mod.units
      .map((u) => {
        const matchedLessons = u.lessons.filter(
          (l) =>
            !dirFilterLower ||
            u.title.toLowerCase().includes(dirFilterLower) ||
            l.title.toLowerCase().includes(dirFilterLower) ||
            (l.subtitle || '').toLowerCase().includes(dirFilterLower)
        );
        return { unit: u, lessons: matchedLessons };
      })
      .filter((x) => !dirFilterLower || x.lessons.length > 0 || x.unit.title.toLowerCase().includes(dirFilterLower));

    const availableTypes = Array.from(new Set(questions.map((q) => q.type)));
    if (launcherQType && !availableTypes.includes(launcherQType)) launcherQType = '';
    const activeFilterCount =
      (launcherTag ? 1 : 0) + (launcherDifficulty ? 1 : 0) + (launcherQType ? 1 : 0) + (selectedUnitList.length > 0 ? 1 : 0);
    const nextRecommended = findNextSuggestedLesson();
    const warmupReadyCount = Math.min(10, questions.length);

    mount.innerHTML = `
      ${
        questions.length > 0
          ? `<div class="study-warmup-hero taro-card">
              <div class="study-warmup-copy">
                <strong>Daily Warm-up</strong>
                <span class="taro-muted">${
                  dueQs.length > 0 || weakQs.length > 0
                    ? `${Math.min(4, dueQs.length)} due · ${Math.min(2, weakQs.length)} weak spots · fresh mix (${warmupReadyCount} Qs)`
                    : `Smart 5-minute mix across ${mod.units.length} ${mod.units.length === 1 ? 'unit' : 'units'} (${warmupReadyCount} Qs)`
                }</span>
              </div>
              <button type="button" class="taro-btn taro-btn-primary study-btn-pop" data-launch-warmup>Start Warm-up</button>
            </div>`
          : ''
      }
      <div class="study-launcher taro-card">
        <div class="study-launcher-top">
          <div class="study-seg-group" role="group" aria-label="Practice mode">
            <button type="button" class="study-seg-btn${launcherOrder === 'smart' && !pickUnitsOpen ? ' is-active' : ''}" data-launcher-order-btn="smart">Due &amp; weak</button>
            <button type="button" class="study-seg-btn${launcherOrder === 'random' && !pickUnitsOpen ? ' is-active' : ''}" data-launcher-order-btn="random">Random</button>
            ${
              mod.units.length > 1
                ? `<button type="button" class="study-seg-btn${pickUnitsOpen || selectedUnitList.length > 0 ? ' is-active' : ''}" data-toggle-pick-units>Pick units${selectedUnitList.length > 0 ? ` (${selectedUnitList.length})` : ''}</button>`
                : ''
            }
            <button type="button" class="study-seg-btn${filtersDrawerOpen || activeFilterCount > 0 ? ' is-active' : ''}" data-toggle-filters>Filters${activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</button>
          </div>
          <div class="study-launcher-right-controls">
            <div class="study-length-pills" role="group" aria-label="Session length">
              <span class="taro-muted" style="font-size:11px;font-weight:600">Length</span>
              ${[8, 12, 20, 0]
                .map(
                  (n) =>
                    `<button type="button" class="study-len-btn${launcherLimit === n ? ' is-active' : ''}" data-launcher-len="${n}">${n === 0 ? 'All' : n}</button>`
                )
                .join('')}
            </div>
          </div>
        </div>
        ${
          filtersDrawerOpen
            ? `<div class="study-launcher-filters">
                <select class="taro-input study-select study-limit-select" aria-label="Filter by difficulty" data-launcher-diff>
                  <option value="">All difficulties</option>
                  <option value="easy" ${launcherDifficulty === 'easy' ? 'selected' : ''}>Easy</option>
                  <option value="medium" ${launcherDifficulty === 'medium' ? 'selected' : ''}>Medium</option>
                  <option value="hard" ${launcherDifficulty === 'hard' ? 'selected' : ''}>Hard</option>
                </select>
                ${
                  availableTypes.length > 1
                    ? `<select class="taro-input study-select study-limit-select" aria-label="Filter by question type" data-launcher-qtype>
                        <option value="">All question types</option>
                        ${QUESTION_TYPE_GROUPS.map((grp) => {
                          const present = grp.types.filter((t) => availableTypes.includes(t.id));
                          if (present.length === 0) return '';
                          return `<optgroup label="${escapeHtml(grp.label)}">
                            ${present
                              .map(
                                (t) =>
                                  `<option value="${t.id}" ${launcherQType === t.id ? 'selected' : ''}>${escapeHtml(QUESTION_TYPE_LABELS[t.id] || t.label)}</option>`
                              )
                              .join('')}
                          </optgroup>`;
                        }).join('')}
                      </select>`
                    : ''
                }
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
                ${
                  activeFilterCount > 0
                    ? `<button type="button" class="taro-btn" data-save-preset title="Save these filters as a 1-click drill preset">Save preset</button>`
                    : ''
                }
              </div>`
            : ''
        }
        ${
          savedPresets.length > 0
            ? `<div class="study-preset-bar">
                <span class="study-launcher-row-lbl">Presets</span>
                <div class="study-preset-chips">
                  ${savedPresets
                    .map(
                      (pr) => `<span class="study-preset-chip">
                        <button type="button" class="study-filter-pill" data-run-preset="${escapeHtml(pr.id)}">${escapeHtml(pr.name)}</button>
                        <button type="button" class="study-preset-del" data-del-preset="${escapeHtml(pr.id)}" title="Remove preset" aria-label="Remove preset">×</button>
                      </span>`
                    )
                    .join('')}
                </div>
              </div>`
            : ''
        }
        ${
          mod.units.length > 1 && pickUnitsOpen
            ? `<div class="study-launcher-units">
                <button type="button" class="study-filter-pill${selectedUnitList.length === 0 ? ' is-active' : ''}" data-unit-chip="all">All units</button>
                ${mod.units
                  .map((u, uIdx) => {
                    const uColor = u.color || STUDY_COLOR_PALETTE[uIdx % STUDY_COLOR_PALETTE.length];
                    const shortLabel = u.title.replace(/^Lecture\s+0?(\d+)\s*:\s*/i, 'L$1: ');
                    return `<button type="button" class="study-filter-pill${launcherUnitIds.has(u.id) ? ' is-active' : ''}" data-unit-chip="${escapeHtml(u.id)}" title="${escapeHtml(u.title)}">
                      <span class="study-color-dot" style="background:${escapeHtml(uColor)};width:7px;height:7px"></span>
                      ${escapeHtml(shortLabel)}
                    </button>`;
                  })
                  .join('')}
              </div>`
            : ''
        }
        <div class="study-launcher-groups">
          <div class="study-launcher-row">
            <span class="study-launcher-row-lbl">Core</span>
            <div class="study-btn-group">
              <button type="button" class="taro-btn taro-btn-primary study-btn-pop" data-launch-quest="all" ${questions.length === 0 ? 'disabled' : ''}>Smart Quest</button>
              <button type="button" class="taro-btn study-btn-pop" data-launch-learn ${questions.length === 0 ? 'disabled' : ''} title="Drill items in small batches until mastered">Learn</button>
              <button type="button" class="taro-btn study-btn-pop" data-launch-cards="all" ${flashcards.length === 0 ? 'disabled' : ''}>Flashcards</button>
              <button type="button" class="taro-btn study-btn-pop" data-launch-exam ${questions.length === 0 ? 'disabled' : ''}>Mock Exam</button>
            </div>
          </div>
          <div class="study-launcher-row">
            <span class="study-launcher-row-lbl">Drills</span>
            <div class="study-btn-group">
              <button type="button" class="taro-btn study-btn-pop" data-launch-blitz ${questions.length === 0 ? 'disabled' : ''} title="90-second rapid-fire drill">Blitz 90s</button>
              <button type="button" class="taro-btn study-btn-pop" data-launch-match-race ${flashcards.length < 3 && glossary.length < 3 ? 'disabled' : ''} title="Quizlet-style timed tile matching race">Match Race</button>
              ${mod.units.length > 1 ? `<button type="button" class="taro-btn study-btn-pop" data-launch-interleaved ${questions.length === 0 ? 'disabled' : ''} title="Alternate across different units each question">Mix &amp; Switch</button>` : ''}
              <button type="button" class="taro-btn study-btn-pop" data-launch-feynman title="Explain topics in your own words, then check against notes">Feynman</button>
            </div>
          </div>
          ${
            dueQs.length > 0 || weakQs.length > 0 || starredQs.length > 0
              ? `<div class="study-launcher-row">
                  <span class="study-launcher-row-lbl">Focus</span>
                  <div class="study-btn-group">
                    ${dueQs.length > 0 ? `<button type="button" class="taro-btn study-btn-pop" data-launch-quest="due">Review Due</button>` : ''}
                    ${weakQs.length > 0 ? `<button type="button" class="taro-btn study-btn-pop" data-launch-quest="weak">Weak Spots</button>` : ''}
                    ${starredQs.length > 0 ? `<button type="button" class="taro-btn study-btn-pop" data-launch-quest="starred">Starred</button>` : ''}
                    ${weakQs.length > 0 ? `<button type="button" class="taro-btn" data-copy-weak-inline title="Copy an AI prompt targeting your weak areas">AI Weak-Spot Prompt</button>` : ''}
                  </div>
                </div>`
              : ''
          }
        </div>
      </div>

      <!-- Lecture Directory & Quick-Jump Bar -->
      <div class="study-dir-bar taro-card">
        <div class="study-dir-top">
          <div class="study-dir-left">
            <button type="button" class="taro-btn${directoryOpen ? ' taro-btn-primary' : ''}" data-toggle-dir>
              Directory (${mod.units.length}/${totals.lessons})
            </button>
            <button type="button" class="taro-btn" data-open-cram>Find term...</button>
          </div>
          <div class="study-dir-right">
            <div class="study-seg-group" role="group" aria-label="Layout mode">
              <button type="button" class="study-seg-btn${pathLayout === 'path' ? ' is-active' : ''}" data-layout-mode="path">Path</button>
              <button type="button" class="study-seg-btn${pathLayout === 'grid' ? ' is-active' : ''}" data-layout-mode="grid">Grid</button>
            </div>
            <button type="button" class="taro-btn" data-toggle-fold-all>${allFolded ? 'Expand all' : 'Fold all'}</button>
          </div>
        </div>
        <div class="study-quickjump-wrap">
          <button type="button" class="study-scroll-nudge" data-jump-scroll="-220" aria-label="Scroll units left">‹</button>
          <div class="study-quickjump-pills" data-jump-strip>
            ${mod.units
              .map((u, uIdx) => {
                const uColor = u.color || STUDY_COLOR_PALETTE[uIdx % STUDY_COLOR_PALETTE.length];
                const uStat = getUnitMastery(u, progressMap);
                const folded = collapsedUnits.has(u.id);
                const shortLabel = u.title.replace(/^Lecture\s+0?(\d+)\s*:\s*/i, 'L$1: ');
                return `<button type="button" class="study-jump-pill${folded ? ' is-folded' : ''}" data-jump-unit="${escapeHtml(u.id)}" title="Jump to ${escapeHtml(u.title)}">
                  <span class="study-color-dot" style="background:${escapeHtml(uColor)};width:8px;height:8px"></span>
                  <span class="study-jump-pill-text">${escapeHtml(shortLabel)}</span>
                  ${uStat.masteryPct > 0 ? `<span class="study-jump-pct">${uStat.masteryPct}%</span>` : ''}
                </button>`;
              })
              .join('')}
          </div>
          <button type="button" class="study-scroll-nudge" data-jump-scroll="220" aria-label="Scroll units right">›</button>
        </div>
        ${
          directoryOpen
            ? `<div class="study-dir-drawer">
                <input type="search" class="taro-input" placeholder="Filter units or lessons..." value="${escapeHtml(directoryFilter)}" data-dir-search />
                <div class="study-dir-list">
                  ${
                    filteredDirUnits.length === 0
                      ? `<div class="taro-muted" style="font-size:12px">No matching lessons.</div>`
                      : filteredDirUnits
                          .map(({ unit: u, lessons }) => {
                            const uIdx = mod.units.findIndex((x) => x.id === u.id);
                            const uColor = u.color || STUDY_COLOR_PALETTE[Math.max(0, uIdx) % STUDY_COLOR_PALETTE.length];
                            return `<div class="study-dir-unit-group">
                              <div class="study-dir-unit-head">
                                <span class="study-color-dot" style="background:${escapeHtml(uColor)};width:8px;height:8px"></span>
                                <strong>${escapeHtml(u.title)}</strong>
                              </div>
                              <div class="study-dir-lesson-chips">
                                ${lessons
                                  .map((l) => {
                                    const ls = getLessonMastery(l, progressMap);
                                    return `<button type="button" class="study-dir-lesson-btn" data-jump-lesson="${escapeHtml(u.id)}|${escapeHtml(l.id)}">
                                      ${escapeHtml(l.title)}${ls.masteryPct > 0 ? ` (${ls.masteryPct}%)` : ''}
                                    </button>`;
                                  })
                                  .join('')}
                              </div>
                            </div>`;
                          })
                          .join('')
                  }
                </div>
              </div>`
            : ''
        }
      </div>

      <!-- Units & Winding Lesson Path (or Grid) -->
      <div class="study-units-list">
        ${mod.units
          .map((unit, uIdx) => {
            const uStats = getUnitMastery(unit, progressMap);
            const uColor = unit.color || STUDY_COLOR_PALETTE[uIdx % STUDY_COLOR_PALETTE.length];
            const isFolded = collapsedUnits.has(unit.id);

            return `<section class="study-unit-section" id="study-unit-${escapeHtml(unit.id)}">
              <div class="study-color-banner" style="background-color:${escapeHtml(uColor)}">
                ${
                  editingUnitId === unit.id
                    ? `<div class="study-banner-edit-form">
                        <input type="text" class="taro-input study-banner-input" value="${escapeHtml(editUnitTitle)}" placeholder="Unit title" data-edit-unit-title />
                        <input type="text" class="taro-input study-banner-input" value="${escapeHtml(editUnitDesc)}" placeholder="Description (optional)" data-edit-unit-desc />
                        <div class="study-banner-actions">
                          <button type="button" class="study-banner-btn" data-save-unit-edit="${escapeHtml(unit.id)}">Save</button>
                          <button type="button" class="study-banner-btn" data-cancel-unit-edit>Cancel</button>
                        </div>
                      </div>`
                    : `<div class="study-banner-left">
                        <button type="button" class="study-banner-fold-btn" data-fold-unit="${escapeHtml(unit.id)}" title="${isFolded ? 'Expand unit' : 'Collapse unit'}">
                          ${isFolded ? '▸' : '▾'}
                        </button>
                        <div class="study-banner-titles">
                          <div class="study-banner-kicker">UNIT ${uIdx + 1} · ${unit.lessons.length} ${unit.lessons.length === 1 ? 'LESSON' : 'LESSONS'} · ${uStats.masteryPct}% MASTERED</div>
                          <h3 class="study-banner-title">${escapeHtml(unit.title)}</h3>
                          ${unit.description ? `<p class="study-banner-desc">${escapeHtml(unit.description)}</p>` : ''}
                        </div>
                      </div>
                      <div class="study-banner-actions">
                        <button type="button" class="study-banner-btn" data-unit-guide="${escapeHtml(unit.id)}" ${unit.lessons.length === 0 ? 'disabled' : ''}>Notes</button>
                        <button type="button" class="study-banner-btn" data-unit-quest="${escapeHtml(unit.id)}" ${uStats.totalItems === 0 ? 'disabled' : ''}>Practice</button>
                        ${
                          resolveMasteryConfig(mod.mastery).allowMasteryChallenge &&
                          uStats.tier !== 'crowned' &&
                          uStats.totalItems > 0
                            ? `<button type="button" class="study-banner-btn" data-unit-mastery="${escapeHtml(unit.id)}" title="Take a Mastery Test to crown this whole unit">Master</button>`
                            : ''
                        }
                        ${canEdit ? `<button type="button" class="study-banner-btn" data-add-lesson="${escapeHtml(unit.id)}">+ Lesson</button>` : ''}
                        ${canEdit ? `<button type="button" class="study-banner-btn" data-start-unit-edit="${escapeHtml(unit.id)}" title="Rename unit">Edit</button>` : ''}
                        ${canEdit ? `<button type="button" class="study-banner-btn is-danger" data-del-unit="${escapeHtml(unit.id)}" title="Delete unit">Delete</button>` : ''}
                      </div>`
                }
              </div>

              ${
                isFolded
                  ? ''
                  : unit.lessons.length === 0
                    ? `<div class="taro-card taro-muted" style="text-align:center;padding:20px">No lessons in this unit yet.</div>`
                    : pathLayout === 'path'
                      ? `<div class="study-winding-path">
                          ${unit.lessons
                            .map((lesson, lIdx) => {
                              const lStats = getLessonMastery(lesson, progressMap);
                              const isOpen = activeLessonId === lesson.id;
                              const ringColor = TIER_RING_COLORS[lStats.tier];
                              const circ = 2 * Math.PI * 36;
                              const dashOffset = circ * (1 - lStats.masteryPct / 100);
                              const offsetPx = getNodeOffsetPx(lIdx);
                              const started = lStats.tier !== 'unstarted';
                              const isNextRec = nextRecommended?.lesson.id === lesson.id;
                              return `<div class="study-path-step" id="study-lesson-${escapeHtml(lesson.id)}">
                                <div class="study-node-wrap" style="--node-offset:${offsetPx}px">
                                  ${isNextRec ? `<span class="study-next-pill">${started ? 'Continue' : 'Start here'}</span>` : ''}
                                  <button type="button" class="study-node-btn${isOpen ? ' is-open' : ''}${lStats.needsRefresh ? ' is-cracked' : ''}" data-select-node="${escapeHtml(lesson.id)}">
                                    <span class="study-node-ring-box">
                                      <svg class="study-node-svg" viewBox="0 0 84 84">
                                        <circle cx="42" cy="42" r="36" fill="none" stroke="var(--taro-border)" stroke-width="5.5" opacity="0.55" />
                                        <circle cx="42" cy="42" r="36" fill="none" stroke="${lStats.needsRefresh ? '#FFB700' : ringColor}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${lStats.needsRefresh ? '10 6' : circ.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}" />
                                      </svg>
                                      <span class="study-node-core${started ? ' is-started' : ''}" style="${started ? `background:${escapeHtml(uColor)};color:#fff` : ''}">
                                        ${tierIconSvg(lStats.tier)}
                                      </span>
                                      ${lStats.dueItems > 0 && lStats.startedItems > 0 ? `<span class="study-node-due-dot" title="${lStats.needsRefresh ? 'Needs refresh' : 'Ready to review'}"></span>` : ''}
                                    </span>
                                    <span class="study-node-label">${escapeHtml(lesson.title)}</span>
                                    <span class="study-node-sub">
                                      <span class="study-tier-mini is-${lStats.tier}">${lStats.needsRefresh ? 'Refresh' : TIER_LABELS[lStats.tier]}</span>
                                      ${lStats.masteryPct > 0 ? `<span>${lStats.masteryPct}%</span>` : ''}
                                    </span>
                                  </button>
                                </div>
                                ${isOpen ? renderLessonPathCardHtml(unit.id, uColor, lesson, glossary) : ''}
                              </div>`;
                            })
                            .join('')}
                          ${
                            uStats.totalItems >= 3
                              ? `<div class="study-path-step">
                                  <div class="study-node-wrap" style="--node-offset:0px">
                                    <button type="button" class="study-checkpoint-btn" data-unit-boss="${escapeHtml(unit.id)}" title="Test the hardest questions across ${escapeHtml(unit.title)}">
                                      <span>Unit ${uIdx + 1} Checkpoint</span>
                                    </button>
                                  </div>
                                </div>`
                              : ''
                          }
                        </div>`
                      : `<div class="study-lessons-grid">
                          ${unit.lessons
                            .map((lesson) => {
                              const lStats = getLessonMastery(lesson, progressMap);
                              const playableQs = lesson.questions.length > 0 || lesson.flashcards.length >= 2;
                              return `<div class="study-lesson-card" id="study-lesson-${escapeHtml(lesson.id)}">
                                <div class="study-lesson-top">
                                  <div>
                                    <div class="study-lesson-title">${escapeHtml(lesson.title)}</div>
                                    ${lesson.subtitle ? `<div class="study-lesson-sub taro-muted">${escapeHtml(lesson.subtitle)}</div>` : ''}
                                  </div>
                                  <span class="study-tier-pill is-${lStats.tier}">${TIER_LABELS[lStats.tier]} · ${lStats.masteryPct}%</span>
                                </div>
                                <div class="study-progress-track"><div class="study-progress-fill" style="width:${lStats.masteryPct}%;background:${escapeHtml(uColor)}"></div></div>
                                <div class="study-lesson-meta taro-muted">
                                  <span>${lesson.flashcards.length} cards · ${lesson.questions.length} Qs${lStats.dueItems > 0 && lStats.startedItems > 0 ? ' · Ready to review' : ''}</span>
                                </div>
                                <div class="study-lesson-actions">
                                  <button type="button" class="taro-btn taro-btn-primary" data-les-quest="${escapeHtml(unit.id)}|${escapeHtml(lesson.id)}" ${playableQs ? '' : 'disabled'}>Quest</button>
                                  <button type="button" class="taro-btn" data-les-cards="${escapeHtml(unit.id)}|${escapeHtml(lesson.id)}" ${lesson.flashcards.length === 0 ? 'disabled' : ''}>Cards</button>
                                  <button type="button" class="taro-btn" data-les-guide="${escapeHtml(unit.id)}|${escapeHtml(lesson.id)}">Notes</button>
                                  ${
                                    resolveMasteryConfig(mod.mastery).allowMasteryChallenge &&
                                    lStats.tier !== 'crowned' &&
                                    playableQs
                                      ? `<button type="button" class="taro-btn study-btn-mastery" data-les-mastery="${escapeHtml(unit.id)}|${escapeHtml(lesson.id)}" title="Take a Mastery Test to jump to Mastered">Mastery Test</button>`
                                      : ''
                                  }
                                  ${canEdit ? `<button type="button" class="taro-btn" data-les-edit="${escapeHtml(unit.id)}|${escapeHtml(lesson.id)}">Edit</button>` : ''}
                                </div>
                              </div>`;
                            })
                            .join('')}
                        </div>`
              }
            </section>`;
          })
          .join('')}
        ${
          canEdit
            ? `<div class="study-add-unit-footer">
                <button type="button" class="taro-btn" data-path-add-unit>+ Add unit</button>
              </div>`
            : ''
        }
      </div>
    `;

    // Launcher controls
    mount.querySelectorAll<HTMLButtonElement>('[data-launcher-order-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        launcherOrder = btn.dataset.launcherOrderBtn === 'random' ? 'random' : 'smart';
        pickUnitsOpen = false;
        render();
      });
    });
    mount.querySelector('[data-toggle-pick-units]')?.addEventListener('click', () => {
      pickUnitsOpen = !pickUnitsOpen;
      render();
    });
    mount.querySelector('[data-toggle-filters]')?.addEventListener('click', () => {
      filtersDrawerOpen = !filtersDrawerOpen;
      render();
    });
    mount.querySelector<HTMLSelectElement>('[data-launcher-diff]')?.addEventListener('change', (e) => {
      launcherDifficulty = (e.target as HTMLSelectElement).value as QuestionDifficulty | '';
      render();
    });
    mount.querySelector<HTMLSelectElement>('[data-launcher-qtype]')?.addEventListener('change', (e) => {
      launcherQType = (e.target as HTMLSelectElement).value as QuestionType | '';
      render();
    });
    mount.querySelector<HTMLSelectElement>('[data-launcher-tag]')?.addEventListener('change', (e) => {
      launcherTag = (e.target as HTMLSelectElement).value;
      render();
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-open-linked]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const linkedId = btn.dataset.openLinked;
        if (linkedId) void taro.ui.openItem(linkedId);
      });
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-launcher-len]').forEach((btn) => {
      btn.addEventListener('click', () => {
        launcherLimit = Number(btn.dataset.launcherLen) || 0;
        render();
      });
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
    mount.querySelector('[data-copy-weak-inline]')?.addEventListener('click', async () => {
      const { prompt, count } = buildWeakAreasPrompt(mod, progressMap);
      const res = await taro.ui.copyText(prompt);
      await taro.ui.toast(
        res.ok ? `Copied Weak Areas Prompt (${count} item${count === 1 ? '' : 's'})` : 'Could not copy prompt',
        res.ok ? 'success' : 'error'
      );
    });

    // Directory & layout controls
    mount.querySelector('[data-toggle-dir]')?.addEventListener('click', () => {
      directoryOpen = !directoryOpen;
      render();
    });
    mount.querySelector('[data-open-cram]')?.addEventListener('click', () => {
      activeTab = 'cram';
      render();
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-layout-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pathLayout = btn.dataset.layoutMode === 'grid' ? 'grid' : 'path';
        try {
          localStorage.setItem('taro_study_path_layout', pathLayout);
        } catch {}
        render();
      });
    });
    mount.querySelector('[data-toggle-fold-all]')?.addEventListener('click', () => {
      if (allFolded) collapsedUnits.clear();
      else collapsedUnits = new Set(mod.units.map((u) => u.id));
      persistCollapsed();
      render();
    });
    mount.querySelector<HTMLInputElement>('[data-dir-search]')?.addEventListener('input', (e) => {
      directoryFilter = (e.target as HTMLInputElement).value;
      render();
      const inp = mount.querySelector<HTMLInputElement>('[data-dir-search]');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    });
    const jumpStrip = mount.querySelector<HTMLElement>('[data-jump-strip]');
    if (jumpStrip) {
      jumpStrip.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          jumpStrip.scrollLeft += e.deltaY;
        }
      }, { passive: false });
      mount.querySelectorAll<HTMLButtonElement>('[data-jump-scroll]').forEach((btn) => {
        btn.addEventListener('click', () => {
          jumpStrip.scrollBy({ left: Number(btn.dataset.jumpScroll) || 0, behavior: 'smooth' });
        });
      });
    }
    mount.querySelectorAll<HTMLButtonElement>('[data-jump-unit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uId = btn.dataset.jumpUnit || '';
        if (collapsedUnits.has(uId)) {
          collapsedUnits.delete(uId);
          persistCollapsed();
          render();
        }
        window.setTimeout(() => {
          document.getElementById(`study-unit-${uId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 40);
      });
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-jump-lesson]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [uId, lId] = (btn.dataset.jumpLesson || '').split('|');
        collapsedUnits.delete(uId);
        persistCollapsed();
        activeLessonId = lId;
        directoryOpen = false;
        render();
        window.setTimeout(() => {
          document.getElementById(`study-lesson-${lId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 50);
      });
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-fold-unit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uId = btn.dataset.foldUnit || '';
        if (collapsedUnits.has(uId)) collapsedUnits.delete(uId);
        else collapsedUnits.add(uId);
        persistCollapsed();
        render();
      });
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-select-node]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lId = btn.dataset.selectNode || '';
        soundEngine.playSelect();
        activeLessonId = activeLessonId === lId ? null : lId;
        if (activeLessonId !== cheatSheetLessonId) cheatSheetLessonId = null;
        render();
      });
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-toggle-cheat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lId = btn.dataset.toggleCheat || '';
        cheatSheetLessonId = cheatSheetLessonId === lId ? null : lId;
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

    mount.querySelector('[data-launch-warmup]')?.addEventListener('click', () => {
      subView = {
        kind: 'quest',
        title: `${mod.title}: Daily Warm-up`,
        order: 'smart',
        filter: 'all',
        limit: 10,
      };
      render();
    });
    mount.querySelector('[data-save-preset]')?.addEventListener('click', () => {
      const parts: string[] = [];
      if (launcherDifficulty) parts.push(launcherDifficulty[0].toUpperCase() + launcherDifficulty.slice(1));
      if (launcherTag) parts.push(`#${launcherTag}`);
      if (launcherQType) parts.push(QUESTION_TYPE_LABELS[launcherQType] || launcherQType);
      if (selectedUnitList.length > 0) parts.push(`${selectedUnitList.length}u`);
      const defaultName = parts.join(' · ') || 'Custom Drill';
      const entered = window.prompt('Name this drill preset:', defaultName);
      if (!entered || !entered.trim()) return;
      savedPresets = [
        ...savedPresets,
        {
          id: `pr_${Date.now().toString(36)}`,
          name: entered.trim().slice(0, 40),
          tag: launcherTag || undefined,
          difficulty: launcherDifficulty || undefined,
          qType: launcherQType || undefined,
          unitIds: selectedUnitList.length > 0 ? [...selectedUnitList] : undefined,
          limit: launcherLimit,
        },
      ];
      persistPresets();
      render();
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-run-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pr = savedPresets.find((p) => p.id === btn.dataset.runPreset);
        if (!pr) return;
        subView = {
          kind: 'quest',
          title: `${mod.title}: ${pr.name}`,
          unitIds: pr.unitIds,
          tag: pr.tag,
          difficulty: pr.difficulty || undefined,
          qType: pr.qType || undefined,
          order: 'smart',
          filter: 'all',
          limit: pr.limit ?? 12,
        };
        render();
      });
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-del-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        savedPresets = savedPresets.filter((p) => p.id !== btn.dataset.delPreset);
        persistPresets();
        render();
      });
    });

    mount.querySelectorAll<HTMLButtonElement>('[data-launch-quest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = btn.dataset.launchQuest as 'all' | 'due' | 'weak' | 'starred';
        const label = f === 'due' ? 'Due Review' : f === 'weak' ? 'Weak Spots' : f === 'starred' ? 'Starred Items' : 'Smart Quest';
        subView = {
          kind: 'quest',
          title: `${scopeLabel()}: ${label}`,
          unitIds: selectedUnitList.length > 0 ? selectedUnitList : undefined,
          tag: launcherTag || undefined,
          difficulty: launcherDifficulty || undefined,
          qType: launcherQType || undefined,
          order: launcherOrder,
          filter: f,
          limit: launcherLimit,
        };
        render();
      });
    });
    mount.querySelector('[data-launch-learn]')?.addEventListener('click', () => {
      subView = {
        kind: 'quest',
        title: `${scopeLabel()}: Learn Mode`,
        unitIds: selectedUnitList.length > 0 ? selectedUnitList : undefined,
        tag: launcherTag || undefined,
        difficulty: launcherDifficulty || undefined,
        qType: launcherQType || undefined,
        order: 'smart',
        filter: 'all',
        limit: 5,
        learnMode: true,
      };
      render();
    });
    mount.querySelector('[data-launch-blitz]')?.addEventListener('click', () => {
      subView = {
        kind: 'quest',
        title: `${scopeLabel()}: Speed Blitz (90s)`,
        unitIds: selectedUnitList.length > 0 ? selectedUnitList : undefined,
        tag: launcherTag || undefined,
        difficulty: launcherDifficulty || undefined,
        qType: launcherQType || undefined,
        order: 'random',
        filter: 'all',
        limit: 30,
        blitzSeconds: 90,
      };
      render();
    });
    mount.querySelector('[data-launch-interleaved]')?.addEventListener('click', () => {
      subView = {
        kind: 'quest',
        title: `${scopeLabel()}: Mix & Switch`,
        unitIds: selectedUnitList.length > 0 ? selectedUnitList : undefined,
        tag: launcherTag || undefined,
        difficulty: launcherDifficulty || undefined,
        qType: launcherQType || undefined,
        order: 'interleaved',
        filter: 'all',
        limit: launcherLimit || 15,
      };
      render();
    });
    mount.querySelector('[data-launch-feynman]')?.addEventListener('click', () => {
      subView = {
        kind: 'feynman',
        unitIds: selectedUnitList.length > 0 ? selectedUnitList : undefined,
      };
      render();
    });
    mount.querySelector('[data-launch-match-race]')?.addEventListener('click', () => {
      subView = {
        kind: 'match_race',
        title: `${scopeLabel()}: Match Race`,
        unitIds: selectedUnitList.length > 0 ? selectedUnitList : undefined,
        tag: launcherTag || undefined,
      };
      render();
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-unit-boss]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const u = mod.units.find((x) => x.id === btn.dataset.unitBoss);
        if (!u) return;
        subView = {
          kind: 'quest',
          title: `${u.title} · Checkpoint`,
          unitId: u.id,
          filter: 'all',
          limit: 12,
          masteryChallenge: resolveMasteryConfig(mod.mastery).allowMasteryChallenge,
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
    mount.querySelectorAll<HTMLButtonElement>('[data-unit-guide]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uId = btn.dataset.unitGuide || '';
        subView = { kind: 'lesson_guide', unitId: uId };
        render();
      });
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-unit-quest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const u = mod.units.find((x) => x.id === btn.dataset.unitQuest);
        if (!u) return;
        subView = { kind: 'quest', title: u.title, unitId: u.id, filter: 'all', limit: 12 };
        render();
      });
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-unit-mastery]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const u = mod.units.find((x) => x.id === btn.dataset.unitMastery);
        if (!u) return;
        subView = {
          kind: 'quest',
          title: `${u.title} · Mastery Test`,
          unitId: u.id,
          filter: 'all',
          limit: 15,
          masteryChallenge: true,
        };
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
    mount.querySelectorAll<HTMLButtonElement>('[data-start-unit-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const u = mod.units.find((x) => x.id === btn.dataset.startUnitEdit);
        if (!u) return;
        editingUnitId = u.id;
        editUnitTitle = u.title;
        editUnitDesc = u.description || '';
        render();
      });
    });
    mount.querySelector<HTMLInputElement>('[data-edit-unit-title]')?.addEventListener('input', (e) => {
      editUnitTitle = (e.target as HTMLInputElement).value;
    });
    mount.querySelector<HTMLInputElement>('[data-edit-unit-desc]')?.addEventListener('input', (e) => {
      editUnitDesc = (e.target as HTMLInputElement).value;
    });
    mount.querySelector('[data-cancel-unit-edit]')?.addEventListener('click', () => {
      editingUnitId = null;
      render();
    });
    mount.querySelector<HTMLButtonElement>('[data-save-unit-edit]')?.addEventListener('click', async (e) => {
      const uId = (e.currentTarget as HTMLButtonElement).dataset.saveUnitEdit || '';
      if (!editUnitTitle.trim()) return;
      const nextMod: StudyModule = {
        ...mod,
        units: mod.units.map((u) =>
          u.id === uId ? { ...u, title: editUnitTitle.trim(), description: editUnitDesc.trim() || undefined } : u
        ),
      };
      editingUnitId = null;
      await saveModule(nextMod);
      await taro.ui.toast('Updated unit', 'success');
      render();
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-del-unit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const u = mod.units.find((x) => x.id === btn.dataset.delUnit);
        if (!u) return;
        const ok = await taro.ui.confirm(`Delete unit "${u.title}" and all ${u.lessons.length} of its lessons?`);
        if (!ok) return;
        const nextMod: StudyModule = {
          ...mod,
          units: mod.units.filter((x) => x.id !== u.id).map((x, idx) => ({ ...x, position: idx })),
        };
        await saveModule(nextMod);
        await taro.ui.toast(`Deleted "${u.title}"`, 'success');
        render();
      });
    });
    mount.querySelector('[data-path-add-unit]')?.addEventListener('click', async () => {
      const n = mod.units.length + 1;
      const uId = makeId('unit');
      const nextMod: StudyModule = {
        ...mod,
        units: [
          ...mod.units,
          {
            id: uId,
            slug: `unit-${n}`,
            title: `Unit ${n}`,
            color: STUDY_COLOR_PALETTE[(n - 1) % STUDY_COLOR_PALETTE.length],
            position: mod.units.length,
            lessons: [],
          },
        ],
      };
      await saveModule(nextMod);
      editingUnitId = uId;
      editUnitTitle = `Unit ${n}`;
      editUnitDesc = '';
      render();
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
    mount.querySelectorAll<HTMLButtonElement>('[data-les-mastery]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [uId, lId] = (btn.dataset.lesMastery || '').split('|');
        const l = mod.units.find((u) => u.id === uId)?.lessons.find((x) => x.id === lId);
        if (!l) return;
        subView = {
          kind: 'quest',
          title: `${l.title} · Mastery Test`,
          unitId: uId,
          lessonId: lId,
          filter: 'all',
          limit: 12,
          masteryChallenge: true,
        };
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
    if (subView.kind !== 'main' || activeTab !== 'labs') {
      stopAllLabLoops();
    }
    if (cleanupSubView) {
      cleanupSubView();
      cleanupSubView = null;
    }

    if (embedded && subView.kind === 'main') {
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
        onResetProgress: async () => {
          progressMap = {};
          await saveModuleProgress(taro, itemId, {});
          await taro.ui.toast('Reset your progress for this module', 'success');
          closeSubView();
        },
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
        progressMap,
        initialUnitId: subView.unitId,
        initialLessonId: subView.lessonId,
        onBack: closeSubView,
      });
      return;
    }
    if (subView.kind === 'match_race') {
      const sv = subView;
      const { flashcards } = collectModuleItems(mod, {
        unitIds: sv.unitIds,
        tag: sv.tag,
      });
      const pairs =
        flashcards.length >= 3
          ? flashcards.map((c) => ({ id: c.id, front: c.front, back: c.back }))
          : glossary.map((g, i) => ({ id: `g_${i}`, front: g.term, back: g.info }));
      if (pairs.length < 3) {
        void taro.ui.toast('Add at least 3 flashcards or glossary terms to play Match Race', 'info');
        closeSubView();
        return;
      }
      const bestKey = `race_best_${itemId}`;
      void taro.storage.user.get<number>(bestKey).then((bestMs) => {
        if (subView.kind !== 'match_race') return;
        cleanupSubView = renderMatchRaceSession(root, {
          title: sv.title,
          pairs,
          bestTimeMs: typeof bestMs === 'number' ? bestMs : null,
          onComplete: async (elapsedMs, xpEarned) => {
            if (!bestMs || elapsedMs < bestMs) {
              await taro.storage.user.set(bestKey, elapsedMs);
            }
            await recordReview({
              progressUpdates: {},
              xpEarned,
              answeredCount: Math.min(6, pairs.length),
              correctCount: Math.min(6, pairs.length),
              sessionCompleted: true,
              maxCombo: Math.min(6, pairs.length),
            });
          },
          onClose: closeSubView,
        });
      });
      return;
    }
    if (subView.kind === 'feynman') {
      const sv = subView;
      const unitSet = sv.unitIds && sv.unitIds.length > 0 ? new Set(sv.unitIds) : null;
      const lessonsList: Array<{ unitTitle: string; lesson: StudyLesson }> = [];
      for (const u of mod.units) {
        if (sv.unitId && u.id !== sv.unitId) continue;
        if (unitSet && !unitSet.has(u.id)) continue;
        for (const l of u.lessons) {
          if (sv.lessonId && l.id !== sv.lessonId) continue;
          if (l.summary_md?.trim() || (l.glossary && l.glossary.length > 0)) {
            lessonsList.push({ unitTitle: u.title, lesson: l });
          }
        }
      }
      if (lessonsList.length === 0) {
        void taro.ui.toast('Add lesson notes or glossary terms first to use Feynman mode', 'info');
        closeSubView();
        return;
      }
      cleanupSubView = renderFeynmanSession(root, {
        lessons: lessonsList.slice(0, 6),
        glossary,
        onComplete: async (xpEarned, count) => {
          await recordReview({
            progressUpdates: {},
            xpEarned,
            answeredCount: count,
            correctCount: count,
            sessionCompleted: true,
            maxCombo: count,
          });
        },
        onClose: closeSubView,
      });
      return;
    }
    if (subView.kind === 'quest') {
      const sv = subView;
      const { questions } = collectModuleItems(mod, {
        unitId: sv.unitId,
        unitIds: sv.unitIds,
        lessonId: sv.lessonId,
        tag: sv.tag,
        synthesizeIfEmpty: true,
      });
      let pool = questions;
      if (sv.difficulty) pool = pool.filter((q) => q.difficulty === sv.difficulty);
      if (sv.qType) pool = pool.filter((q) => q.type === sv.qType);
      if (sv.filter === 'due') pool = pool.filter((q) => !q.synthesized && isItemDue(progressMap[q.id]));
      else if (sv.filter === 'weak') pool = pool.filter((q) => !q.synthesized && isItemMistake(progressMap[q.id]));
      else if (sv.filter === 'starred') pool = pool.filter((q) => !q.synthesized && Boolean(progressMap[q.id]?.bookmarked));

      const ordered =
        sv.order === 'interleaved'
          ? interleaveByUnit(prioritizeItems(pool, progressMap, 'smart'))
          : prioritizeItems(pool, progressMap, sv.order || 'smart');
      const queue = sv.limit === 0 ? ordered : ordered.slice(0, sv.limit ?? 15);
      if (queue.length === 0) {
        void taro.ui.toast('No matching questions for this session', 'info');
        closeSubView();
        return;
      }
      const masteryCfg = resolveMasteryConfig(mod.mastery);
      let masteryChallengeOpt:
        | { targetLessons: StudyLesson[]; passPct: number; label: string }
        | undefined;
      if (sv.masteryChallenge) {
        const targetUnit = sv.unitId ? mod.units.find((u) => u.id === sv.unitId) : undefined;
        const targetLesson = sv.lessonId
          ? targetUnit?.lessons.find((l) => l.id === sv.lessonId)
          : undefined;
        const targetLessons = targetLesson
          ? [targetLesson]
          : targetUnit
            ? targetUnit.lessons
            : [];
        if (targetLessons.length > 0) {
          masteryChallengeOpt = {
            targetLessons,
            passPct: masteryCfg.challengePassPct,
            label: targetLesson ? targetLesson.title : targetUnit?.title || mod.title,
          };
        }
      }
      const currentLesson =
        !sv.masteryChallenge && sv.lessonId && sv.unitId
          ? mod.units.find((u) => u.id === sv.unitId)?.lessons.find((l) => l.id === sv.lessonId)
          : undefined;
      const canOfferChallengeHint =
        Boolean(currentLesson) &&
        masteryCfg.allowMasteryChallenge &&
        getLessonMastery(currentLesson!, progressMap).tier !== 'crowned';
      const nextLesson = findNextSuggestedLesson(sv.lessonId);
      cleanupSubView = renderQuestSession(root, {
        title: sv.title,
        questions: queue,
        progressMap,
        glossary,
        lessonNotesById: collectLessonNotesMap(mod),
        mod,
        profileBefore: { ...profile },
        canEdit,
        blitzSeconds: sv.blitzSeconds,
        learnMode: sv.learnMode,
        masteryChallenge: masteryChallengeOpt,
        masteryChallengeHint: canOfferChallengeHint && currentLesson && sv.unitId
          ? {
              label: `Mastery Test (${masteryCfg.challengePassPct}%+ to crown)`,
              onLaunch: () => {
                subView = {
                  kind: 'quest',
                  title: `${currentLesson.title} · Mastery Test`,
                  unitId: sv.unitId,
                  lessonId: currentLesson.id,
                  filter: 'all',
                  limit: 12,
                  masteryChallenge: true,
                };
                render();
              },
            }
          : undefined,
        nextLessonHint: nextLesson
          ? {
              label: `Next: ${nextLesson.lesson.title}`,
              onLaunch: () => {
                subView = {
                  kind: 'quest',
                  title: nextLesson.lesson.title,
                  unitId: nextLesson.unitId,
                  lessonId: nextLesson.lesson.id,
                  filter: 'all',
                };
                render();
              },
            }
          : undefined,
        callbacks: {
          onRecordReview: recordReview,
          onUpdateItemMeta: updateItemMeta,
          onLogStudyMinutes: handleLogStudyMinutes,
          onQuickEditQuestion: canEdit
            ? (uId, lId) => {
                subView = { kind: 'edit_lesson', unitId: uId, lessonId: lId };
                render();
              }
            : undefined,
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
        profileBefore: { ...profile },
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
        profileBefore: { ...profile },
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
      const sv = subView;
      const { flashcards } = collectModuleItems(mod, {
        unitId: sv.unitId,
        unitIds: sv.unitIds,
        lessonId: sv.lessonId,
        tag: sv.tag,
      });
      let pool = flashcards;
      if (sv.filter === 'due') pool = pool.filter((c) => isItemDue(progressMap[c.id]));
      else if (sv.filter === 'starred') pool = pool.filter((c) => Boolean(progressMap[c.id]?.bookmarked));

      const ordered = prioritizeItems(pool, progressMap, sv.order || 'smart');
      const queue = sv.limit === 0 ? ordered : ordered.slice(0, sv.limit ?? 25);
      if (queue.length === 0) {
        void taro.ui.toast('No matching flashcards for this deck', 'info');
        closeSubView();
        return;
      }
      const nextLesson = findNextSuggestedLesson(sv.lessonId);
      cleanupSubView = renderFlashcardSession(root, {
        title: sv.title,
        cards: queue,
        progressMap,
        glossary,
        lessonNotesById: collectLessonNotesMap(mod),
        mod,
        profileBefore: { ...profile },
        nextLessonHint:
          nextLesson && nextLesson.lesson.flashcards.length > 0
            ? {
                label: `Next: ${nextLesson.lesson.title}`,
                onLaunch: () => {
                  subView = {
                    kind: 'flashcards',
                    title: nextLesson.lesson.title,
                    unitId: nextLesson.unitId,
                    lessonId: nextLesson.lesson.id,
                    filter: 'all',
                  };
                  render();
                },
              }
            : undefined,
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
        mod,
        callbacks: {
          onRecordReview: recordReview,
          onUpdateItemMeta: updateItemMeta,
          onClose: closeSubView,
        },
      });
      return;
    }

    // Main tabbed shell
    const enabledLabs = mod.labs && mod.labs.length > 0 ? mod.labs : [];
    if (activeTab === 'labs' && enabledLabs.length === 0) {
      activeTab = 'path';
    }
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
              <span class="taro-muted">${mastery.masteryPct}% mastered${mastery.dueItems > 0 && mastery.startedItems > 0 ? ' · Ready to review' : ''}</span>
            </div>
          </div>
          <div class="study-header-right">
            <div class="study-pill-row">
              <span class="study-pill is-accent">${profile.streak_count}d streak</span>
              <span class="study-pill">${profile.xp_today}/${profile.daily_xp_goal} XP</span>
            </div>
            <div class="study-btn-group">
              <button type="button" class="taro-btn" data-toggle-sound title="Toggle study sound effects">
                ${soundOn ? `Sound: ${soundEngine.theme[0].toUpperCase()}${soundEngine.theme.slice(1)}` : 'Sound: Off'}
              </button>
              <button type="button" class="taro-btn" data-open-io>Import / Export</button>
              ${canEdit ? `<button type="button" class="taro-btn" data-open-settings>Settings</button>` : ''}
            </div>
          </div>
        </header>

        <nav class="study-tabs study-no-print" role="tablist">
          <button type="button" class="study-tab${activeTab === 'path' ? ' is-active' : ''}" data-tab="path">Path</button>
          <button type="button" class="study-tab${activeTab === 'guide' ? ' is-active' : ''}" data-tab="guide">Study Guide</button>
          <button type="button" class="study-tab${activeTab === 'cram' ? ' is-active' : ''}" data-tab="cram">Cram &amp; Mistakes</button>
          ${enabledLabs.length > 0 ? `<button type="button" class="study-tab${activeTab === 'labs' ? ' is-active' : ''}" data-tab="labs">Labs</button>` : ''}
          <button type="button" class="study-tab${activeTab === 'overview' ? ' is-active' : ''}" data-tab="overview">Overview &amp; Stats</button>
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
      renderPathTab(mount, glossary);
    } else if (activeTab === 'guide') {
      renderStudyGuideView(mount, { taro, mod, glossary, progressMap });
    } else if (activeTab === 'cram') {
      renderCramView(mount, {
        mod,
        progressMap,
        glossary,
        onToggleStar: async (targetId, targetType) => {
          const next = !Boolean(progressMap[targetId]?.bookmarked);
          await updateItemMeta(targetId, targetType, { bookmarked: next });
        },
        onUnsuspend: async (targetId, targetType) => {
          await updateItemMeta(targetId, targetType, { suspended: false, buried_until: null });
          await taro.ui.toast('Item restored to active reviews', 'success');
        },
      });
    } else if (activeTab === 'labs' && enabledLabs.length > 0) {
      renderCodingLabsView(mount, enabledLabs, {
        onConfigureLabs: canEdit
          ? () => {
              subView = { kind: 'settings' };
              render();
            }
          : undefined,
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
