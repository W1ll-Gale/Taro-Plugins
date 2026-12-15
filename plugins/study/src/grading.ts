import type {
  ClozePayload,
  EnrichedQuestion,
  MatchPairsPayload,
  McqPayload,
  OrderStepsPayload,
  PredictOutputPayload,
  SpotBugPayload,
  TrueFalsePayload,
} from './types';

export type ExamAnswer =
  | { kind: 'option'; index: number }
  | { kind: 'bool'; value: boolean }
  | { kind: 'cloze'; slots: Array<number | null>; bank: string[] }
  | { kind: 'match'; mapping: Record<number, number>; rightOrder: Array<{ origIdx: number; text: string }> }
  | { kind: 'order'; selected: number[]; pool: Array<{ origIdx: number; text: string }> }
  | { kind: 'spot_bug'; line: number | null; reason: number | null };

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

export function isAnswerComplete(q: EnrichedQuestion, ans: ExamAnswer | undefined): boolean {
  if (!ans) return false;
  if (ans.kind === 'option' || ans.kind === 'bool') return true;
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
    const needsReason =
      Array.isArray(p.reasons) && p.reasons.length >= 2 && typeof p.correct_reason_index === 'number';
    return ans.line !== null && (!needsReason || ans.reason !== null);
  }
  return false;
}

export function gradeQuestion(q: EnrichedQuestion, ans: ExamAnswer | undefined): boolean {
  if (!ans) return false;
  if (q.type === 'mcq' || q.type === 'predict_output') {
    return ans.kind === 'option' && ans.index === (q.payload as McqPayload | PredictOutputPayload).correct_index;
  }
  if (q.type === 'true_false') {
    return ans.kind === 'bool' && ans.value === (q.payload as TrueFalsePayload).correct;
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
    const needsReason =
      Array.isArray(p.reasons) && p.reasons.length >= 2 && typeof p.correct_reason_index === 'number';
    return ans.line === p.buggy_line && (!needsReason || ans.reason === p.correct_reason_index);
  }
  return false;
}

export function summarizeCorrectAnswer(q: EnrichedQuestion): string {
  if (q.type === 'mcq' || q.type === 'predict_output') {
    const p = q.payload as McqPayload | PredictOutputPayload;
    return p.options[p.correct_index] || '';
  }
  if (q.type === 'true_false') return (q.payload as TrueFalsePayload).correct ? 'True' : 'False';
  if (q.type === 'cloze') return (q.payload as ClozePayload).blanks.join(', ');
  if (q.type === 'order_steps') return (q.payload as OrderStepsPayload).steps.join(' -> ');
  if (q.type === 'match_pairs') {
    return (q.payload as MatchPairsPayload).pairs.map((p) => `${p.left} = ${p.right}`).join('; ');
  }
  const p = q.payload as SpotBugPayload;
  const reason =
    p.reasons && typeof p.correct_reason_index === 'number'
      ? ` (${p.reasons[p.correct_reason_index]})`
      : '';
  return `Line ${p.buggy_line}${reason}`;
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
