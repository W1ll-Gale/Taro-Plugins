import type { StudyDailyActivity, StudyProfile } from './types';
import { getTodayLocalDateStr } from './srs';

export interface DailyQuestDef {
  id: 'finish_session' | 'combo_4' | 'review_10';
  title: string;
  description: string;
  rewardXp: number;
  target: number;
  progress: (activity: StudyDailyActivity) => number;
}

export const DAILY_QUEST_REWARDS: Record<string, number> = {
  finish_session: 15,
  combo_4: 20,
  review_10: 25,
};

export const DAILY_QUESTS: DailyQuestDef[] = [
  {
    id: 'finish_session',
    title: 'Complete a session',
    description: 'Finish any quest, flashcard deck, or mock exam today.',
    rewardXp: 15,
    target: 1,
    progress: (a) => Math.min(1, a.sessions || 0),
  },
  {
    id: 'combo_4',
    title: '4x answer combo',
    description: 'Answer 4 questions in a row without a miss.',
    rewardXp: 20,
    target: 4,
    progress: (a) => Math.min(4, a.max_combo || 0),
  },
  {
    id: 'review_10',
    title: 'Review 10 items',
    description: 'Review 10 flashcards or questions today.',
    rewardXp: 25,
    target: 10,
    progress: (a) => Math.min(10, a.reviewed || 0),
  },
];

export function isQuestRequirementMet(
  questId: string,
  activity: { sessions: number; max_combo: number; reviewed: number }
): boolean {
  if (questId === 'finish_session') return activity.sessions >= 1;
  if (questId === 'combo_4') return activity.max_combo >= 4;
  if (questId === 'review_10') return activity.reviewed >= 10;
  return false;
}

export function defaultStudyProfile(dailyGoal = 50): StudyProfile {
  return {
    xp_total: 0,
    daily_xp_goal: Math.max(10, Math.min(500, Math.round(dailyGoal || 50))),
    xp_today: 0,
    last_study_date: null,
    streak_count: 0,
    longest_streak: 0,
    streak_freezes: 1,
    total_sessions: 0,
    total_correct: 0,
    total_answered: 0,
  };
}

function dayDiff(dateA: string, dateB: string): number {
  const [ya, ma, da] = dateA.split('-').map(Number);
  const [yb, mb, db] = dateB.split('-').map(Number);
  if (!ya || !ma || !da || !yb || !mb || !db) return 999;
  const utcA = Date.UTC(ya, ma - 1, da);
  const utcB = Date.UTC(yb, mb - 1, db);
  return Math.round((utcB - utcA) / 86_400_000);
}

export function applyStudyReviewToProfile(
  existing: Partial<StudyProfile> | null | undefined,
  opts: {
    xpEarned: number;
    answeredCount: number;
    correctCount: number;
    sessionCompleted: boolean;
    localDate: string;
  }
): StudyProfile {
  const cur: StudyProfile = { ...defaultStudyProfile(), ...(existing || {}) };
  const today = opts.localDate || getTodayLocalDateStr();
  const xpEarned = Math.max(0, Math.round(opts.xpEarned));

  let streak = cur.streak_count || 0;
  let longest = cur.longest_streak || 0;
  let freezes = cur.streak_freezes ?? 1;
  let xpToday = cur.xp_today || 0;
  let nextLastStudyDate = cur.last_study_date;

  if (cur.last_study_date === today) {
    xpToday += xpEarned;
    if (streak === 0 && xpEarned > 0) streak = 1;
    nextLastStudyDate = today;
  } else if (cur.last_study_date && dayDiff(cur.last_study_date, today) < 0) {
    // Backdated local clock: never rewind streak or reset today's XP.
  } else {
    xpToday = xpEarned;
    if (!cur.last_study_date) {
      streak = 1;
    } else {
      const gap = dayDiff(cur.last_study_date, today);
      if (gap === 1) {
        streak += 1;
      } else if (gap === 2 && freezes > 0) {
        freezes -= 1;
        streak += 1;
      } else if (gap > 1) {
        streak = 1;
      }
    }

    if (streak > 0 && streak % 7 === 0 && freezes < 3) {
      freezes += 1;
    }
    nextLastStudyDate = today;
  }

  if (streak > longest) longest = streak;

  return {
    xp_total: (cur.xp_total || 0) + xpEarned,
    daily_xp_goal: cur.daily_xp_goal || 50,
    xp_today: xpToday,
    last_study_date: nextLastStudyDate,
    streak_count: streak,
    longest_streak: longest,
    streak_freezes: freezes,
    total_sessions: (cur.total_sessions || 0) + (opts.sessionCompleted ? 1 : 0),
    total_correct: (cur.total_correct || 0) + Math.max(0, opts.correctCount),
    total_answered: (cur.total_answered || 0) + Math.max(0, opts.answeredCount),
  };
}

export function normalizeProfileForRead(
  raw: Partial<StudyProfile> | null | undefined,
  todayStr = getTodayLocalDateStr()
): StudyProfile {
  const p: StudyProfile = { ...defaultStudyProfile(), ...(raw || {}) };
  if (p.last_study_date && p.last_study_date < todayStr) {
    p.xp_today = 0;
    const gap = dayDiff(p.last_study_date, todayStr);
    const maxLiveGap = (p.streak_freezes || 0) > 0 ? 3 : 2;
    if (gap > maxLiveGap) {
      p.streak_count = 0;
    }
  }
  return p;
}

export function getTodayActivity(
  activityMap: Record<string, StudyDailyActivity>,
  todayStr = getTodayLocalDateStr()
): StudyDailyActivity {
  const existing = activityMap[todayStr];
  if (existing) {
    return {
      date: todayStr,
      xp: existing.xp || 0,
      reviewed: existing.reviewed || 0,
      sessions: existing.sessions || 0,
      max_combo: existing.max_combo || 0,
      study_minutes: existing.study_minutes || 0,
      quests_claimed: Array.isArray(existing.quests_claimed) ? existing.quests_claimed : [],
    };
  }
  return {
    date: todayStr,
    xp: 0,
    reviewed: 0,
    sessions: 0,
    max_combo: 0,
    study_minutes: 0,
    quests_claimed: [],
  };
}

export function pruneActivityMap(
  activityMap: Record<string, StudyDailyActivity>,
  keepDays = 365
): Record<string, StudyDailyActivity> {
  const keys = Object.keys(activityMap).sort();
  if (keys.length <= keepDays) return activityMap;
  const keep = new Set(keys.slice(keys.length - keepDays));
  const out: Record<string, StudyDailyActivity> = {};
  for (const k of keys) {
    if (keep.has(k)) out[k] = activityMap[k];
  }
  return out;
}

export function recordActivityDelta(
  activityMap: Record<string, StudyDailyActivity>,
  opts: {
    localDate: string;
    xpDelta: number;
    reviewedDelta: number;
    sessionDelta: number;
    maxCombo: number;
    studyMinutesDelta?: number;
  }
): Record<string, StudyDailyActivity> {
  const cur = getTodayActivity(activityMap, opts.localDate);
  const next: StudyDailyActivity = {
    date: opts.localDate,
    xp: cur.xp + Math.max(0, Math.round(opts.xpDelta)),
    reviewed: cur.reviewed + Math.max(0, opts.reviewedDelta),
    sessions: cur.sessions + Math.max(0, opts.sessionDelta),
    max_combo: Math.max(cur.max_combo, Math.max(0, opts.maxCombo)),
    study_minutes: (cur.study_minutes || 0) + Math.max(0, Math.round(opts.studyMinutesDelta || 0)),
    quests_claimed: [...cur.quests_claimed],
  };
  return pruneActivityMap({ ...activityMap, [opts.localDate]: next });
}

export function claimDailyQuestState(
  profile: StudyProfile,
  activityMap: Record<string, StudyDailyActivity>,
  questId: string,
  todayStr = getTodayLocalDateStr()
): { claimed: boolean; rewardXp: number; profile: StudyProfile; activityMap: Record<string, StudyDailyActivity> } {
  const reward = DAILY_QUEST_REWARDS[questId];
  if (!reward) return { claimed: false, rewardXp: 0, profile, activityMap };
  const today = getTodayActivity(activityMap, todayStr);
  if (today.quests_claimed.includes(questId)) {
    return { claimed: false, rewardXp: 0, profile, activityMap };
  }
  if (!isQuestRequirementMet(questId, today)) {
    return { claimed: false, rewardXp: 0, profile, activityMap };
  }
  const nextToday: StudyDailyActivity = {
    ...today,
    xp: today.xp + reward,
    quests_claimed: [...today.quests_claimed, questId],
  };
  const nextProfile = applyStudyReviewToProfile(profile, {
    xpEarned: reward,
    answeredCount: 0,
    correctCount: 0,
    sessionCompleted: false,
    localDate: todayStr,
  });
  return {
    claimed: true,
    rewardXp: reward,
    profile: nextProfile,
    activityMap: pruneActivityMap({ ...activityMap, [todayStr]: nextToday }),
  };
}

export function buildHeatmapDays(
  activityMap: Record<string, StudyDailyActivity>,
  weeks = 12,
  now = new Date()
): Array<{ date: string; xp: number; reviewed: number; level: 0 | 1 | 2 | 3 | 4 }> {
  const totalDays = weeks * 7;
  const out: Array<{ date: string; xp: number; reviewed: number; level: 0 | 1 | 2 | 3 | 4 }> = [];
  for (let i = totalDays - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const date = getTodayLocalDateStr(d);
    const row = activityMap[date];
    const xp = row?.xp || 0;
    const reviewed = row?.reviewed || 0;
    const level: 0 | 1 | 2 | 3 | 4 =
      xp === 0 && reviewed === 0 ? 0 : xp < 25 ? 1 : xp < 60 ? 2 : xp < 120 ? 3 : 4;
    out.push({ date, xp, reviewed, level });
  }
  return out;
}
