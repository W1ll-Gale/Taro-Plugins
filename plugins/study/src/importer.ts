import type {
  ClozePayload,
  MasteryPace,
  MatchPairsPayload,
  McqPayload,
  NormalizedImportBundle,
  NormalizedImportLesson,
  NormalizedImportUnit,
  OrderStepsPayload,
  PredictOutputPayload,
  QuestionDifficulty,
  QuestionType,
  SpotBugPayload,
  StudyLesson,
  StudyMasteryConfig,
  StudyModule,
  StudyQuestionPayload,
  StudyUnit,
  TrueFalsePayload,
} from './types';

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
        ? { prompt, code: code!, code_lang, options, correct_index: correctIndex, hint, explanation }
        : { prompt, code, code_lang, options, correct_index: correctIndex, hint, explanation };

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
    if (!Number.isInteger(buggyLine) || buggyLine < 1 || buggyLine > lineCount) {
      errors.push(`${label} (spot_bug): "buggy_line" (${src.buggy_line}) must be between 1 and ${lineCount}.`);
      return null;
    }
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
      buggy_line: buggyLine,
      reasons,
      correct_reason_index,
      hint,
      explanation,
    };
    return { slug, type, payload, difficulty, mastery_reps, tags, position: index };
  }

  errors.push(
    `${label}: unsupported type "${type}". Use mcq, true_false, cloze, match_pairs, order_steps, predict_output, or spot_bug.`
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
   - Mix question types that fit the subject: \`mcq\`, \`true_false\`, \`cloze\` (fill-in-the-blank with \`{{0}}\` blanks and \`word_bank\`), \`match_pairs\` (terms and definitions), \`order_steps\` (processes/sequences), plus \`predict_output\` and \`spot_bug\` when the topic includes code or worked examples.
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
