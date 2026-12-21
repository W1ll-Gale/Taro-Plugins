import type { TaroPluginSdk } from '../../../sdk/index';
import type {
  EnrichedFlashcard,
  EnrichedQuestion,
  NormalizedImportBundle,
  StudyAnalytics,
  StudyDailyActivity,
  StudyFlashcard,
  StudyGlossaryTerm,
  StudyLabId,
  StudyLesson,
  StudyLinkedItem,
  StudyMasteryConfig,
  StudyMockExamRecord,
  StudyModule,
  StudyProfile,
  StudyProgress,
  StudyQuestion,
  StudyUnit,
  WorkspaceStudyModuleSummary,
} from './types';
import { STUDY_COLOR_PALETTE, normaliseQuestionForRuntime, slugify } from './importer';
import {
  applyStudyReviewToProfile,
  claimDailyQuestState,
  defaultStudyProfile,
  normalizeProfileForRead,
  recordActivityDelta,
} from './profile';
import {
  collectLessonNotesMap,
  collectModuleGlossary,
  collectModuleItems,
  countModuleTotals,
  getModuleMastery,
  getTodayLocalDateStr,
  isItemDue,
} from './srs';

export const STUDY_ITEM_KIND = 'plugin:org.taro.study:module';

export interface StoredModuleMeta {
  schema: 1;
  slug: string;
  title: string;
  code?: string;
  description?: string;
  color: string;
  mastery?: StudyMasteryConfig;
  exam_date?: string;
  target_mastery_pct?: number;
  labs?: StudyLabId[];
  updatedAt: string;
}

export interface StoredUnitRecord {
  id: string;
  slug: string;
  title: string;
  description?: string;
  color?: string;
  linked_items?: StudyLinkedItem[];
  position: number;
  lessonIds: string[];
}

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}

export function progressStorageKey(moduleItemId: string): string {
  return `p_${moduleItemId}`;
}

export function lessonDocKey(lessonId: string): string {
  return `l_${lessonId}`;
}

export function createEmptyModule(itemId: string, title = 'Untitled Study Module'): StudyModule {
  return {
    id: itemId,
    slug: slugify(title, 'study-module'),
    title,
    color: STUDY_COLOR_PALETTE[0],
    units: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Reassembles a StudyModule from the chunked item doc (`meta`, `units`, `l_<lessonId>`).
 */
export function parseModuleFromDocData(
  itemId: string,
  data: Record<string, unknown> | null | undefined,
  fallbackTitle = 'Study Module'
): StudyModule {
  if (!data || typeof data !== 'object') {
    return createEmptyModule(itemId, fallbackTitle);
  }
  const meta = (data.meta && typeof data.meta === 'object' ? data.meta : {}) as Partial<StoredModuleMeta>;
  const rawUnits = Array.isArray(data.units) ? (data.units as StoredUnitRecord[]) : [];

  const units: StudyUnit[] = rawUnits
    .filter((u) => u && typeof u === 'object' && typeof u.id === 'string')
    .map((u, uIdx) => {
      const lessonIds = Array.isArray(u.lessonIds) ? u.lessonIds.filter((x) => typeof x === 'string') : [];
      const lessons: StudyLesson[] = lessonIds
        .map((lid, lIdx): StudyLesson | null => {
          const rawL = data[lessonDocKey(lid)] as Partial<StudyLesson> | undefined;
          if (!rawL || typeof rawL !== 'object') return null;
          return {
            id: typeof rawL.id === 'string' ? rawL.id : lid,
            unit_id: u.id,
            slug: typeof rawL.slug === 'string' ? rawL.slug : slugify(rawL.title || lid, `lesson-${lIdx + 1}`),
            title: typeof rawL.title === 'string' ? rawL.title : `Lesson ${lIdx + 1}`,
            subtitle: typeof rawL.subtitle === 'string' ? rawL.subtitle : undefined,
            summary_md: typeof rawL.summary_md === 'string' ? rawL.summary_md : undefined,
            glossary: Array.isArray(rawL.glossary) ? rawL.glossary : undefined,
            linked_items: Array.isArray(rawL.linked_items) ? rawL.linked_items : undefined,
            mastery_reps: typeof rawL.mastery_reps === 'number' ? rawL.mastery_reps : undefined,
            position: typeof rawL.position === 'number' ? rawL.position : lIdx,
            flashcards: Array.isArray(rawL.flashcards) ? (rawL.flashcards as StudyFlashcard[]) : [],
            questions: Array.isArray(rawL.questions)
              ? (rawL.questions as StudyQuestion[]).map(normaliseQuestionForRuntime)
              : [],
          };
        })
        .filter((x): x is StudyLesson => x !== null)
        .sort((a, b) => a.position - b.position);

      return {
        id: u.id,
        slug: typeof u.slug === 'string' ? u.slug : slugify(u.title || u.id, `unit-${uIdx + 1}`),
        title: typeof u.title === 'string' ? u.title : `Unit ${uIdx + 1}`,
        description: typeof u.description === 'string' ? u.description : undefined,
        color: typeof u.color === 'string' ? u.color : undefined,
        linked_items: Array.isArray(u.linked_items) ? u.linked_items : undefined,
        position: typeof u.position === 'number' ? u.position : uIdx,
        lessons,
      };
    })
    .sort((a, b) => a.position - b.position);

  const title = typeof meta.title === 'string' && meta.title.trim() ? meta.title.trim() : fallbackTitle;
  return {
    id: itemId,
    slug: typeof meta.slug === 'string' && meta.slug ? meta.slug : slugify(title, 'study-module'),
    title,
    code: typeof meta.code === 'string' && meta.code.trim() ? meta.code.trim() : undefined,
    description: typeof meta.description === 'string' && meta.description.trim() ? meta.description.trim() : undefined,
    color: typeof meta.color === 'string' && meta.color.trim() ? meta.color.trim() : STUDY_COLOR_PALETTE[0],
    mastery: meta.mastery && typeof meta.mastery === 'object' ? meta.mastery : undefined,
    exam_date: typeof meta.exam_date === 'string' ? meta.exam_date : undefined,
    target_mastery_pct: typeof meta.target_mastery_pct === 'number' ? meta.target_mastery_pct : undefined,
    labs: Array.isArray(meta.labs) && meta.labs.length > 0 ? (meta.labs.filter((x) => typeof x === 'string') as StudyLabId[]) : undefined,
    units,
    updatedAt: typeof meta.updatedAt === 'string' ? meta.updatedAt : undefined,
  };
}

/**
 * Serialises a StudyModule into a patch object (`meta`, `units`, `l_<lessonId>`, plus `undefined` tombstones
 * for removed lessons so stale keys do not linger in the Yjs doc).
 */
export function buildModuleDocPatch(
  mod: StudyModule,
  previousDocKeys: string[] = []
): Record<string, unknown> {
  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = {
    meta: {
      schema: 1,
      slug: mod.slug || slugify(mod.title, 'study-module'),
      title: mod.title,
      code: mod.code || undefined,
      description: mod.description || undefined,
      color: mod.color || STUDY_COLOR_PALETTE[0],
      mastery: mod.mastery || undefined,
      exam_date: mod.exam_date || undefined,
      target_mastery_pct: mod.target_mastery_pct || undefined,
      labs: mod.labs && mod.labs.length > 0 ? mod.labs : undefined,
      updatedAt: nowIso,
    } satisfies StoredModuleMeta,
    units: mod.units.map((u, uIdx) => ({
      id: u.id,
      slug: u.slug || slugify(u.title, `unit-${uIdx + 1}`),
      title: u.title,
      description: u.description || undefined,
      color: u.color || undefined,
      linked_items: u.linked_items && u.linked_items.length > 0 ? u.linked_items : undefined,
      position: uIdx,
      lessonIds: u.lessons.map((l) => l.id),
    })) satisfies StoredUnitRecord[],
  };

  const liveLessonKeys = new Set<string>();
  for (const u of mod.units) {
    u.lessons.forEach((l, lIdx) => {
      const k = lessonDocKey(l.id);
      liveLessonKeys.add(k);
      patch[k] = {
        ...l,
        unit_id: u.id,
        position: lIdx,
      };
    });
  }

  for (const prevKey of previousDocKeys) {
    if (prevKey.startsWith('l_') && !liveLessonKeys.has(prevKey)) {
      patch[prevKey] = undefined;
    }
  }

  return patch;
}

export function buildModuleSearchAndSummary(mod: StudyModule): { searchText: string; summary: string } {
  const totals = countModuleTotals(mod);
  const parts: string[] = [mod.title];
  if (mod.code) parts.push(mod.code);
  if (mod.description) parts.push(mod.description);
  for (const u of mod.units) {
    parts.push(u.title);
    for (const l of u.lessons) {
      parts.push(l.title);
      if (l.subtitle) parts.push(l.subtitle);
      for (const g of l.glossary || []) parts.push(g.term);
    }
  }
  const searchText = parts.join(' ').slice(0, 4000);
  const summary = `${totals.units} ${totals.units === 1 ? 'unit' : 'units'} · ${totals.lessons} ${totals.lessons === 1 ? 'lesson' : 'lessons'} · ${totals.flashcards} cards · ${totals.questions} questions`;
  return { searchText, summary };
}

/**
 * Merges (or replaces) a validated import bundle into an existing StudyModule,
 * preserving existing unit/lesson/flashcard/question IDs whenever slugs match so personal SRS progress stays intact.
 */
export function mergeImportBundleIntoModule(
  existing: StudyModule,
  bundle: NormalizedImportBundle,
  mode: 'merge' | 'replace'
): StudyModule {
  const baseUnits = mode === 'replace' ? [] : existing.units.map((u) => ({
    ...u,
    lessons: u.lessons.map((l) => ({
      ...l,
      flashcards: [...l.flashcards],
      questions: [...l.questions],
    })),
  }));

  const unitBySlug = new Map<string, StudyUnit>(baseUnits.map((u) => [u.slug, u]));
  const nextUnits: StudyUnit[] = [...baseUnits];

  for (const impUnit of bundle.units) {
    let unit = unitBySlug.get(impUnit.slug);
    if (!unit) {
      unit = {
        id: makeId('unit'),
        slug: impUnit.slug,
        title: impUnit.title,
        description: impUnit.description,
        color: impUnit.color,
        position: nextUnits.length,
        lessons: [],
      };
      nextUnits.push(unit);
      unitBySlug.set(unit.slug, unit);
    } else {
      unit.title = impUnit.title;
      if (impUnit.description !== undefined) unit.description = impUnit.description;
      if (impUnit.color !== undefined) unit.color = impUnit.color;
    }

    const lessonBySlug = new Map<string, StudyLesson>(unit.lessons.map((l) => [l.slug, l]));
    for (const impLesson of impUnit.lessons) {
      let lesson = lessonBySlug.get(impLesson.slug);
      const existingCardsBySlug = new Map<string, StudyFlashcard>(
        (lesson?.flashcards || []).map((c) => [c.slug, c])
      );
      const existingQsBySlug = new Map<string, StudyQuestion>(
        (lesson?.questions || []).map((q) => [q.slug, q])
      );

      const lessonId = lesson?.id || makeId('les');

      const mergedCards: StudyFlashcard[] = impLesson.flashcards.map((fc, idx) => {
        const prev = existingCardsBySlug.get(fc.slug);
        return {
          id: prev?.id || makeId('fc'),
          lesson_id: lessonId,
          slug: fc.slug,
          front: fc.front,
          back: fc.back,
          hint: fc.hint,
          tags: fc.tags,
          position: idx,
        };
      });

      const mergedQs: StudyQuestion[] = impLesson.questions.map((q, idx) => {
        const prev = existingQsBySlug.get(q.slug);
        return {
          id: prev?.id || makeId('q'),
          lesson_id: lessonId,
          slug: q.slug,
          type: q.type,
          payload: q.payload,
          difficulty: q.difficulty,
          mastery_reps: q.mastery_reps,
          tags: q.tags,
          position: idx,
        };
      });

      const nextLesson: StudyLesson = {
        id: lessonId,
        unit_id: unit.id,
        slug: impLesson.slug,
        title: impLesson.title,
        subtitle: impLesson.subtitle,
        summary_md: impLesson.summary_md,
        glossary: impLesson.glossary,
        mastery_reps: impLesson.mastery_reps ?? lesson?.mastery_reps,
        position: lesson ? lesson.position : unit.lessons.length,
        flashcards: mergedCards,
        questions: mergedQs,
      };

      if (lesson) {
        const idx = unit.lessons.findIndex((l) => l.id === lesson!.id);
        if (idx >= 0) unit.lessons[idx] = nextLesson;
      } else {
        unit.lessons.push(nextLesson);
      }
      lessonBySlug.set(nextLesson.slug, nextLesson);
    }
  }

  const updateMeta = mode === 'replace' || existing.units.length === 0;
  return {
    id: existing.id,
    slug: updateMeta ? bundle.module.slug : existing.slug,
    title: updateMeta ? bundle.module.title : existing.title,
    code: updateMeta ? bundle.module.code : existing.code || bundle.module.code,
    description: updateMeta ? bundle.module.description : existing.description || bundle.module.description,
    color: updateMeta ? bundle.module.color : existing.color,
    mastery: bundle.module.mastery ?? (updateMeta ? undefined : existing.mastery),
    exam_date: bundle.module.exam_date ?? existing.exam_date,
    target_mastery_pct: bundle.module.target_mastery_pct ?? existing.target_mastery_pct,
    labs: bundle.module.labs ?? (updateMeta ? undefined : existing.labs),
    units: nextUnits.map((u, idx) => ({ ...u, position: idx })),
    updatedAt: new Date().toISOString(),
  };
}

export async function saveCurrentModuleDoc(
  taro: TaroPluginSdk,
  mod: StudyModule,
  previousDocKeys: string[]
): Promise<string[]> {
  const patch = buildModuleDocPatch(mod, previousDocKeys);
  await taro.item.setData(patch);
  const { searchText, summary } = buildModuleSearchAndSummary(mod);
  await Promise.all([
    taro.item.setSearchText(searchText).catch(() => {}),
    taro.item.setSummary(summary).catch(() => {}),
  ]);
  return Object.keys(patch).filter((k) => patch[k] !== undefined);
}

export async function loadUserStudyState(taro: TaroPluginSdk, dailyGoal = 50): Promise<{
  profile: StudyProfile;
  activityMap: Record<string, StudyDailyActivity>;
}> {
  const [rawProfile, rawActivity] = await Promise.all([
    taro.storage.user.get<Partial<StudyProfile>>('profile'),
    taro.storage.user.get<Record<string, StudyDailyActivity>>('activity'),
  ]);
  const profile = normalizeProfileForRead(rawProfile || defaultStudyProfile(dailyGoal));
  if (dailyGoal > 0) profile.daily_xp_goal = dailyGoal;
  const activityMap = rawActivity && typeof rawActivity === 'object' ? rawActivity : {};
  return { profile, activityMap };
}

export function defaultStudyAnalytics(): StudyAnalytics {
  return { byType: {}, byTag: {}, examHistory: [] };
}

export async function loadStudyAnalytics(taro: TaroPluginSdk): Promise<StudyAnalytics> {
  const raw = await taro.storage.user.get<Partial<StudyAnalytics>>('analytics');
  return {
    byType: raw?.byType && typeof raw.byType === 'object' ? { ...raw.byType } : {},
    byTag: raw?.byTag && typeof raw.byTag === 'object' ? { ...raw.byTag } : {},
    examHistory: Array.isArray(raw?.examHistory) ? [...raw.examHistory] : [],
  };
}

export async function recordStudyAnalyticsBatch(
  taro: TaroPluginSdk,
  opts: {
    questionOutcomes?: Array<{ type: string; tags: string[]; correct: boolean }>;
    examRecord?: StudyMockExamRecord;
  }
): Promise<StudyAnalytics> {
  const cur = await loadStudyAnalytics(taro);
  for (const o of opts.questionOutcomes || []) {
    const t = cur.byType[o.type] || { answered: 0, correct: 0 };
    t.answered += 1;
    if (o.correct) t.correct += 1;
    cur.byType[o.type] = t;
    for (const tag of o.tags || []) {
      const k = tag.trim().toLowerCase();
      if (!k) continue;
      const ts = cur.byTag[k] || { answered: 0, correct: 0 };
      ts.answered += 1;
      if (o.correct) ts.correct += 1;
      cur.byTag[k] = ts;
    }
  }
  if (opts.examRecord) {
    cur.examHistory = [opts.examRecord, ...cur.examHistory].slice(0, 30);
  }
  await taro.storage.user.set('analytics', cur);
  return cur;
}

export async function logStudyMinutes(
  taro: TaroPluginSdk,
  minutes: number,
  dailyGoal = 50
): Promise<Record<string, StudyDailyActivity>> {
  const state = await loadUserStudyState(taro, dailyGoal);
  const next = recordActivityDelta(state.activityMap, {
    localDate: getTodayLocalDateStr(),
    xpDelta: 0,
    reviewedDelta: 0,
    sessionDelta: 0,
    maxCombo: 0,
    studyMinutesDelta: minutes,
  });
  await taro.storage.user.set('activity', next);
  return next;
}

export async function loadModuleProgress(
  taro: TaroPluginSdk,
  moduleItemId: string
): Promise<Record<string, StudyProgress>> {
  const raw = await taro.storage.user.get<Record<string, StudyProgress>>(progressStorageKey(moduleItemId));
  return raw && typeof raw === 'object' ? { ...raw } : {};
}

export async function saveModuleProgress(
  taro: TaroPluginSdk,
  moduleItemId: string,
  progressMap: Record<string, StudyProgress>
): Promise<void> {
  await taro.storage.user.set(progressStorageKey(moduleItemId), progressMap);
}

export async function persistReviewBatch(
  taro: TaroPluginSdk,
  moduleItemId: string,
  opts: {
    progressUpdates: Record<string, StudyProgress>;
    xpEarned: number;
    answeredCount: number;
    correctCount: number;
    sessionCompleted: boolean;
    maxCombo: number;
    dailyGoal: number;
  }
): Promise<{
  progressMap: Record<string, StudyProgress>;
  profile: StudyProfile;
  activityMap: Record<string, StudyDailyActivity>;
}> {
  const today = getTodayLocalDateStr();
  const [existingProg, state] = await Promise.all([
    loadModuleProgress(taro, moduleItemId),
    loadUserStudyState(taro, opts.dailyGoal),
  ]);

  const progressMap = { ...existingProg, ...opts.progressUpdates };
  const profile = applyStudyReviewToProfile(state.profile, {
    xpEarned: opts.xpEarned,
    answeredCount: opts.answeredCount,
    correctCount: opts.correctCount,
    sessionCompleted: opts.sessionCompleted,
    localDate: today,
  });
  profile.daily_xp_goal = opts.dailyGoal;

  const activityMap = recordActivityDelta(state.activityMap, {
    localDate: today,
    xpDelta: opts.xpEarned,
    reviewedDelta: opts.answeredCount,
    sessionDelta: opts.sessionCompleted ? 1 : 0,
    maxCombo: opts.maxCombo,
  });

  await Promise.all([
    saveModuleProgress(taro, moduleItemId, progressMap),
    taro.storage.user.set('profile', profile),
    taro.storage.user.set('activity', activityMap),
  ]);

  return { progressMap, profile, activityMap };
}

export async function claimQuestAndSave(
  taro: TaroPluginSdk,
  questId: string,
  dailyGoal: number
): Promise<{ claimed: boolean; rewardXp: number; profile: StudyProfile; activityMap: Record<string, StudyDailyActivity> }> {
  const state = await loadUserStudyState(taro, dailyGoal);
  const res = claimDailyQuestState(state.profile, state.activityMap, questId);
  if (res.claimed) {
    await Promise.all([
      taro.storage.user.set('profile', res.profile),
      taro.storage.user.set('activity', res.activityMap),
    ]);
  }
  return res;
}

export async function listWorkspaceStudyModules(
  taro: TaroPluginSdk
): Promise<WorkspaceStudyModuleSummary[]> {
  const items = await taro.workspace.listItems({ kind: STUDY_ITEM_KIND });
  const results = await Promise.all(
    items.map(async (item) => {
      try {
        const [data, prog] = await Promise.all([
          taro.workspace.pluginItems.getData(item.id),
          loadModuleProgress(taro, item.id),
        ]);
        const mod = parseModuleFromDocData(item.id, data, item.title);
        const totals = countModuleTotals(mod);
        const mastery = getModuleMastery(mod, prog);
        let needsRefreshCount = 0;
        for (const u of mod.units) {
          for (const l of u.lessons) {
            if (getModuleMastery({ ...mod, units: [{ ...u, lessons: [l] }] }, prog).needsRefresh) {
              needsRefreshCount += 1;
            }
          }
        }
        return {
          itemId: item.id,
          title: mod.title || item.title,
          code: mod.code,
          color: mod.color,
          units: totals.units,
          lessons: totals.lessons,
          totalItems: mastery.totalItems,
          dueItems: mastery.dueItems,
          masteryPct: mastery.masteryPct,
          examDate: mod.exam_date,
          needsRefreshCount,
        } satisfies WorkspaceStudyModuleSummary;
      } catch {
        return {
          itemId: item.id,
          title: item.title,
          color: STUDY_COLOR_PALETTE[0],
          units: 0,
          lessons: 0,
          totalItems: 0,
          dueItems: 0,
          masteryPct: 0,
        } satisfies WorkspaceStudyModuleSummary;
      }
    })
  );
  return results;
}

export async function loadWorkspaceDuePool(taro: TaroPluginSdk): Promise<{
  dueQuestions: EnrichedQuestion[];
  dueFlashcards: EnrichedFlashcard[];
  progressByItemId: Record<string, StudyProgress>;
  moduleIdByItemId: Record<string, string>;
  glossary: StudyGlossaryTerm[];
  lessonNotesById: Record<string, { title: string; summary_md?: string; glossary?: StudyGlossaryTerm[] }>;
}> {
  const items = await taro.workspace.listItems({ kind: STUDY_ITEM_KIND });
  const dueQuestions: EnrichedQuestion[] = [];
  const dueFlashcards: EnrichedFlashcard[] = [];
  const progressByItemId: Record<string, StudyProgress> = {};
  const moduleIdByItemId: Record<string, string> = {};
  const glossaryMap = new Map<string, StudyGlossaryTerm>();
  const lessonNotesById: Record<string, { title: string; summary_md?: string; glossary?: StudyGlossaryTerm[] }> = {};
  const nowMs = Date.now();

  await Promise.all(
    items.map(async (item) => {
      try {
        const [data, prog] = await Promise.all([
          taro.workspace.pluginItems.getData(item.id),
          loadModuleProgress(taro, item.id),
        ]);
        const mod = parseModuleFromDocData(item.id, data, item.title);
        Object.assign(lessonNotesById, collectLessonNotesMap(mod));
        for (const g of collectModuleGlossary(mod)) {
          const k = g.term.trim().toLowerCase();
          if (k && !glossaryMap.has(k)) glossaryMap.set(k, g);
        }
        const { flashcards, questions } = collectModuleItems(mod, { synthesizeIfEmpty: false });
        for (const q of questions) {
          moduleIdByItemId[q.id] = item.id;
          if (prog[q.id]) progressByItemId[q.id] = prog[q.id];
          if (isItemDue(prog[q.id], nowMs)) {
            dueQuestions.push({
              ...q,
              unitTitle: `${mod.title} / ${q.unitTitle}`,
              moduleItemId: item.id,
              moduleTitle: mod.title,
            });
          }
        }
        for (const fc of flashcards) {
          moduleIdByItemId[fc.id] = item.id;
          if (prog[fc.id]) progressByItemId[fc.id] = prog[fc.id];
          if (isItemDue(prog[fc.id], nowMs)) {
            dueFlashcards.push({
              ...fc,
              unitTitle: `${mod.title} / ${fc.unitTitle}`,
              moduleItemId: item.id,
              moduleTitle: mod.title,
            });
          }
        }
      } catch {
        // Skip unreadable module item
      }
    })
  );

  return {
    dueQuestions,
    dueFlashcards,
    progressByItemId,
    moduleIdByItemId,
    glossary: Array.from(glossaryMap.values()),
    lessonNotesById,
  };
}

export async function persistCrossModuleReviewBatch(
  taro: TaroPluginSdk,
  opts: {
    progressUpdates: Record<string, StudyProgress>;
    moduleIdByItemId: Record<string, string>;
    fallbackModuleId: string;
    xpEarned: number;
    answeredCount: number;
    correctCount: number;
    sessionCompleted: boolean;
    maxCombo: number;
    dailyGoal: number;
  }
): Promise<{
  profile: StudyProfile;
  activityMap: Record<string, StudyDailyActivity>;
}> {
  const byModule = new Map<string, Record<string, StudyProgress>>();
  for (const [id, prog] of Object.entries(opts.progressUpdates)) {
    const modId = opts.moduleIdByItemId[id] || opts.fallbackModuleId;
    const bucket = byModule.get(modId) || {};
    bucket[id] = prog;
    byModule.set(modId, bucket);
  }

  const today = getTodayLocalDateStr();
  const state = await loadUserStudyState(taro, opts.dailyGoal);
  const profile = applyStudyReviewToProfile(state.profile, {
    xpEarned: opts.xpEarned,
    answeredCount: opts.answeredCount,
    correctCount: opts.correctCount,
    sessionCompleted: opts.sessionCompleted,
    localDate: today,
  });
  profile.daily_xp_goal = opts.dailyGoal;

  const activityMap = recordActivityDelta(state.activityMap, {
    localDate: today,
    xpDelta: opts.xpEarned,
    reviewedDelta: opts.answeredCount,
    sessionDelta: opts.sessionCompleted ? 1 : 0,
    maxCombo: opts.maxCombo,
  });

  await Promise.all([
    ...Array.from(byModule.entries()).map(async ([modId, updates]) => {
      const prev = await loadModuleProgress(taro, modId);
      await saveModuleProgress(taro, modId, { ...prev, ...updates });
    }),
    taro.storage.user.set('profile', profile),
    taro.storage.user.set('activity', activityMap),
  ]);

  return { profile, activityMap };
}

export async function downloadOrCopyFile(
  taro: TaroPluginSdk,
  filename: string,
  content: string,
  mimeType: string
): Promise<void> {
  if (typeof taro.ui.downloadFile === 'function') {
    try {
      const res = await taro.ui.downloadFile({ filename, content, mimeType });
      if (res?.ok) {
        await taro.ui.toast(`Downloaded ${res.filename || filename}`, 'success');
        return;
      }
    } catch {
      // Fall back to clipboard if older host does not support ui.downloadFile
    }
  }
  const copied = await taro.ui.copyText(content);
  if (copied.ok) {
    await taro.ui.toast(`Copied ${filename} to clipboard`, 'success');
  } else {
    await taro.ui.toast('Could not export file', 'error');
  }
}
