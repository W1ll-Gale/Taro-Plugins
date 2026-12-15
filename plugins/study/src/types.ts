export type QuestionType =
  | 'mcq'
  | 'true_false'
  | 'cloze'
  | 'match_pairs'
  | 'order_steps'
  | 'predict_output'
  | 'spot_bug';

export type QuestionDifficulty = 'easy' | 'medium' | 'hard';
export type ReviewRating = 1 | 2 | 3 | 4;
export type MasteryTier = 'unstarted' | 'bronze' | 'silver' | 'gold' | 'crowned';

export interface McqPayload {
  prompt: string;
  code?: string;
  code_lang?: string;
  options: string[];
  correct_index: number;
  hint?: string;
  explanation: string;
}

export interface PredictOutputPayload {
  prompt: string;
  code: string;
  code_lang?: string;
  options: string[];
  correct_index: number;
  hint?: string;
  explanation: string;
}

export interface TrueFalsePayload {
  prompt: string;
  code?: string;
  code_lang?: string;
  correct: boolean;
  hint?: string;
  explanation: string;
}

export interface ClozePayload {
  prompt: string;
  template: string;
  blanks: string[];
  word_bank: string[];
  code_lang?: string;
  hint?: string;
  explanation: string;
}

export interface MatchPairsPayload {
  prompt: string;
  pairs: Array<{ left: string; right: string }>;
  hint?: string;
  explanation: string;
}

export interface OrderStepsPayload {
  prompt: string;
  steps: string[];
  hint?: string;
  explanation: string;
}

export interface SpotBugPayload {
  prompt: string;
  code: string;
  code_lang?: string;
  buggy_line: number;
  reasons?: string[];
  correct_reason_index?: number;
  hint?: string;
  explanation: string;
}

export type StudyQuestionPayload =
  | McqPayload
  | PredictOutputPayload
  | TrueFalsePayload
  | ClozePayload
  | MatchPairsPayload
  | OrderStepsPayload
  | SpotBugPayload;

export interface StudyGlossaryTerm {
  term: string;
  info: string;
  syntax?: string;
}

export interface StudyFlashcard {
  id: string;
  lesson_id: string;
  slug: string;
  front: string;
  back: string;
  hint?: string;
  tags: string[];
  position: number;
}

export interface StudyQuestion {
  id: string;
  lesson_id: string;
  slug: string;
  type: QuestionType;
  payload: StudyQuestionPayload;
  difficulty: QuestionDifficulty;
  tags: string[];
  position: number;
  synthesized?: boolean;
}

export interface StudyLesson {
  id: string;
  unit_id: string;
  slug: string;
  title: string;
  subtitle?: string;
  summary_md?: string;
  glossary?: StudyGlossaryTerm[];
  position: number;
  flashcards: StudyFlashcard[];
  questions: StudyQuestion[];
}

export interface StudyUnit {
  id: string;
  slug: string;
  title: string;
  description?: string;
  color?: string;
  position: number;
  lessons: StudyLesson[];
}

export interface StudyModule {
  id: string;
  slug: string;
  title: string;
  code?: string;
  description?: string;
  color: string;
  units: StudyUnit[];
  updatedAt?: string;
}

export interface StudyProgress {
  item_id: string;
  item_type: 'flashcard' | 'question';
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  lapses: number;
  mastery_score: number;
  times_seen: number;
  times_correct: number;
  last_reviewed_at: string | null;
  next_review_at: string | null;
  bookmarked?: boolean;
  user_note?: string | null;
}

export interface StudyProfile {
  xp_total: number;
  daily_xp_goal: number;
  xp_today: number;
  last_study_date: string | null;
  streak_count: number;
  longest_streak: number;
  streak_freezes: number;
  total_sessions: number;
  total_correct: number;
  total_answered: number;
}

export interface StudyDailyActivity {
  date: string;
  xp: number;
  reviewed: number;
  sessions: number;
  max_combo: number;
  quests_claimed: string[];
}

export interface NormalizedImportLesson {
  slug: string;
  title: string;
  subtitle?: string;
  summary_md?: string;
  glossary?: StudyGlossaryTerm[];
  position: number;
  flashcards: Array<{
    slug: string;
    front: string;
    back: string;
    hint?: string;
    tags: string[];
    position: number;
  }>;
  questions: Array<{
    slug: string;
    type: QuestionType;
    payload: StudyQuestionPayload;
    difficulty: QuestionDifficulty;
    tags: string[];
    position: number;
  }>;
}

export interface NormalizedImportUnit {
  slug: string;
  title: string;
  description?: string;
  color?: string;
  position: number;
  lessons: NormalizedImportLesson[];
}

export interface NormalizedImportBundle {
  module: {
    slug: string;
    title: string;
    code?: string;
    description?: string;
    color: string;
  };
  units: NormalizedImportUnit[];
}

export type EnrichedFlashcard = StudyFlashcard & {
  lessonTitle: string;
  unitTitle: string;
  unitId: string;
  moduleItemId?: string;
  moduleTitle?: string;
};

export type EnrichedQuestion = StudyQuestion & {
  lessonTitle: string;
  unitTitle: string;
  unitId: string;
  moduleItemId?: string;
  moduleTitle?: string;
};

export interface WorkspaceStudyModuleSummary {
  itemId: string;
  title: string;
  code?: string;
  color: string;
  units: number;
  lessons: number;
  totalItems: number;
  dueItems: number;
  masteryPct: number;
}
