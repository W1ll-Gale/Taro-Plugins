import type {
  BitBuilderPayload,
  ClassifyPayload,
  ClozePayload,
  CodeClozePayload,
  CodeReviewPayload,
  ComplexityPayload,
  EnrichedQuestion,
  GraphTraversePayload,
  HotspotPayload,
  KataPayload,
  MatchPairsPayload,
  McqPayload,
  MultiMcqPayload,
  NumericPayload,
  OrderStepsPayload,
  ParsonsPayload,
  PredictOutputPayload,
  QuestionType,
  ShortAnswerPayload,
  SpotBugPayload,
  TraceTablePayload,
  TrueFalsePayload,
  VectorCanvasPayload,
  VulkanBarrierPayload,
  ShaderChallengePayload,
} from './types';

export const STANDARD_BIG_O_CHOICES = [
  'O(1)',
  'O(log n)',
  'O(n)',
  'O(n log n)',
  'O(n^2)',
  'O(n^3)',
  'O(2^n)',
  'O(n!)',
  'O(V + E)',
  'O(E log V)',
];

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  mcq: 'Multiple Choice',
  multi_mcq: 'Multi-Select',
  true_false: 'True / False',
  cloze: 'Cloze',
  short_answer: 'Short Answer',
  numeric: 'Numeric',
  match_pairs: 'Match Pairs',
  order_steps: 'Order Steps',
  predict_output: 'Predict Output',
  spot_bug: 'Spot the Bug',
  parsons: 'Parsons Code',
  trace_table: 'Trace Table',
  classify: 'Classify',
  code_review: 'Code Review',
  complexity: 'Big-O Complexity',
  bit_builder: 'Bit Builder',
  code_cloze: 'Code Cloze',
  kata: 'Code Kata',
  vulkan_barrier: 'Vulkan Barrier',
  graph_traverse: 'Graph Traversal',
  vector_canvas: 'Vector / Coordinate Canvas',
  shader_challenge: 'GLSL Shader Challenge',
  hotspot: 'Visual Hotspot',
};

export interface QuestionTypeGroup {
  id: string;
  label: string;
  types: Array<{ id: QuestionType; label: string }>;
}

export const QUESTION_TYPE_GROUPS: QuestionTypeGroup[] = [
  {
    id: 'recall',
    label: 'Choice & Recall',
    types: [
      { id: 'mcq', label: 'Multiple Choice' },
      { id: 'multi_mcq', label: 'Multi-Select (All that apply)' },
      { id: 'true_false', label: 'True / False' },
      { id: 'short_answer', label: 'Short Answer (Typed)' },
      { id: 'cloze', label: 'Cloze (Fill in the blank)' },
    ],
  },
  {
    id: 'structure',
    label: 'Matching, Ordering & Maths',
    types: [
      { id: 'match_pairs', label: 'Match Pairs' },
      { id: 'order_steps', label: 'Order Steps' },
      { id: 'classify', label: 'Classify into Buckets' },
      { id: 'numeric', label: 'Numeric (Tolerance & unit)' },
    ],
  },
  {
    id: 'code_read',
    label: 'Code Reading & Debugging',
    types: [
      { id: 'predict_output', label: 'Predict Output' },
      { id: 'spot_bug', label: 'Spot the Bug' },
      { id: 'code_review', label: 'Code Review (Git Diff)' },
      { id: 'trace_table', label: 'Trace Table' },
    ],
  },
  {
    id: 'code_write',
    label: 'Code Writing & Algorithms',
    types: [
      { id: 'parsons', label: 'Parsons Code (Order + Indent)' },
      { id: 'code_cloze', label: 'Code Cloze (Inline blanks)' },
      { id: 'kata', label: 'Code Kata (Write from scratch)' },
      { id: 'complexity', label: 'Big-O Complexity' },
      { id: 'graph_traverse', label: 'Graph Traversal (SVG)' },
    ],
  },
  {
    id: 'systems',
    label: 'Systems & Graphics',
    types: [
      { id: 'bit_builder', label: 'Bit Builder (Toggle bits)' },
      { id: 'vulkan_barrier', label: 'Vulkan Barrier (Sync)' },
    ],
  },
  {
    id: 'visual',
    label: 'Visual & Interactive',
    types: [
      { id: 'hotspot', label: 'Visual Hotspot (Click diagram)' },
      { id: 'vector_canvas', label: 'Vector / Coordinate Canvas' },
      { id: 'shader_challenge', label: 'GLSL Shader Challenge (WebGL2)' },
    ],
  },
];

export type ExamAnswer =
  | { kind: 'option'; index: number }
  | { kind: 'multi_option'; indices: number[] }
  | { kind: 'bool'; value: boolean }
  | { kind: 'cloze'; slots: Array<number | null>; bank: string[] }
  | { kind: 'short_answer'; text: string }
  | { kind: 'numeric'; raw: string }
  | { kind: 'match'; mapping: Record<number, number>; rightOrder: Array<{ origIdx: number; text: string }> }
  | { kind: 'order'; selected: number[]; pool: Array<{ origIdx: number; text: string }> }
  | { kind: 'spot_bug'; line: number | null; lines?: number[]; reason: number | null }
  | {
      kind: 'parsons';
      selected: Array<{ poolIdx: number; indent: number }>;
      pool: Array<{ text: string; isDistractor?: boolean }>;
    }
  | { kind: 'trace_table'; cells: Record<string, string> }
  | { kind: 'classify'; placements: Record<number, number> }
  | { kind: 'complexity'; time_worst: string; space: string; time_best?: string; time_avg?: string }
  | { kind: 'bit_builder'; value: number }
  | { kind: 'code_cloze'; values: string[] }
  | { kind: 'kata'; code: string; selfPassed?: boolean }
  | {
      kind: 'vulkan_barrier';
      srcStage: string;
      srcAccess: string;
      dstStage: string;
      dstAccess: string;
      oldLayout: string;
      newLayout: string;
    }
  | { kind: 'graph_traverse'; order: string[] }
  | { kind: 'vector_canvas'; point: [number, number] | null }
  | { kind: 'shader_challenge'; code: string; passed?: boolean; detail?: string }
  | { kind: 'hotspot'; selectedIds: string[] };

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function normStr(s: string, opts?: { caseSensitive?: boolean; ignoreWhitespace?: boolean }): string {
  let out = String(s ?? '').trim();
  if (opts?.ignoreWhitespace) out = out.replace(/\s+/g, '');
  else out = out.replace(/\s+/g, ' ');
  if (!opts?.caseSensitive) out = out.toLowerCase();
  return out;
}

export function getExpectedBuggyLines(p: SpotBugPayload): number[] {
  if (Array.isArray(p.buggy_lines) && p.buggy_lines.length > 0) {
    return Array.from(new Set(p.buggy_lines)).sort((a, b) => a - b);
  }
  return [p.buggy_line];
}

export function isAnswerComplete(q: EnrichedQuestion, ans: ExamAnswer | undefined): boolean {
  if (!ans) return false;
  if (ans.kind === 'option' || ans.kind === 'bool') return true;
  if (ans.kind === 'multi_option') return ans.indices.length > 0;
  if (ans.kind === 'short_answer') return ans.text.trim().length > 0;
  if (ans.kind === 'numeric') return ans.raw.trim().length > 0 && Number.isFinite(Number(ans.raw.trim()));
  if (ans.kind === 'cloze') return ans.slots.length > 0 && ans.slots.every((s) => s !== null);
  if (ans.kind === 'match') {
    const p = q.payload as MatchPairsPayload;
    return Object.keys(ans.mapping).length === p.pairs.length;
  }
  if (ans.kind === 'order') {
    const p = q.payload as OrderStepsPayload;
    return ans.selected.length === p.steps.length;
  }
  if (ans.kind === 'spot_bug') {
    const p = q.payload as SpotBugPayload;
    const expected = getExpectedBuggyLines(p);
    const needsReason =
      Array.isArray(p.reasons) && p.reasons.length >= 2 && typeof p.correct_reason_index === 'number';
    const picked = expected.length > 1 ? ans.lines || [] : ans.line !== null ? [ans.line] : [];
    return picked.length >= expected.length && (!needsReason || ans.reason !== null);
  }
  if (ans.kind === 'parsons') {
    const p = q.payload as ParsonsPayload;
    return ans.selected.length === p.lines.length;
  }
  if (ans.kind === 'trace_table') {
    const p = q.payload as TraceTablePayload;
    for (let r = 0; r < p.rows.length; r++) {
      const given = new Set(p.rows[r].given || []);
      for (const col of p.columns) {
        if (given.has(col)) continue;
        const k = `${r}|${col}`;
        if (!(ans.cells[k] || '').trim()) return false;
      }
    }
    return true;
  }
  if (ans.kind === 'classify') {
    const p = q.payload as ClassifyPayload;
    return Object.keys(ans.placements).length === p.items.length;
  }
  if (ans.kind === 'complexity') {
    const p = q.payload as ComplexityPayload;
    if (!ans.time_worst || !ans.space) return false;
    if (p.time_best && !ans.time_best) return false;
    if (p.time_avg && !ans.time_avg) return false;
    return true;
  }
  if (ans.kind === 'bit_builder') {
    return true;
  }
  if (ans.kind === 'code_cloze') {
    const p = q.payload as CodeClozePayload;
    return ans.values.length === p.blanks.length && ans.values.every((v) => v.trim().length > 0);
  }
  if (ans.kind === 'kata') {
    return ans.code.trim().length > 0;
  }
  if (ans.kind === 'vulkan_barrier') {
    return Boolean(ans.srcStage && ans.dstStage);
  }
  if (ans.kind === 'graph_traverse') {
    const p = q.payload as GraphTraversePayload;
    return ans.order.length === p.expected_order.length;
  }
  if (ans.kind === 'vector_canvas') {
    return ans.point !== null;
  }
  if (ans.kind === 'shader_challenge') {
    return ans.code.trim().length > 0;
  }
  if (ans.kind === 'hotspot') {
    return ans.selectedIds.length > 0;
  }
  return false;
}

export function gradeQuestion(q: EnrichedQuestion, ans: ExamAnswer | undefined): boolean {
  if (!ans) return false;
  if (q.type === 'mcq' || q.type === 'predict_output' || q.type === 'code_review') {
    return (
      ans.kind === 'option' &&
      ans.index === (q.payload as McqPayload | PredictOutputPayload | CodeReviewPayload).correct_index
    );
  }
  if (q.type === 'multi_mcq') {
    if (ans.kind !== 'multi_option') return false;
    const p = q.payload as MultiMcqPayload;
    const expected = Array.from(new Set(p.correct_indices)).sort((a, b) => a - b);
    const got = Array.from(new Set(ans.indices)).sort((a, b) => a - b);
    return expected.length === got.length && expected.every((v, i) => got[i] === v);
  }
  if (q.type === 'true_false') {
    return ans.kind === 'bool' && ans.value === (q.payload as TrueFalsePayload).correct;
  }
  if (q.type === 'short_answer') {
    if (ans.kind !== 'short_answer') return false;
    const p = q.payload as ShortAnswerPayload;
    const got = normStr(ans.text, {
      caseSensitive: p.case_sensitive,
      ignoreWhitespace: p.ignore_whitespace,
    });
    if (!got) return false;
    return p.answers.some(
      (a) =>
        normStr(a, {
          caseSensitive: p.case_sensitive,
          ignoreWhitespace: p.ignore_whitespace,
        }) === got
    );
  }
  if (q.type === 'numeric') {
    if (ans.kind !== 'numeric') return false;
    const p = q.payload as NumericPayload;
    const val = Number(ans.raw.trim());
    if (!Number.isFinite(val)) return false;
    const diff = Math.abs(val - p.expected);
    if (typeof p.tolerance === 'number' && Number.isFinite(p.tolerance)) {
      return diff <= Math.abs(p.tolerance) + 1e-9;
    }
    if (typeof p.tolerance_pct === 'number' && Number.isFinite(p.tolerance_pct)) {
      const bound = Math.abs(p.expected) * (Math.abs(p.tolerance_pct) / 100);
      return diff <= Math.max(bound, 1e-9);
    }
    return diff <= 1e-6;
  }
  if (q.type === 'cloze') {
    if (ans.kind !== 'cloze') return false;
    const p = q.payload as ClozePayload;
    return p.blanks.every((b, idx) => ans.slots[idx] !== null && ans.bank[ans.slots[idx]!] === b);
  }
  if (q.type === 'match_pairs') {
    if (ans.kind !== 'match') return false;
    const p = q.payload as MatchPairsPayload;
    const pickedRights = Object.values(ans.mapping);
    return (
      Object.keys(ans.mapping).length === p.pairs.length &&
      new Set(pickedRights).size === p.pairs.length &&
      p.pairs.every((pair, leftIdx) => {
        const pickedOrigIdx = ans.mapping[leftIdx];
        return pickedOrigIdx !== undefined && p.pairs[pickedOrigIdx]?.right === pair.right;
      })
    );
  }
  if (q.type === 'order_steps') {
    if (ans.kind !== 'order') return false;
    const p = q.payload as OrderStepsPayload;
    return (
      ans.selected.length === p.steps.length &&
      ans.selected.every((poolIdx, pos) => ans.pool[poolIdx]?.text === p.steps[pos])
    );
  }
  if (q.type === 'spot_bug') {
    if (ans.kind !== 'spot_bug') return false;
    const p = q.payload as SpotBugPayload;
    const expected = getExpectedBuggyLines(p);
    const picked =
      expected.length > 1
        ? Array.from(new Set(ans.lines || [])).sort((a, b) => a - b)
        : ans.line !== null
          ? [ans.line]
          : [];
    const linesMatch =
      picked.length === expected.length && expected.every((ln, idx) => picked[idx] === ln);
    const needsReason =
      Array.isArray(p.reasons) && p.reasons.length >= 2 && typeof p.correct_reason_index === 'number';
    return linesMatch && (!needsReason || ans.reason === p.correct_reason_index);
  }
  if (q.type === 'parsons') {
    if (ans.kind !== 'parsons') return false;
    const p = q.payload as ParsonsPayload;
    if (ans.selected.length !== p.lines.length) return false;
    return p.lines.every((exp, pos) => {
      const sel = ans.selected[pos];
      const lineObj = ans.pool[sel.poolIdx];
      return Boolean(lineObj) && lineObj.text === exp.text && sel.indent === exp.indent;
    });
  }
  if (q.type === 'trace_table') {
    if (ans.kind !== 'trace_table') return false;
    const p = q.payload as TraceTablePayload;
    for (let r = 0; r < p.rows.length; r++) {
      const given = new Set(p.rows[r].given || []);
      for (const col of p.columns) {
        if (given.has(col)) continue;
        const expected = normStr(p.rows[r].cells[col] ?? '');
        const got = normStr(ans.cells[`${r}|${col}`] ?? '');
        if (got !== expected) return false;
      }
    }
    return true;
  }
  if (q.type === 'classify') {
    if (ans.kind !== 'classify') return false;
    const p = q.payload as ClassifyPayload;
    return p.items.every((it, idx) => ans.placements[idx] === it.bucket);
  }
  if (q.type === 'complexity') {
    if (ans.kind !== 'complexity') return false;
    const p = q.payload as ComplexityPayload;
    const eq = (a?: string, b?: string) => normStr(a || '', { ignoreWhitespace: true }) === normStr(b || '', { ignoreWhitespace: true });
    if (!eq(ans.time_worst, p.time_worst)) return false;
    if (!eq(ans.space, p.space)) return false;
    if (p.time_best && !eq(ans.time_best, p.time_best)) return false;
    if (p.time_avg && !eq(ans.time_avg, p.time_avg)) return false;
    return true;
  }
  if (q.type === 'bit_builder') {
    if (ans.kind !== 'bit_builder') return false;
    const p = q.payload as BitBuilderPayload;
    const mask = p.bits === 32 ? 0xffffffff : (1 << p.bits) - 1;
    return ((ans.value >>> 0) & mask) === ((p.expected >>> 0) & mask);
  }
  if (q.type === 'code_cloze') {
    if (ans.kind !== 'code_cloze') return false;
    const p = q.payload as CodeClozePayload;
    return p.blanks.every(
      (b, idx) =>
        normStr(ans.values[idx] || '', { caseSensitive: true, ignoreWhitespace: true }) ===
        normStr(b, { caseSensitive: true, ignoreWhitespace: true })
    );
  }
  if (q.type === 'kata') {
    if (ans.kind !== 'kata') return false;
    if (typeof ans.selfPassed === 'boolean') return ans.selfPassed;
    const p = q.payload as KataPayload;
    return normStr(ans.code, { ignoreWhitespace: true }) === normStr(p.reference, { ignoreWhitespace: true });
  }
  if (q.type === 'vulkan_barrier') {
    if (ans.kind !== 'vulkan_barrier') return false;
    const p = q.payload as VulkanBarrierPayload;
    const stageOk =
      p.expected_src_stage.includes(ans.srcStage) &&
      p.expected_dst_stage.includes(ans.dstStage);
    const accessOk =
      p.expected_src_access.includes(ans.srcAccess) &&
      p.expected_dst_access.includes(ans.dstAccess);
    const layoutOk =
      !p.is_image ||
      ((!p.expected_old_layout || ans.oldLayout === p.expected_old_layout) &&
        (!p.expected_new_layout || ans.newLayout === p.expected_new_layout));
    return stageOk && accessOk && layoutOk;
  }
  if (q.type === 'graph_traverse') {
    if (ans.kind !== 'graph_traverse') return false;
    const p = q.payload as GraphTraversePayload;
    return (
      ans.order.length === p.expected_order.length &&
      p.expected_order.every((id, i) => ans.order[i] === id)
    );
  }
  if (q.type === 'vector_canvas') {
    if (ans.kind !== 'vector_canvas' || !ans.point) return false;
    const p = q.payload as VectorCanvasPayload;
    const tol = typeof p.tolerance === 'number' && p.tolerance >= 0 ? p.tolerance : 0.35;
    const dist = Math.hypot(ans.point[0] - p.expected[0], ans.point[1] - p.expected[1]);
    return dist <= tol;
  }
  if (q.type === 'shader_challenge') {
    if (ans.kind !== 'shader_challenge') return false;
    if (typeof ans.passed === 'boolean') return ans.passed;
    const p = q.payload as ShaderChallengePayload;
    return normStr(ans.code, { ignoreWhitespace: true }) === normStr(p.reference, { ignoreWhitespace: true });
  }
  if (q.type === 'hotspot') {
    if (ans.kind !== 'hotspot') return false;
    const p = q.payload as HotspotPayload;
    const exp = Array.from(new Set(p.correct_ids)).sort();
    const got = Array.from(new Set(ans.selectedIds)).sort();
    return exp.length === got.length && exp.every((id, i) => got[i] === id);
  }
  return false;
}

export function summarizeCorrectAnswer(q: EnrichedQuestion): string {
  if (q.type === 'mcq' || q.type === 'predict_output' || q.type === 'code_review') {
    const p = q.payload as McqPayload | PredictOutputPayload | CodeReviewPayload;
    return p.options[p.correct_index] || '';
  }
  if (q.type === 'multi_mcq') {
    const p = q.payload as MultiMcqPayload;
    return p.correct_indices.map((i) => p.options[i]).filter(Boolean).join('; ');
  }
  if (q.type === 'true_false') return (q.payload as TrueFalsePayload).correct ? 'True' : 'False';
  if (q.type === 'short_answer') return (q.payload as ShortAnswerPayload).answers[0] || '';
  if (q.type === 'numeric') {
    const p = q.payload as NumericPayload;
    return `${p.expected}${p.unit ? ` ${p.unit}` : ''}`;
  }
  if (q.type === 'cloze') return (q.payload as ClozePayload).blanks.join(', ');
  if (q.type === 'order_steps') return (q.payload as OrderStepsPayload).steps.join(' -> ');
  if (q.type === 'match_pairs') {
    return (q.payload as MatchPairsPayload).pairs.map((p) => `${p.left} = ${p.right}`).join('; ');
  }
  if (q.type === 'spot_bug') {
    const p = q.payload as SpotBugPayload;
    const lines = getExpectedBuggyLines(p);
    const reason =
      p.reasons && typeof p.correct_reason_index === 'number'
        ? ` (${p.reasons[p.correct_reason_index]})`
        : '';
    const fix = p.fixed_line ? ` | Fix: ${p.fixed_line}` : '';
    return `Line${lines.length > 1 ? 's' : ''} ${lines.join(', ')}${reason}${fix}`;
  }
  if (q.type === 'parsons') {
    const p = q.payload as ParsonsPayload;
    return p.lines.map((l) => `${'  '.repeat(l.indent)}${l.text}`).join(' ; ');
  }
  if (q.type === 'trace_table') {
    const p = q.payload as TraceTablePayload;
    return p.rows
      .map((r) => `${r.label}: ${p.columns.map((c) => `${c}=${r.cells[c] ?? ''}`).join(', ')}`)
      .join(' | ');
  }
  if (q.type === 'classify') {
    const p = q.payload as ClassifyPayload;
    return p.items.map((it) => `${it.text} -> ${p.buckets[it.bucket] || ''}`).join('; ');
  }
  if (q.type === 'complexity') {
    const p = q.payload as ComplexityPayload;
    const parts = [`Time (worst): ${p.time_worst}`, `Space: ${p.space}`];
    if (p.time_best) parts.unshift(`Best: ${p.time_best}`);
    if (p.time_avg) parts.splice(p.time_best ? 1 : 0, 0, `Avg: ${p.time_avg}`);
    return parts.join(' · ');
  }
  if (q.type === 'bit_builder') {
    const p = q.payload as BitBuilderPayload;
    const u = p.expected >>> 0;
    return `0b${u.toString(2).padStart(p.bits, '0')} (0x${u.toString(16).toUpperCase().padStart(p.bits / 4, '0')})`;
  }
  if (q.type === 'code_cloze') {
    return (q.payload as CodeClozePayload).blanks.join(', ');
  }
  if (q.type === 'kata') {
    return (q.payload as KataPayload).reference.split('\n')[0] || 'See reference solution';
  }
  if (q.type === 'vulkan_barrier') {
    const p = q.payload as VulkanBarrierPayload;
    const layout = p.is_image && p.expected_old_layout && p.expected_new_layout
      ? ` | ${p.expected_old_layout} -> ${p.expected_new_layout}`
      : '';
    return `${p.expected_src_stage[0]} (${p.expected_src_access[0]}) -> ${p.expected_dst_stage[0]} (${p.expected_dst_access[0]})${layout}`;
  }
  if (q.type === 'graph_traverse') {
    return (q.payload as GraphTraversePayload).expected_order.join(' -> ');
  }
  if (q.type === 'vector_canvas') {
    const p = q.payload as VectorCanvasPayload;
    return `(${p.expected[0]}, ${p.expected[1]})`;
  }
  if (q.type === 'shader_challenge') {
    return 'Matches target WebGL2 shader output';
  }
  if (q.type === 'hotspot') {
    const p = q.payload as HotspotPayload;
    const byId = new Map(p.regions.map((r) => [r.id, r.label || r.id]));
    return p.correct_ids.map((id) => byId.get(id) || id).join(', ');
  }
  return '';
}

export interface UnitBreakdownRow {
  unitTitle: string;
  correct: number;
  total: number;
  pct: number;
}

export interface MockExamGradeResult {
  correct: number;
  total: number;
  pct: number;
  passed: boolean;
  perQuestion: Array<{ question: EnrichedQuestion; answer: ExamAnswer | undefined; correct: boolean }>;
  byUnit: UnitBreakdownRow[];
}

export function gradeMockExam(
  questions: EnrichedQuestion[],
  answers: Record<string, ExamAnswer>,
  passThresholdPct = 70
): MockExamGradeResult {
  const unitMap = new Map<string, { unitTitle: string; correct: number; total: number }>();
  const perQuestion = questions.map((q) => {
    const answer = answers[q.id];
    const correct = gradeQuestion(q, answer);
    const u = unitMap.get(q.unitTitle) || { unitTitle: q.unitTitle, correct: 0, total: 0 };
    u.total += 1;
    if (correct) u.correct += 1;
    unitMap.set(q.unitTitle, u);
    return { question: q, answer, correct };
  });

  const correct = perQuestion.filter((r) => r.correct).length;
  const total = questions.length;
  const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
  const byUnit: UnitBreakdownRow[] = Array.from(unitMap.values())
    .map((u) => ({ ...u, pct: u.total > 0 ? Math.round((u.correct / u.total) * 100) : 0 }))
    .sort((a, b) => a.pct - b.pct);

  return {
    correct,
    total,
    pct,
    passed: pct >= passThresholdPct,
    perQuestion,
    byUnit,
  };
}
