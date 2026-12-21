import type {
  EnrichedFlashcard,
  EnrichedQuestion,
  MasteryPace,
  MasteryTier,
  QuestionDifficulty,
  ReviewRating,
  StudyDailyActivity,
  StudyGlossaryTerm,
  StudyLesson,
  StudyMasteryConfig,
  StudyModule,
  StudyProgress,
  StudyQuestion,
  StudyUnit,
} from './types';

export const DEFAULT_EASE = 2.5;
const MIN_EASE = 1.3;
const MAX_INTERVAL_DAYS = 3650;

export interface ResolvedMasteryConfig {
  pace: MasteryPace;
  repsToMaster?: number;
  allowMasteryChallenge: boolean;
  challengePassPct: number;
}

export interface MasteryGainOptions {
  difficulty?: QuestionDifficulty;
  pace?: MasteryPace;
  /** Explicit reps to master (1-6) from question, lesson, or module. */
  repsToMaster?: number;
  /** When true, repsToMaster is an exact per-item target and is not scaled further by difficulty. */
  explicitReps?: boolean;
}

export function resolveMasteryConfig(cfg?: StudyMasteryConfig): ResolvedMasteryConfig {
  const pace: MasteryPace =
    cfg?.pace === 'fast' || cfg?.pace === 'thorough' || cfg?.pace === 'balanced'
      ? cfg.pace
      : 'balanced';
  const rawReps = typeof cfg?.reps_to_master === 'number' && Number.isFinite(cfg.reps_to_master)
    ? Math.max(1, Math.min(6, Math.round(cfg.reps_to_master)))
    : undefined;
  const allowMasteryChallenge = cfg?.allow_mastery_challenge !== false;
  const rawPass = typeof cfg?.challenge_pass_pct === 'number' && Number.isFinite(cfg.challenge_pass_pct)
    ? Math.max(60, Math.min(100, Math.round(cfg.challenge_pass_pct)))
    : 85;
  return {
    pace,
    repsToMaster: rawReps,
    allowMasteryChallenge,
    challengePassPct: rawPass,
  };
}

export function getDifficultyXpMultiplier(difficulty?: QuestionDifficulty): number {
  if (difficulty === 'hard') return 1.35;
  if (difficulty === 'easy') return 0.9;
  return 1;
}

export function resolveQuestionMasteryOptions(
  q: Pick<StudyQuestion, 'difficulty' | 'mastery_reps' | 'lesson_id'>,
  mod?: StudyModule
): MasteryGainOptions {
  const cfg = resolveMasteryConfig(mod?.mastery);
  if (typeof q.mastery_reps === 'number' && Number.isFinite(q.mastery_reps)) {
    return {
      difficulty: q.difficulty,
      pace: cfg.pace,
      repsToMaster: Math.max(1, Math.min(6, Math.round(q.mastery_reps))),
      explicitReps: true,
    };
  }
  let lessonReps: number | undefined;
  if (mod) {
    for (const u of mod.units || []) {
      const found = (u.lessons || []).find((l) => l.id === q.lesson_id);
      if (found && typeof found.mastery_reps === 'number' && Number.isFinite(found.mastery_reps)) {
        lessonReps = Math.max(1, Math.min(6, Math.round(found.mastery_reps)));
        break;
      }
    }
  }
  return {
    difficulty: q.difficulty,
    pace: cfg.pace,
    repsToMaster: lessonReps ?? cfg.repsToMaster,
    explicitReps: false,
  };
}

export function resolveFlashcardMasteryOptions(
  lessonId: string,
  mod?: StudyModule
): MasteryGainOptions {
  const cfg = resolveMasteryConfig(mod?.mastery);
  let lessonReps: number | undefined;
  if (mod) {
    for (const u of mod.units || []) {
      const found = (u.lessons || []).find((l) => l.id === lessonId);
      if (found && typeof found.mastery_reps === 'number' && Number.isFinite(found.mastery_reps)) {
        lessonReps = Math.max(1, Math.min(6, Math.round(found.mastery_reps)));
        break;
      }
    }
  }
  return {
    difficulty: 'medium',
    pace: cfg.pace,
    repsToMaster: lessonReps ?? cfg.repsToMaster,
    explicitReps: false,
  };
}

function computeGoodMasteryStep(opts?: MasteryGainOptions): number {
  const difficulty: QuestionDifficulty = opts?.difficulty || 'medium';
  const diffScale = difficulty === 'easy' ? 1.25 : difficulty === 'hard' ? 0.8 : 1;

  if (typeof opts?.repsToMaster === 'number' && Number.isFinite(opts.repsToMaster)) {
    const reps = Math.max(1, Math.min(6, Math.round(opts.repsToMaster)));
    const base = Math.ceil(100 / reps);
    if (opts.explicitReps) return base;
    return Math.max(12, Math.min(100, Math.round(base * diffScale)));
  }

  const pace: MasteryPace = opts?.pace || 'balanced';
  if (pace === 'fast') {
    if (difficulty === 'easy') return 100;
    if (difficulty === 'hard') return 50;
    return 65;
  }
  if (pace === 'thorough') {
    if (difficulty === 'easy') return 45;
    if (difficulty === 'hard') return 25;
    return 34;
  }
  // balanced (default)
  if (difficulty === 'easy') return 60;
  if (difficulty === 'hard') return 35;
  return 48;
}

export function createEmptyProgress(
  itemId: string,
  itemType: 'flashcard' | 'question'
): StudyProgress {
  return {
    item_id: itemId,
    item_type: itemType,
    ease_factor: DEFAULT_EASE,
    interval_days: 0,
    repetitions: 0,
    lapses: 0,
    mastery_score: 0,
    times_seen: 0,
    times_correct: 0,
    last_reviewed_at: null,
    next_review_at: null,
  };
}

/**
 * SM-2 spaced repetition calculation.
 * rating: 1 = Again (lapse), 2 = Hard, 3 = Good, 4 = Easy
 */
export function computeSm2Next(
  existing: StudyProgress | undefined,
  itemId: string,
  itemType: 'flashcard' | 'question',
  rating: ReviewRating,
  nowDate = new Date(),
  gainOpts?: MasteryGainOptions
): StudyProgress {
  const prev = existing ?? createEmptyProgress(itemId, itemType);
  const nowIso = nowDate.toISOString();
  const isCorrect = rating >= 2;

  let ease = prev.ease_factor || DEFAULT_EASE;
  let reps = prev.repetitions || 0;
  let interval = prev.interval_days || 0;
  let lapses = prev.lapses || 0;

  const q = rating === 1 ? 1 : rating === 2 ? 3 : rating === 3 ? 4 : 5;

  if (rating === 1) {
    reps = 0;
    lapses += 1;
    interval = 0;
    ease = Math.max(MIN_EASE, ease - 0.2);
  } else {
    if (reps === 0) {
      interval = rating === 2 ? 0.5 : rating === 3 ? 1 : 3;
    } else if (reps === 1) {
      interval = rating === 2 ? 2 : rating === 3 ? 4 : 6;
    } else {
      const mult = rating === 2 ? 1.2 : rating === 4 ? ease * 1.3 : ease;
      interval = Math.min(MAX_INTERVAL_DAYS, Math.max(1, Math.round(interval * mult * 10) / 10));
    }
    reps += 1;
    ease = Math.max(
      MIN_EASE,
      Math.round((ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))) * 100) / 100
    );
  }

  const nextMs =
    rating === 1
      ? nowDate.getTime() + 10 * 60 * 1000
      : nowDate.getTime() + interval * 24 * 60 * 60 * 1000;

  const timesSeen = (prev.times_seen || 0) + 1;
  const timesCorrect = (prev.times_correct || 0) + (isCorrect ? 1 : 0);

  const goodStep = computeGoodMasteryStep(gainOpts);
  let mastery = prev.mastery_score || 0;
  if (rating === 1) {
    mastery = mastery === 0 ? 0 : Math.max(5, Math.round(mastery * 0.6));
  } else if (rating === 2) {
    mastery = Math.min(90, mastery + Math.max(10, Math.round(goodStep * 0.55)));
  } else if (rating === 3) {
    mastery = Math.min(100, mastery + goodStep);
  } else {
    mastery = Math.min(100, mastery + Math.round(goodStep * 1.45));
  }

  return {
    item_id: itemId,
    item_type: itemType,
    ease_factor: ease,
    interval_days: interval,
    repetitions: reps,
    lapses,
    mastery_score: Math.max(0, Math.min(100, Math.round(mastery))),
    times_seen: timesSeen,
    times_correct: timesCorrect,
    last_reviewed_at: nowIso,
    next_review_at: new Date(nextMs).toISOString(),
    bookmarked: prev.bookmarked ?? false,
    user_note: prev.user_note ?? null,
  };
}

/**
 * Promotes an item directly to Mastered (100%) after passing a Duolingo-style Mastery Challenge.
 */
export function computeMasteredProgress(
  existing: StudyProgress | undefined,
  itemId: string,
  itemType: 'flashcard' | 'question',
  nowDate = new Date()
): StudyProgress {
  const prev = existing ?? createEmptyProgress(itemId, itemType);
  const nowIso = nowDate.toISOString();
  const interval = Math.max(7, prev.interval_days || 7);
  const nextMs = nowDate.getTime() + interval * 24 * 60 * 60 * 1000;
  return {
    item_id: itemId,
    item_type: itemType,
    ease_factor: Math.max(DEFAULT_EASE, prev.ease_factor || DEFAULT_EASE),
    interval_days: interval,
    repetitions: Math.max(3, (prev.repetitions || 0) + 1),
    lapses: prev.lapses || 0,
    mastery_score: 100,
    times_seen: Math.max(1, prev.times_seen || 0),
    times_correct: Math.max(1, prev.times_correct || 0),
    last_reviewed_at: nowIso,
    next_review_at: new Date(nextMs).toISOString(),
    bookmarked: prev.bookmarked ?? false,
    user_note: prev.user_note ?? null,
  };
}

/**
 * Promotes every question and flashcard in the given lessons to Mastered (100%).
 */
export function buildMasteryPromotionBatch(
  lessons: StudyLesson[],
  progressMap: Record<string, StudyProgress>,
  nowDate = new Date()
): Record<string, StudyProgress> {
  const updates: Record<string, StudyProgress> = {};
  for (const lesson of lessons) {
    for (const q of lesson.questions || []) {
      updates[q.id] = computeMasteredProgress(progressMap[q.id], q.id, 'question', nowDate);
    }
    for (const fc of lesson.flashcards || []) {
      updates[fc.id] = computeMasteredProgress(progressMap[fc.id], fc.id, 'flashcard', nowDate);
    }
  }
  return updates;
}

/**
 * Used when a user gets a question right by luck and taps "That was a guess".
 * Resets repetition streak and schedules it back in 6 hours so SM-2 does not assume mastery.
 */
export function computeGuessNext(
  existing: StudyProgress | undefined,
  itemId: string,
  itemType: 'flashcard' | 'question',
  nowDate = new Date()
): StudyProgress {
  const prev = existing ?? createEmptyProgress(itemId, itemType);
  const nowIso = nowDate.toISOString();
  const nextMs = nowDate.getTime() + 6 * 60 * 60 * 1000;
  const ease = Math.max(MIN_EASE, Math.round(((prev.ease_factor || DEFAULT_EASE) - 0.1) * 100) / 100);
  const mastery = Math.min(prev.mastery_score > 0 ? prev.mastery_score : 25, 40);

  return {
    item_id: itemId,
    item_type: itemType,
    ease_factor: ease,
    interval_days: 0.25,
    repetitions: 0,
    lapses: prev.lapses || 0,
    mastery_score: mastery,
    times_seen: (prev.times_seen || 0) + 1,
    times_correct: (prev.times_correct || 0) + 1,
    last_reviewed_at: nowIso,
    next_review_at: new Date(nextMs).toISOString(),
    bookmarked: prev.bookmarked ?? false,
    user_note: prev.user_note ?? null,
  };
}

export function formatIntervalPreview(
  existing: StudyProgress | undefined,
  rating: ReviewRating
): string {
  const next = computeSm2Next(existing, 'preview', 'flashcard', rating);
  if (rating === 1) return '10m';
  if (next.interval_days < 1) return `${Math.round(next.interval_days * 24)}h`;
  if (next.interval_days < 30) return `${Math.round(next.interval_days)}d`;
  const months = Math.round((next.interval_days / 30) * 10) / 10;
  return `${months}mo`;
}

export function isItemDue(progress: StudyProgress | undefined, nowMs = Date.now()): boolean {
  if (!progress || !progress.next_review_at) return true;
  return new Date(progress.next_review_at).getTime() <= nowMs;
}

export function isItemMistake(progress: StudyProgress | undefined): boolean {
  if (!progress || progress.times_seen === 0) return false;
  return progress.lapses > 0 && progress.mastery_score < 70;
}

export function computeLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
  title: string;
} {
  let level = 1;
  let threshold = 0;
  let step = 120;
  while (xp >= threshold + step) {
    threshold += step;
    level += 1;
    step = Math.round(120 + (level - 1) * 45);
  }
  const currentLevelXp = xp - threshold;
  const progressPct = Math.min(100, Math.round((currentLevelXp / step) * 100));
  return { level, currentLevelXp, nextLevelXp: step, progressPct, title: `Level ${level}` };
}

export function getMasteryTier(masteryPct: number, startedCount: number): MasteryTier {
  if (startedCount === 0) return 'unstarted';
  if (masteryPct >= 90) return 'crowned';
  if (masteryPct >= 70) return 'gold';
  if (masteryPct >= 40) return 'silver';
  return 'bronze';
}

export interface MasteryStats {
  totalItems: number;
  startedItems: number;
  dueItems: number;
  masteryPct: number;
  tier: MasteryTier;
}

export function getLessonMastery(
  lesson: StudyLesson,
  progressMap: Record<string, StudyProgress>,
  nowMs = Date.now()
): MasteryStats {
  const fcIds = lesson.flashcards.map((c) => c.id);
  const qIds = lesson.questions.map((q) => q.id);
  const totalItems = fcIds.length + qIds.length;
  if (totalItems === 0) {
    return { totalItems: 0, startedItems: 0, dueItems: 0, masteryPct: 0, tier: 'unstarted' };
  }

  let fcSum = 0;
  let qSum = 0;
  let started = 0;
  let due = 0;

  for (const id of fcIds) {
    const p = progressMap[id];
    if (p && p.times_seen > 0) {
      started += 1;
      fcSum += p.mastery_score;
      if (isItemDue(p, nowMs)) due += 1;
    } else {
      due += 1;
    }
  }
  for (const id of qIds) {
    const p = progressMap[id];
    if (p && p.times_seen > 0) {
      started += 1;
      qSum += p.mastery_score;
      if (isItemDue(p, nowMs)) due += 1;
    } else {
      due += 1;
    }
  }

  // Track mastery independently for questions vs flashcards so completing quizzes
  // is not held back by untouched flashcards (and vice versa).
  const combinedPct = Math.round((fcSum + qSum) / totalItems);
  const qPct = qIds.length > 0 ? Math.round(qSum / qIds.length) : 0;
  const fcPct = fcIds.length > 0 ? Math.round(fcSum / fcIds.length) : 0;
  const masteryPct =
    qIds.length > 0 && fcIds.length > 0
      ? Math.max(qPct, fcPct, combinedPct)
      : qIds.length > 0
        ? qPct
        : fcPct;

  return {
    totalItems,
    startedItems: started,
    dueItems: due,
    masteryPct,
    tier: getMasteryTier(masteryPct, started),
  };
}

export function getUnitMastery(
  unit: StudyUnit,
  progressMap: Record<string, StudyProgress>,
  nowMs = Date.now()
): MasteryStats {
  let totalItems = 0;
  let startedItems = 0;
  let dueItems = 0;
  let weightedSum = 0;
  for (const lesson of unit.lessons || []) {
    const s = getLessonMastery(lesson, progressMap, nowMs);
    totalItems += s.totalItems;
    startedItems += s.startedItems;
    dueItems += s.dueItems;
    weightedSum += s.masteryPct * s.totalItems;
  }
  const masteryPct = totalItems > 0 ? Math.round(weightedSum / totalItems) : 0;
  return {
    totalItems,
    startedItems,
    dueItems,
    masteryPct,
    tier: getMasteryTier(masteryPct, startedItems),
  };
}

export function getModuleMastery(
  mod: StudyModule,
  progressMap: Record<string, StudyProgress>,
  nowMs = Date.now()
): MasteryStats {
  let totalItems = 0;
  let startedItems = 0;
  let dueItems = 0;
  let weightedSum = 0;
  for (const unit of mod.units || []) {
    const s = getUnitMastery(unit, progressMap, nowMs);
    totalItems += s.totalItems;
    startedItems += s.startedItems;
    dueItems += s.dueItems;
    weightedSum += s.masteryPct * s.totalItems;
  }
  const masteryPct = totalItems > 0 ? Math.round(weightedSum / totalItems) : 0;
  return {
    totalItems,
    startedItems,
    dueItems,
    masteryPct,
    tier: getMasteryTier(masteryPct, startedItems),
  };
}

export function synthesizeQuestionsFromFlashcards(lesson: StudyLesson): StudyQuestion[] {
  const cards = lesson.flashcards || [];
  if (cards.length < 2) return [];
  const generated: StudyQuestion[] = [];

  if (cards.length >= 3) {
    const sample = cards.slice(0, 4);
    generated.push({
      id: `synth-match-${lesson.id}`,
      lesson_id: lesson.id,
      slug: `synth-match-${lesson.slug}`,
      type: 'match_pairs',
      difficulty: 'medium',
      tags: ['auto-flashcard'],
      position: 900,
      synthesized: true,
      payload: {
        prompt: `Match each concept from ${lesson.title} to its explanation:`,
        pairs: sample.map((c) => ({
          left: c.front.slice(0, 120),
          right: c.back.slice(0, 140),
        })),
        explanation: 'Auto-generated from this lesson\'s flashcards for active recall.',
      },
    });
  }

  cards.slice(0, 6).forEach((card, idx) => {
    const answerNorm = card.back.trim().toLowerCase();
    const seen = new Set<string>([answerNorm]);
    const pool = cards.filter((other) => other.id !== card.id);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const distractors: string[] = [];
    for (const other of pool) {
      const norm = other.back.trim().toLowerCase();
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      distractors.push(other.back);
      if (distractors.length === 3) break;
    }
    if (distractors.length < 2) return;
    const options = [card.back, ...distractors];
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    const correctIndex = options.indexOf(card.back);
    generated.push({
      id: `synth-mcq-${card.id}`,
      lesson_id: lesson.id,
      slug: `synth-mcq-${card.slug}`,
      type: 'mcq',
      difficulty: 'medium',
      tags: [...(card.tags || []), 'auto-flashcard'],
      position: 910 + idx,
      synthesized: true,
      payload: {
        prompt: card.front,
        options,
        correct_index: correctIndex,
        explanation: card.hint ? `${card.back}\n\n**Hint:** ${card.hint}` : card.back,
      },
    });
  });

  return generated;
}

export function prioritizeItems<T extends { id: string }>(
  items: T[],
  progressMap: Record<string, StudyProgress>,
  mode: 'smart' | 'random',
  nowMs = Date.now()
): T[] {
  const copy = [...items];
  if (mode === 'random') {
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  const scored = copy.map((item) => {
    const p = progressMap[item.id];
    const jitter = Math.random() * 8;
    const priority =
      !p || p.times_seen === 0
        ? 50 + jitter
        : (isItemDue(p, nowMs) ? 120 : 0) + (100 - p.mastery_score) + p.lapses * 15 + jitter;
    return { item, priority };
  });

  scored.sort((a, b) => b.priority - a.priority);
  return scored.map((entry) => entry.item);
}

export function getReviewValue(
  p: StudyProgress | undefined,
  nowMs = Date.now()
): { mult: number; label: string | null } {
  if (!p || p.times_seen === 0) return { mult: 1, label: null };
  const due = isItemDue(p, nowMs);
  if (due && (p.lapses > 0 || p.mastery_score < 50)) return { mult: 1.5, label: 'Weak spot' };
  if (due) return { mult: 1.25, label: 'Due' };
  if (p.mastery_score >= 80) return { mult: 0.4, label: null };
  return { mult: 0.7, label: null };
}

export function getComboMultiplier(combo: number): number {
  if (combo >= 8) return 3;
  if (combo >= 5) return 2;
  if (combo >= 3) return 1.5;
  return 1;
}

export function getTodayLocalDateStr(d = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function countModuleTotals(mod: StudyModule): {
  units: number;
  lessons: number;
  flashcards: number;
  questions: number;
} {
  let lessons = 0;
  let flashcards = 0;
  let questions = 0;
  for (const u of mod.units || []) {
    lessons += u.lessons.length;
    for (const l of u.lessons) {
      flashcards += l.flashcards.length;
      questions += l.questions.length;
    }
  }
  return { units: mod.units.length, lessons, flashcards, questions };
}

export function collectModuleGlossary(mod: StudyModule): StudyGlossaryTerm[] {
  const map = new Map<string, StudyGlossaryTerm>();
  for (const unit of mod.units || []) {
    for (const lesson of unit.lessons || []) {
      for (const g of lesson.glossary || []) {
        const key = g.term.trim().toLowerCase();
        if (key && !map.has(key)) map.set(key, g);
      }
    }
  }
  return Array.from(map.values());
}

export function collectModuleTags(mod: StudyModule, unitIds?: string[]): string[] {
  const unitSet = unitIds && unitIds.length > 0 ? new Set(unitIds) : null;
  const tags = new Set<string>();
  for (const unit of mod.units || []) {
    if (unitSet && !unitSet.has(unit.id)) continue;
    for (const lesson of unit.lessons || []) {
      for (const fc of lesson.flashcards || []) {
        for (const t of fc.tags || []) if (t.trim()) tags.add(t.trim());
      }
      for (const q of lesson.questions || []) {
        for (const t of q.tags || []) if (t.trim()) tags.add(t.trim());
      }
    }
  }
  return Array.from(tags).sort((a, b) => a.localeCompare(b));
}

export function collectLessonNotesMap(
  mod: StudyModule
): Record<string, { title: string; summary_md?: string; glossary?: StudyGlossaryTerm[] }> {
  const out: Record<string, { title: string; summary_md?: string; glossary?: StudyGlossaryTerm[] }> = {};
  for (const unit of mod.units || []) {
    for (const lesson of unit.lessons || []) {
      out[lesson.id] = {
        title: lesson.title,
        summary_md: lesson.summary_md,
        glossary: lesson.glossary,
      };
    }
  }
  return out;
}

export function collectModuleItems(
  mod: StudyModule,
  opts?: { unitId?: string; unitIds?: string[]; lessonId?: string; tag?: string; synthesizeIfEmpty?: boolean }
): { flashcards: EnrichedFlashcard[]; questions: EnrichedQuestion[] } {
  const flashcards: EnrichedFlashcard[] = [];
  const questions: EnrichedQuestion[] = [];
  const unitSet = opts?.unitIds && opts.unitIds.length > 0 ? new Set(opts.unitIds) : null;
  const tagFilter = opts?.tag?.trim().toLowerCase() || '';

  for (const unit of mod.units || []) {
    if (opts?.unitId && unit.id !== opts.unitId) continue;
    if (unitSet && !unitSet.has(unit.id)) continue;
    for (const lesson of unit.lessons || []) {
      if (opts?.lessonId && lesson.id !== opts.lessonId) continue;
      for (const fc of lesson.flashcards || []) {
        if (tagFilter && !(fc.tags || []).some((t) => t.trim().toLowerCase() === tagFilter)) continue;
        flashcards.push({ ...fc, lessonTitle: lesson.title, unitTitle: unit.title, unitId: unit.id });
      }
      const lessonQuestions =
        lesson.questions.length > 0
          ? lesson.questions
          : opts?.synthesizeIfEmpty
            ? synthesizeQuestionsFromFlashcards(lesson)
            : [];
      for (const q of lessonQuestions) {
        if (tagFilter && !(q.tags || []).some((t) => t.trim().toLowerCase() === tagFilter)) continue;
        questions.push({ ...q, lessonTitle: lesson.title, unitTitle: unit.title, unitId: unit.id });
      }
    }
  }
  return { flashcards, questions };
}

export function buildWeakAreasPrompt(
  mod: StudyModule,
  progressMap: Record<string, StudyProgress>
): { prompt: string; count: number } {
  const { flashcards, questions } = collectModuleItems(mod);
  type WeakEntry = {
    lessonTitle: string;
    kind: string;
    text: string;
    score: number;
    lapses: number;
  };
  const entries: WeakEntry[] = [];
  for (const q of questions) {
    const p = progressMap[q.id];
    if (!p || p.times_seen === 0) continue;
    if (p.lapses > 0 || p.mastery_score < 60) {
      entries.push({
        lessonTitle: q.lessonTitle,
        kind: q.type,
        text: q.payload.prompt,
        score: p.mastery_score,
        lapses: p.lapses,
      });
    }
  }
  for (const fc of flashcards) {
    const p = progressMap[fc.id];
    if (!p || p.times_seen === 0) continue;
    if (p.lapses > 0 || p.mastery_score < 60) {
      entries.push({
        lessonTitle: fc.lessonTitle,
        kind: 'flashcard',
        text: `${fc.front} -> ${fc.back.slice(0, 120)}`,
        score: p.mastery_score,
        lapses: p.lapses,
      });
    }
  }

  entries.sort((a, b) => a.score - b.score || b.lapses - a.lapses);
  const picked = entries.slice(0, 12);
  const modTitle = `${mod.code ? `${mod.code} ` : ''}${mod.title}`;
  const bulletList =
    picked.length > 0
      ? picked
          .map(
            (e, idx) =>
              `${idx + 1}. [${e.lessonTitle} | ${e.score}% mastery, ${e.lapses} misses] (${e.kind}) ${e.text}`
          )
          .join('\n')
      : '(No missed items yet, focus on tricky edge cases and common mistakes from my notes.)';

  const prompt = `I'm revising ${modTitle} and I keep getting these parts wrong:

${bulletList}

Make a new Taro Study JSON lesson called "Extra Practice" under a unit called "Weak Topics" for module slug "${mod.slug}". Test the same ideas in new ways instead of repeating the exact same questions.

Rules:
- Output valid JSON only (schema_version: 1, module -> units -> lessons -> summary_md, flashcards, questions).
- Add 8 to 12 new questions mixing mcq, true_false, cloze (with {{0}} blanks and word_bank), match_pairs, and order_steps (plus predict_output / spot_bug if the topic includes code).
- Add 5 to 8 flashcards and a short summary_md note sheet covering the key ideas and rules I missed.
- Write like a normal person: plain, direct English, no em-dashes, no filler, no hype.
- Use fresh kebab-case slugs starting with "practice-" so importing merges cleanly into my module.`;

  return { prompt, count: picked.length };
}

export interface WeeklyRecap {
  days: Array<{ date: string; xp: number; reviewed: number }>;
  xp: number;
  prevXp: number;
  reviewed: number;
  activeDays: number;
  bestDay: { date: string; xp: number } | null;
  nowStrong: number;
}

export function computeWeeklyRecap(
  activity: StudyDailyActivity[],
  progressMap: Record<string, StudyProgress>,
  now = new Date()
): WeeklyRecap {
  const byDate = new Map(activity.map((a) => [a.date, a]));
  const dayAt = (offset: number) => {
    const d = new Date(now);
    d.setDate(now.getDate() - offset);
    return getTodayLocalDateStr(d);
  };

  const days: WeeklyRecap['days'] = [];
  for (let i = 6; i >= 0; i--) {
    const date = dayAt(i);
    const row = byDate.get(date);
    days.push({ date, xp: row?.xp || 0, reviewed: row?.reviewed || 0 });
  }
  let prevXp = 0;
  for (let i = 13; i >= 7; i--) prevXp += byDate.get(dayAt(i))?.xp || 0;

  const xp = days.reduce((sum, d) => sum + d.xp, 0);
  const reviewed = days.reduce((sum, d) => sum + d.reviewed, 0);
  const activeDays = days.filter((d) => d.xp > 0 || d.reviewed > 0).length;
  const best = days.reduce<{ date: string; xp: number } | null>(
    (b, d) => (d.xp > 0 && (!b || d.xp > b.xp) ? { date: d.date, xp: d.xp } : b),
    null
  );

  const windowStart = new Date(now);
  windowStart.setDate(now.getDate() - 6);
  windowStart.setHours(0, 0, 0, 0);
  const startMs = windowStart.getTime();
  let nowStrong = 0;
  for (const p of Object.values(progressMap)) {
    if (!p.last_reviewed_at || p.mastery_score < 70) continue;
    if (new Date(p.last_reviewed_at).getTime() >= startMs) nowStrong += 1;
  }

  return { days, xp, prevXp, reviewed, activeDays, bestDay: best, nowStrong };
}
