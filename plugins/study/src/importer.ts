import type {
  BitBuilderPayload,
  ClassifyPayload,
  ClozePayload,
  CodeClozePayload,
  CodeReviewPayload,
  ComplexityPayload,
  GraphTraversePayload,
  HotspotPayload,
  KataPayload,
  MasteryPace,
  MatchPairsPayload,
  McqPayload,
  MultiMcqPayload,
  NormalizedImportBundle,
  NormalizedImportLesson,
  NormalizedImportUnit,
  NumericPayload,
  OrderStepsPayload,
  ParsonsPayload,
  PredictOutputPayload,
  QuestionDifficulty,
  QuestionType,
  QuestionVisual,
  ShaderChallengePayload,
  ShortAnswerPayload,
  SpotBugPayload,
  StudyLabId,
  StudyLesson,
  StudyMasteryConfig,
  StudyModule,
  StudyQuestionPayload,
  StudyUnit,
  TraceTablePayload,
  TrueFalsePayload,
  VectorCanvasPayload,
  VulkanBarrierPayload,
} from './types';

export function resolveClassifyBucket(raw: unknown, buckets: string[]): number {
  if (typeof raw === 'number' && Number.isInteger(raw)) return raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^\d+$/.test(trimmed)) return Number(trimmed);
    const lower = trimmed.toLowerCase();
    const idx = buckets.findIndex((b) => b.trim().toLowerCase() === lower);
    if (idx >= 0) return idx;
  }
  return -1;
}

export function normaliseVulkanStage(raw: string): string {
  const s = raw.trim().toUpperCase().replace(/^VK_PIPELINE_STAGE_2?_/, '').replace(/_BIT(_KHR|_EXT)?$/, '');
  return s || 'NONE';
}

export function normaliseVulkanAccess(raw: string): string {
  const s = raw.trim().toUpperCase().replace(/^VK_ACCESS_2?_/, '').replace(/_BIT(_KHR|_EXT)?$/, '');
  return s || 'NONE';
}

export function normaliseVulkanLayout(raw: string): string {
  return raw.trim().toUpperCase().replace(/^VK_IMAGE_LAYOUT_/, '');
}

/**
 * Normalises persisted question payloads on load (e.g. AI-authored string bucket labels
 * on `classify` or verbose `VK_*` / empty-array access masks on `vulkan_barrier`) so
 * grading and dropdowns always match cleanly.
 */
export function normaliseQuestionForRuntime(q: StudyQuestion): StudyQuestion {
  if (!q || typeof q !== 'object' || !q.payload || typeof q.payload !== 'object') return q;
  if (q.type === 'classify') {
    const p = q.payload as ClassifyPayload;
    if (Array.isArray(p.buckets) && Array.isArray(p.items)) {
      const needsFix = p.items.some((it) => typeof it?.bucket !== 'number');
      if (needsFix) {
        return {
          ...q,
          payload: {
            ...p,
            items: p.items.map((it) => ({
              ...it,
              bucket: resolveClassifyBucket((it as any)?.bucket, p.buckets),
            })),
          },
        };
      }
    }
  }
  if (q.type === 'vulkan_barrier') {
    const p = q.payload as VulkanBarrierPayload;
    const normArr = (arr: unknown, fn: (s: string) => string): string[] => {
      const list = Array.isArray(arr)
        ? arr.map((x) => fn(String(x ?? ''))).filter(Boolean)
        : typeof arr === 'string' && arr.trim()
          ? [fn(arr)]
          : [];
      return list.length > 0 ? Array.from(new Set(list)) : ['NONE'];
    };
    return {
      ...q,
      payload: {
        ...p,
        expected_src_stage: normArr(p.expected_src_stage, normaliseVulkanStage),
        expected_src_access: normArr(p.expected_src_access, normaliseVulkanAccess),
        expected_dst_stage: normArr(p.expected_dst_stage, normaliseVulkanStage),
        expected_dst_access: normArr(p.expected_dst_access, normaliseVulkanAccess),
        expected_old_layout: p.expected_old_layout ? normaliseVulkanLayout(p.expected_old_layout) : undefined,
        expected_new_layout: p.expected_new_layout ? normaliseVulkanLayout(p.expected_new_layout) : undefined,
      },
    };
  }
  return q;
}

export const STUDY_COLOR_PALETTE = [
  '#8A52F7',
  '#2E97F5',
  '#1FBB74',
  '#FF4785',
  '#FFB700',
  '#FA5130',
  '#5765F5',
];

export function slugify(input: string, fallback = 'item'): string {
  const cleaned = String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

export interface ImportValidationResult {
  ok: boolean;
  bundle?: NormalizedImportBundle;
  errors: string[];
  warnings: string[];
  stats: {
    moduleTitle: string;
    units: number;
    lessons: number;
    flashcards: number;
    questions: number;
  };
}

/**
 * Strips markdown ```json fences or surrounding AI chat prose so users can
 * paste straight from Claude/ChatGPT/Gemini without manual trimming.
 */
export function extractJsonString(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return trimmed;
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((t) => String(t).trim())
    .filter(Boolean)
    .slice(0, 8);
}

function normalizeDifficulty(raw: unknown): QuestionDifficulty {
  if (raw === 'easy' || raw === 'medium' || raw === 'hard') return raw;
  return 'medium';
}

const VALID_LAB_IDS = new Set<StudyLabId>([
  'js',
  'htmlcss',
  'sql',
  'regex',
  'git',
  'bits',
  'layout',
  'memory',
  'cache',
  'concurrency',
  'asm',
  'shader',
  'graphics',
  'vulkan',
  'ref',
]);

function normalizeLabs(raw: unknown): StudyLabId[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<StudyLabId>();
  const out: StudyLabId[] = [];
  for (const item of raw) {
    const id = String(item || '').trim() as StudyLabId;
    if (VALID_LAB_IDS.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out.length > 0 ? out : undefined;
}

function normalizeMasteryReps(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n)) return undefined;
  return Math.max(1, Math.min(6, Math.round(n)));
}

function normalizeMasteryConfig(raw: unknown): StudyMasteryConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const src = raw as Record<string, unknown>;
  const out: StudyMasteryConfig = {};
  if (src.pace === 'fast' || src.pace === 'balanced' || src.pace === 'thorough') {
    out.pace = src.pace as MasteryPace;
  }
  const reps = normalizeMasteryReps(src.reps_to_master);
  if (reps !== undefined) out.reps_to_master = reps;
  if (typeof src.allow_mastery_challenge === 'boolean') {
    out.allow_mastery_challenge = src.allow_mastery_challenge;
  }
  if (typeof src.challenge_pass_pct === 'number' && Number.isFinite(src.challenge_pass_pct)) {
    out.challenge_pass_pct = Math.max(60, Math.min(100, Math.round(src.challenge_pass_pct)));
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function normalizeQuestionVisual(raw: unknown): QuestionVisual | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const v = raw as any;
  if (v.kind === 'scene3d' && Array.isArray(v.objects) && v.objects.length > 0) {
    return {
      kind: 'scene3d',
      objects: v.objects,
      camera: v.camera && typeof v.camera === 'object' ? v.camera : undefined,
      light: Array.isArray(v.light) && v.light.length === 3 ? v.light : undefined,
      caption: v.caption ? String(v.caption).trim() : undefined,
    };
  }
  if (v.kind === 'diagram2d') {
    return {
      kind: 'diagram2d',
      x_range: Array.isArray(v.x_range) && v.x_range.length === 2 ? [Number(v.x_range[0]), Number(v.x_range[1])] : undefined,
      y_range: Array.isArray(v.y_range) && v.y_range.length === 2 ? [Number(v.y_range[0]), Number(v.y_range[1])] : undefined,
      grid: v.grid !== false,
      axes: v.axes !== false,
      shapes: Array.isArray(v.shapes) ? v.shapes : undefined,
      vectors: Array.isArray(v.vectors) ? v.vectors : undefined,
      points: Array.isArray(v.points) ? v.points : undefined,
      caption: v.caption ? String(v.caption).trim() : undefined,
    };
  }
  if (v.kind === 'shader' && typeof v.code === 'string' && v.code.trim()) {
    return {
      kind: 'shader',
      code: v.code.replace(/\r\n/g, '\n'),
      animate: Boolean(v.animate),
      caption: v.caption ? String(v.caption).trim() : undefined,
    };
  }
  if (v.kind === 'memory' && Array.isArray(v.fields) && v.fields.length > 0) {
    return {
      kind: 'memory',
      rule: v.rule === 'cpp' || v.rule === 'std430' ? v.rule : 'std140',
      fields: v.fields
        .filter((f: any) => f && typeof f.name === 'string' && typeof f.type === 'string')
        .map((f: any) => ({ name: String(f.name), type: String(f.type) })),
      caption: v.caption ? String(v.caption).trim() : undefined,
    };
  }
  return undefined;
}

function validateAndNormalizeQuestion(
  raw: any,
  index: number,
  lessonSlug: string,
  errors: string[],
  warnings: string[]
): {
  slug: string;
  type: QuestionType;
  payload: StudyQuestionPayload;
  difficulty: QuestionDifficulty;
  mastery_reps?: number;
  tags: string[];
  position: number;
} | null {
  const label = `Lesson "${lessonSlug}" question #${index + 1}`;
  if (!raw || typeof raw !== 'object') {
    errors.push(`${label}: must be an object.`);
    return null;
  }

  const src = raw.payload && typeof raw.payload === 'object' ? { ...raw, ...raw.payload } : raw;
  const type = String(src.type || '').trim() as QuestionType;
  const slug = slugify(src.slug || src.id || `${lessonSlug}-q-${index + 1}`, `q-${index + 1}`);
  const difficulty = normalizeDifficulty(src.difficulty);
  const mastery_reps = normalizeMasteryReps(src.mastery_reps);
  const tags = normalizeTags(src.tags);
  const explanation = String(src.explanation || 'Review the lesson notes for details.').trim();
  const hint = src.hint ? String(src.hint).trim() : undefined;
  const followup_prompt = src.followup_prompt ? String(src.followup_prompt).trim() : undefined;
  const followup_answer = src.followup_answer ? String(src.followup_answer).trim() : undefined;
  const solution_steps = Array.isArray(src.solution_steps)
    ? src.solution_steps.map((s: any) => String(s ?? '').trim()).filter(Boolean)
    : undefined;
  const visual = normalizeQuestionVisual(src.visual);
  const commonExtras = {
    ...(visual ? { visual } : {}),
    ...(followup_prompt ? { followup_prompt } : {}),
    ...(followup_answer ? { followup_answer } : {}),
    ...(solution_steps && solution_steps.length > 0 ? { solution_steps } : {}),
  };

  if (type === 'mcq' || type === 'predict_output') {
    const prompt = String(src.prompt || '').trim();
    const rawCorrectIndex = Number(src.correct_index);
    const indexedOpts = Array.isArray(src.options)
      ? src.options
          .map((o: any, idx: number) => ({ text: String(o ?? '').trim(), idx }))
          .filter((o: { text: string; idx: number }) => Boolean(o.text))
      : [];
    const options = indexedOpts.map((o: { text: string; idx: number }) => o.text);
    const correctIndex = Number.isInteger(rawCorrectIndex)
      ? indexedOpts.findIndex((o: { text: string; idx: number }) => o.idx === rawCorrectIndex)
      : -1;
    const code = src.code !== undefined ? String(src.code) : undefined;
    const code_lang = src.code_lang ? String(src.code_lang) : undefined;

    if (!prompt) {
      errors.push(`${label} (${type}): missing "prompt".`);
      return null;
    }
    if (type === 'predict_output' && !code?.trim()) {
      errors.push(`${label} (predict_output): missing "code" snippet.`);
      return null;
    }
    if (options.length < 2) {
      errors.push(`${label} (${type}): needs at least 2 options.`);
      return null;
    }
    if (correctIndex < 0 || correctIndex >= options.length) {
      errors.push(`${label} (${type}): "correct_index" (${src.correct_index}) is out of range.`);
      return null;
    }

    const payload: McqPayload | PredictOutputPayload =
      type === 'predict_output'
        ? { prompt, code: code!, code_lang, options, correct_index: correctIndex, hint, explanation, ...commonExtras }
        : { prompt, code, code_lang, options, correct_index: correctIndex, hint, explanation, ...commonExtras };

    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'multi_mcq') {
    const prompt = String(src.prompt || '').trim();
    const indexedOpts = Array.isArray(src.options)
      ? src.options
          .map((o: any, idx: number) => ({ text: String(o ?? '').trim(), idx }))
          .filter((o: { text: string; idx: number }) => Boolean(o.text))
      : [];
    const options = indexedOpts.map((o: { text: string; idx: number }) => o.text);
    const rawIndices: number[] = Array.isArray(src.correct_indices) ? src.correct_indices.map(Number) : [];
    const correct_indices: number[] = Array.from(
      new Set<number>(
        rawIndices
          .filter((n: number) => Number.isInteger(n))
          .map((n: number) => indexedOpts.findIndex((o: { text: string; idx: number }) => o.idx === n))
          .filter((i: number) => i >= 0 && i < options.length)
      )
    ).sort((a, b) => a - b);
    if (!prompt) {
      errors.push(`${label} (multi_mcq): missing "prompt".`);
      return null;
    }
    if (options.length < 2) {
      errors.push(`${label} (multi_mcq): needs at least 2 options.`);
      return null;
    }
    if (correct_indices.length === 0) {
      errors.push(`${label} (multi_mcq): needs at least 1 valid index in "correct_indices".`);
      return null;
    }
    const payload: MultiMcqPayload = {
      prompt,
      code: src.code !== undefined ? String(src.code) : undefined,
      code_lang: src.code_lang ? String(src.code_lang) : undefined,
      options,
      correct_indices,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'short_answer') {
    const prompt = String(src.prompt || '').trim();
    const answers = Array.isArray(src.answers)
      ? src.answers.map((a: any) => String(a ?? '').trim()).filter(Boolean)
      : src.answer
        ? [String(src.answer).trim()].filter(Boolean)
        : [];
    if (!prompt || answers.length === 0) {
      errors.push(`${label} (short_answer): needs "prompt" and non-empty "answers" array.`);
      return null;
    }
    const payload: ShortAnswerPayload = {
      prompt,
      code: src.code !== undefined ? String(src.code) : undefined,
      code_lang: src.code_lang ? String(src.code_lang) : undefined,
      answers,
      placeholder: src.placeholder ? String(src.placeholder).trim() : undefined,
      case_sensitive: Boolean(src.case_sensitive),
      ignore_whitespace: Boolean(src.ignore_whitespace),
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'numeric') {
    const prompt = String(src.prompt || '').trim();
    const expected = Number(src.expected);
    if (!prompt || !Number.isFinite(expected)) {
      errors.push(`${label} (numeric): needs "prompt" and numeric "expected".`);
      return null;
    }
    const payload: NumericPayload = {
      prompt,
      code: src.code !== undefined ? String(src.code) : undefined,
      code_lang: src.code_lang ? String(src.code_lang) : undefined,
      expected,
      tolerance: typeof src.tolerance === 'number' && Number.isFinite(src.tolerance) ? Math.abs(src.tolerance) : undefined,
      tolerance_pct: typeof src.tolerance_pct === 'number' && Number.isFinite(src.tolerance_pct) ? Math.abs(src.tolerance_pct) : undefined,
      unit: src.unit ? String(src.unit).trim() : undefined,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'true_false') {
    const prompt = String(src.prompt || '').trim();
    if (!prompt) {
      errors.push(`${label} (true_false): missing "prompt".`);
      return null;
    }
    if (typeof src.correct !== 'boolean') {
      errors.push(`${label} (true_false): "correct" must be true or false.`);
      return null;
    }
    const payload: TrueFalsePayload = {
      prompt,
      code: src.code !== undefined ? String(src.code) : undefined,
      code_lang: src.code_lang ? String(src.code_lang) : undefined,
      correct: src.correct,
      hint,
      explanation,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'cloze') {
    const prompt = String(src.prompt || 'Fill in the missing pieces:').trim();
    let template = String(src.template || '').trim();
    const blanks = Array.isArray(src.blanks)
      ? src.blanks.map((b: any) => String(b).trim()).filter(Boolean)
      : [];

    if (!template || blanks.length === 0) {
      errors.push(`${label} (cloze): needs non-empty "template" and "blanks" array.`);
      return null;
    }

    let blankCounter = 0;
    if (!template.includes('{{0}}') && template.includes('___')) {
      template = template.replace(/___+/g, () => `{{${blankCounter++}}}`);
    }

    const rawBank = Array.isArray(src.word_bank)
      ? src.word_bank.map((w: any) => String(w).trim()).filter(Boolean)
      : [];
    const bank = [...rawBank];
    for (const answer of blanks) {
      const neededCount = blanks.filter((b: string) => b === answer).length;
      const presentCount = bank.filter((w: string) => w === answer).length;
      for (let k = presentCount; k < neededCount; k++) {
        bank.push(answer);
      }
    }

    const payload: ClozePayload = {
      prompt,
      template,
      blanks,
      word_bank: bank,
      code_lang: src.code_lang ? String(src.code_lang) : undefined,
      hint,
      explanation,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'match_pairs') {
    const prompt = String(src.prompt || 'Match each item on the left with its pair on the right:').trim();
    const pairs = Array.isArray(src.pairs)
      ? src.pairs
          .filter((p: any) => p && typeof p === 'object')
          .map((p: any) => ({ left: String(p.left || '').trim(), right: String(p.right || '').trim() }))
          .filter((p: { left: string; right: string }) => p.left && p.right)
      : [];
    if (pairs.length < 2) {
      errors.push(`${label} (match_pairs): needs at least 2 valid { left, right } pairs.`);
      return null;
    }
    if (pairs.length > 6) {
      warnings.push(`${label} (match_pairs): trimmed to 6 pairs.`);
    }
    const payload: MatchPairsPayload = {
      prompt,
      pairs: pairs.slice(0, 6),
      hint,
      explanation,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'order_steps') {
    const prompt = String(src.prompt || 'Put these steps in the correct order:').trim();
    const steps = Array.isArray(src.steps)
      ? src.steps.map((s: any) => String(s).trim()).filter(Boolean)
      : [];
    if (steps.length < 2) {
      errors.push(`${label} (order_steps): needs at least 2 steps.`);
      return null;
    }
    const payload: OrderStepsPayload = {
      prompt,
      steps,
      hint,
      explanation,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'spot_bug') {
    const prompt = String(src.prompt || 'Tap the line that contains the bug or undefined behaviour:').trim();
    const code = String(src.code || '').replace(/\r\n/g, '\n').trimEnd();
    const lineCount = code ? code.split('\n').length : 0;
    const buggyLine = Number(src.buggy_line);
    const code_lang = src.code_lang ? String(src.code_lang) : undefined;
    if (!code) {
      errors.push(`${label} (spot_bug): missing "code" snippet.`);
      return null;
    }
    const rawBuggyLines: number[] | undefined = Array.isArray(src.buggy_lines)
      ? Array.from(
          new Set<number>(
            src.buggy_lines
              .map(Number)
              .filter((n: number) => Number.isInteger(n) && n >= 1 && n <= lineCount)
          )
        ).sort((a, b) => a - b)
      : undefined;
    const effectiveBuggyLine: number = Number.isInteger(buggyLine) && buggyLine >= 1 && buggyLine <= lineCount
      ? buggyLine
      : rawBuggyLines && rawBuggyLines.length > 0
        ? rawBuggyLines[0]
        : 0;
    if (!effectiveBuggyLine) {
      errors.push(`${label} (spot_bug): "buggy_line" (${src.buggy_line}) must be between 1 and ${lineCount}.`);
      return null;
    }
    const fixed_line = src.fixed_line ? String(src.fixed_line).trim() : undefined;
    let reasons: string[] | undefined;
    let correct_reason_index: number | undefined;
    if (Array.isArray(src.reasons) && src.reasons.length >= 2) {
      const indexedReasons = src.reasons
        .map((r: any, idx: number) => ({ text: String(r ?? '').trim(), idx }))
        .filter((r: { text: string; idx: number }) => Boolean(r.text));
      const cleanedReasons: string[] = indexedReasons.map((r: { text: string; idx: number }) => r.text);
      const rawRIdx = Number(src.correct_reason_index);
      const mappedRIdx = Number.isInteger(rawRIdx)
        ? indexedReasons.findIndex((r: { text: string; idx: number }) => r.idx === rawRIdx)
        : -1;
      if (cleanedReasons.length >= 2 && mappedRIdx >= 0 && mappedRIdx < cleanedReasons.length) {
        reasons = cleanedReasons;
        correct_reason_index = mappedRIdx;
      } else {
        warnings.push(`${label} (spot_bug): invalid correct_reason_index, falling back to line-only check.`);
      }
    }
    const payload: SpotBugPayload = {
      prompt,
      code,
      code_lang,
      buggy_line: effectiveBuggyLine,
      buggy_lines: rawBuggyLines && rawBuggyLines.length > 1 ? rawBuggyLines : undefined,
      fixed_line,
      reasons,
      correct_reason_index,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'parsons') {
    const prompt = String(src.prompt || 'Arrange and indent the code lines in the right order:').trim();
    const lines = Array.isArray(src.lines)
      ? src.lines
          .map((l: any) => {
            if (typeof l === 'string') {
              const leading = l.match(/^(\s*)/)?.[1].length || 0;
              return { text: l.trim(), indent: Math.min(4, Math.floor(leading / 2)) };
            }
            if (l && typeof l === 'object') {
              return {
                text: String(l.text || '').trim(),
                indent: Math.max(0, Math.min(4, Math.round(Number(l.indent) || 0))),
              };
            }
            return null;
          })
          .filter((l: any): l is { text: string; indent: number } => Boolean(l && l.text))
      : [];
    const distractors = Array.isArray(src.distractors)
      ? src.distractors.map((d: any) => String(d ?? '').trim()).filter(Boolean)
      : undefined;
    if (lines.length < 2) {
      errors.push(`${label} (parsons): needs at least 2 code lines.`);
      return null;
    }
    const payload: ParsonsPayload = {
      prompt,
      code_lang: src.code_lang ? String(src.code_lang) : undefined,
      lines,
      distractors: distractors && distractors.length > 0 ? distractors : undefined,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'trace_table') {
    const prompt = String(src.prompt || 'Trace the execution and fill in the table:').trim();
    const code = String(src.code || '').replace(/\r\n/g, '\n').trimEnd();
    const columns = Array.isArray(src.columns)
      ? src.columns.map((c: any) => String(c ?? '').trim()).filter(Boolean)
      : [];
    const rows = Array.isArray(src.rows)
      ? src.rows
          .filter((r: any) => r && typeof r === 'object')
          .map((r: any, rIdx: number) => {
            const cells: Record<string, string> = {};
            const rawCells = r.cells && typeof r.cells === 'object' ? r.cells : {};
            for (const col of columns) {
              cells[col] = String(rawCells[col] ?? '').trim();
            }
            const given = Array.isArray(r.given)
              ? r.given.map((g: any) => String(g ?? '').trim()).filter((g: string) => columns.includes(g))
              : undefined;
            return {
              label: String(r.label || `Step ${rIdx + 1}`).trim(),
              cells,
              given: given && given.length > 0 ? given : undefined,
            };
          })
      : [];
    if (!code || columns.length === 0 || rows.length === 0) {
      errors.push(`${label} (trace_table): needs "code", non-empty "columns", and non-empty "rows".`);
      return null;
    }
    const payload: TraceTablePayload = {
      prompt,
      code,
      code_lang: src.code_lang ? String(src.code_lang) : undefined,
      columns,
      rows,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'classify') {
    const prompt = String(src.prompt || 'Sort each item into the correct category:').trim();
    const buckets = Array.isArray(src.buckets)
      ? src.buckets.map((b: any) => String(b ?? '').trim()).filter(Boolean)
      : [];
    const items = Array.isArray(src.items)
      ? src.items
          .filter((it: any) => it && typeof it === 'object')
          .map((it: any) => ({
            text: String(it.text || '').trim(),
            bucket: resolveClassifyBucket(it.bucket, buckets),
            code: it.code ? String(it.code) : undefined,
          }))
          .filter((it: { text: string; bucket: number }) => Boolean(it.text) && Number.isInteger(it.bucket) && it.bucket >= 0 && it.bucket < buckets.length)
      : [];
    if (buckets.length < 2 || items.length < 2) {
      errors.push(`${label} (classify): needs at least 2 buckets and 2 valid items.`);
      return null;
    }
    const payload: ClassifyPayload = {
      prompt,
      code_lang: src.code_lang ? String(src.code_lang) : undefined,
      buckets,
      items,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'code_review') {
    const prompt = String(src.prompt || 'Review this diff and choose the best diagnosis:').trim();
    const diff = String(src.diff || '').replace(/\r\n/g, '\n').trimEnd();
    const indexedOpts = Array.isArray(src.options)
      ? src.options
          .map((o: any, idx: number) => ({ text: String(o ?? '').trim(), idx }))
          .filter((o: { text: string; idx: number }) => Boolean(o.text))
      : [];
    const options = indexedOpts.map((o: { text: string; idx: number }) => o.text);
    const rawCorrectIndex = Number(src.correct_index);
    const correctIndex = Number.isInteger(rawCorrectIndex)
      ? indexedOpts.findIndex((o: { text: string; idx: number }) => o.idx === rawCorrectIndex)
      : -1;
    if (!diff || options.length < 2 || correctIndex < 0) {
      errors.push(`${label} (code_review): needs "diff", at least 2 "options", and valid "correct_index".`);
      return null;
    }
    const payload: CodeReviewPayload = {
      prompt,
      diff,
      code_lang: src.code_lang ? String(src.code_lang) : undefined,
      options,
      correct_index: correctIndex,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'complexity') {
    const prompt = String(src.prompt || 'Identify the time and space complexity:').trim();
    const time_worst = String(src.time_worst || '').trim();
    const space = String(src.space || '').trim();
    if (!prompt || !time_worst || !space) {
      errors.push(`${label} (complexity): needs "prompt", "time_worst", and "space".`);
      return null;
    }
    const choices = Array.isArray(src.choices)
      ? src.choices.map((c: any) => String(c ?? '').trim()).filter(Boolean)
      : undefined;
    const payload: ComplexityPayload = {
      prompt,
      code: src.code !== undefined ? String(src.code) : undefined,
      code_lang: src.code_lang ? String(src.code_lang) : undefined,
      time_worst,
      space,
      time_best: src.time_best ? String(src.time_best).trim() : undefined,
      time_avg: src.time_avg ? String(src.time_avg).trim() : undefined,
      choices: choices && choices.length >= 2 ? choices : undefined,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'bit_builder') {
    const prompt = String(src.prompt || 'Toggle the bits to match the target pattern:').trim();
    const rawBits = Number(src.bits);
    const bits: 8 | 16 | 32 = rawBits === 32 ? 32 : rawBits === 16 ? 16 : 8;
    const expected = Number(src.expected);
    if (!prompt || !Number.isFinite(expected)) {
      errors.push(`${label} (bit_builder): needs "prompt" and numeric "expected".`);
      return null;
    }
    const labels = Array.isArray(src.labels)
      ? src.labels.map((l: any) => String(l ?? '').trim()).slice(0, bits)
      : undefined;
    const payload: BitBuilderPayload = {
      prompt,
      bits,
      expected: expected >>> 0,
      initial: typeof src.initial === 'number' && Number.isFinite(src.initial) ? src.initial >>> 0 : 0,
      labels: labels && labels.length > 0 ? labels : undefined,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'code_cloze') {
    const prompt = String(src.prompt || 'Fill in the missing code tokens:').trim();
    let template = String(src.template || '').replace(/\r\n/g, '\n').trimEnd();
    const blanks = Array.isArray(src.blanks)
      ? src.blanks.map((b: any) => String(b ?? '').trim()).filter(Boolean)
      : [];
    if (!template || blanks.length === 0) {
      errors.push(`${label} (code_cloze): needs "template" and non-empty "blanks".`);
      return null;
    }
    let bc = 0;
    if (!template.includes('{{0}}') && template.includes('___')) {
      template = template.replace(/___+/g, () => `{{${bc++}}}`);
    }
    const word_bank = Array.isArray(src.word_bank)
      ? src.word_bank.map((w: any) => String(w ?? '').trim()).filter(Boolean)
      : undefined;
    const payload: CodeClozePayload = {
      prompt,
      code_lang: src.code_lang ? String(src.code_lang) : undefined,
      template,
      blanks,
      word_bank: word_bank && word_bank.length > 0 ? word_bank : undefined,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'kata') {
    const prompt = String(src.prompt || 'Write the solution from scratch, then compare against the reference:').trim();
    const reference = String(src.reference || '').replace(/\r\n/g, '\n').trimEnd();
    if (!prompt || !reference) {
      errors.push(`${label} (kata): needs "prompt" and "reference".`);
      return null;
    }
    const checklist = Array.isArray(src.checklist)
      ? src.checklist.map((c: any) => String(c ?? '').trim()).filter(Boolean)
      : undefined;
    const payload: KataPayload = {
      prompt,
      code_lang: src.code_lang ? String(src.code_lang) : undefined,
      starter: src.starter ? String(src.starter).replace(/\r\n/g, '\n') : undefined,
      reference,
      checklist: checklist && checklist.length > 0 ? checklist : undefined,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'vulkan_barrier') {
    const prompt = String(src.prompt || 'Configure the Vulkan barrier for this transition:').trim();
    const toNormArr = (v: unknown, fn: (s: string) => string): string[] => {
      const list = Array.isArray(v)
        ? v.map((x) => fn(String(x ?? ''))).filter(Boolean)
        : typeof v === 'string' && v.trim()
          ? [fn(v)]
          : [];
      return list.length > 0 ? Array.from(new Set(list)) : (Array.isArray(v) ? ['NONE'] : []);
    };
    const expected_src_stage = toNormArr(src.expected_src_stage, normaliseVulkanStage);
    const expected_src_access = toNormArr(src.expected_src_access, normaliseVulkanAccess);
    const expected_dst_stage = toNormArr(src.expected_dst_stage, normaliseVulkanStage);
    const expected_dst_access = toNormArr(src.expected_dst_access, normaliseVulkanAccess);
    if (!expected_src_stage.length || !expected_src_access.length || !expected_dst_stage.length || !expected_dst_access.length) {
      errors.push(`${label} (vulkan_barrier): needs expected_src_stage, expected_src_access, expected_dst_stage, and expected_dst_access.`);
      return null;
    }
    const payload: VulkanBarrierPayload = {
      prompt,
      is_image: Boolean(src.is_image || src.expected_old_layout || src.expected_new_layout),
      expected_src_stage,
      expected_src_access,
      expected_dst_stage,
      expected_dst_access,
      expected_old_layout: src.expected_old_layout ? normaliseVulkanLayout(String(src.expected_old_layout)) : undefined,
      expected_new_layout: src.expected_new_layout ? normaliseVulkanLayout(String(src.expected_new_layout)) : undefined,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'graph_traverse') {
    const prompt = String(src.prompt || 'Click the nodes in the exact traversal order:').trim();
    const rawNodes = Array.isArray(src.nodes) ? src.nodes : [];
    const nodes = rawNodes
      .map((n: any, i: number) => {
        if (typeof n === 'string') {
          const angle = (i / Math.max(1, rawNodes.length)) * Math.PI * 2 - Math.PI / 2;
          return { id: n.trim(), x: Math.round(160 + Math.cos(angle) * 105), y: Math.round(92 + Math.sin(angle) * 64) };
        }
        if (n && typeof n === 'object' && n.id) {
          return {
            id: String(n.id).trim(),
            label: n.label ? String(n.label).trim() : undefined,
            x: Number.isFinite(Number(n.x)) ? Number(n.x) : 60 + (i % 4) * 70,
            y: Number.isFinite(Number(n.y)) ? Number(n.y) : 45 + Math.floor(i / 4) * 65,
          };
        }
        return null;
      })
      .filter((n: any): n is { id: string; label?: string; x: number; y: number } => Boolean(n && n.id));
    const edges = Array.isArray(src.edges)
      ? src.edges
          .filter((e: any) => Array.isArray(e) && e.length >= 2)
          .map((e: any) => (e.length >= 3 && Number.isFinite(Number(e[2])) ? [String(e[0]), String(e[1]), Number(e[2])] : [String(e[0]), String(e[1])]) as [string, string, number?])
      : [];
    const expected_order = Array.isArray(src.expected_order)
      ? src.expected_order.map((x: any) => String(x ?? '').trim()).filter(Boolean)
      : [];
    if (nodes.length < 2 || expected_order.length < 2) {
      errors.push(`${label} (graph_traverse): needs at least 2 nodes and expected_order.`);
      return null;
    }
    const payload: GraphTraversePayload = {
      prompt,
      nodes,
      edges,
      directed: Boolean(src.directed),
      expected_order,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'vector_canvas') {
    const prompt = String(src.prompt || 'Place the target vector or coordinate on the grid:').trim();
    const exp = Array.isArray(src.expected) && src.expected.length >= 2
      ? [Number(src.expected[0]), Number(src.expected[1])] as [number, number]
      : null;
    if (!exp || !Number.isFinite(exp[0]) || !Number.isFinite(exp[1])) {
      errors.push(`${label} (vector_canvas): needs numeric "expected": [x, y].`);
      return null;
    }
    const payload: VectorCanvasPayload = {
      prompt,
      mode: src.mode === 'point' ? 'point' : 'vector',
      x_range: Array.isArray(src.x_range) && src.x_range.length === 2 ? [Number(src.x_range[0]), Number(src.x_range[1])] : undefined,
      y_range: Array.isArray(src.y_range) && src.y_range.length === 2 ? [Number(src.y_range[0]), Number(src.y_range[1])] : undefined,
      step: Number.isFinite(Number(src.step)) && Number(src.step) > 0 ? Number(src.step) : undefined,
      origin: Array.isArray(src.origin) && src.origin.length === 2 ? [Number(src.origin[0]), Number(src.origin[1])] : undefined,
      given_vectors: Array.isArray(src.given_vectors) ? src.given_vectors : undefined,
      given_points: Array.isArray(src.given_points) ? src.given_points : undefined,
      expected: exp,
      tolerance: Number.isFinite(Number(src.tolerance)) && Number(src.tolerance) >= 0 ? Number(src.tolerance) : undefined,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'shader_challenge') {
    const prompt = String(src.prompt || 'Edit the GLSL fragment shader to match the target output:').trim();
    const starter = String(src.starter || '').replace(/\r\n/g, '\n');
    const reference = String(src.reference || '').replace(/\r\n/g, '\n');
    if (!starter.trim() || !reference.trim()) {
      errors.push(`${label} (shader_challenge): needs "starter" and "reference" GLSL shaders.`);
      return null;
    }
    const sample_uvs = Array.isArray(src.sample_uvs)
      ? src.sample_uvs
          .filter((uv: any) => Array.isArray(uv) && uv.length >= 2)
          .map((uv: any) => [Number(uv[0]), Number(uv[1])] as [number, number])
      : undefined;
    const payload: ShaderChallengePayload = {
      prompt,
      starter,
      reference,
      sample_uvs: sample_uvs && sample_uvs.length > 0 ? sample_uvs : undefined,
      tolerance: Number.isFinite(Number(src.tolerance)) ? Number(src.tolerance) : undefined,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  if (type === 'hotspot') {
    const prompt = String(src.prompt || 'Click the correct target region(s) on the diagram:').trim();
    const diagram = normalizeQuestionVisual({ kind: 'diagram2d', ...(src.diagram || {}) });
    const regions = Array.isArray(src.regions)
      ? src.regions
          .filter((r: any) => r && r.id && Number.isFinite(Number(r.x)) && Number.isFinite(Number(r.y)))
          .map((r: any) => ({
            id: String(r.id).trim(),
            x: Number(r.x),
            y: Number(r.y),
            r: Number.isFinite(Number(r.r)) ? Number(r.r) : undefined,
            label: r.label ? String(r.label).trim() : undefined,
          }))
      : [];
    const correct_ids = Array.isArray(src.correct_ids)
      ? src.correct_ids.map((id: any) => String(id).trim()).filter(Boolean)
      : [];
    if (!diagram || diagram.kind !== 'diagram2d' || regions.length < 2 || correct_ids.length === 0) {
      errors.push(`${label} (hotspot): needs "diagram", at least 2 "regions", and non-empty "correct_ids".`);
      return null;
    }
    const payload: HotspotPayload = {
      prompt,
      diagram,
      regions,
      correct_ids,
      hint,
      explanation,
      ...commonExtras,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  errors.push(
    `${label}: unsupported type "${type}". Use mcq, multi_mcq, true_false, cloze, short_answer, numeric, match_pairs, order_steps, predict_output, spot_bug, parsons, trace_table, classify, code_review, complexity, bit_builder, code_cloze, kata, vulkan_barrier, graph_traverse, vector_canvas, shader_challenge, or hotspot.`
  );
  return null;
}

function validateAndNormalizeLesson(
  raw: any,
  index: number,
  errors: string[],
  warnings: string[]
): NormalizedImportLesson | null {
  if (!raw || typeof raw !== 'object') {
    errors.push(`Lesson #${index + 1}: must be an object.`);
    return null;
  }
  const title = String(raw.title || '').trim();
  if (!title) {
    errors.push(`Lesson #${index + 1}: missing "title".`);
    return null;
  }
  const slug = slugify(raw.slug || raw.id || title, `lesson-${index + 1}`);
  const subtitle = raw.subtitle ? String(raw.subtitle).trim() : undefined;
  const summary_md = raw.summary_md ? String(raw.summary_md).trim() : undefined;

  const rawGlossary = Array.isArray(raw.glossary) ? raw.glossary : [];
  const glossary = rawGlossary
    .map((g: any) => {
      if (!g || typeof g !== 'object') return null;
      const term = String(g.term || '').trim();
      const info = String(g.info || g.definition || '').trim();
      if (!term || !info) return null;
      const syntax = g.syntax ? String(g.syntax).trim() : undefined;
      return syntax ? { term, info, syntax } : { term, info };
    })
    .filter((g: any): g is NonNullable<typeof g> => Boolean(g));

  const rawCards = Array.isArray(raw.flashcards) ? raw.flashcards : [];
  const flashcards = rawCards
    .map((c: any, idx: number) => {
      if (!c || typeof c !== 'object') return null;
      const front = String(c.front || '').trim();
      const back = String(c.back || '').trim();
      if (!front || !back) {
        warnings.push(`Lesson "${title}" flashcard #${idx + 1}: skipped (missing front or back).`);
        return null;
      }
      return {
        slug: slugify(c.slug || c.id || `${slug}-fc-${idx + 1}`, `fc-${idx + 1}`),
        front,
        back,
        hint: c.hint ? String(c.hint).trim() : undefined,
        tags: normalizeTags(c.tags),
        position: idx,
      };
    })
    .filter((c: any): c is NonNullable<typeof c> => Boolean(c));

  const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];
  const questions = rawQuestions
    .map((q: any, idx: number) => validateAndNormalizeQuestion(q, idx, slug, errors, warnings))
    .filter((q: any): q is NonNullable<typeof q> => Boolean(q));

  if (flashcards.length === 0 && questions.length === 0) {
    warnings.push(`Lesson "${title}" has no flashcards or questions yet.`);
  }

  return {
    slug,
    title,
    subtitle,
    summary_md,
    glossary: glossary.length > 0 ? glossary : undefined,
    mastery_reps: normalizeMasteryReps(raw.mastery_reps),
    position: typeof raw.position === 'number' ? raw.position : index,
    flashcards,
    questions,
  };
}

export function parseAndValidateStudyImport(
  rawText: string,
  fallbackTarget?: {
    module?: { slug: string; title: string; code?: string; color?: string };
    unit?: { slug: string; title: string };
  }
): ImportValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!rawText.trim()) {
    return {
      ok: false,
      errors: ['Paste JSON first.'],
      warnings: [],
      stats: { moduleTitle: '', units: 0, lessons: 0, flashcards: 0, questions: 0 },
    };
  }

  let parsed: any;
  try {
    parsed = JSON.parse(extractJsonString(rawText));
  } catch (e: any) {
    return {
      ok: false,
      errors: [`Invalid JSON syntax: ${e?.message || 'Could not parse JSON'}`],
      warnings: [],
      stats: { moduleTitle: '', units: 0, lessons: 0, flashcards: 0, questions: 0 },
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      errors: ['Root JSON value must be an object `{ ... }`.'],
      warnings: [],
      stats: { moduleTitle: '', units: 0, lessons: 0, flashcards: 0, questions: 0 },
    };
  }

  const modSource = parsed.module && typeof parsed.module === 'object' ? parsed.module : null;
  const moduleTitle = String(
    modSource?.title || fallbackTarget?.module?.title || parsed.module_title || ''
  ).trim();

  if (!moduleTitle) {
    errors.push('Missing module title: include `"module": { "title": "..." }` in the JSON.');
  }

  const moduleSlug = slugify(
    modSource?.slug || fallbackTarget?.module?.slug || modSource?.code || moduleTitle,
    'study-module'
  );

  const moduleMeta = {
    slug: moduleSlug,
    title: moduleTitle || 'Untitled Module',
    code: modSource?.code ? String(modSource.code).trim() : fallbackTarget?.module?.code || undefined,
    description: modSource?.description ? String(modSource.description).trim() : undefined,
    color: modSource?.color
      ? String(modSource.color).trim()
      : fallbackTarget?.module?.color || STUDY_COLOR_PALETTE[0],
    mastery: normalizeMasteryConfig(modSource?.mastery ?? parsed.mastery),
    exam_date:
      typeof modSource?.exam_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(modSource.exam_date.trim())
        ? modSource.exam_date.trim()
        : undefined,
    target_mastery_pct:
      typeof modSource?.target_mastery_pct === 'number' && Number.isFinite(modSource.target_mastery_pct)
        ? Math.max(60, Math.min(100, Math.round(modSource.target_mastery_pct)))
        : undefined,
    labs: normalizeLabs(modSource?.labs ?? parsed.labs),
  };

  const units: NormalizedImportUnit[] = [];
  const rawUnits = Array.isArray(modSource?.units)
    ? modSource.units
    : Array.isArray(parsed.units)
      ? parsed.units
      : null;

  if (rawUnits) {
    rawUnits.forEach((u: any, uIdx: number) => {
      if (!u || typeof u !== 'object') {
        errors.push(`Unit #${uIdx + 1}: must be an object.`);
        return;
      }
      const uTitle = String(u.title || `Unit ${uIdx + 1}`).trim();
      const uSlug = slugify(u.slug || u.id || uTitle, `unit-${uIdx + 1}`);
      const rawLessons = Array.isArray(u.lessons) ? u.lessons : [];
      const lessons = rawLessons
        .map((l: any, lIdx: number) => validateAndNormalizeLesson(l, lIdx, errors, warnings))
        .filter((l: any): l is NormalizedImportLesson => Boolean(l));

      units.push({
        slug: uSlug,
        title: uTitle,
        description: u.description ? String(u.description).trim() : undefined,
        color: u.color ? String(u.color).trim() : undefined,
        position: typeof u.position === 'number' ? u.position : uIdx,
        lessons,
      });
    });
  } else if (Array.isArray(modSource?.lessons) || Array.isArray(parsed.lessons)) {
    const rawLessons = Array.isArray(modSource?.lessons) ? modSource.lessons : parsed.lessons;
    const uSource = parsed.unit && typeof parsed.unit === 'object' ? parsed.unit : null;
    const uTitle = String(uSource?.title || fallbackTarget?.unit?.title || 'Unit 1').trim();
    const uSlug = slugify(uSource?.slug || fallbackTarget?.unit?.slug || uTitle, 'unit-1');
    const lessons = rawLessons
      .map((l: any, lIdx: number) => validateAndNormalizeLesson(l, lIdx, errors, warnings))
      .filter((l: any): l is NormalizedImportLesson => Boolean(l));
    units.push({
      slug: uSlug,
      title: uTitle,
      description: uSource?.description ? String(uSource.description).trim() : undefined,
      color: uSource?.color ? String(uSource.color).trim() : undefined,
      position: typeof uSource?.position === 'number' ? uSource.position : 0,
      lessons,
    });
  } else if (parsed.lesson && typeof parsed.lesson === 'object') {
    const uSource = parsed.unit && typeof parsed.unit === 'object' ? parsed.unit : null;
    const uTitle = String(uSource?.title || fallbackTarget?.unit?.title || 'Unit 1').trim();
    const uSlug = slugify(uSource?.slug || fallbackTarget?.unit?.slug || uTitle, 'unit-1');
    const lesson = validateAndNormalizeLesson(parsed.lesson, 0, errors, warnings);
    if (lesson) {
      units.push({
        slug: uSlug,
        title: uTitle,
        description: uSource?.description ? String(uSource.description).trim() : undefined,
        color: uSource?.color ? String(uSource.color).trim() : undefined,
        position: typeof uSource?.position === 'number' ? uSource.position : 0,
        lessons: [lesson],
      });
    }
  } else if (parsed.title && (Array.isArray(parsed.flashcards) || Array.isArray(parsed.questions))) {
    const uTitle = fallbackTarget?.unit?.title || 'Unit 1';
    const uSlug = fallbackTarget?.unit?.slug || 'unit-1';
    const lesson = validateAndNormalizeLesson(parsed, 0, errors, warnings);
    if (lesson) {
      units.push({ slug: uSlug, title: uTitle, position: 0, lessons: [lesson] });
    }
  } else {
    errors.push('Could not find `units`, `lessons`, or `lesson` in the JSON.');
  }

  let totalLessons = 0;
  let totalFlashcards = 0;
  let totalQuestions = 0;
  for (const u of units) {
    totalLessons += u.lessons.length;
    for (const l of u.lessons) {
      totalFlashcards += l.flashcards.length;
      totalQuestions += l.questions.length;
    }
  }

  if (totalLessons === 0 && errors.length === 0) {
    errors.push('Import contains 0 lessons.');
  }

  const ok = errors.length === 0;
  return {
    ok,
    bundle: ok ? { module: moduleMeta, units } : undefined,
    errors,
    warnings,
    stats: {
      moduleTitle: moduleMeta.title,
      units: units.length,
      lessons: totalLessons,
      flashcards: totalFlashcards,
      questions: totalQuestions,
    },
  };
}

export function exportModuleToJson(mod: StudyModule): string {
  const payload = {
    schema_version: 1,
    module: {
      slug: mod.slug,
      title: mod.title,
      code: mod.code || undefined,
      description: mod.description || undefined,
      color: mod.color,
      mastery: mod.mastery || undefined,
      exam_date: mod.exam_date || undefined,
      target_mastery_pct: mod.target_mastery_pct || undefined,
      labs: mod.labs && mod.labs.length > 0 ? mod.labs : undefined,
      units: mod.units.map((u, uIdx) => ({
        slug: u.slug,
        title: u.title,
        description: u.description || undefined,
        color: u.color || undefined,
        position: uIdx,
        lessons: u.lessons.map((l, lIdx) => ({
          slug: l.slug,
          title: l.title,
          subtitle: l.subtitle || undefined,
          summary_md: l.summary_md || undefined,
          glossary: l.glossary && l.glossary.length > 0 ? l.glossary : undefined,
          mastery_reps: l.mastery_reps,
          position: lIdx,
          flashcards: l.flashcards.map((fc) => ({
            slug: fc.slug,
            front: fc.front,
            back: fc.back,
            hint: fc.hint || undefined,
            tags: fc.tags,
          })),
          questions: l.questions.map((q) => ({
            slug: q.slug,
            type: q.type,
            difficulty: q.difficulty,
            mastery_reps: q.mastery_reps,
            tags: q.tags,
            ...q.payload,
          })),
        })),
      })),
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function stripStudyTooltipMarkup(text: string): string {
  return text.replace(/\[\[([^|\]]+)\|[^\]]+\]\]/g, (_, term) => String(term).trim());
}

function escapeMdTableCell(val: string): string {
  return val.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function renderLessonMarkdown(
  lesson: StudyLesson,
  headingLevel: '#' | '##' | '###',
  includeFlashcards: boolean
): string {
  const lines: string[] = [];
  lines.push(`${headingLevel} ${lesson.title}`);
  if (lesson.subtitle?.trim()) {
    lines.push(`*${lesson.subtitle.trim()}*`);
  }
  lines.push('');

  if (lesson.summary_md?.trim()) {
    lines.push(stripStudyTooltipMarkup(lesson.summary_md.trim()));
    lines.push('');
  }

  const glossary = lesson.glossary || [];
  if (glossary.length > 0) {
    lines.push(`${headingLevel}# Key Terms & Syntax`);
    lines.push('');
    lines.push('| Term | Explanation | Syntax |');
    lines.push('| --- | --- | --- |');
    for (const g of glossary) {
      const syn = g.syntax ? `\`${escapeMdTableCell(g.syntax)}\`` : '';
      lines.push(`| \`${escapeMdTableCell(g.term)}\` | ${escapeMdTableCell(g.info)} | ${syn} |`);
    }
    lines.push('');
  }

  if (includeFlashcards && lesson.flashcards.length > 0) {
    lines.push(`${headingLevel}# Quick Q&A Recap`);
    lines.push('');
    for (const fc of lesson.flashcards) {
      const q = stripStudyTooltipMarkup(fc.front).replace(/\r?\n+/g, ' ').trim();
      const a = stripStudyTooltipMarkup(fc.back).trim();
      lines.push(`- **Q:** ${q}`);
      lines.push(`  - **A:** ${a.replace(/\r?\n/g, '\n    ')}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function exportStudyGuideToMarkdown(opts: {
  mod: StudyModule;
  units?: StudyUnit[];
  singleLesson?: { unit: StudyUnit; lesson: StudyLesson };
  includeFlashcards?: boolean;
}): string {
  const { mod, singleLesson, includeFlashcards = true } = opts;
  const headerPrefix = mod.code ? `${mod.code}: ` : '';
  const lines: string[] = [];

  if (singleLesson) {
    lines.push(`# ${singleLesson.lesson.title}`);
    lines.push(`*${headerPrefix}${mod.title} / ${singleLesson.unit.title}*`);
    lines.push('');
    lines.push(renderLessonMarkdown(singleLesson.lesson, '##', includeFlashcards));
    return lines.join('\n').trim() + '\n';
  }

  const units = opts.units ?? mod.units;
  lines.push(`# ${headerPrefix}${mod.title} - Study Cheat Sheet`);
  if (mod.description?.trim()) {
    lines.push('');
    lines.push(mod.description.trim());
  }
  lines.push('');

  for (const unit of units) {
    lines.push('---');
    lines.push('');
    lines.push(`## ${unit.title}`);
    if (unit.description?.trim()) {
      lines.push(`*${unit.description.trim()}*`);
    }
    lines.push('');

    for (const lesson of unit.lessons) {
      lines.push(renderLessonMarkdown(lesson, '###', includeFlashcards));
    }
  }

  return lines.join('\n').trim() + '\n';
}

export const AI_AUTHORING_PROMPT = `Turn the study materials (slides, notes, readings, or transcripts) I give you into a single valid JSON file for Taro Study. Focus on clear understanding, key definitions, common mistakes, and active recall.

### Writing Style & Content Rules
1. **Output ONLY valid JSON** (no intro or outro text). Escape newlines as \`\\n\` and backslashes in LaTeX as \`\\\\\`.
2. **Sound like a normal person**: write plain, direct English like good study notes. No em-dashes, no buzzwords or hype, no rhetorical filler.
3. **Test real understanding**:
   - Mix question types that fit the subject: \`mcq\`, \`true_false\`, \`cloze\` (fill-in-the-blank with \`{{0}}\` blanks and \`word_bank\`), \`match_pairs\` (terms and definitions), \`order_steps\` (processes/sequences), \`hotspot\` (click target region on a 2D diagram), \`vector_canvas\` (plot a point/vector on a grid), plus \`predict_output\` and \`spot_bug\` when the topic includes code or worked examples.
   - Any question can also include an optional interactive \`visual\` block: \`{ "kind": "scene3d", "objects": [{ "kind": "cube"|"sphere"|"pyramid"|"plane"|"axes"|"grid"|"vector", "pos": [0,0,0], "color": "#8A52F7", "spin": true }] }\` (interactive drag-to-orbit 3D model!) or \`{ "kind": "diagram2d", "x_range": [-5,5], "y_range": [-3,3], "shapes": [...], "vectors": [...], "points": [...] }\`.
   - Every question needs a short, clear \`explanation\` saying why the answer is right and why the wrong ones fail, plus an optional 1-line \`hint\`.
4. **Formatting supported in \`summary_md\`, \`front\`, \`back\`, \`prompt\`, \`explanation\`**:
   - Standard Markdown (**bold**, \`inline code\`, bullet lists, comparison tables)
   - Fenced code blocks (\`\`\`python, \`\`\`cpp, \`\`\`sql, etc.)
   - LaTeX maths: inline \`$E = mc^2$\` or block \`$$...$$\`
   - Hover/tap tooltips using \`[[term|short plain explanation]]\` or \`[[term|short explanation|example]]\`, plus a \`glossary\` array on each lesson.
5. **Stable slugs**: Use readable kebab-case \`slug\` values so re-uploading updated files merges cleanly and keeps existing progress.
6. **Difficulty & mastery pacing**:
   - Set \`module.mastery\` to tune how fast items are mastered: \`pace\` (\`"fast"\` = 1-2 right, \`"balanced"\` = 2-3 right, \`"thorough"\` = 3-4 right), optional \`reps_to_master\` (1-6), \`allow_mastery_challenge\` (default \`true\`), and \`challenge_pass_pct\` (default \`85\`).
   - Set each question's \`difficulty\` (\`"easy"\`, \`"medium"\`, or \`"hard"\`): easy questions master faster, hard questions take an extra rep and give bonus XP. You can also set \`mastery_reps\` (1-6) on a specific lesson or question to override how many clean correct answers master it.
7. **Size per lesson**:
   - Self-contained \`summary_md\` cheat sheet
   - 4 to 10 \`glossary\` entries (\`{ "term", "info", "syntax"? }\`)
   - 6 to 12 \`flashcards\`
   - 8 to 14 \`questions\` mixing suitable types.

### Exact JSON Schema
\`\`\`json
{
  "schema_version": 1,
  "module": {
    "slug": "subject-slug",
    "code": "OPT-101",
    "title": "Subject Title",
    "description": "Short overview of this module.",
    "color": "#8A52F7",
    "mastery": {
      "pace": "balanced",
      "allow_mastery_challenge": true,
      "challenge_pass_pct": 85
    },
    "units": [
      {
        "slug": "unit-01-foundations",
        "title": "Unit 1: Foundations",
        "description": "What this unit covers.",
        "color": "#1FBB74",
        "lessons": [
          {
            "slug": "01-core-concepts",
            "title": "Core Concepts",
            "subtitle": "Key definitions, examples, and common pitfalls",
            "summary_md": "## Core Idea\\n- **Key concept**: Short plain explanation.",
            "glossary": [
              { "term": "Key Term", "info": "Plain one-sentence definition.", "syntax": "Optional example" }
            ],
            "flashcards": [
              { "slug": "fc-1", "front": "What is **Key Term**?", "back": "Direct answer.", "hint": "Optional nudge.", "tags": ["foundations"] }
            ],
            "questions": [
              {
                "slug": "q-1-mcq",
                "type": "mcq",
                "difficulty": "medium",
                "tags": ["foundations"],
                "prompt": "Which statement best describes **Key Term**?",
                "options": ["Accurate definition", "Distractor A", "Distractor B", "Distractor C"],
                "correct_index": 0,
                "explanation": "Why option 1 is right."
              },
              {
                "slug": "q-2-tf",
                "type": "true_false",
                "difficulty": "easy",
                "prompt": "A concise true/false claim.",
                "correct": false,
                "explanation": "Why it is false."
              },
              {
                "slug": "q-3-cloze",
                "type": "cloze",
                "difficulty": "medium",
                "prompt": "Fill in the blanks:",
                "template": "{{0}} works together with {{1}}.",
                "blanks": ["Term A", "Term B"],
                "word_bank": ["Term A", "Term B", "Distractor"],
                "explanation": "How they connect."
              },
              {
                "slug": "q-4-match",
                "type": "match_pairs",
                "difficulty": "medium",
                "prompt": "Match each term to its meaning:",
                "pairs": [
                  { "left": "Term A", "right": "Definition A" },
                  { "left": "Term B", "right": "Definition B" }
                ],
                "explanation": "Recap of the pairs."
              },
              {
                "slug": "q-5-order",
                "type": "order_steps",
                "difficulty": "medium",
                "prompt": "Put these steps in order:",
                "steps": ["First step", "Second step", "Third step"],
                "explanation": "Why this order matters."
              }
            ]
          }
        ]
      }
    ]
  }
}
\`\`\``;

export function createSampleBundle(): NormalizedImportBundle {
  return {
    module: {
      slug: 'how-to-study-effectively',
      code: 'DEMO-101',
      title: 'How Memory & Active Recall Work',
      description: 'A quick starter module showing flashcards, cheat sheets, glossary tooltips, maths, and interactive question types.',
      color: '#8A52F7',
    },
    units: [
      {
        slug: 'unit-01-active-recall',
        title: 'Unit 1: Active Recall & Spacing',
        description: 'Core habits that make revision stick with less wasted effort.',
        color: '#1FBB74',
        position: 0,
        lessons: [
          {
            slug: '01-testing-effect',
            title: 'The Testing Effect',
            subtitle: 'Why pulling answers from memory beats re-reading',
            summary_md: [
              '## Core Idea',
              '- [[Active recall|Retrieving an answer from memory without looking at your notes first]] strengthens memory traces far more than passive re-reading.',
              '- [[Spaced repetition|Scheduling reviews at expanding intervals right before you forget]] flattens the forgetting curve.',
              '- SM-2 grows review gaps using $I_n = I_{n-1} \\times EF$, where $EF \\ge 1.3$ is the ease factor.',
              '',
              '## Common Mistakes',
              '- Highlighting whole paragraphs creates familiarity, not recall.',
              '- Cramming the night before boosts short-term recognition but fades within days.',
            ].join('\n'),
            glossary: [
              {
                term: 'Active recall',
                info: 'Testing yourself from memory instead of passively re-reading notes.',
              },
              {
                term: 'Spaced repetition',
                info: 'Reviewing material at widening intervals (1 day, 4 days, 10 days) as memory strengthens.',
              },
              {
                term: 'Interleaving',
                info: 'Mixing related problem types within one practice session instead of drilling one type in a block.',
              },
            ],
            position: 0,
            flashcards: [
              {
                slug: 'sample-fc-1',
                front: 'Why does **active recall** beat re-reading notes?',
                back: 'Struggling to retrieve an answer strengthens the neural pathway and exposes exact gaps you need to fix.',
                hint: 'Think about retrieval vs recognition.',
                tags: ['memory'],
                position: 0,
              },
              {
                slug: 'sample-fc-2',
                front: 'What does **spaced repetition** schedule?',
                back: 'It schedules each item right before you are likely to forget it, widening the gap after every successful recall.',
                tags: ['spacing'],
                position: 1,
              },
              {
                slug: 'sample-fc-3',
                front: 'What is the **illusion of competence**?',
                back: 'Mistaking familiarity from re-reading or highlighting for being able to recall an idea from scratch.',
                tags: ['traps'],
                position: 2,
              },
              {
                slug: 'sample-fc-4',
                front: 'What does **interleaving** mean in practice?',
                back: 'Mixing different but related topics within a single study session instead of blocking one type at a time.',
                tags: ['practice'],
                position: 3,
              },
            ],
            questions: [
              {
                slug: 'sample-q1-mcq',
                type: 'mcq',
                difficulty: 'easy',
                tags: ['memory'],
                position: 0,
                payload: {
                  prompt: 'Which study habit generally produces the strongest long-term retention?',
                  options: [
                    'Testing yourself from memory over spaced sessions',
                    'Highlighting key sentences and re-reading them twice',
                    'Reading the entire chapter in one sitting before the test',
                    'Copying notes word-for-word without looking away',
                  ],
                  correct_index: 0,
                  explanation: 'Active recall combined with spacing strengthens retrieval pathways far more than passive re-reading or cramming.',
                },
              },
              {
                slug: 'sample-q2-tf',
                type: 'true_false',
                difficulty: 'easy',
                tags: ['traps'],
                position: 1,
                payload: {
                  prompt: 'Recognising an explanation when you re-read it guarantees you can recall it without hints later.',
                  correct: false,
                  explanation: 'Recognition is much easier than recall. Feeling familiar with notes is a common illusion of competence.',
                },
              },
              {
                slug: 'sample-q3-cloze',
                type: 'cloze',
                difficulty: 'easy',
                tags: ['spacing'],
                position: 2,
                payload: {
                  prompt: 'Complete the summary of spaced repetition:',
                  template: '{{0}} strengthens memory by pulling answers out of mind, while {{1}} widens the gap between reviews.',
                  blanks: ['Active recall', 'spaced repetition'],
                  word_bank: ['Active recall', 'spaced repetition', 'highlighting', 'cramming'],
                  explanation: 'Active recall creates retrieval effort, and spaced repetition schedules that effort at growing intervals.',
                },
              },
              {
                slug: 'sample-q4-match',
                type: 'match_pairs',
                difficulty: 'medium',
                tags: ['memory'],
                position: 3,
                payload: {
                  prompt: 'Match each learning concept to what it describes:',
                  pairs: [
                    { left: 'Active recall', right: 'Retrieving answers from memory without peeking' },
                    { left: 'Spaced repetition', right: 'Increasing review gaps after each successful recall' },
                    { left: 'Forgetting curve', right: 'Steep drop in retention right after first learning' },
                    { left: 'Interleaving', right: 'Mixing related topics inside one practice session' },
                  ],
                  explanation: 'Spacing flattens the forgetting curve, while active recall and interleaving deepen understanding.',
                },
              },
              {
                slug: 'sample-q5-order',
                type: 'order_steps',
                difficulty: 'medium',
                tags: ['practice'],
                position: 4,
                payload: {
                  prompt: 'Order a simple, effective study cycle from start to finish:',
                  steps: [
                    'Read or learn the core idea once',
                    'Close the notes and test yourself from memory',
                    'Check what you missed and review the gap',
                    'Re-test after a growing delay (1 day, then 4 days, then a week)',
                  ],
                  explanation: 'Brief initial exposure followed by immediate recall, feedback, and spaced re-testing builds durable memory.',
                },
              },
            ],
          },
        ],
      },
    ],
  };
}


export interface ImportDiffSummary {
  newUnits: number;
  updatedUnits: number;
  newLessons: number;
  updatedLessons: number;
  newFlashcards: number;
  updatedFlashcards: number;
  newQuestions: number;
  updatedQuestions: number;
}

export function computeImportDiff(
  existing: StudyModule,
  bundle: NormalizedImportBundle
): ImportDiffSummary {
  const unitMap = new Map(existing.units.map((u) => [u.slug, u]));
  const diff: ImportDiffSummary = {
    newUnits: 0,
    updatedUnits: 0,
    newLessons: 0,
    updatedLessons: 0,
    newFlashcards: 0,
    updatedFlashcards: 0,
    newQuestions: 0,
    updatedQuestions: 0,
  };
  for (const impU of bundle.units) {
    const prevU = unitMap.get(impU.slug);
    if (prevU) diff.updatedUnits += 1;
    else diff.newUnits += 1;
    const lessonMap = new Map((prevU?.lessons || []).map((l) => [l.slug, l]));
    for (const impL of impU.lessons) {
      const prevL = lessonMap.get(impL.slug);
      if (prevL) diff.updatedLessons += 1;
      else diff.newLessons += 1;
      const fcSlugs = new Set((prevL?.flashcards || []).map((c) => c.slug));
      const qSlugs = new Set((prevL?.questions || []).map((q) => q.slug));
      for (const fc of impL.flashcards) {
        if (fcSlugs.has(fc.slug)) diff.updatedFlashcards += 1;
        else diff.newFlashcards += 1;
      }
      for (const q of impL.questions) {
        if (qSlugs.has(q.slug)) diff.updatedQuestions += 1;
        else diff.newQuestions += 1;
      }
    }
  }
  return diff;
}

/**
 * Generates draft flashcards and cloze questions locally from pasted Markdown notes
 * (supports `- **Term**: explanation`, `## Heading` + body, and `{{c1::cloze}}` lines).
 */
export function generateCardsFromMarkdown(mdText: string): {
  flashcards: Array<{ front: string; back: string }>;
  clozeQuestions: Array<{ prompt: string; template: string; blanks: string[]; word_bank: string[]; explanation: string }>;
} {
  const flashcards: Array<{ front: string; back: string }> = [];
  const clozeQuestions: Array<{ prompt: string; template: string; blanks: string[]; word_bank: string[]; explanation: string }> = [];
  const lines = mdText.split(/\r?\n/);

  let currentHeading = '';
  let headingBody: string[] = [];
  const flushHeading = () => {
    const body = headingBody.join('\n').trim();
    if (currentHeading && body && body.length <= 420 && !body.startsWith('- **')) {
      flashcards.push({ front: `Explain: **${currentHeading}**`, back: body });
    }
    headingBody = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Heading -> Q&A card if concise
    const headingMatch = line.match(/^#{2,4}\s+(.+)$/);
    if (headingMatch) {
      flushHeading();
      currentHeading = headingMatch[1].trim();
      continue;
    }

    // Bullet definition: `- **Term**: definition` or `- `Term`: definition`
    const defMatch = line.match(/^[-*]\s+(?:\*\*([^*]+)\*\*|`([^`]+)`)\s*[:=-]\s+(.+)$/);
    if (defMatch) {
      const term = (defMatch[1] || defMatch[2] || '').trim();
      const def = defMatch[3].trim();
      if (term && def) {
        flashcards.push({ front: `What is **${term}**?`, back: def });
        continue;
      }
    }

    // Explicit Anki-style cloze `{{c1::answer}}`
    if (/\{\{c\d+::[^}]+\}\}/.test(line)) {
      const blanks: string[] = [];
      let idx = 0;
      const template = line.replace(/\{\{c\d+::([^}:]+)(?:::[^}]+)?\}\}/g, (_, ans: string) => {
        blanks.push(ans.trim());
        return `{{${idx++}}}`;
      });
      if (blanks.length > 0) {
        clozeQuestions.push({
          prompt: 'Complete the statement:',
          template,
          blanks,
          word_bank: [...blanks],
          explanation: line.replace(/\{\{c\d+::([^}:]+)(?:::[^}]+)?\}\}/g, '**$1**'),
        });
        continue;
      }
    }

    if (currentHeading) headingBody.push(line);
  }
  flushHeading();

  // Add distractors to generated cloze questions from other terms
  const poolTerms = flashcards
    .map((f) => f.front.replace(/^What is \*\*|\*\*\?$/g, '').trim())
    .filter((t) => t.length > 1 && t.length <= 40);
  for (const cq of clozeQuestions) {
    for (const term of poolTerms) {
      if (cq.word_bank.length >= cq.blanks.length + 3) break;
      if (!cq.word_bank.includes(term)) cq.word_bank.push(term);
    }
  }

  return { flashcards, clozeQuestions };
}

export const CODING_AI_AUTHORING_PROMPT = `Turn the programming / software engineering materials (lectures, docs, code, or readings) I give you into a single valid JSON file for Taro Study (v2). Prioritise real debugging, execution tracing, memory/lifetime reasoning, complexity, and idiomatic code over generic trivia.

### Rules
1. **Output ONLY valid JSON**. Escape newlines as \`\\n\` and LaTeX backslashes as \`\\\\\`.
2. **Plain, direct British English**: no em-dashes, no filler, no hype.
3. **Use the coding-specific question types** (mix 10-16 per lesson):
   - \`spot_bug\`: code + \`buggy_line\` (or \`buggy_lines: [3, 7]\` for multi-line bugs) + optional \`fixed_line\` + \`reasons\` + \`correct_reason_index\`.
   - \`predict_output\`: minimal compilable snippet + 4 plausible outputs (include edge cases like UB/overflow/casting).
   - \`parsons\`: \`lines: [{ "text": "...", "indent": 0 }, ...]\` + optional \`distractors: ["..."]\`.
   - \`trace_table\`: \`code\`, \`columns: ["i", "sum"]\`, \`rows: [{ "label": "Start", "cells": { "i": "0", "sum": "0" }, "given": ["i"] }, ...]\`.
   - \`classify\`: \`buckets: ["Well-defined", "Undefined Behaviour", "Compile Error", "Unspecified"]\`, \`items: [{ "text": "...", "code": "...", "bucket": 1 }]\`.
   - \`code_review\`: \`diff\` (unified \`+\`/\`-\` diff), \`options\`, \`correct_index\`.
   - \`complexity\`: \`code\`, \`time_worst\`, \`space\`, optional \`time_best\`, \`time_avg\`.
   - \`multi_mcq\`: \`options\`, \`correct_indices: [0, 2]\`.
   - \`short_answer\`: \`answers: ["std::move", "move"]\`, \`ignore_whitespace: true\`.
   - \`numeric\`: \`expected\`, \`tolerance\`, \`unit\` (e.g. struct size in bytes, alignment, cache lines).
   - \`bit_builder\`: interactive bitmask / binary builder (\`bits: 8 | 16\`, \`expected\`, optional \`labels\`).
   - \`code_cloze\`: multi-blank code completion (\`code_lang\`, \`template\` with \`{{0}}\` blanks, \`blanks: [...]\`).
   - \`kata\`: full-function coding exercise with offline JS/TS test cases (\`code_lang\`, \`starter\`, \`reference\`, \`tests: [{ label, args, expected }]\`).
   - \`graph_traverse\`: interactive BFS/DFS/Dijkstra node-order picker (\`nodes\`, \`edges\`, \`start\`, \`expected_order\`).
   - Plus \`mcq\`, \`true_false\`, \`cloze\`, \`match_pairs\`, \`order_steps\`.
4. **Optional interactive labs**: Only if helpful for the module, add \`module.labs\` with specific IDs from \`["js","htmlcss","sql","regex","git","bits","layout","memory","cache","concurrency","asm","shader","graphics","vulkan","ref"]\`. Leave omitted otherwise.
4. **Authorable mastery & difficulty**:
   - Set \`module.mastery\`: \`{ "pace": "balanced", "allow_mastery_challenge": true, "challenge_pass_pct": 85 }\`.
   - Set \`difficulty\`: \`"easy"\` (masters faster), \`"medium"\`, or \`"hard"\` (extra rep, +35% XP), and optional \`mastery_reps\` (1-6).
   - Add optional \`solution_steps: ["Step 1...", "Step 2..."]\` for worked solutions and \`followup_prompt\` / \`followup_answer\` for deeper "Why?" checks.
5. **Rich cheat sheets**:
   - Highlight key lines in fenced code with \`\`\`cpp {2,4-5}\`.
   - Use tabbed code comparisons with \`\`\`tabs\` blocks separated by \`--- Tab Label\`.
   - Include \`glossary\` entries so terms show hover tooltips even inside code blocks.
   - Use Anki-style cloze flashcards (\`{{c1::RAII}}\`) where helpful.`;

export const GRAPHICS_AI_AUTHORING_PROMPT = `Turn the graphics programming materials (Vulkan, OpenGL, DirectX, Metal, GLSL/HLSL, linear algebra, PBR, GPU architecture) I give you into a single valid JSON file for Taro Study (v2).

### Focus Areas
1. **Output ONLY valid JSON**. Escape newlines as \`\\n\` and LaTeX backslashes as \`\\\\\`. No em-dashes, plain direct English.
2. **Test real graphics engineering skills**:
   - **Memory & buffer layout**: use \`numeric\` questions for \`std140\` / \`std430\` struct sizes, offsets, and padding (e.g. \`vec3\` 16-byte alignment in \`std140\`).
   - **Pipeline & shader stages**: use \`classify\` and \`order_steps\` for Input Assembly -> Vertex -> Rasterisation -> Fragment -> Blending, descriptor sets, and coordinate spaces (Model -> World -> View -> Clip -> NDC -> Screen).
   - **Synchronisation & API hazards**: use \`spot_bug\` and \`code_review\` for Vulkan pipeline barriers, image layout transitions, swapchain acquire/present semaphores, OpenGL VAO/VBO binding state leaks, and shader UB.
   - **Shader & maths tracing**: use \`trace_table\`, \`predict_output\`, \`numeric\`, and \`parsons\` for dot/cross products, matrix multiplication order, OpenGL \`[-1,1]\` vs Vulkan \`[0,1]\` NDC depth, normal transformation (inverse-transpose), and Fresnel/Cook-Torrance terms.
   - **Comparisons**: use \`\`\`tabs\` code blocks in \`summary_md\` to compare OpenGL vs Vulkan or GLSL vs HLSL side by side.
3. **Schema**: \`{ "schema_version": 1, "module": { "slug", "code", "title", "color", "labs": ["bits", "layout", "shader", "vulkan"], "mastery": { "pace": "balanced", "allow_mastery_challenge": true, "challenge_pass_pct": 85 }, "units": [{ "slug", "title", "lessons": [{ "slug", "title", "summary_md", "glossary", "flashcards", "questions" }] }] } }\`.
4. **Interactive 3D models & visual questions**:
   - Attach an interactive drag-to-orbit 3D scene to ANY question via \`"visual": { "kind": "scene3d", "objects": [{ "kind": "axes" }, { "kind": "grid" }, { "kind": "cube"|"sphere"|"pyramid"|"plane", "pos": [0,0,0], "color": "#8A52F7", "spin": true }, { "kind": "vector", "from": [0,0,0], "to": [0,1.5,0], "color": "#22c55e", "label": "N" }], "camera": { "ndc": "vulkan" }, "caption": "..." }\`, or \`"visual": { "kind": "memory", "rule": "std140", "fields": [...] }\`, or \`"visual": { "kind": "shader", "code": "#version 300 es..." }\`.
   - Use \`vector_canvas\` (\`{ "mode": "vector"|"point", "x_range": [-5,5], "y_range": [-5,5], "step": 1, "given_vectors": [...], "expected": [2,3] }\`) for reflection vectors, normals, dot/cross geometry, or UV coordinates.
   - Use \`shader_challenge\` (\`{ "starter": "#version 300 es...", "reference": "#version 300 es...", "sample_uvs": [[0.5,0.5], [0.2,0.8]] }\`) for graded live WebGL2 fragment shader exercises.
   - Use \`hotspot\` (\`{ "diagram": { "x_range": [0,10], "y_range": [0,6], "shapes": [...] }, "regions": [{ "id": "vs", "x": 2, "y": 3, "label": "VS" }], "correct_ids": ["vs"] }\`) for clickable pipeline / coordinate diagrams.
5. Supported question types: \`mcq\`, \`multi_mcq\`, \`true_false\`, \`cloze\`, \`short_answer\`, \`numeric\`, \`match_pairs\`, \`order_steps\`, \`predict_output\`, \`spot_bug\`, \`parsons\`, \`trace_table\`, \`classify\`, \`code_review\`, \`complexity\`, \`bit_builder\`, \`code_cloze\`, \`kata\`, \`vulkan_barrier\`, \`graph_traverse\`, \`vector_canvas\`, \`shader_challenge\`, \`hotspot\`.`;

export function createCodingSampleBundle(): NormalizedImportBundle {
  return {
    module: {
      slug: 'cpp-graphics-engineering-starter',
      code: 'CS-GFX',
      title: 'C++ & Graphics Programming Starter',
      description: 'Showcases coding & graphics question types: Trace Tables, Parsons code, Code Review diffs, Big-O, Behaviour Classification, std140 alignment, and steppers.',
      labs: ['bits', 'layout', 'shader', 'vulkan'],
      color: '#2E97F5',
      mastery: {
        pace: 'balanced',
        allow_mastery_challenge: true,
        challenge_pass_pct: 85,
      },
    },
    units: [
      {
        slug: 'unit-01-cpp-memory-ub',
        title: 'Unit 1: C++ Memory, Lifetimes & Behaviour',
        description: 'Undefined behaviour, value categories, pointer tracing, and safe RAII idioms.',
        color: '#8A52F7',
        position: 0,
        lessons: [
          {
            slug: '01-ub-and-lifetimes',
            title: 'Lifetimes, UB & Execution Tracing',
            subtitle: 'Spot dangling references, trace loops, and classify C++ behaviour',
            summary_md: [
              '## Key Rules',
              '- Returning a reference to a local stack variable is immediate [[Undefined Behaviour|The C++ standard imposes no requirements; the optimiser may assume it never happens]].',
              '- Prefer [[RAII|Resource Acquisition Is Initialisation: tie resource lifetime to object scope]] (`std::unique_ptr`, `std::vector`) over raw `new`/`delete`.',
              '',
              '## OpenGL vs Vulkan NDC Depth',
              '```tabs',
              '--- OpenGL',
              '// NDC Z is [-1, +1], Y points UP',
              'glm::mat4 proj = glm::perspective(fov, aspect, nearZ, farZ);',
              '--- Vulkan',
              '// NDC Z is [0, +1], Y points DOWN',
              'glm::mat4 proj = glm::perspectiveZO(fov, aspect, nearZ, farZ);',
              'proj[1][1] *= -1.0f;',
              '```',
              '',
              '## Interactive Execution Stepper',
              '```stepper',
              '{',
              '  "lang": "cpp",',
              '  "code": "int a = 3;\\nint* p = &a;\\n*p += 4;\\nint b = a * 2;",',
              '  "steps": [',
              '    { "line": 1, "note": "Allocate a on the stack with value 3.", "vars": { "a": "3" } },',
              '    { "line": 2, "note": "p stores the stack address of a.", "vars": { "a": "3", "p": "&a (0x7ff0)" } },',
              '    { "line": 3, "note": "Dereferencing p mutates a in place to 7.", "vars": { "a": "7", "p": "&a (0x7ff0)", "*p": "7" } },',
              '    { "line": 4, "note": "b reads the updated value of a (7 * 2 = 14).", "vars": { "a": "7", "b": "14" } }',
              '  ]',
              '}',
              '```',
            ].join('\n'),
            glossary: [
              { term: 'RAII', info: 'Resource Acquisition Is Initialisation: bind resource cleanup to a deterministic destructor.', syntax: 'std::unique_ptr<T> p = std::make_unique<T>();' },
              { term: 'std140', info: 'GLSL uniform buffer layout where vec3 aligns to 16 bytes (same as vec4).', syntax: 'layout(std140, binding = 0) uniform FrameUBO { ... };' },
              { term: 'Undefined Behaviour', info: 'Code with no requirements from the C++ standard; compilers assume it cannot occur.' },
            ],
            position: 0,
            flashcards: [
              {
                slug: 'gfx-fc-1',
                front: 'In GLSL `std140`, a `vec3` has base alignment {{c1::16 bytes}} (the same as a `vec4`).',
                back: '16 bytes! Never pack a `float` directly after a `vec3` without checking alignment in `std140` vs `std430`.',
                tags: ['vulkan', 'opengl', 'memory'],
                position: 0,
              },
              {
                slug: 'gfx-fc-2',
                front: 'What is the difference between **OpenGL** and **Vulkan** NDC clip space?',
                back: 'OpenGL uses Z in `[-1, 1]` with Y pointing up. Vulkan uses Z in `[0, 1]` with Y pointing down.',
                tags: ['vulkan', 'opengl'],
                position: 1,
              },
            ],
            questions: [
              {
                slug: 'gfx-q1-classify',
                type: 'classify',
                difficulty: 'medium',
                tags: ['cpp', 'ub'],
                position: 0,
                payload: {
                  prompt: 'Classify each C++ expression by its standard behaviour:',
                  code_lang: 'cpp',
                  buckets: ['Well-defined', 'Undefined Behaviour', 'Implementation-defined'],
                  items: [
                    { text: 'Signed integer overflow (INT_MAX + 1)', bucket: 1 },
                    { text: 'Unsigned integer wraparound (UINT_MAX + 1u)', bucket: 0 },
                    { text: 'sizeof(long) on a given platform', bucket: 2 },
                    { text: 'Dereferencing a null pointer', bucket: 1 },
                  ],
                  explanation: 'Unsigned arithmetic wraps modulo 2^N (well-defined), sizeof(long) depends on the ABI (implementation-defined), and signed overflow or null dereference is UB.',
                },
              },
              {
                slug: 'gfx-q2-trace',
                type: 'trace_table',
                difficulty: 'medium',
                tags: ['cpp', 'loops'],
                position: 1,
                payload: {
                  prompt: 'Trace `i` and `acc` at the end of each loop iteration:',
                  code_lang: 'cpp',
                  code: 'int acc = 1;\nfor (int i = 1; i <= 3; ++i) {\n  acc += i * 2;\n}',
                  columns: ['i', 'acc'],
                  rows: [
                    { label: 'Iter 1', cells: { i: '1', acc: '3' }, given: ['i'] },
                    { label: 'Iter 2', cells: { i: '2', acc: '7' }, given: ['i'] },
                    { label: 'Iter 3', cells: { i: '3', acc: '13' }, given: ['i'] },
                  ],
                  explanation: 'acc starts at 1, then +2 -> 3, +4 -> 7, +6 -> 13.',
                },
              },
              {
                slug: 'gfx-q3-parsons',
                type: 'parsons',
                difficulty: 'medium',
                tags: ['cpp', 'raii'],
                position: 2,
                payload: {
                  prompt: 'Assemble a safe C++ function that sums positive numbers (watch indentation, leave out the distractor):',
                  code_lang: 'cpp',
                  lines: [
                    { text: 'int sum_pos(const std::vector<int>& v) {', indent: 0 },
                    { text: 'int total = 0;', indent: 1 },
                    { text: 'for (int x : v) {', indent: 1 },
                    { text: 'if (x > 0) total += x;', indent: 2 },
                    { text: '}', indent: 1 },
                    { text: 'return total;', indent: 1 },
                    { text: '}', indent: 0 },
                  ],
                  distractors: ['delete &v;'],
                  explanation: 'Pass std::vector by const reference, iterate cleanly, and never call delete on a stack/reference object.',
                },
              },
              {
                slug: 'gfx-q4-numeric-std140',
                type: 'numeric',
                difficulty: 'hard',
                tags: ['vulkan', 'opengl', 'memory'],
                position: 3,
                payload: {
                  prompt: 'In GLSL `std140` layout, what is the byte offset of `vec3 color` in this uniform block?',
                  code_lang: 'glsl',
                  code: 'layout(std140) uniform Light {\n  float intensity; // offset 0\n  vec3 color;      // offset ?\n};',
                  expected: 16,
                  tolerance: 0,
                  unit: 'bytes',
                  explanation: 'In std140, vec3 has a 16-byte base alignment, so 12 bytes of padding are inserted after float intensity, placing color at offset 16.',
                  solution_steps: [
                    'float intensity occupies bytes 0..3 (size 4, align 4).',
                    'In std140, vec3 has base alignment 4N = 16 bytes.',
                    'The next multiple of 16 after 4 is 16, so color starts at byte offset 16.',
                  ],
                },
              },
              {
                slug: 'gfx-q5-code-review',
                type: 'code_review',
                difficulty: 'hard',
                tags: ['cpp', 'lifetimes'],
                position: 4,
                payload: {
                  prompt: 'A teammate opened this PR to avoid copying a string. What is wrong with the change?',
                  code_lang: 'cpp',
                  diff: '- std::string make_tag(int id) {\n+ const std::string& make_tag(int id) {\n    std::string s = "mesh_" + std::to_string(id);\n    return s;\n  }',
                  options: [
                    'Returns a dangling reference to the local variable s, causing Undefined Behaviour',
                    'std::to_string cannot be concatenated with a string literal',
                    'Returning by value is always slower because C++ cannot elide copies',
                    'Nothing is wrong; const references extend lifetimes across return boundaries',
                  ],
                  correct_index: 0,
                  explanation: 'Local variable s is destroyed when make_tag returns. Returning by value lets NRVO/move elide the copy safely.',
                },
              },
              {
                slug: 'gfx-q6-complexity',
                type: 'complexity',
                difficulty: 'easy',
                tags: ['algorithms'],
                position: 5,
                payload: {
                  prompt: 'What are the worst-case time and auxiliary space complexities of binary search on a sorted array?',
                  code_lang: 'cpp',
                  code: 'int lo = 0, hi = n - 1;\nwhile (lo <= hi) {\n  int mid = lo + (hi - lo) / 2;\n  if (a[mid] == target) return mid;\n  if (a[mid] < target) lo = mid + 1;\n  else hi = mid - 1;\n}',
                  time_worst: 'O(log n)',
                  space: 'O(1)',
                  explanation: 'Each iteration halves the search interval (O(log n)) and uses only a constant number of index variables (O(1) auxiliary space).',
                },
              },
              {
                slug: 'gfx-q7-3d-normal',
                type: 'mcq',
                difficulty: 'medium',
                tags: ['graphics', '3d', 'normals'],
                position: 6,
                payload: {
                  prompt: 'Orbit the 3D scene below. If the cube is scaled non-uniformly by `(2, 1, 1)`, how must surface normal `N` be transformed so it stays perpendicular to the face?',
                  visual: {
                    kind: 'scene3d',
                    objects: [
                      { kind: 'grid', pos: [0, -0.9, 0] },
                      { kind: 'axes', scale: 1.7 },
                      { kind: 'cube', pos: [0, 0, 0], color: '#8A52F7', spin: [0, 0.45, 0] },
                      { kind: 'vector', from: [0, 0.7, 0], to: [0, 1.7, 0], color: '#22c55e', label: 'N' },
                    ],
                    camera: { yaw: 36, pitch: 24, distance: 4.5, ndc: 'vulkan' },
                    caption: 'Drag to orbit the shaded cube and inspect its surface normal N.',
                  },
                  options: [
                    'Multiply by the inverse-transpose of the upper-left 3x3 model matrix, then normalise',
                    'Multiply directly by the model matrix M without modification',
                    'Multiply by the view-projection matrix only',
                    'Translate N by the mesh world position',
                  ],
                  correct_index: 0,
                  explanation: 'Non-uniform scaling shears normals if multiplied by M directly. Using transpose(inverse(mat3(M))) preserves perpendicularity to tangent vectors.',
                },
              },
              {
                slug: 'gfx-q8-vector-reflect',
                type: 'vector_canvas',
                difficulty: 'medium',
                tags: ['graphics', 'vectors'],
                position: 7,
                payload: {
                  prompt: 'Incoming ray `I = (2, -2)` hits a horizontal mirror with normal `N = (0, 1)`. Drag the reflected vector `R = reflect(I, N)` onto the grid.',
                  mode: 'vector',
                  x_range: [-4, 4],
                  y_range: [-4, 4],
                  step: 1,
                  given_vectors: [
                    { from: [-2, 2], to: [0, 0], color: '#f59e0b', label: 'I' },
                    { from: [0, 0], to: [0, 2], color: '#22c55e', label: 'N' },
                  ],
                  expected: [2, 2],
                  tolerance: 0.4,
                  explanation: 'Reflection across a horizontal surface flips the Y component while preserving X: R = I - 2*dot(I, N)*N = (2, 2).',
                },
              },
            ],
          },
        ],
      },
    ],
  };
}
