export type QuestionType =
  | 'mcq'
  | 'multi_mcq'
  | 'true_false'
  | 'cloze'
  | 'short_answer'
  | 'numeric'
  | 'match_pairs'
  | 'order_steps'
  | 'predict_output'
  | 'spot_bug'
  | 'parsons'
  | 'trace_table'
  | 'classify'
  | 'code_review'
  | 'complexity'
  | 'bit_builder'
  | 'code_cloze'
  | 'kata'
  | 'vulkan_barrier'
  | 'graph_traverse'
  | 'vector_canvas'
  | 'shader_challenge'
  | 'hotspot';

export type QuestionDifficulty = 'easy' | 'medium' | 'hard';
export type MasteryPace = 'fast' | 'balanced' | 'thorough';
export type ReviewRating = 1 | 2 | 3 | 4;
export type MasteryTier = 'unstarted' | 'bronze' | 'silver' | 'gold' | 'crowned';

export type StudyLabId =
  | 'js'
  | 'htmlcss'
  | 'sql'
  | 'regex'
  | 'git'
  | 'bits'
  | 'layout'
  | 'memory'
  | 'cache'
  | 'concurrency'
  | 'asm'
  | 'shader'
  | 'graphics'
  | 'vulkan'
  | 'ref';

export interface StudyMasteryConfig {
  /** Overall pacing preset: 'fast' (~1-2 right), 'balanced' (~2-3 right), 'thorough' (~3-4 right). */
  pace?: MasteryPace;
  /** Optional explicit number of clean correct answers to master a standard item (1-6). */
  reps_to_master?: number;
  /** Whether Duolingo-style Mastery Challenge (test out to jump to Mastered) is enabled. Defaults to true. */
  allow_mastery_challenge?: boolean;
  /** Accuracy % required to pass a Mastery Challenge (60-100, default 85). */
  challenge_pass_pct?: number;
}

export interface Scene3dObject {
  kind: 'cube' | 'pyramid' | 'sphere' | 'plane' | 'axes' | 'grid' | 'vector' | 'line' | 'point';
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: number | [number, number, number];
  from?: [number, number, number];
  to?: [number, number, number];
  color?: string;
  label?: string;
  wireframe?: boolean;
  spin?: boolean | [number, number, number];
}

export interface Scene3dVisual {
  kind: 'scene3d';
  objects: Scene3dObject[];
  camera?: {
    yaw?: number;
    pitch?: number;
    distance?: number;
    fov?: number;
    ndc?: 'vulkan' | 'opengl';
  };
  light?: [number, number, number];
  caption?: string;
}

export interface Diagram2dShape {
  kind: 'rect' | 'circle' | 'line' | 'poly';
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  r?: number;
  x2?: number;
  y2?: number;
  points?: Array<[number, number]>;
  color?: string;
  fill?: string;
  dashed?: boolean;
  label?: string;
}

export interface Diagram2dVisual {
  kind: 'diagram2d';
  x_range?: [number, number];
  y_range?: [number, number];
  grid?: boolean;
  axes?: boolean;
  shapes?: Diagram2dShape[];
  vectors?: Array<{ from?: [number, number]; to: [number, number]; color?: string; label?: string }>;
  points?: Array<{ x: number; y: number; color?: string; label?: string }>;
  caption?: string;
}

export interface ShaderVisual {
  kind: 'shader';
  code: string;
  animate?: boolean;
  caption?: string;
}

export interface MemoryVisual {
  kind: 'memory';
  rule?: 'cpp' | 'std140' | 'std430';
  fields: Array<{ name: string; type: string }>;
  caption?: string;
}

export type QuestionVisual = Scene3dVisual | Diagram2dVisual | ShaderVisual | MemoryVisual;

export interface BaseQuestionPayload {
  prompt: string;
  /** Optional interactive 3D model, 2D diagram, live shader, or memory layout shown with the question. */
  visual?: QuestionVisual;
  hint?: string;
  explanation: string;
  /** Optional elaborative "Why?" follow-up shown after answering right. */
  followup_prompt?: string;
  followup_answer?: string;
  /** Optional step-by-step worked solution revealed one step at a time. */
  solution_steps?: string[];
}

export interface McqPayload extends BaseQuestionPayload {
  code?: string;
  code_lang?: string;
  options: string[];
  correct_index: number;
}

export interface MultiMcqPayload extends BaseQuestionPayload {
  code?: string;
  code_lang?: string;
  options: string[];
  correct_indices: number[];
}

export interface PredictOutputPayload extends BaseQuestionPayload {
  code: string;
  code_lang?: string;
  options: string[];
  correct_index: number;
}

export interface TrueFalsePayload extends BaseQuestionPayload {
  code?: string;
  code_lang?: string;
  correct: boolean;
}

export interface ClozePayload extends BaseQuestionPayload {
  template: string;
  blanks: string[];
  word_bank: string[];
  code_lang?: string;
}

export interface ShortAnswerPayload extends BaseQuestionPayload {
  code?: string;
  code_lang?: string;
  answers: string[];
  placeholder?: string;
  case_sensitive?: boolean;
  ignore_whitespace?: boolean;
}

export interface NumericPayload extends BaseQuestionPayload {
  code?: string;
  code_lang?: string;
  expected: number;
  tolerance?: number;
  tolerance_pct?: number;
  unit?: string;
}

export interface MatchPairsPayload extends BaseQuestionPayload {
  pairs: Array<{ left: string; right: string }>;
}

export interface OrderStepsPayload extends BaseQuestionPayload {
  steps: string[];
}

export interface SpotBugPayload extends BaseQuestionPayload {
  code: string;
  code_lang?: string;
  buggy_line: number;
  /** Optional multi-line support: when present, learner must select all listed 1-based lines. */
  buggy_lines?: number[];
  /** Optional fixed line shown/validated after spotting the bug. */
  fixed_line?: string;
  reasons?: string[];
  correct_reason_index?: number;
}

export interface ParsonsLine {
  text: string;
  indent: number;
}

export interface ParsonsPayload extends BaseQuestionPayload {
  code_lang?: string;
  /** Lines in their exact correct order and indentation level (0..4). */
  lines: ParsonsLine[];
  /** Optional distractor lines that should be left in the bank unused. */
  distractors?: string[];
}

export interface TraceTableRow {
  label: string;
  /** Expected value per column name (excluding the first label column). */
  cells: Record<string, string>;
  /** Column names whose values are pre-filled (read-only) for the learner. */
  given?: string[];
}

export interface TraceTablePayload extends BaseQuestionPayload {
  code: string;
  code_lang?: string;
  /** Column headers for tracked variables / outputs (e.g. ["i", "sum", "out"]). */
  columns: string[];
  rows: TraceTableRow[];
}

export interface ClassifyItem {
  text: string;
  bucket: number;
  code?: string;
}

export interface ClassifyPayload extends BaseQuestionPayload {
  code_lang?: string;
  buckets: string[];
  items: ClassifyItem[];
}

export interface CodeReviewPayload extends BaseQuestionPayload {
  /** Unified diff snippet with +, -, and context lines. */
  diff: string;
  code_lang?: string;
  options: string[];
  correct_index: number;
}

export interface ComplexityPayload extends BaseQuestionPayload {
  code?: string;
  code_lang?: string;
  time_worst: string;
  space: string;
  time_best?: string;
  time_avg?: string;
  /** Optional custom choices; defaults to standard Big-O set. */
  choices?: string[];
}

export interface BitBuilderPayload extends BaseQuestionPayload {
  /** Bit width: 8, 16, or 32 (default 8). */
  bits: 8 | 16 | 32;
  /** Expected unsigned integer bit pattern (e.g. 0b10100101). */
  expected: number;
  /** Optional starting bit pattern (default 0). */
  initial?: number;
  /** Optional per-bit labels from MSB (index 0) to LSB (index bits-1). */
  labels?: string[];
}

export interface CodeClozePayload extends BaseQuestionPayload {
  code_lang?: string;
  /** Code template with {{0}}, {{1}}, ... inline blanks. */
  template: string;
  blanks: string[];
  /** Optional token bank; if omitted, learners type into inline inputs. */
  word_bank?: string[];
}

export interface KataPayload extends BaseQuestionPayload {
  code_lang?: string;
  starter?: string;
  reference: string;
  /** Optional key checklist points the learner should verify against their solution. */
  checklist?: string[];
}

export interface VulkanBarrierPayload extends BaseQuestionPayload {
  is_image?: boolean;
  expected_src_stage: string[];
  expected_src_access: string[];
  expected_dst_stage: string[];
  expected_dst_access: string[];
  expected_old_layout?: string;
  expected_new_layout?: string;
}

export interface GraphNodeSpec {
  id: string;
  label?: string;
  x: number;
  y: number;
}

export interface GraphTraversePayload extends BaseQuestionPayload {
  nodes: GraphNodeSpec[];
  edges: Array<[string, string, number?]>;
  directed?: boolean;
  expected_order: string[];
}

export interface VectorCanvasPayload extends BaseQuestionPayload {
  mode?: 'vector' | 'point';
  x_range?: [number, number];
  y_range?: [number, number];
  step?: number;
  origin?: [number, number];
  given_vectors?: Array<{ from?: [number, number]; to: [number, number]; color?: string; label?: string }>;
  given_points?: Array<{ x: number; y: number; color?: string; label?: string }>;
  expected: [number, number];
  tolerance?: number;
}

export interface ShaderChallengePayload extends BaseQuestionPayload {
  starter: string;
  reference: string;
  sample_uvs?: Array<[number, number]>;
  tolerance?: number;
}

export interface HotspotRegion {
  id: string;
  x: number;
  y: number;
  r?: number;
  label?: string;
}

export interface HotspotPayload extends BaseQuestionPayload {
  diagram: Diagram2dVisual;
  regions: HotspotRegion[];
  correct_ids: string[];
}

export type StudyQuestionPayload =
  | McqPayload
  | MultiMcqPayload
  | PredictOutputPayload
  | TrueFalsePayload
  | ClozePayload
  | ShortAnswerPayload
  | NumericPayload
  | MatchPairsPayload
  | OrderStepsPayload
  | SpotBugPayload
  | ParsonsPayload
  | TraceTablePayload
  | ClassifyPayload
  | CodeReviewPayload
  | ComplexityPayload
  | BitBuilderPayload
  | CodeClozePayload
  | KataPayload
  | VulkanBarrierPayload
  | GraphTraversePayload
  | VectorCanvasPayload
  | ShaderChallengePayload
  | HotspotPayload;

export interface StudyGlossaryTerm {
  term: string;
  info: string;
  syntax?: string;
}

export interface StudyLinkedItem {
  itemId: string;
  title: string;
  kind: string;
}

export interface StudyItemFlag {
  id: string;
  text: string;
  createdAt: string;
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
  flags?: StudyItemFlag[];
}

export interface StudyQuestion {
  id: string;
  lesson_id: string;
  slug: string;
  type: QuestionType;
  payload: StudyQuestionPayload;
  difficulty: QuestionDifficulty;
  /** Optional author override: clean correct answers needed to master this specific question (1-6). */
  mastery_reps?: number;
  tags: string[];
  position: number;
  synthesized?: boolean;
  flags?: StudyItemFlag[];
}

export interface StudyLesson {
  id: string;
  unit_id: string;
  slug: string;
  title: string;
  subtitle?: string;
  summary_md?: string;
  glossary?: StudyGlossaryTerm[];
  linked_items?: StudyLinkedItem[];
  /** Optional author override: clean correct answers needed to master items in this lesson (1-6). */
  mastery_reps?: number;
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
  linked_items?: StudyLinkedItem[];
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
  mastery?: StudyMasteryConfig;
  /** Optional target exam date in YYYY-MM-DD format for daily pacing & readiness. */
  exam_date?: string;
  /** Optional target mastery % for exam readiness (default 90). */
  target_mastery_pct?: number;
  /** Optional opt-in interactive labs enabled for this module. Omitted/empty hides the Labs tab. */
  labs?: StudyLabId[];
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
  /** FSRS-lite memory stability in days (time until predicted retention drops to 90%). */
  stability_days?: number;
  /** FSRS-lite item difficulty (1..10, default 5). */
  difficulty_d?: number;
  times_seen: number;
  times_correct: number;
  last_reviewed_at: string | null;
  next_review_at: string | null;
  bookmarked?: boolean;
  user_note?: string | null;
  /** Excluded from reviews until unsuspended. */
  suspended?: boolean;
  /** Local YYYY-MM-DD date until which this item is buried (skipped). */
  buried_until?: string | null;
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
  study_minutes?: number;
  quests_claimed: string[];
}

export interface StudyTypeStat {
  answered: number;
  correct: number;
}

export interface StudyMockExamRecord {
  id: string;
  moduleId: string;
  moduleTitle: string;
  date: string;
  correct: number;
  total: number;
  pct: number;
  passed: boolean;
  durationSec?: number;
}

export interface StudyAnalytics {
  byType: Record<string, StudyTypeStat>;
  byTag: Record<string, StudyTypeStat>;
  examHistory: StudyMockExamRecord[];
}

export interface NormalizedImportLesson {
  slug: string;
  title: string;
  subtitle?: string;
  summary_md?: string;
  glossary?: StudyGlossaryTerm[];
  mastery_reps?: number;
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
    mastery_reps?: number;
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
    mastery?: StudyMasteryConfig;
    exam_date?: string;
    target_mastery_pct?: number;
    labs?: StudyLabId[];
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
  examDate?: string;
  needsRefreshCount?: number;
}
