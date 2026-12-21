import type { TaroPluginSdk } from '../../../sdk/index';
import type {
  BitBuilderPayload,
  ClassifyPayload,
  ClozePayload,
  CodeClozePayload,
  CodeReviewPayload,
  ComplexityPayload,
  EnrichedFlashcard,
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
  ReviewRating,
  ShaderChallengePayload,
  ShortAnswerPayload,
  SpotBugPayload,
  StudyGlossaryTerm,
  StudyLesson,
  StudyMockExamRecord,
  StudyModule,
  StudyProfile,
  StudyProgress,
  TraceTablePayload,
  TrueFalsePayload,
  VectorCanvasPayload,
  VulkanBarrierPayload,
} from './types';
import {
  ExamAnswer,
  formatSeconds,
  getExpectedBuggyLines,
  gradeMockExam,
  gradeQuestion,
  isAnswerComplete,
  MockExamGradeResult,
  QUESTION_TYPE_LABELS,
  shuffle,
  STANDARD_BIG_O_CHOICES,
  summarizeCorrectAnswer,
} from './grading';
import { escapeHtml, highlightCode, renderRichHtml } from './rich';
import { mountCodeEditor, renderLineDiffHtml } from './codeEditor';
import {
  buildDiagram2dSvgContent,
  compareShaderSamples,
  mountQuestionVisual,
  runWebGL2FragmentShader,
} from './visualLearning';
import { soundEngine } from './sound';
import {
  animateCountUp,
  celebrate,
  comboMilestoneLabel,
  computeLessonTierUps,
  isComboMilestone,
  type LessonTierUp,
  showComboToast,
  showFloatingXp,
  snapshotLessonTiers,
  TIER_LABELS,
} from './juice';
import {
  buildMasteryPromotionBatch,
  computeGuessNext,
  computeLevelFromXp,
  computeSm2Next,
  createEmptyProgress,
  formatIntervalPreview,
  getComboMultiplier,
  getDifficultyXpMultiplier,
  getReviewValue,
  getTodayLocalDateStr,
  isItemLeech,
  parseFlashcardCloze,
  resolveFlashcardMasteryOptions,
  resolveQuestionMasteryOptions,
} from './srs';

export interface LessonNotesEntry {
  title: string;
  summary_md?: string;
  glossary?: StudyGlossaryTerm[];
}

export interface SessionSaveCallbacks {
  onRecordReview: (opts: {
    progressUpdates: Record<string, StudyProgress>;
    xpEarned: number;
    answeredCount: number;
    correctCount: number;
    sessionCompleted: boolean;
    maxCombo: number;
    questionOutcomes?: Array<{ type: string; tags: string[]; correct: boolean }>;
    examRecord?: StudyMockExamRecord;
  }) => Promise<void>;
  onUpdateItemMeta: (
    itemId: string,
    itemType: 'flashcard' | 'question',
    patch: { bookmarked?: boolean; user_note?: string | null; suspended?: boolean; buried_until?: string | null }
  ) => Promise<void>;
  onLogStudyMinutes?: (minutes: number) => Promise<void>;
  onQuickEditQuestion?: (unitId: string, lessonId: string) => void;
  onClose: () => void;
}

function speakTextOffline(text: string) {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/[`*_#[\]()]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    const utt = new SpeechSynthesisUtterance(cleaned);
    utt.rate = 1.0;
    window.speechSynthesis.speak(utt);
  } catch {}
}

function createInitialAnswer(q: EnrichedQuestion): ExamAnswer | undefined {
  if (q.type === 'multi_mcq') {
    return { kind: 'multi_option', indices: [] };
  }
  if (q.type === 'short_answer') {
    return { kind: 'short_answer', text: '' };
  }
  if (q.type === 'numeric') {
    return { kind: 'numeric', raw: '' };
  }
  if (q.type === 'cloze') {
    const p = q.payload as ClozePayload;
    return { kind: 'cloze', slots: p.blanks.map(() => null), bank: shuffle(p.word_bank) };
  }
  if (q.type === 'match_pairs') {
    const p = q.payload as MatchPairsPayload;
    const rightOrder = shuffle(p.pairs.map((pair, origIdx) => ({ origIdx, text: pair.right })));
    return { kind: 'match', mapping: {}, rightOrder };
  }
  if (q.type === 'order_steps') {
    const p = q.payload as OrderStepsPayload;
    const pool = shuffle(p.steps.map((text, origIdx) => ({ origIdx, text })));
    return { kind: 'order', selected: [], pool };
  }
  if (q.type === 'spot_bug') {
    return { kind: 'spot_bug', line: null, lines: [], reason: null };
  }
  if (q.type === 'parsons') {
    const p = q.payload as ParsonsPayload;
    const pool = shuffle([
      ...p.lines.map((l) => ({ text: l.text, isDistractor: false })),
      ...(p.distractors || []).map((d) => ({ text: d, isDistractor: true })),
    ]);
    return { kind: 'parsons', selected: [], pool };
  }
  if (q.type === 'trace_table') {
    return { kind: 'trace_table', cells: {} };
  }
  if (q.type === 'classify') {
    return { kind: 'classify', placements: {} };
  }
  if (q.type === 'complexity') {
    return { kind: 'complexity', time_worst: '', space: '', time_best: '', time_avg: '' };
  }
  if (q.type === 'bit_builder') {
    const p = q.payload as BitBuilderPayload;
    return { kind: 'bit_builder', value: (p.initial || 0) >>> 0 };
  }
  if (q.type === 'code_cloze') {
    const p = q.payload as CodeClozePayload;
    return { kind: 'code_cloze', values: p.blanks.map(() => '') };
  }
  if (q.type === 'kata') {
    const p = q.payload as KataPayload;
    return { kind: 'kata', code: p.starter || '' };
  }
  if (q.type === 'vulkan_barrier') {
    return {
      kind: 'vulkan_barrier',
      srcStage: 'NONE',
      srcAccess: 'NONE',
      dstStage: 'NONE',
      dstAccess: 'NONE',
      oldLayout: 'UNDEFINED',
      newLayout: 'GENERAL',
    };
  }
  if (q.type === 'graph_traverse') {
    return { kind: 'graph_traverse', order: [] };
  }
  if (q.type === 'vector_canvas') {
    return { kind: 'vector_canvas', point: null };
  }
  if (q.type === 'shader_challenge') {
    const p = q.payload as ShaderChallengePayload;
    return { kind: 'shader_challenge', code: p.starter || '' };
  }
  if (q.type === 'hotspot') {
    return { kind: 'hotspot', selectedIds: [] };
  }
  return undefined;
}

function renderQuestionInteractive(
  container: HTMLElement,
  q: EnrichedQuestion,
  ans: ExamAnswer | undefined,
  glossary: StudyGlossaryTerm[],
  opts: {
    locked: boolean;
    showTruth?: boolean;
    onChange: (next: ExamAnswer) => void;
  }
) {
  const rich = (md: string, inline = true) => renderRichHtml(md, { inline, glossary });
  const payload = q.payload as any;

  let html = `<div class="study-q-prompt">${rich(payload.prompt || '', false)}</div>`;
  if (payload.visual) {
    html += `<div data-q-visual></div>`;
  }

  if (
    (q.type === 'mcq' ||
      q.type === 'multi_mcq' ||
      q.type === 'predict_output' ||
      q.type === 'true_false' ||
      q.type === 'short_answer' ||
      q.type === 'numeric' ||
      q.type === 'complexity') &&
    payload.code
  ) {
    const lang = payload.code_lang || '';
    html += `<div class="study-code-block">${
      lang ? `<div class="study-code-lang">${escapeHtml(lang)}</div>` : ''
    }<pre><code class="hljs">${highlightCode(payload.code, lang)}</code></pre></div>`;
  }

  if (q.type === 'code_review') {
    const p = q.payload as CodeReviewPayload;
    const diffLines = p.diff.split('\n');
    html += `<div class="study-diff-block">${diffLines
      .map((line) => {
        const cls = line.startsWith('+') ? 'is-add' : line.startsWith('-') ? 'is-del' : 'is-ctx';
        return `<div class="study-diff-line ${cls}"><code>${escapeHtml(line || ' ')}</code></div>`;
      })
      .join('')}</div>`;
  }

  if (q.type === 'mcq' || q.type === 'predict_output' || q.type === 'code_review') {
    const p = q.payload as McqPayload | PredictOutputPayload | CodeReviewPayload;
    const picked = ans?.kind === 'option' ? ans.index : -1;
    html += `<div class="study-options-list">`;
    p.options.forEach((opt, idx) => {
      let cls = 'study-opt-btn';
      if (picked === idx) cls += ' is-selected';
      if (opts.showTruth) {
        if (idx === p.correct_index) cls += ' is-correct';
        else if (picked === idx && idx !== p.correct_index) cls += ' is-wrong';
      }
      html += `<button type="button" class="${cls}" data-opt-idx="${idx}" ${opts.locked ? 'disabled' : ''}>
        <span class="study-opt-key">${idx + 1}</span>
        <span class="study-opt-text">${rich(opt, true)}</span>
      </button>`;
    });
    html += `</div>`;
  } else if (q.type === 'multi_mcq') {
    const p = q.payload as MultiMcqPayload;
    const picked = new Set(ans?.kind === 'multi_option' ? ans.indices : []);
    const correctSet = new Set(p.correct_indices);
    html += `<div class="study-match-hint taro-muted">Select all options that apply (${p.correct_indices.length} correct).</div>`;
    html += `<div class="study-options-list">`;
    p.options.forEach((opt, idx) => {
      let cls = 'study-opt-btn';
      if (picked.has(idx)) cls += ' is-selected';
      if (opts.showTruth) {
        if (correctSet.has(idx)) cls += ' is-correct';
        else if (picked.has(idx) && !correctSet.has(idx)) cls += ' is-wrong';
      }
      html += `<button type="button" class="${cls}" data-multi-idx="${idx}" ${opts.locked ? 'disabled' : ''}>
        <span class="study-opt-key">${picked.has(idx) ? '✓' : idx + 1}</span>
        <span class="study-opt-text">${rich(opt, true)}</span>
      </button>`;
    });
    html += `</div>`;
  } else if (q.type === 'short_answer') {
    const p = q.payload as ShortAnswerPayload;
    const val = ans?.kind === 'short_answer' ? ans.text : '';
    html += `<div class="study-short-wrap">
      <input type="text" class="taro-input study-short-input" placeholder="${escapeHtml(p.placeholder || 'Type your answer...')}" value="${escapeHtml(val)}" data-short-inp ${opts.locked ? 'disabled' : ''} />
      ${opts.showTruth ? `<div class="taro-muted" style="font-size:12px;margin-top:6px">Accepted: <code>${escapeHtml(p.answers.join(' / '))}</code></div>` : ''}
    </div>`;
  } else if (q.type === 'numeric') {
    const p = q.payload as NumericPayload;
    const val = ans?.kind === 'numeric' ? ans.raw : '';
    html += `<div class="study-numeric-wrap">
      <input type="text" inputmode="decimal" class="taro-input study-short-input" placeholder="Enter a number..." value="${escapeHtml(val)}" data-num-inp ${opts.locked ? 'disabled' : ''} />
      ${p.unit ? `<span class="study-pill">${escapeHtml(p.unit)}</span>` : ''}
    </div>`;
    if (opts.showTruth) {
      const tol =
        typeof p.tolerance === 'number' && p.tolerance > 0
          ? ` (±${p.tolerance})`
          : typeof p.tolerance_pct === 'number' && p.tolerance_pct > 0
            ? ` (±${p.tolerance_pct}%)`
            : '';
      html += `<div class="taro-muted" style="font-size:12px;margin-top:6px">Expected: <strong>${p.expected}${p.unit ? ` ${escapeHtml(p.unit)}` : ''}</strong>${tol}</div>`;
    }
  } else if (q.type === 'true_false') {
    const p = q.payload as TrueFalsePayload;
    const picked = ans?.kind === 'bool' ? ans.value : null;
    const choices: Array<{ label: string; val: boolean; key: string }> = [
      { label: 'True', val: true, key: '1' },
      { label: 'False', val: false, key: '2' },
    ];
    html += `<div class="study-tf-grid">`;
    for (const c of choices) {
      let cls = 'study-opt-btn';
      if (picked === c.val) cls += ' is-selected';
      if (opts.showTruth) {
        if (c.val === p.correct) cls += ' is-correct';
        else if (picked === c.val && c.val !== p.correct) cls += ' is-wrong';
      }
      html += `<button type="button" class="${cls}" data-bool="${c.val ? '1' : '0'}" ${opts.locked ? 'disabled' : ''}>
        <span class="study-opt-key">${c.key}</span>
        <span class="study-opt-text">${c.label}</span>
      </button>`;
    }
    html += `</div>`;
  } else if (q.type === 'cloze') {
    const p = q.payload as ClozePayload;
    const state =
      ans?.kind === 'cloze'
        ? ans
        : { kind: 'cloze' as const, slots: p.blanks.map(() => null), bank: p.word_bank };
    const usedBankIdx = new Set(state.slots.filter((s): s is number => s !== null));

    const renderedTemplate = escapeHtml(p.template).replace(/\{\{(\d+)\}\}/g, (_, numStr) => {
      const slotIdx = Number(numStr);
      const bankIdx = state.slots[slotIdx] ?? null;
      const word = bankIdx !== null ? state.bank[bankIdx] : null;
      let cls = 'study-cloze-slot';
      if (word) cls += ' is-filled';
      if (opts.showTruth) {
        cls += word === p.blanks[slotIdx] ? ' is-correct' : ' is-wrong';
      }
      return `<button type="button" class="${cls}" data-cloze-slot="${slotIdx}" ${opts.locked ? 'disabled' : ''}>${
        word ? escapeHtml(word) : `blank ${slotIdx + 1}`
      }</button>`;
    });

    html += `<div class="study-cloze-box${p.code_lang ? ' is-mono' : ''}">${renderedTemplate}</div>`;
    html += `<div class="study-word-bank">`;
    state.bank.forEach((word, bIdx) => {
      const used = usedBankIdx.has(bIdx);
      html += `<button type="button" class="study-chip-btn${used ? ' is-used' : ''}" data-bank-idx="${bIdx}" ${
        opts.locked || used ? 'disabled' : ''
      }>${escapeHtml(word)}</button>`;
    });
    html += `</div>`;
  } else if (q.type === 'match_pairs') {
    const p = q.payload as MatchPairsPayload;
    const state =
      ans?.kind === 'match'
        ? ans
        : {
            kind: 'match' as const,
            mapping: {},
            rightOrder: p.pairs.map((pair, origIdx) => ({ origIdx, text: pair.right })),
          };
    const activeLeft = (container as any).__matchActiveLeft ?? null;
    const matchedRights = new Map<number, number>();
    for (const [lStr, rOrig] of Object.entries(state.mapping)) {
      matchedRights.set(rOrig, Number(lStr));
    }

    const pairColors = ['#8A52F7', '#2E97F5', '#1FBB74', '#FF4785', '#FFB700', '#FA5130', '#5765F5'];
    html += `<div class="study-match-hint taro-muted">Select an item on the left, then its match on the right. Tap a paired item to clear it.</div>`;
    html += `<div class="study-match-grid">`;
    html += `<div class="study-match-col">`;
    p.pairs.forEach((pair, lIdx) => {
      const pairedRightOrig = state.mapping[lIdx];
      const isPaired = pairedRightOrig !== undefined;
      const pColor = pairColors[lIdx % pairColors.length];
      let cls = 'study-match-btn';
      if (activeLeft === lIdx) cls += ' is-selected';
      if (isPaired) cls += ' is-paired';
      if (opts.showTruth && isPaired) {
        cls += p.pairs[pairedRightOrig]?.right === pair.right ? ' is-correct' : ' is-wrong';
      }
      const badge = isPaired
        ? `<span class="study-match-badge is-filled" style="background:${pColor};border-color:${pColor};color:#fff">${lIdx + 1}</span>`
        : `<span class="study-match-badge is-empty">${lIdx + 1}</span>`;
      html += `<button type="button" class="${cls}" data-match-left="${lIdx}" ${opts.locked ? 'disabled' : ''}>
        ${badge}<span class="study-match-text">${rich(pair.left, true)}</span>
      </button>`;
    });
    html += `</div><div class="study-match-col">`;
    state.rightOrder.forEach((rItem) => {
      const ownerLeft = matchedRights.get(rItem.origIdx);
      const isPaired = ownerLeft !== undefined;
      const pColor = isPaired ? pairColors[ownerLeft % pairColors.length] : '';
      let cls = 'study-match-btn';
      if (isPaired) cls += ' is-paired';
      if (opts.showTruth && isPaired) {
        cls += p.pairs[ownerLeft]?.right === rItem.text ? ' is-correct' : ' is-wrong';
      }
      const badge = isPaired
        ? `<span class="study-match-badge is-filled" style="background:${pColor};border-color:${pColor};color:#fff">${ownerLeft + 1}</span>`
        : `<span class="study-match-badge is-empty">·</span>`;
      html += `<button type="button" class="${cls}" data-match-right="${rItem.origIdx}" ${opts.locked ? 'disabled' : ''}>
        ${badge}<span class="study-match-text">${rich(rItem.text, true)}</span>
      </button>`;
    });
    html += `</div></div>`;
  } else if (q.type === 'order_steps') {
    const p = q.payload as OrderStepsPayload;
    const state =
      ans?.kind === 'order'
        ? ans
        : { kind: 'order' as const, selected: [], pool: p.steps.map((text, origIdx) => ({ origIdx, text })) };
    const pickedSet = new Set(state.selected);

    html += `<div class="study-order-zone">`;
    html += `<div class="study-order-label taro-muted">Your order (${state.selected.length}/${p.steps.length})</div>`;
    if (state.selected.length === 0) {
      html += `<div class="study-order-empty taro-muted">Tap steps below in sequence from first to last.</div>`;
    } else {
      html += `<div class="study-order-list">`;
      state.selected.forEach((poolIdx, pos) => {
        const stepText = state.pool[poolIdx]?.text || '';
        let cls = 'study-order-item is-picked';
        if (opts.showTruth) {
          cls += stepText === p.steps[pos] ? ' is-correct' : ' is-wrong';
        }
        html += `<button type="button" class="${cls}" data-order-remove="${pos}" ${opts.locked ? 'disabled' : ''}>
          <span class="study-opt-key">${pos + 1}</span>
          <span class="study-opt-text">${rich(stepText, true)}</span>
        </button>`;
      });
      html += `</div>`;
    }
    html += `</div><div class="study-order-pool">`;
    state.pool.forEach((entry, poolIdx) => {
      if (pickedSet.has(poolIdx)) return;
      html += `<button type="button" class="study-order-item" data-order-add="${poolIdx}" ${opts.locked ? 'disabled' : ''}>
        <span class="study-opt-text">${rich(entry.text, true)}</span>
      </button>`;
    });
    html += `</div>`;
  } else if (q.type === 'spot_bug') {
    const p = q.payload as SpotBugPayload;
    const expectedLines = getExpectedBuggyLines(p);
    const isMulti = expectedLines.length > 1;
    const expectedSet = new Set(expectedLines);
    const state = ans?.kind === 'spot_bug' ? ans : { kind: 'spot_bug' as const, line: null, lines: [], reason: null };
    const pickedSet = new Set(isMulti ? state.lines || [] : state.line !== null ? [state.line] : []);
    const lines = p.code.split('\n');
    const lang = p.code_lang || '';

    if (isMulti) {
      html += `<div class="study-match-hint taro-muted">Select all ${expectedLines.length} buggy lines (${pickedSet.size}/${expectedLines.length} selected).</div>`;
    }
    html += `<div class="study-spot-code">`;
    lines.forEach((lineText, idx) => {
      const lineNo = idx + 1;
      let cls = 'study-code-line-btn';
      if (pickedSet.has(lineNo)) cls += ' is-selected';
      if (opts.showTruth) {
        if (expectedSet.has(lineNo)) cls += ' is-correct';
        else if (pickedSet.has(lineNo) && !expectedSet.has(lineNo)) cls += ' is-wrong';
      }
      html += `<button type="button" class="${cls}" data-bug-line="${lineNo}" ${opts.locked ? 'disabled' : ''}>
        <span class="study-line-no">${lineNo}</span>
        <code class="study-line-code hljs">${highlightCode(lineText || ' ', lang)}</code>
      </button>`;
    });
    html += `</div>`;

    if (opts.showTruth && p.fixed_line) {
      html += `<div class="study-valid-box" style="margin-top:8px"><strong>Fixed line:</strong> <code>${escapeHtml(p.fixed_line)}</code></div>`;
    }

    if (Array.isArray(p.reasons) && p.reasons.length >= 2 && typeof p.correct_reason_index === 'number') {
      html += `<div class="study-reason-heading">Why is that line buggy?</div><div class="study-options-list">`;
      p.reasons.forEach((reasonText, rIdx) => {
        let cls = 'study-opt-btn';
        if (state.reason === rIdx) cls += ' is-selected';
        if (opts.showTruth) {
          if (rIdx === p.correct_reason_index) cls += ' is-correct';
          else if (state.reason === rIdx && rIdx !== p.correct_reason_index) cls += ' is-wrong';
        }
        html += `<button type="button" class="${cls}" data-bug-reason="${rIdx}" ${opts.locked ? 'disabled' : ''}>
          <span class="study-opt-key">${rIdx + 1}</span>
          <span class="study-opt-text">${rich(reasonText, true)}</span>
        </button>`;
      });
      html += `</div>`;
    }
  } else if (q.type === 'parsons') {
    const p = q.payload as ParsonsPayload;
    const state =
      ans?.kind === 'parsons'
        ? ans
        : { kind: 'parsons' as const, selected: [], pool: p.lines.map((l) => ({ text: l.text })) };
    const usedSet = new Set(state.selected.map((s) => s.poolIdx));
    const lang = p.code_lang || '';

    html += `<div class="study-order-zone">
      <div class="study-order-label taro-muted">Your code (${state.selected.length}/${p.lines.length} lines)${p.distractors?.length ? ' · Leave distractors unused' : ''}</div>`;
    if (state.selected.length === 0) {
      html += `<div class="study-order-empty taro-muted">Tap code lines below in order, then adjust indentation with ← / →.</div>`;
    } else {
      html += `<div class="study-order-list">`;
      state.selected.forEach((sel, pos) => {
        const text = state.pool[sel.poolIdx]?.text || '';
        const exp = p.lines[pos];
        let cls = 'study-parsons-row is-picked';
        if (opts.showTruth && exp) {
          cls += text === exp.text && sel.indent === exp.indent ? ' is-correct' : ' is-wrong';
        }
        html += `<div class="${cls}">
          <div class="study-parsons-code" style="padding-left:${sel.indent * 18}px">
            <code class="hljs">${highlightCode(text, lang)}</code>
          </div>
          <div class="study-parsons-ctrls">
            <button type="button" class="taro-btn" data-parsons-indent="${pos}|-1" ${opts.locked || sel.indent <= 0 ? 'disabled' : ''} title="Outdent">←</button>
            <button type="button" class="taro-btn" data-parsons-indent="${pos}|1" ${opts.locked || sel.indent >= 4 ? 'disabled' : ''} title="Indent">→</button>
            <button type="button" class="taro-btn" data-parsons-rm="${pos}" ${opts.locked ? 'disabled' : ''} title="Remove line">×</button>
          </div>
        </div>`;
      });
      html += `</div>`;
    }
    html += `</div><div class="study-order-pool">`;
    state.pool.forEach((entry, poolIdx) => {
      if (usedSet.has(poolIdx)) return;
      html += `<button type="button" class="study-order-item" data-parsons-add="${poolIdx}" ${opts.locked ? 'disabled' : ''}>
        <code class="hljs">${highlightCode(entry.text, lang)}</code>
      </button>`;
    });
    html += `</div>`;
  } else if (q.type === 'trace_table') {
    const p = q.payload as TraceTablePayload;
    const state = ans?.kind === 'trace_table' ? ans : { kind: 'trace_table' as const, cells: {} };
    const lang = p.code_lang || '';
    html += `<div class="study-code-block">${
      lang ? `<div class="study-code-lang">${escapeHtml(lang)}</div>` : ''
    }<pre><code class="hljs">${highlightCode(p.code, lang)}</code></pre></div>`;
    html += `<div class="study-glossary-table-wrap"><table class="study-trace-table">
      <thead><tr><th>Step</th>${p.columns.map((c) => `<th><code>${escapeHtml(c)}</code></th>`).join('')}</tr></thead>
      <tbody>
        ${p.rows
          .map((row, rIdx) => {
            const given = new Set(row.given || []);
            return `<tr>
              <td class="study-trace-lbl">${escapeHtml(row.label)}</td>
              ${p.columns
                .map((col) => {
                  const key = `${rIdx}|${col}`;
                  if (given.has(col)) {
                    return `<td class="study-trace-given"><code>${escapeHtml(row.cells[col] ?? '')}</code></td>`;
                  }
                  const val = state.cells[key] ?? '';
                  const expected = row.cells[col] ?? '';
                  const ok = val.trim().toLowerCase() === expected.trim().toLowerCase();
                  const cls = opts.showTruth ? (ok ? ' is-correct' : ' is-wrong') : '';
                  return `<td><input type="text" class="taro-input study-trace-inp${cls}" value="${escapeHtml(val)}" data-trace-cell="${escapeHtml(key)}" ${opts.locked ? 'disabled' : ''} />${
                    opts.showTruth && !ok ? `<div class="study-trace-ans">${escapeHtml(expected)}</div>` : ''
                  }</td>`;
                })
                .join('')}
            </tr>`;
          })
          .join('')}
      </tbody>
    </table></div>`;
  } else if (q.type === 'classify') {
    const p = q.payload as ClassifyPayload;
    const state = ans?.kind === 'classify' ? ans : { kind: 'classify' as const, placements: {} };
    const activeItem: number | null = (container as any).__classifyActiveItem ?? null;
    const bucketColors = ['#8A52F7', '#2E97F5', '#1FBB74', '#FFB700', '#FF4785', '#FA5130'];

    html += `<div class="study-match-hint taro-muted">Tap an item below, then tap the category bucket it belongs to.</div>`;
    html += `<div class="study-classify-buckets">`;
    p.buckets.forEach((bName, bIdx) => {
      const bCol = bucketColors[bIdx % bucketColors.length];
      const placedIndices = p.items
        .map((_, idx) => idx)
        .filter((idx) => state.placements[idx] === bIdx);
      html += `<div class="study-classify-bucket" style="border-top:3px solid ${bCol}" data-classify-bucket="${bIdx}">
        <div class="study-classify-bucket-head">${escapeHtml(bName)} (${placedIndices.length})</div>
        <div class="study-classify-bucket-items">
          ${placedIndices
            .map((idx) => {
              const it = p.items[idx];
              let cls = 'study-chip-btn is-placed';
              if (opts.showTruth) cls += it.bucket === bIdx ? ' is-correct' : ' is-wrong';
              return `<button type="button" class="${cls}" data-classify-unplace="${idx}" ${opts.locked ? 'disabled' : ''}>${escapeHtml(it.text)}</button>`;
            })
            .join('')}
        </div>
      </div>`;
    });
    html += `</div><div class="study-classify-pool">`;
    p.items.forEach((it, idx) => {
      if (state.placements[idx] !== undefined) return;
      html += `<button type="button" class="study-chip-btn${activeItem === idx ? ' is-selected' : ''}" data-classify-item="${idx}" ${opts.locked ? 'disabled' : ''}>
        ${escapeHtml(it.text)}${it.code ? ` <code>${escapeHtml(it.code)}</code>` : ''}
      </button>`;
    });
    html += `</div>`;
  } else if (q.type === 'complexity') {
    const p = q.payload as ComplexityPayload;
    const state =
      ans?.kind === 'complexity'
        ? ans
        : { kind: 'complexity' as const, time_worst: '', space: '', time_best: '', time_avg: '' };
    const choices = Array.from(
      new Set([
        ...(p.choices || STANDARD_BIG_O_CHOICES),
        p.time_worst,
        p.space,
        ...(p.time_best ? [p.time_best] : []),
        ...(p.time_avg ? [p.time_avg] : []),
      ])
    );
    const renderRow = (field: 'time_best' | 'time_avg' | 'time_worst' | 'space', label: string, expected: string) => {
      const picked = state[field] || '';
      return `<div class="study-complexity-group">
        <div class="study-section-label">${label}</div>
        <div class="study-word-bank">
          ${choices
            .map((ch) => {
              let cls = 'study-chip-btn';
              if (picked === ch) cls += ' is-selected';
              if (opts.showTruth) {
                if (ch === expected) cls += ' is-correct';
                else if (picked === ch && ch !== expected) cls += ' is-wrong';
              }
              return `<button type="button" class="${cls}" data-cplx="${field}|${escapeHtml(ch)}" ${opts.locked ? 'disabled' : ''}>${escapeHtml(ch)}</button>`;
            })
            .join('')}
        </div>
      </div>`;
    };
    if (p.time_best) html += renderRow('time_best', 'Best-case time', p.time_best);
    if (p.time_avg) html += renderRow('time_avg', 'Average-case time', p.time_avg);
    html += renderRow('time_worst', 'Worst-case time', p.time_worst);
    html += renderRow('space', 'Auxiliary space', p.space);
  } else if (q.type === 'bit_builder') {
    const p = q.payload as BitBuilderPayload;
    const val = (ans?.kind === 'bit_builder' ? ans.value : p.initial || 0) >>> 0;
    const bin = val.toString(2).padStart(p.bits, '0').slice(-p.bits);
    const expBin = (p.expected >>> 0).toString(2).padStart(p.bits, '0').slice(-p.bits);
    html += `<div class="study-bit-grid" style="grid-template-columns:repeat(${Math.min(16, p.bits)}, minmax(0, 1fr))">`;
    for (let i = 0; i < p.bits; i++) {
      const bitPos = p.bits - 1 - i;
      const isOn = bin[i] === '1';
      const lbl = p.labels?.[i];
      let cls = `study-bit-cell${isOn ? ' is-on is-exp' : ''}`;
      if (opts.showTruth) {
        cls += bin[i] === expBin[i] ? ' is-correct' : ' is-wrong';
      }
      html += `<button type="button" class="${cls}" data-bb-flip="${bitPos}" ${opts.locked ? 'disabled' : ''} title="Bit ${bitPos}${lbl ? `: ${lbl}` : ''}">
        <div>${bin[i]}</div>
        ${lbl ? `<div style="font-size:9px;opacity:0.8">${escapeHtml(lbl.slice(0, 5))}</div>` : ''}
      </button>`;
    }
    html += `</div>`;
    const mask = p.bits === 32 ? 0xffffffff : (1 << p.bits) - 1;
    const masked = (val & mask) >>> 0;
    html += `<div class="taro-muted" style="font-size:12px;margin-top:6px">Current: <code>0b${bin}</code> · <code>0x${masked.toString(16).toUpperCase().padStart(p.bits / 4, '0')}</code> · Decimal <strong>${masked}</strong></div>`;
  } else if (q.type === 'code_cloze') {
    const p = q.payload as CodeClozePayload;
    const vals = ans?.kind === 'code_cloze' ? ans.values : p.blanks.map(() => '');
    const renderedCode = escapeHtml(p.template).replace(/\{\{(\d+)\}\}/g, (_, nStr) => {
      const i = Number(nStr);
      const cur = vals[i] || '';
      const ok = cur.trim() === (p.blanks[i] || '').trim();
      const cls = opts.showTruth ? (ok ? ' is-correct' : ' is-wrong') : '';
      return `<input type="text" class="taro-input study-inline-code-inp${cls}" value="${escapeHtml(cur)}" placeholder="..." data-ccloze-idx="${i}" ${opts.locked ? 'disabled' : ''} />`;
    });
    html += `<div class="study-code-block"><pre><code class="hljs">${renderedCode}</code></pre></div>`;
    if (p.word_bank && p.word_bank.length > 0 && !opts.locked) {
      html += `<div class="study-word-bank">${p.word_bank
        .map((w) => `<button type="button" class="study-chip-btn" data-ccloze-chip="${escapeHtml(w)}">${escapeHtml(w)}</button>`)
        .join('')}</div>`;
    }
  } else if (q.type === 'kata') {
    const p = q.payload as KataPayload;
    const code = ans?.kind === 'kata' ? ans.code : p.starter || '';
    html += `<div data-kata-editor></div>`;
    if (opts.showTruth) {
      html += `<div class="study-section-label" style="margin-top:10px">Diff vs Reference (- yours, + reference)</div>${renderLineDiffHtml(code, p.reference)}`;
      html += `<div class="study-code-block" style="margin-top:8px"><div class="study-code-head"><span class="study-code-lang-pill">Reference Solution (${escapeHtml(p.code_lang || 'code')})</span></div><pre><code class="hljs">${highlightCode(p.reference, p.code_lang)}</code></pre></div>`;
      if (p.checklist && p.checklist.length > 0) {
        html += `<div class="study-hint-box" style="margin-top:6px"><strong>Self-check:</strong><ul>${p.checklist.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul></div>`;
      }
    }
  } else if (q.type === 'vulkan_barrier') {
    const p = q.payload as VulkanBarrierPayload;
    const state =
      ans?.kind === 'vulkan_barrier'
        ? ans
        : {
            kind: 'vulkan_barrier' as const,
            srcStage: 'NONE',
            srcAccess: 'NONE',
            dstStage: 'NONE',
            dstAccess: 'NONE',
            oldLayout: 'UNDEFINED',
            newLayout: 'GENERAL',
          };
    const stageOpts = Array.from(
      new Set([
        'NONE', 'TRANSFER', 'COMPUTE_SHADER', 'VERTEX_INPUT', 'VERTEX_SHADER',
        'EARLY_FRAGMENT_TESTS', 'FRAGMENT_SHADER', 'LATE_FRAGMENT_TESTS',
        'COLOR_ATTACHMENT_OUTPUT', 'BOTTOM_OF_PIPE', 'ALL_COMMANDS',
        ...p.expected_src_stage, ...p.expected_dst_stage,
      ])
    );
    const accessOpts = Array.from(
      new Set([
        'NONE', 'TRANSFER_WRITE', 'SHADER_READ', 'SHADER_WRITE', 'SHADER_SAMPLED_READ',
        'SHADER_STORAGE_READ', 'SHADER_STORAGE_WRITE', 'COLOR_ATTACHMENT_WRITE',
        'DEPTH_STENCIL_ATTACHMENT_WRITE', 'MEMORY_READ', 'MEMORY_WRITE',
        ...p.expected_src_access, ...p.expected_dst_access,
      ])
    );
    const layoutOpts = Array.from(
      new Set([
        'UNDEFINED', 'TRANSFER_DST_OPTIMAL', 'SHADER_READ_ONLY_OPTIMAL',
        'COLOR_ATTACHMENT_OPTIMAL', 'DEPTH_STENCIL_ATTACHMENT_OPTIMAL',
        'DEPTH_STENCIL_READ_ONLY_OPTIMAL', 'PRESENT_SRC_KHR', 'GENERAL',
        ...(p.expected_old_layout ? [p.expected_old_layout] : []),
        ...(p.expected_new_layout ? [p.expected_new_layout] : []),
      ])
    );
    const selHtml = (field: string, label: string, cur: string, list: string[], ok: boolean) =>
      `<label class="study-field"><span>${label}</span><select class="taro-input${opts.showTruth ? (ok ? ' is-correct' : ' is-wrong') : ''}" data-vkb="${field}" ${opts.locked ? 'disabled' : ''}>${list.map((v) => `<option value="${escapeHtml(v)}" ${cur === v ? 'selected' : ''}>${escapeHtml(v)}</option>`).join('')}</select></label>`;
    html += `<div class="study-form-grid" style="margin-top:8px">
      ${selHtml('srcStage', 'srcStageMask', state.srcStage, stageOpts, p.expected_src_stage.includes(state.srcStage))}
      ${selHtml('srcAccess', 'srcAccessMask', state.srcAccess, accessOpts, p.expected_src_access.includes(state.srcAccess))}
      ${selHtml('dstStage', 'dstStageMask', state.dstStage, stageOpts, p.expected_dst_stage.includes(state.dstStage))}
      ${selHtml('dstAccess', 'dstAccessMask', state.dstAccess, accessOpts, p.expected_dst_access.includes(state.dstAccess))}
      ${
        p.is_image
          ? `${selHtml('oldLayout', 'oldLayout', state.oldLayout, layoutOpts, !p.expected_old_layout || state.oldLayout === p.expected_old_layout)}
             ${selHtml('newLayout', 'newLayout', state.newLayout, layoutOpts, !p.expected_new_layout || state.newLayout === p.expected_new_layout)}`
          : ''
      }
    </div>`;
  } else if (q.type === 'graph_traverse') {
    const p = q.payload as GraphTraversePayload;
    const order = ans?.kind === 'graph_traverse' ? ans.order : [];
    const nodeById = new Map(p.nodes.map((n) => [n.id, n]));
    const edgesSvg = p.edges
      .map(([aId, bId, w]) => {
        const a = nodeById.get(aId);
        const b = nodeById.get(bId);
        if (!a || !b) return '';
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2 - 4;
        return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="var(--taro-border)" stroke-width="2" />${
          w !== undefined ? `<text x="${mx}" y="${my}" fill="var(--taro-muted)" font-size="10" text-anchor="middle">${w}</text>` : ''
        }`;
      })
      .join('');
    const nodesSvg = p.nodes
      .map((n) => {
        const pos = order.indexOf(n.id);
        const picked = pos >= 0;
        let fill = 'var(--taro-surface)';
        let stroke = 'var(--taro-accent)';
        let textCol = 'var(--taro-text)';
        if (picked) {
          fill = '#8A52F7';
          textCol = '#ffffff';
        }
        if (opts.showTruth && picked) {
          fill = p.expected_order[pos] === n.id ? '#1FBB74' : '#FA5130';
          stroke = fill;
        }
        return `<g class="study-graph-node" data-graph-node="${escapeHtml(n.id)}" style="cursor:${opts.locked ? 'default' : 'pointer'}">
          <circle cx="${n.x}" cy="${n.y}" r="18" fill="${fill}" stroke="${stroke}" stroke-width="2.5" />
          <text x="${n.x}" y="${n.y + 4}" fill="${textCol}" font-size="12" font-weight="700" text-anchor="middle">${escapeHtml(n.label || n.id)}</text>
          ${picked ? `<circle cx="${n.x + 15}" cy="${n.y - 14}" r="8" fill="#FFB700" /><text x="${n.x + 15}" y="${n.y - 11}" fill="#111" font-size="9" font-weight="800" text-anchor="middle">${pos + 1}</text>` : ''}
        </g>`;
      })
      .join('');
    html += `<div class="study-graph-wrap">
      <svg viewBox="0 0 320 185" class="study-lab-svg">${edgesSvg}${nodesSvg}</svg>
      <div class="study-graph-bar">
        <span class="taro-muted" style="font-size:12px">Order (${order.length}/${p.expected_order.length}): <strong>${order.length ? escapeHtml(order.join(' -> ')) : 'Click nodes above'}</strong></span>
        ${!opts.locked && order.length > 0 ? `<button type="button" class="taro-btn" data-graph-clear>Reset</button>` : ''}
      </div>
    </div>`;
  } else if (q.type === 'vector_canvas') {
    const p = q.payload as VectorCanvasPayload;
    const pt = ans?.kind === 'vector_canvas' ? ans.point : null;
    const origin = p.origin ?? [0, 0];
    const mode = p.mode || 'vector';
    const xRange = p.x_range ?? [-5, 5];
    const yRange = p.y_range ?? [-5, 5];
    const extraParts: string[] = [];
    const baseDiag = buildDiagram2dSvgContent(
      {
        kind: 'diagram2d',
        x_range: xRange,
        y_range: yRange,
        grid: true,
        axes: true,
        vectors: p.given_vectors,
        points: p.given_points,
      },
      { width: 440, height: 280 }
    );
    if (pt) {
      const [ox, oy] = baseDiag.toSvg(origin[0], origin[1]);
      const [tx, ty] = baseDiag.toSvg(pt[0], pt[1]);
      const col = opts.showTruth ? (gradeQuestion(q, ans) ? '#1FBB74' : '#FA5130') : '#8A52F7';
      if (mode === 'vector') {
        const ang = Math.atan2(ty - oy, tx - ox);
        const ah = 10;
        extraParts.push(`<line x1="${ox.toFixed(1)}" y1="${oy.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="${col}" stroke-width="3" />`);
        extraParts.push(`<polygon points="${tx.toFixed(1)},${ty.toFixed(1)} ${(tx - ah * Math.cos(ang - 0.4)).toFixed(1)},${(ty - ah * Math.sin(ang - 0.4)).toFixed(1)} ${(tx - ah * Math.cos(ang + 0.4)).toFixed(1)},${(ty - ah * Math.sin(ang + 0.4)).toFixed(1)}" fill="${col}" />`);
      }
      extraParts.push(`<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="6" fill="${col}" stroke="#fff" stroke-width="2" />`);
    }
    if (opts.showTruth) {
      const [ox, oy] = baseDiag.toSvg(origin[0], origin[1]);
      const [ex, ey] = baseDiag.toSvg(p.expected[0], p.expected[1]);
      if (mode === 'vector') {
        extraParts.push(`<line x1="${ox.toFixed(1)}" y1="${oy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="#1FBB74" stroke-width="2.5" stroke-dasharray="5 3" />`);
      }
      extraParts.push(`<circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="6" fill="none" stroke="#1FBB74" stroke-width="2.5" />`);
    }
    const finalDiag = buildDiagram2dSvgContent(
      {
        kind: 'diagram2d',
        x_range: xRange,
        y_range: yRange,
        grid: true,
        axes: true,
        vectors: p.given_vectors,
        points: p.given_points,
      },
      { width: 440, height: 280, extraSvg: extraParts.join('') }
    );
    const mag = pt ? Math.hypot(pt[0] - origin[0], pt[1] - origin[1]).toFixed(2) : '-';
    const deg = pt ? Math.round((Math.atan2(pt[1] - origin[1], pt[0] - origin[0]) * 180) / Math.PI) : 0;
    html += `<div class="study-visual-card">
      <div class="study-visual-toolbar">
        <span class="study-visual-kicker">${mode === 'vector' ? 'Click or drag to place vector' : 'Click or drag to plot point'}</span>
        <span class="taro-muted" style="font-size:12px;font-family:monospace">${pt ? `(${pt[0]}, ${pt[1]})${mode === 'vector' ? ` · |v|=${mag} · ${deg}°` : ''}` : 'Not placed yet'}</span>
      </div>
      <div data-vec-canvas-wrap style="cursor:${opts.locked ? 'default' : 'crosshair'}">${finalDiag.svg}</div>
    </div>`;
  } else if (q.type === 'shader_challenge') {
    const p = q.payload as ShaderChallengePayload;
    const st = ans?.kind === 'shader_challenge' ? ans : { kind: 'shader_challenge' as const, code: p.starter || '' };
    html += `<div class="study-visual-card">
      <div class="study-shader-compare">
        <div class="study-shader-pane">
          <div class="study-section-label">Target Output</div>
          <canvas class="study-visual-canvas" width="220" height="140" data-shader-ref></canvas>
        </div>
        <div class="study-shader-pane">
          <div class="study-section-label">Your Shader Output</div>
          <canvas class="study-visual-canvas" width="220" height="140" data-shader-user></canvas>
        </div>
      </div>
      <div data-shader-q-editor style="margin-top:8px"></div>
      <div class="study-row-end" style="margin-top:8px">
        ${st.detail ? `<span class="taro-muted" style="font-size:12px;margin-right:auto">${escapeHtml(st.detail)}</span>` : ''}
        ${!opts.locked ? `<button type="button" class="taro-btn" data-shader-test>Compile &amp; Test</button>` : ''}
      </div>
      ${opts.showTruth ? `<div class="study-code-block" style="margin-top:8px"><div class="study-code-head"><span class="study-code-lang-pill">Reference GLSL</span></div><pre><code class="hljs">${highlightCode(p.reference, 'glsl')}</code></pre></div>` : ''}
    </div>`;
  } else if (q.type === 'hotspot') {
    const p = q.payload as HotspotPayload;
    const picked = new Set(ans?.kind === 'hotspot' ? ans.selectedIds : []);
    const correctSet = new Set(p.correct_ids);
    const diagBase = buildDiagram2dSvgContent(p.diagram, { width: 440, height: 260 });
    const regionsSvg = p.regions
      .map((reg) => {
        const [cx, cy] = diagBase.toSvg(reg.x, reg.y);
        const r = reg.r ?? 18;
        const isSel = picked.has(reg.id);
        const isRight = correctSet.has(reg.id);
        let fill = isSel ? 'rgba(138,82,247,0.34)' : 'rgba(138,82,247,0.12)';
        let stroke = isSel ? '#8A52F7' : 'var(--taro-accent)';
        if (opts.showTruth) {
          if (isSel && isRight) {
            fill = 'rgba(31,187,116,0.35)';
            stroke = '#1FBB74';
          } else if (isSel && !isRight) {
            fill = 'rgba(250,81,48,0.35)';
            stroke = '#FA5130';
          } else if (!isSel && isRight) {
            fill = 'rgba(255,183,0,0.35)';
            stroke = '#FFB700';
          }
        }
        return `<g data-hotspot-id="${escapeHtml(reg.id)}" style="cursor:${opts.locked ? 'default' : 'pointer'}">
          <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2.4" />
          ${reg.label ? `<text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="middle" fill="var(--taro-text)" font-size="11" font-weight="700">${escapeHtml(reg.label)}</text>` : ''}
        </g>`;
      })
      .join('');
    const fullDiag = buildDiagram2dSvgContent(p.diagram, { width: 440, height: 260, extraSvg: regionsSvg });
    html += `<div class="study-visual-card">
      <div class="study-visual-toolbar">
        <span class="study-visual-kicker">Click ${p.correct_ids.length > 1 ? `${p.correct_ids.length} target regions` : 'the target region'} on the diagram</span>
        <span class="taro-muted" style="font-size:12px">${picked.size} selected</span>
      </div>
      ${fullDiag.svg}
    </div>`;
  }

  container.innerHTML = html;

  const visHost = container.querySelector<HTMLElement>('[data-q-visual]');
  if (visHost && payload.visual) {
    mountQuestionVisual(visHost, payload.visual);
  }

  // Mount WebGL2 shader canvases even when locked so target + user output stay visible after checking
  if (q.type === 'shader_challenge') {
    const p = q.payload as ShaderChallengePayload;
    const refCanvas = container.querySelector<HTMLCanvasElement>('[data-shader-ref]');
    const userCanvas = container.querySelector<HTMLCanvasElement>('[data-shader-user]');
    const code = ans?.kind === 'shader_challenge' ? ans.code : p.starter || '';
    if (refCanvas) runWebGL2FragmentShader(refCanvas, p.reference, { timeSec: 0 });
    if (userCanvas && code.trim()) runWebGL2FragmentShader(userCanvas, code, { timeSec: 0 });
  }

  if (opts.locked) return;

  // Bind interactive handlers
  container.querySelectorAll<HTMLButtonElement>('[data-opt-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.playSelect();
      opts.onChange({ kind: 'option', index: Number(btn.dataset.optIdx) });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-bool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.playSelect();
      opts.onChange({ kind: 'bool', value: btn.dataset.bool === '1' });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-bank-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (ans?.kind !== 'cloze') return;
      const bIdx = Number(btn.dataset.bankIdx);
      const nextSlots = [...ans.slots];
      const emptyIdx = nextSlots.findIndex((s) => s === null);
      if (emptyIdx === -1) return;
      soundEngine.playSelect();
      nextSlots[emptyIdx] = bIdx;
      opts.onChange({ kind: 'cloze', slots: nextSlots, bank: ans.bank });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-cloze-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (ans?.kind !== 'cloze') return;
      const slotIdx = Number(btn.dataset.clozeSlot);
      if (ans.slots[slotIdx] === null) return;
      const nextSlots = [...ans.slots];
      nextSlots[slotIdx] = null;
      opts.onChange({ kind: 'cloze', slots: nextSlots, bank: ans.bank });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-match-left]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (ans?.kind !== 'match') return;
      const lIdx = Number(btn.dataset.matchLeft);
      if (ans.mapping[lIdx] !== undefined) {
        const nextMap = { ...ans.mapping };
        delete nextMap[lIdx];
        (container as any).__matchActiveLeft = lIdx;
        opts.onChange({ ...ans, mapping: nextMap });
        return;
      }
      soundEngine.playSelect();
      (container as any).__matchActiveLeft = (container as any).__matchActiveLeft === lIdx ? null : lIdx;
      renderQuestionInteractive(container, q, ans, glossary, opts);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-match-right]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (ans?.kind !== 'match') return;
      const rOrig = Number(btn.dataset.matchRight);
      const activeLeft: number | null = (container as any).__matchActiveLeft ?? null;
      const nextMap = { ...ans.mapping };

      // Clear if right side was already paired
      for (const [k, v] of Object.entries(nextMap)) {
        if (v === rOrig) {
          delete nextMap[Number(k)];
          if (activeLeft === null) {
            opts.onChange({ ...ans, mapping: nextMap });
            return;
          }
        }
      }
      if (activeLeft === null) return;
      soundEngine.playSelect();
      nextMap[activeLeft] = rOrig;
      (container as any).__matchActiveLeft = null;
      opts.onChange({ ...ans, mapping: nextMap });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-order-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (ans?.kind !== 'order') return;
      soundEngine.playSelect();
      const poolIdx = Number(btn.dataset.orderAdd);
      opts.onChange({ ...ans, selected: [...ans.selected, poolIdx] });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-order-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (ans?.kind !== 'order') return;
      const pos = Number(btn.dataset.orderRemove);
      const next = [...ans.selected];
      next.splice(pos, 1);
      opts.onChange({ ...ans, selected: next });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-bug-line]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = q.payload as SpotBugPayload;
      const expected = getExpectedBuggyLines(p);
      const cur = ans?.kind === 'spot_bug' ? ans : { kind: 'spot_bug' as const, line: null, lines: [], reason: null };
      const lineNo = Number(btn.dataset.bugLine);
      soundEngine.playSelect();
      if (expected.length > 1) {
        const set = new Set(cur.lines || []);
        if (set.has(lineNo)) set.delete(lineNo);
        else set.add(lineNo);
        const arr = Array.from(set).sort((a, b) => a - b);
        opts.onChange({ ...cur, line: arr[0] ?? null, lines: arr });
      } else {
        opts.onChange({ ...cur, line: lineNo, lines: [lineNo] });
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-bug-reason]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cur = ans?.kind === 'spot_bug' ? ans : { kind: 'spot_bug' as const, line: null, lines: [], reason: null };
      soundEngine.playSelect();
      opts.onChange({ ...cur, reason: Number(btn.dataset.bugReason) });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-multi-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cur = ans?.kind === 'multi_option' ? ans.indices : [];
      const idx = Number(btn.dataset.multiIdx);
      const set = new Set(cur);
      if (set.has(idx)) set.delete(idx);
      else set.add(idx);
      soundEngine.playSelect();
      opts.onChange({ kind: 'multi_option', indices: Array.from(set).sort((a, b) => a - b) });
    });
  });

  container.querySelector<HTMLInputElement>('[data-short-inp]')?.addEventListener('input', (e) => {
    opts.onChange({ kind: 'short_answer', text: (e.target as HTMLInputElement).value });
  });

  container.querySelector<HTMLInputElement>('[data-num-inp]')?.addEventListener('input', (e) => {
    opts.onChange({ kind: 'numeric', raw: (e.target as HTMLInputElement).value });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-parsons-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (ans?.kind !== 'parsons') return;
      soundEngine.playSelect();
      const poolIdx = Number(btn.dataset.parsonsAdd);
      opts.onChange({ ...ans, selected: [...ans.selected, { poolIdx, indent: 0 }] });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-parsons-rm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (ans?.kind !== 'parsons') return;
      const pos = Number(btn.dataset.parsonsRm);
      const next = [...ans.selected];
      next.splice(pos, 1);
      opts.onChange({ ...ans, selected: next });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-parsons-indent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (ans?.kind !== 'parsons') return;
      const [posStr, deltaStr] = (btn.dataset.parsonsIndent || '').split('|');
      const pos = Number(posStr);
      const delta = Number(deltaStr);
      const next = ans.selected.map((s, i) =>
        i === pos ? { ...s, indent: Math.max(0, Math.min(4, s.indent + delta)) } : s
      );
      soundEngine.playSelect();
      opts.onChange({ ...ans, selected: next });
    });
  });

  container.querySelectorAll<HTMLInputElement>('[data-trace-cell]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const cur = ans?.kind === 'trace_table' ? ans.cells : {};
      const key = inp.dataset.traceCell || '';
      opts.onChange({ kind: 'trace_table', cells: { ...cur, [key]: inp.value } });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-classify-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.classifyItem);
      soundEngine.playSelect();
      (container as any).__classifyActiveItem = (container as any).__classifyActiveItem === idx ? null : idx;
      renderQuestionInteractive(container, q, ans, glossary, opts);
    });
  });

  container.querySelectorAll<HTMLElement>('[data-classify-bucket]').forEach((bEl) => {
    bEl.addEventListener('click', (e) => {
      if ((e.target as HTMLElement)?.closest?.('[data-classify-unplace]')) return;
      const activeItem: number | null = (container as any).__classifyActiveItem ?? null;
      if (activeItem === null) return;
      const bIdx = Number(bEl.dataset.classifyBucket);
      const cur = ans?.kind === 'classify' ? ans.placements : {};
      soundEngine.playSelect();
      (container as any).__classifyActiveItem = null;
      opts.onChange({ kind: 'classify', placements: { ...cur, [activeItem]: bIdx } });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-classify-unplace]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.classifyUnplace);
      const cur = ans?.kind === 'classify' ? { ...ans.placements } : {};
      delete cur[idx];
      opts.onChange({ kind: 'classify', placements: cur });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-cplx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [field, val] = (btn.dataset.cplx || '').split('|');
      const cur =
        ans?.kind === 'complexity'
          ? ans
          : { kind: 'complexity' as const, time_worst: '', space: '', time_best: '', time_avg: '' };
      soundEngine.playSelect();
      opts.onChange({ ...cur, [field]: val });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-bb-flip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const bitPos = Number(btn.dataset.bbFlip);
      const cur = ans?.kind === 'bit_builder' ? ans.value : ((q.payload as BitBuilderPayload).initial || 0);
      soundEngine.playSelect();
      opts.onChange({ kind: 'bit_builder', value: (cur ^ (1 << bitPos)) >>> 0 });
    });
  });

  container.querySelectorAll<HTMLInputElement>('[data-ccloze-idx]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const p = q.payload as CodeClozePayload;
      const cur = ans?.kind === 'code_cloze' ? [...ans.values] : p.blanks.map(() => '');
      cur[Number(inp.dataset.cclozeIdx)] = inp.value;
      opts.onChange({ kind: 'code_cloze', values: cur });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-ccloze-chip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = q.payload as CodeClozePayload;
      const cur = ans?.kind === 'code_cloze' ? [...ans.values] : p.blanks.map(() => '');
      const empty = cur.findIndex((v) => !v.trim());
      if (empty === -1) return;
      cur[empty] = btn.dataset.cclozeChip || '';
      soundEngine.playSelect();
      opts.onChange({ kind: 'code_cloze', values: cur });
    });
  });

  const kataEdHost = container.querySelector<HTMLElement>('[data-kata-editor]');
  if (kataEdHost && q.type === 'kata') {
    const p = q.payload as KataPayload;
    const code = ans?.kind === 'kata' ? ans.code : p.starter || '';
    mountCodeEditor(kataEdHost, {
      value: code,
      lang: p.code_lang || 'cpp',
      placeholder: 'Write your solution from scratch (Tab indents, Ctrl+/ comments)...',
      minHeightPx: 170,
      disabled: opts.locked,
      onChange: (next) => {
        opts.onChange({ kind: 'kata', code: next });
      },
    });
  }

  container.querySelectorAll<HTMLSelectElement>('[data-vkb]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const cur =
        ans?.kind === 'vulkan_barrier'
          ? ans
          : {
              kind: 'vulkan_barrier' as const,
              srcStage: 'NONE',
              srcAccess: 'NONE',
              dstStage: 'NONE',
              dstAccess: 'NONE',
              oldLayout: 'UNDEFINED',
              newLayout: 'GENERAL',
            };
      soundEngine.playSelect();
      opts.onChange({ ...cur, [sel.dataset.vkb || 'srcStage']: sel.value });
    });
  });

  container.querySelectorAll<SVGGElement>('[data-graph-node]').forEach((g) => {
    g.addEventListener('click', () => {
      const nodeId = g.getAttribute('data-graph-node') || '';
      if (!nodeId) return;
      const cur = ans?.kind === 'graph_traverse' ? [...ans.order] : [];
      const existingIdx = cur.indexOf(nodeId);
      if (existingIdx >= 0) {
        cur.splice(existingIdx, 1);
      } else {
        cur.push(nodeId);
      }
      soundEngine.playSelect();
      opts.onChange({ kind: 'graph_traverse', order: cur });
    });
  });

  container.querySelector('[data-graph-clear]')?.addEventListener('click', () => {
    opts.onChange({ kind: 'graph_traverse', order: [] });
  });

  if (q.type === 'vector_canvas') {
    const p = q.payload as VectorCanvasPayload;
    const wrap = container.querySelector<HTMLElement>('[data-vec-canvas-wrap]');
    const svgEl = wrap?.querySelector<SVGSVGElement>('svg');
    if (svgEl) {
      const xRange = p.x_range ?? [-5, 5];
      const yRange = p.y_range ?? [-5, 5];
      const step = p.step ?? 0.5;
      const { fromSvg } = buildDiagram2dSvgContent(
        { kind: 'diagram2d', x_range: xRange, y_range: yRange },
        { width: 440, height: 280 }
      );
      const pickFromEvent = (e: PointerEvent) => {
        const rect = svgEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const sx = ((e.clientX - rect.left) / rect.width) * 440;
        const sy = ((e.clientY - rect.top) / rect.height) * 280;
        const [rx, ry] = fromSvg(sx, sy);
        const snap = (v: number, lo: number, hi: number) =>
          Math.max(lo, Math.min(hi, Math.round(v / step) * step));
        const nx = Number(snap(rx, xRange[0], xRange[1]).toFixed(2));
        const ny = Number(snap(ry, yRange[0], yRange[1]).toFixed(2));
        opts.onChange({ kind: 'vector_canvas', point: [nx, ny] });
      };
      let dragging = false;
      svgEl.addEventListener('pointerdown', (e) => {
        dragging = true;
        soundEngine.playSelect();
        pickFromEvent(e);
      });
      svgEl.addEventListener('pointermove', (e) => {
        if (dragging) pickFromEvent(e);
      });
      const stop = () => {
        dragging = false;
      };
      svgEl.addEventListener('pointerup', stop);
      svgEl.addEventListener('pointerleave', stop);
    }
  }

  if (q.type === 'shader_challenge') {
    const p = q.payload as ShaderChallengePayload;
    const edHost = container.querySelector<HTMLElement>('[data-shader-q-editor]');
    const curCode = ans?.kind === 'shader_challenge' ? ans.code : p.starter || '';
    if (edHost) {
      mountCodeEditor(edHost, {
        value: curCode,
        lang: 'glsl',
        minHeightPx: 148,
        disabled: opts.locked,
        onChange: (next) => {
          opts.onChange({ kind: 'shader_challenge', code: next });
        },
      });
    }
    container.querySelector('[data-shader-test]')?.addEventListener('click', () => {
      const refCanvas = container.querySelector<HTMLCanvasElement>('[data-shader-ref]');
      const userCanvas = container.querySelector<HTMLCanvasElement>('[data-shader-user]');
      const uvs: Array<[number, number]> =
        p.sample_uvs && p.sample_uvs.length > 0
          ? p.sample_uvs
          : [
              [0.5, 0.5],
              [0.2, 0.2],
              [0.8, 0.2],
              [0.2, 0.8],
              [0.8, 0.8],
            ];
      const latestCode = ans?.kind === 'shader_challenge' ? ans.code : curCode;
      if (!refCanvas || !userCanvas) return;
      const refRes = runWebGL2FragmentShader(refCanvas, p.reference, { timeSec: 0, sampleUvs: uvs });
      const userRes = runWebGL2FragmentShader(userCanvas, latestCode, { timeSec: 0, sampleUvs: uvs });
      if (!userRes.ok) {
        opts.onChange({
          kind: 'shader_challenge',
          code: latestCode,
          passed: false,
          detail: `Compile error: ${userRes.error || 'Failed'}`,
        });
        return;
      }
      if (!refRes.ok || !refRes.samples || !userRes.samples) {
        opts.onChange({
          kind: 'shader_challenge',
          code: latestCode,
          passed: false,
          detail: refRes.error || 'WebGL2 sampling unavailable',
        });
        return;
      }
      const cmp = compareShaderSamples(userRes.samples, refRes.samples, p.tolerance ?? 0.08);
      opts.onChange({
        kind: 'shader_challenge',
        code: latestCode,
        passed: cmp.ok,
        detail: cmp.ok
          ? `Matched ${cmp.passed}/${cmp.total} sample UVs!`
          : `Matched ${cmp.passed}/${cmp.total} sample UVs. Keep tweaking.`,
      });
    });
  }

  if (q.type === 'hotspot') {
    const p = q.payload as HotspotPayload;
    const multi = p.correct_ids.length > 1;
    container.querySelectorAll<SVGGElement>('[data-hotspot-id]').forEach((g) => {
      g.addEventListener('click', () => {
        const id = g.getAttribute('data-hotspot-id') || '';
        if (!id) return;
        soundEngine.playSelect();
        const cur = ans?.kind === 'hotspot' ? [...ans.selectedIds] : [];
        if (multi) {
          const i = cur.indexOf(id);
          if (i >= 0) cur.splice(i, 1);
          else cur.push(id);
          opts.onChange({ kind: 'hotspot', selectedIds: cur });
        } else {
          opts.onChange({ kind: 'hotspot', selectedIds: [id] });
        }
      });
    });
  }
}

function renderBookmarkAndNoteStrip(
  itemId: string,
  itemType: 'flashcard' | 'question',
  progressMap: Record<string, StudyProgress>,
  onUpdate: SessionSaveCallbacks['onUpdateItemMeta'],
  rerender: () => void,
  speakSource?: string
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'study-item-meta-strip';
  const prog = progressMap[itemId];
  const isStarred = Boolean(prog?.bookmarked);
  const isSuspended = Boolean(prog?.suspended);
  const isLeech = isItemLeech(prog);
  const note = prog?.user_note || '';
  let editingNote = false;

  const paint = () => {
    wrap.innerHTML = `
      <div class="study-meta-actions">
        <button type="button" class="study-ghost-btn${isStarred ? ' is-starred' : ''}" data-star>
          ${isStarred ? '★ Starred' : '☆ Star'}
        </button>
        <button type="button" class="study-ghost-btn" data-toggle-note>
          ${note ? 'Edit note' : '+ Note'}
        </button>
        ${speakSource ? `<button type="button" class="study-ghost-btn" data-speak title="Read aloud (offline TTS)">Read aloud</button>` : ''}
        <button type="button" class="study-ghost-btn" data-bury title="Skip this item until tomorrow">Bury</button>
        <button type="button" class="study-ghost-btn${isSuspended ? ' is-starred' : ''}" data-suspend title="Exclude from reviews until unsuspended">
          ${isSuspended ? 'Unsuspend' : 'Suspend'}
        </button>
        ${isLeech ? `<span class="study-badge is-danger" title="Missed 4+ times: consider adding a mnemonic note or editing this item">Leech</span>` : ''}
      </div>
      ${
        !editingNote && note
          ? `<div class="study-personal-note-preview">${escapeHtml(note)}</div>`
          : ''
      }
      ${
        editingNote
          ? `<div class="study-note-editor">
              <textarea class="taro-input study-note-textarea" rows="2" placeholder="Private note or mnemonic visible only to you...">${escapeHtml(note)}</textarea>
              <div class="study-row-end">
                <button type="button" class="taro-btn" data-cancel-note>Cancel</button>
                <button type="button" class="taro-btn taro-btn-primary" data-save-note>Save note</button>
              </div>
            </div>`
          : ''
      }
    `;

    wrap.querySelector('[data-star]')?.addEventListener('click', async () => {
      const next = !Boolean(progressMap[itemId]?.bookmarked);
      await onUpdate(itemId, itemType, { bookmarked: next });
      rerender();
    });
    wrap.querySelector('[data-speak]')?.addEventListener('click', () => {
      if (speakSource) speakTextOffline(speakSource);
    });
    wrap.querySelector('[data-bury]')?.addEventListener('click', async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      await onUpdate(itemId, itemType, { buried_until: getTodayLocalDateStr(tomorrow) });
      rerender();
    });
    wrap.querySelector('[data-suspend]')?.addEventListener('click', async () => {
      const next = !Boolean(progressMap[itemId]?.suspended);
      await onUpdate(itemId, itemType, { suspended: next });
      rerender();
    });
    wrap.querySelector('[data-toggle-note]')?.addEventListener('click', () => {
      editingNote = !editingNote;
      paint();
    });
    wrap.querySelector('[data-cancel-note]')?.addEventListener('click', () => {
      editingNote = false;
      paint();
    });
    wrap.querySelector('[data-save-note]')?.addEventListener('click', async () => {
      const ta = wrap.querySelector<HTMLTextAreaElement>('.study-note-textarea');
      const val = (ta?.value || '').trim();
      await onUpdate(itemId, itemType, { user_note: val || null });
      editingNote = false;
      rerender();
    });
  };

  paint();
  return wrap;
}

function renderNotesDrawerHtml(
  notes: LessonNotesEntry | undefined,
  glossary: StudyGlossaryTerm[]
): string {
  if (!notes) return '';
  const hasSummary = Boolean(notes.summary_md?.trim());
  const terms = notes.glossary || [];
  if (!hasSummary && terms.length === 0) return '';
  return `<div class="study-notes-drawer taro-card">
    <div class="study-notes-drawer-head">
      <strong>Lesson notes: ${escapeHtml(notes.title)}</strong>
      <button type="button" class="study-ghost-btn" data-close-notes>Hide</button>
    </div>
    ${hasSummary ? `<div class="study-prose">${renderRichHtml(notes.summary_md!, { inline: false, glossary })}</div>` : ''}
    ${
      terms.length > 0
        ? `<div class="study-notes-glossary">
            ${terms
              .map(
                (g) =>
                  `<div class="study-notes-glossary-row"><code>${escapeHtml(g.term)}</code>: ${escapeHtml(g.info)}${
                    g.syntax ? ` <code>${escapeHtml(g.syntax)}</code>` : ''
                  }</div>`
              )
              .join('')}
          </div>`
        : ''
    }
  </div>`;
}

/**
 * Interactive Quest session supporting all 7 question types, hints,
 * mid-session lesson notes peek, "Not sure", "That was a guess",
 * live combo/XP, retry missed, and SM-2 updates.
 */
export function renderQuestSession(
  root: HTMLElement,
  opts: {
    title: string;
    questions: EnrichedQuestion[];
    progressMap: Record<string, StudyProgress>;
    glossary: StudyGlossaryTerm[];
    lessonNotesById?: Record<string, LessonNotesEntry>;
    mod?: StudyModule;
    profileBefore?: StudyProfile;
    canEdit?: boolean;
    blitzSeconds?: number;
    learnMode?: boolean;
    nextLessonHint?: { label: string; onLaunch: () => void };
    masteryChallenge?: { targetLessons: StudyLesson[]; passPct: number; label: string };
    masteryChallengeHint?: { label: string; onLaunch: () => void };
    callbacks: SessionSaveCallbacks;
  }
): () => void {
  const {
    title,
    progressMap,
    glossary,
    lessonNotesById,
    mod,
    profileBefore,
    canEdit,
    blitzSeconds,
    learnMode,
    nextLessonHint,
    masteryChallenge,
    masteryChallengeHint,
    callbacks,
  } = opts;
  let activeQuestions: EnrichedQuestion[] = [...opts.questions];
  let startSnapshot: Record<string, StudyProgress | undefined> = {};
  for (const q of activeQuestions) startSnapshot[q.id] = progressMap[q.id];
  const tiersBefore = snapshotLessonTiers(
    mod,
    masteryChallenge
      ? masteryChallenge.targetLessons.map((l) => l.id)
      : activeQuestions.map((q) => q.lesson_id),
    progressMap
  );

  let idx = 0;
  let currentAnswer: ExamAnswer | undefined = activeQuestions[0] ? createInitialAnswer(activeQuestions[0]) : undefined;
  let checked = false;
  let isCorrect = false;
  let wasUnsure = false;
  let markedGuess = false;
  let markedEasy = false;
  let confidence: 'guess' | 'unsure' | 'sure' | null = null;
  let highPriorityMisconception = false;
  let overriddenCorrect = false;
  let showHint = false;
  let showNotes = false;
  let showFollowupAnswer = false;
  let revealedSolutionSteps = 0;
  let zenMode = false;
  let combo = 0;
  let maxCombo = 0;
  let totalXp = 0;
  let correctCount = 0;
  let lastEarnedXp = 0;
  let justShined = false;
  let finished = false;
  let challengePassed = false;
  let progressUpdates: Record<string, StudyProgress> = {};
  let missedQuestions: EnrichedQuestion[] = [];
  const requeuedIds = new Set<string>();
  const questionOutcomes: Array<{ type: string; tags: string[]; correct: boolean }> = [];
  let lessonStats: Record<string, { lessonId: string; lessonTitle: string; unitTitle: string; correct: number; total: number }> = {};
  let tierUps: LessonTierUp[] = [];
  let cancelCountUp: (() => void) | null = null;
  let prevStateBeforeCheck: {
    prevProg: StudyProgress | undefined;
    combo: number;
    maxCombo: number;
    totalXp: number;
    correctCount: number;
    missedLen: number;
    outcomesLen: number;
  } | null = null;

  // Focus / Blitz timer
  let blitzLeft = typeof blitzSeconds === 'number' && blitzSeconds > 0 ? blitzSeconds : 0;
  let blitzTimerId: number | null = null;
  let focusRunning = false;
  let focusSec = 0;
  let focusTimerId: number | null = null;
  let loggedFocusMins = 0;

  const stopTimers = () => {
    if (blitzTimerId !== null) {
      window.clearInterval(blitzTimerId);
      blitzTimerId = null;
    }
    if (focusTimerId !== null) {
      window.clearInterval(focusTimerId);
      focusTimerId = null;
    }
    const mins = Math.floor(focusSec / 60) - loggedFocusMins;
    if (mins > 0 && callbacks.onLogStudyMinutes) {
      loggedFocusMins += mins;
      void callbacks.onLogStudyMinutes(mins);
    }
  };

  const toggleFocusTimer = () => {
    if (focusRunning) {
      focusRunning = false;
      if (focusTimerId !== null) {
        window.clearInterval(focusTimerId);
        focusTimerId = null;
      }
      render();
      return;
    }
    focusRunning = true;
    focusTimerId = window.setInterval(() => {
      if (!root.isConnected) {
        stopTimers();
        return;
      }
      focusSec += 1;
      const el = root.querySelector<HTMLElement>('[data-focus-pill]');
      if (el) el.textContent = `⏱ ${formatSeconds(focusSec)}`;
      if (focusSec > 0 && focusSec % 1500 === 0) {
        soundEngine.playTierUp();
      }
    }, 1000);
    render();
  };

  const finishSession = async () => {
    if (finished) return;
    stopTimers();
    finished = true;
    const answeredTotal = Math.max(1, questionOutcomes.length || activeQuestions.length);
    const accuracy = questionOutcomes.length > 0 ? Math.round((correctCount / answeredTotal) * 100) : 0;
    const perfect = correctCount === answeredTotal && answeredTotal > 0 && missedQuestions.length === 0;

    if (masteryChallenge) {
      challengePassed = accuracy >= masteryChallenge.passPct && activeQuestions.length > 0;
      if (challengePassed) {
        const promoted = buildMasteryPromotionBatch(
          masteryChallenge.targetLessons,
          { ...progressMap, ...progressUpdates }
        );
        progressUpdates = { ...progressUpdates, ...promoted };
        totalXp += 40;
      }
    }

    await callbacks.onRecordReview({
      progressUpdates,
      xpEarned: totalXp,
      answeredCount: questionOutcomes.length || activeQuestions.length,
      correctCount,
      sessionCompleted: true,
      maxCombo,
      questionOutcomes,
    });
    const mergedAfter: Record<string, StudyProgress> = { ...progressMap, ...progressUpdates };
    tierUps = computeLessonTierUps(mod, tiersBefore, mergedAfter);
    const levelBefore = profileBefore ? computeLevelFromXp(profileBefore.xp_total).level : 0;
    const levelAfter = profileBefore ? computeLevelFromXp(profileBefore.xp_total + totalXp).level : 0;
    if (challengePassed || levelAfter > levelBefore) {
      soundEngine.playLevelUp();
      celebrate.levelUp();
    } else {
      soundEngine.playSessionComplete(perfect);
      celebrate.session(perfect);
    }
    if (tierUps.length > 0) {
      window.setTimeout(() => soundEngine.playTierUp(), 900);
    }
    render();
  };

  if (blitzLeft > 0) {
    blitzTimerId = window.setInterval(() => {
      if (!root.isConnected) {
        stopTimers();
        return;
      }
      blitzLeft -= 1;
      const el = root.querySelector<HTMLElement>('[data-blitz-timer]');
      if (el) el.textContent = `⚡ ${formatSeconds(blitzLeft)}`;
      if (blitzLeft <= 0) {
        void finishSession();
      }
    }, 1000);
  }

  const startRetryMissed = () => {
    if (missedQuestions.length === 0) return;
    if (cancelCountUp) { cancelCountUp(); cancelCountUp = null; }
    activeQuestions = [...missedQuestions];
    startSnapshot = {};
    for (const q of activeQuestions) {
      startSnapshot[q.id] = progressUpdates[q.id] ?? progressMap[q.id];
    }
    idx = 0;
    currentAnswer = activeQuestions[0] ? createInitialAnswer(activeQuestions[0]) : undefined;
    checked = false;
    isCorrect = false;
    wasUnsure = false;
    markedGuess = false;
    showHint = false;
    showNotes = false;
    combo = 0;
    maxCombo = 0;
    totalXp = 0;
    correctCount = 0;
    lastEarnedXp = 0;
    justShined = false;
    finished = false;
    progressUpdates = {};
    missedQuestions = [];
    lessonStats = {};
    tierUps = [];
    render();
  };

  const advance = async () => {
    if (idx + 1 >= activeQuestions.length) {
      await finishSession();
      return;
    }
    idx += 1;
    currentAnswer = createInitialAnswer(activeQuestions[idx]);
    checked = false;
    isCorrect = false;
    wasUnsure = false;
    markedGuess = false;
    markedEasy = false;
    confidence = null;
    highPriorityMisconception = false;
    overriddenCorrect = false;
    showHint = false;
    showNotes = false;
    showFollowupAnswer = false;
    revealedSolutionSteps = 0;
    lastEarnedXp = 0;
    justShined = false;
    prevStateBeforeCheck = null;
    render();
  };

  const handleCheck = (unsure = false) => {
    const q = activeQuestions[idx];
    if (!q || checked) return;
    prevStateBeforeCheck = {
      prevProg: progressUpdates[q.id],
      combo,
      maxCombo,
      totalXp,
      correctCount,
      missedLen: missedQuestions.length,
      outcomesLen: questionOutcomes.length,
    };
    checked = true;
    wasUnsure = unsure;
    isCorrect = unsure ? false : gradeQuestion(q, currentAnswer);
    highPriorityMisconception = !isCorrect && !unsure && confidence === 'sure';
    if (isCorrect && confidence === 'guess') {
      markedGuess = true;
    }

    const existing = progressUpdates[q.id] ?? progressMap[q.id];
    const rating: ReviewRating = isCorrect ? (showHint || confidence === 'guess' ? 2 : 3) : 1;

    if (!q.synthesized) {
      progressUpdates[q.id] = computeSm2Next(
        existing,
        q.id,
        'question',
        rating,
        new Date(),
        resolveQuestionMasteryOptions(q, mod)
      );
    }

    questionOutcomes.push({ type: q.type, tags: q.tags || [], correct: isCorrect });

    const ls = lessonStats[q.lesson_id] || {
      lessonId: q.lesson_id,
      lessonTitle: q.lessonTitle,
      unitTitle: q.unitTitle,
      correct: 0,
      total: 0,
    };
    ls.total += 1;
    if (isCorrect) ls.correct += 1;
    lessonStats[q.lesson_id] = ls;

    if (isCorrect) {
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      correctCount += 1;
      const val = getReviewValue(startSnapshot[q.id]);
      const mult = getComboMultiplier(combo);
      const diffMult = getDifficultyXpMultiplier(q.difficulty);
      lastEarnedXp = Math.max(4, Math.round(10 * val.mult * mult * diffMult));
      totalXp += lastEarnedXp;
      justShined = true;
      soundEngine.playCorrect(combo);
      if (isComboMilestone(combo)) {
        soundEngine.playComboMilestone(combo);
        celebrate.combo(combo);
        showComboToast(comboMilestoneLabel(combo));
      }
    } else {
      combo = 0;
      lastEarnedXp = 0;
      justShined = false;
      missedQuestions.push(q);
      // Automatic in-session spaced retry (in normal Quest & Learn Mode)
      if (!masteryChallenge && !blitzSeconds && (learnMode || !requeuedIds.has(q.id))) {
        requeuedIds.add(q.id);
        if (highPriorityMisconception && idx + 2 < activeQuestions.length) {
          activeQuestions.splice(idx + 2, 0, q);
        } else {
          activeQuestions.push(q);
        }
      }
      if (unsure) soundEngine.playUnsure();
      else soundEngine.playWrong();
    }
    render();
    if (isCorrect && lastEarnedXp > 0 && !zenMode) {
      showFloatingXp(root.querySelector<HTMLElement>('[data-xp-pill]'), lastEarnedXp);
    }
  };

  const handleUndoCheck = () => {
    const q = activeQuestions[idx];
    if (!q || !checked || !prevStateBeforeCheck) return;
    if (prevStateBeforeCheck.prevProg === undefined) delete progressUpdates[q.id];
    else progressUpdates[q.id] = prevStateBeforeCheck.prevProg;
    combo = prevStateBeforeCheck.combo;
    maxCombo = prevStateBeforeCheck.maxCombo;
    totalXp = prevStateBeforeCheck.totalXp;
    correctCount = prevStateBeforeCheck.correctCount;
    missedQuestions.length = prevStateBeforeCheck.missedLen;
    questionOutcomes.length = prevStateBeforeCheck.outcomesLen;
    if (!isCorrect && activeQuestions.length > idx + 1 && activeQuestions[activeQuestions.length - 1]?.id === q.id) {
      activeQuestions.pop();
    }
    checked = false;
    isCorrect = false;
    wasUnsure = false;
    markedGuess = false;
    markedEasy = false;
    confidence = null;
    highPriorityMisconception = false;
    overriddenCorrect = false;
    lastEarnedXp = 0;
    prevStateBeforeCheck = null;
    render();
  };

  const handleMarkEasy = () => {
    const q = activeQuestions[idx];
    if (!q || !checked || !isCorrect || markedEasy) return;
    markedEasy = true;
    markedGuess = false;
    if (!q.synthesized) {
      const prev = prevStateBeforeCheck?.prevProg ?? progressMap[q.id];
      progressUpdates[q.id] = computeSm2Next(
        prev,
        q.id,
        'question',
        4,
        new Date(),
        resolveQuestionMasteryOptions(q, mod)
      );
    }
    render();
  };

  const handleOverrideCorrect = () => {
    const q = activeQuestions[idx];
    if (!q || !checked || isCorrect || overriddenCorrect) return;
    overriddenCorrect = true;
    isCorrect = true;
    correctCount += 1;
    combo += 1;
    if (combo > maxCombo) maxCombo = combo;
    if (!q.synthesized) {
      const prev = prevStateBeforeCheck?.prevProg ?? progressMap[q.id];
      progressUpdates[q.id] = computeSm2Next(
        prev,
        q.id,
        'question',
        3,
        new Date(),
        resolveQuestionMasteryOptions(q, mod)
      );
    }
    if (questionOutcomes.length > 0) questionOutcomes[questionOutcomes.length - 1].correct = true;
    soundEngine.playCorrect(combo);
    render();
  };

  const handleMarkGuess = () => {
    const q = activeQuestions[idx];
    if (!q || !checked || !isCorrect || markedGuess) return;
    markedGuess = true;
    if (!q.synthesized) {
      const prev = progressMap[q.id];
      progressUpdates[q.id] = computeGuessNext(prev, q.id, 'question');
    }
    render();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!root.isConnected) {
      document.removeEventListener('keydown', onKeyDown);
      return;
    }
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (finished) return;
    const q = activeQuestions[idx];
    if (!q) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && checked) {
      e.preventDefault();
      handleUndoCheck();
      return;
    }

    if (!masteryChallenge && (e.key === 'n' || e.key === 'N')) {
      const notes = lessonNotesById?.[q.lesson_id];
      if (notes && (notes.summary_md?.trim() || (notes.glossary?.length ?? 0) > 0)) {
        showNotes = !showNotes;
        render();
        return;
      }
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (!checked && isAnswerComplete(q, currentAnswer)) handleCheck(false);
      else if (checked) void advance();
      return;
    }
    if (!masteryChallenge && !checked && (e.key === 'h' || e.key === 'H') && (q.payload as any).hint) {
      showHint = !showHint;
      render();
      return;
    }
    if (!checked && (q.type === 'mcq' || q.type === 'predict_output' || q.type === 'code_review')) {
      const n = Number(e.key);
      const optsLen = (q.payload as McqPayload).options.length;
      if (n >= 1 && n <= optsLen) {
        soundEngine.playSelect();
        currentAnswer = { kind: 'option', index: n - 1 };
        render();
      }
    }
    if (!checked && q.type === 'multi_mcq') {
      const n = Number(e.key);
      const optsLen = (q.payload as MultiMcqPayload).options.length;
      if (n >= 1 && n <= optsLen) {
        const cur = currentAnswer?.kind === 'multi_option' ? currentAnswer.indices : [];
        const set = new Set(cur);
        if (set.has(n - 1)) set.delete(n - 1);
        else set.add(n - 1);
        soundEngine.playSelect();
        currentAnswer = { kind: 'multi_option', indices: Array.from(set).sort((a, b) => a - b) };
        render();
      }
    }
    if (!checked && q.type === 'true_false') {
      if (e.key === '1') {
        soundEngine.playSelect();
        currentAnswer = { kind: 'bool', value: true };
        render();
      } else if (e.key === '2') {
        soundEngine.playSelect();
        currentAnswer = { kind: 'bool', value: false };
        render();
      }
    }
  };
  document.addEventListener('keydown', onKeyDown);

  const render = () => {
    if (finished) {
      const accuracy = activeQuestions.length > 0 ? Math.round((correctCount / activeQuestions.length) * 100) : 0;
      const levelBefore = profileBefore ? computeLevelFromXp(profileBefore.xp_total).level : 0;
      const levelAfter = profileBefore ? computeLevelFromXp(profileBefore.xp_total + totalXp).level : 0;
      const leveledUp = levelAfter > levelBefore;
      const hitDailyGoal =
        Boolean(profileBefore) &&
        profileBefore!.xp_today < profileBefore!.daily_xp_goal &&
        profileBefore!.xp_today + totalXp >= profileBefore!.daily_xp_goal;
      const breakdown = Object.values(lessonStats).sort(
        (a, b) => a.correct / Math.max(1, a.total) - b.correct / Math.max(1, b.total)
      );

      root.innerHTML = `
        <div class="study-session-shell">
          <div class="study-complete-card taro-card animate-pop-in">
            ${
              masteryChallenge
                ? challengePassed
                  ? `<div class="study-celebration-pill is-mastery">Mastery Test passed! ${escapeHtml(masteryChallenge.label)} is now Mastered (+40 XP)</div>`
                  : `<div class="study-celebration-pill is-warn">Scored ${accuracy}% (need ${masteryChallenge.passPct}% to crown). Your progress was still saved.</div>`
                : ''
            }
            ${
              leveledUp
                ? `<div class="study-celebration-pill is-level">Level up! You're now level ${levelAfter}</div>`
                : ''
            }
            ${
              hitDailyGoal
                ? `<div class="study-celebration-pill is-goal">Daily goal hit!</div>`
                : ''
            }
            <div class="study-complete-kicker">${accuracy === 100 ? 'Perfect run' : 'Session complete'}</div>
            <h2 class="study-complete-title">${escapeHtml(title)}</h2>
            <div class="study-stat-row">
              <div class="study-stat-box study-stat-in" style="animation-delay:0ms"><div class="study-stat-num" data-xp-countup>+0</div><div class="study-stat-label">XP earned</div></div>
              <div class="study-stat-box study-stat-in" style="animation-delay:90ms"><div class="study-stat-num">${accuracy}%</div><div class="study-stat-label">${correctCount}/${activeQuestions.length} correct</div></div>
              <div class="study-stat-box study-stat-in" style="animation-delay:180ms"><div class="study-stat-num">${maxCombo}x</div><div class="study-stat-label">Best combo</div></div>
            </div>
            ${
              tierUps.length > 0
                ? `<div class="study-tierup-box animate-pop-in">
                    <div class="study-tierup-head">${tierUps.length === 1 ? 'Lesson levelled up' : `${tierUps.length} lessons levelled up`}</div>
                    ${tierUps
                      .slice(0, 4)
                      .map(
                        (u) => `<div class="study-tierup-row">
                          <span>${escapeHtml(u.lessonTitle)}</span>
                          <span>${TIER_LABELS[u.from]} → <strong>${TIER_LABELS[u.to]}</strong></span>
                        </div>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
            ${
              breakdown.length > 1
                ? `<div class="study-breakdown-box">
                    <div class="study-section-label">By topic, weakest first</div>
                    ${breakdown
                      .map((b) => {
                        const bpct = Math.round((b.correct / Math.max(1, b.total)) * 100);
                        const barColor = bpct >= 80 ? '#1FBB74' : bpct >= 50 ? '#FFB700' : '#FA5130';
                        return `<div class="study-breakdown-row">
                          <div class="study-breakdown-info">
                            <div class="study-breakdown-unit taro-muted">${escapeHtml(b.unitTitle)}</div>
                            <div class="study-breakdown-title">${escapeHtml(b.lessonTitle)}</div>
                            <div class="study-progress-track"><div class="study-progress-fill" style="width:${bpct}%;background:${barColor}"></div></div>
                          </div>
                          <span class="study-breakdown-pct" style="color:${barColor}">${b.correct}/${b.total} (${bpct}%)</span>
                        </div>`;
                      })
                      .join('')}
                  </div>`
                : ''
            }
            ${
              missedQuestions.length > 0
                ? `<div class="study-missed-box">
                    <div class="study-section-label">Review what you missed (${missedQuestions.length})</div>
                    ${missedQuestions
                      .map(
                        (mq) => `<div class="study-missed-row">
                          <div class="study-missed-q">${renderRichHtml(mq.payload.prompt, { inline: true, glossary })}</div>
                          <div class="study-missed-a"><strong>Answer:</strong> ${escapeHtml(summarizeCorrectAnswer(mq))}</div>
                        </div>`
                      )
                      .join('')}
                  </div>`
                : `<div class="study-perfect-note">Clean run, every answer spot on.</div>`
            }
            <div class="study-row-end">
              ${
                missedQuestions.length > 0 && !masteryChallenge
                  ? `<button type="button" class="taro-btn" data-retry-missed>Retry missed (${missedQuestions.length})</button>`
                  : ''
              }
              ${
                !masteryChallenge && masteryChallengeHint && !tierUps.some((u) => u.to === 'crowned')
                  ? `<button type="button" class="taro-btn study-btn-mastery" data-launch-mastery-hint>${escapeHtml(masteryChallengeHint.label)}</button>`
                  : ''
              }
              ${
                nextLessonHint
                  ? `<button type="button" class="taro-btn taro-btn-primary study-btn-pop" data-next-lesson>${escapeHtml(nextLessonHint.label)}</button>`
                  : ''
              }
              <button type="button" class="taro-btn${nextLessonHint ? '' : ' taro-btn-primary'}" data-done>${nextLessonHint ? 'Done for now' : 'Back to module'}</button>
            </div>
          </div>
        </div>
      `;
      cancelCountUp = animateCountUp(root.querySelector<HTMLElement>('[data-xp-countup]'), totalXp);
      root.querySelector('[data-retry-missed]')?.addEventListener('click', () => startRetryMissed());
      root.querySelector('[data-launch-mastery-hint]')?.addEventListener('click', () => masteryChallengeHint?.onLaunch());
      root.querySelector('[data-next-lesson]')?.addEventListener('click', () => nextLessonHint?.onLaunch());
      root.querySelector('[data-done]')?.addEventListener('click', () => callbacks.onClose());
      return;
    }

    const q = activeQuestions[idx];
    const pct = Math.round(((idx + (checked ? 1 : 0)) / Math.max(1, activeQuestions.length)) * 100);
    const val = getReviewValue(startSnapshot[q.id]);
    const canCheck = isAnswerComplete(q, currentAnswer);
    const currentNotes = lessonNotesById?.[q.lesson_id];
    const hasNotes = !masteryChallenge && Boolean(currentNotes && (currentNotes.summary_md?.trim() || (currentNotes.glossary?.length ?? 0) > 0));
    const maxMistakes = masteryChallenge
      ? Math.floor(activeQuestions.length * (1 - masteryChallenge.passPct / 100))
      : 0;
    const mistakesLeft = Math.max(0, maxMistakes - missedQuestions.length);
    const diffLabel = q.difficulty === 'easy' ? 'Easy' : q.difficulty === 'hard' ? 'Hard' : 'Medium';
    const diffClass = q.difficulty === 'easy' ? 'is-good' : q.difficulty === 'hard' ? 'is-warn' : '';
    const isRetrySlot = requeuedIds.has(q.id) && idx >= opts.questions.length;
    const solutionSteps = Array.isArray((q.payload as any).solution_steps)
      ? ((q.payload as any).solution_steps as string[])
      : [];
    const followupPrompt = (q.payload as any).followup_prompt as string | undefined;
    const followupAnswer = (q.payload as any).followup_answer as string | undefined;

    root.innerHTML = `
      <div class="study-session-shell${zenMode ? ' is-zen' : ''}">
        <div class="study-session-topbar">
          <button type="button" class="taro-btn" data-exit>Close</button>
          <div class="study-progress-track"><div class="study-progress-fill${justShined ? ' study-bar-shine' : ''}" style="width:${pct}%"></div></div>
          <div class="study-session-counters">
            ${
              blitzLeft > 0
                ? `<span class="study-pill is-mastery-pill" data-blitz-timer>⚡ ${formatSeconds(blitzLeft)}</span>`
                : ''
            }
            ${
              masteryChallenge
                ? `<span class="study-pill is-mastery-pill" title="Score at least ${masteryChallenge.passPct}% to master">Mastery Test · ${
                    mistakesLeft === 0 ? 'No mistakes left' : `${mistakesLeft} mistake${mistakesLeft === 1 ? '' : 's'} left`
                  }</span>`
                : ''
            }
            ${
              hasNotes
                ? `<button type="button" class="taro-btn${showNotes ? ' taro-btn-primary' : ''}" data-toggle-notes title="Peek at lesson notes (N)">Notes</button>`
                : ''
            }
            <button type="button" class="taro-btn${focusRunning ? ' taro-btn-primary' : ''}" data-focus-pill title="Toggle focus timer (logs study minutes)">${
              focusRunning || focusSec > 0 ? `⏱ ${formatSeconds(focusSec)}` : '⏱'
            }</button>
            <button type="button" class="taro-btn${zenMode ? ' taro-btn-primary' : ''}" data-toggle-zen title="Toggle distraction-free Zen mode">Zen</button>
            <span class="study-pill">${idx + 1}/${activeQuestions.length}</span>
            ${!zenMode && combo >= 2 ? `<span class="study-pill is-combo">${combo}x combo</span>` : ''}
            ${!zenMode ? `<span class="study-pill" data-xp-pill>+${totalXp} XP</span>` : ''}
          </div>
        </div>
        ${showNotes ? renderNotesDrawerHtml(currentNotes, glossary) : ''}
        <div class="study-session-card taro-card">
          <div class="study-q-meta">
            <span class="study-badge">${escapeHtml(QUESTION_TYPE_LABELS[q.type] || q.type.replace('_', ' '))}</span>
            <span class="study-badge ${diffClass}">${diffLabel}</span>
            ${isRetrySlot ? `<span class="study-badge is-warn">Retry</span>` : ''}
            <span class="taro-muted">${escapeHtml(q.unitTitle)} / ${escapeHtml(q.lessonTitle)}</span>
            ${!masteryChallenge && !zenMode && val.label ? `<span class="study-badge is-warn">${escapeHtml(val.label)}</span>` : ''}
          </div>
          <div class="study-q-body"></div>
          ${
            !masteryChallenge && (q.payload as any).hint && !checked
              ? `<div class="study-hint-wrap">
                  <button type="button" class="study-ghost-btn" data-hint>${showHint ? 'Hide hint' : 'Show hint (H)'}</button>
                  ${showHint ? `<div class="study-hint-box">${renderRichHtml((q.payload as any).hint, { inline: true, glossary })}</div>` : ''}
                </div>`
              : ''
          }
          ${
            checked
              ? `<div class="study-feedback-box ${isCorrect ? 'is-correct study-correct-pop' : 'is-wrong'}">
                  <div class="study-feedback-head">
                    <strong>${
                      isCorrect
                        ? markedGuess
                          ? 'Scheduled back in 6 hours'
                          : markedEasy
                            ? 'Marked Too Easy (accelerated mastery)'
                            : overriddenCorrect
                              ? 'Accepted as correct'
                              : zenMode
                                ? 'Correct'
                                : `Correct (+${lastEarnedXp} XP)`
                        : wasUnsure
                          ? 'Revealed (re-queued for review)'
                          : 'Not quite'
                    }</strong>
                    <div class="study-btn-group">
                      ${
                        isCorrect && !markedEasy && !q.synthesized
                          ? `<button type="button" class="study-ghost-btn" data-mark-easy>Too easy</button>`
                          : ''
                      }
                      ${
                        isCorrect && !markedGuess && !q.synthesized
                          ? `<button type="button" class="study-ghost-btn" data-guess>That was a guess</button>`
                          : ''
                      }
                      ${
                        !isCorrect && (q.type === 'short_answer' || q.type === 'kata') && !wasUnsure
                          ? `<button type="button" class="study-ghost-btn" data-override-ok>${q.type === 'kata' ? 'My solution matches' : 'I was right'}</button>`
                          : ''
                      }
                      <button type="button" class="study-ghost-btn" data-undo-check title="Undo (Ctrl+Z)">Undo</button>
                      ${
                        canEdit && callbacks.onQuickEditQuestion && !q.synthesized
                          ? `<button type="button" class="study-ghost-btn" data-quick-edit>Edit</button>`
                          : ''
                      }
                    </div>
                  </div>
                  ${
                    !isCorrect
                      ? `<div class="study-feedback-answer"><strong>Answer:</strong> ${escapeHtml(summarizeCorrectAnswer(q))}</div>`
                      : ''
                  }
                  <div class="study-feedback-expl">${renderRichHtml(q.payload.explanation || '', { inline: false, glossary })}</div>
                  ${
                    solutionSteps.length > 0
                      ? `<div class="study-steps-box">
                          <div class="study-steps-head">
                            <strong>Worked solution (${Math.min(revealedSolutionSteps, solutionSteps.length)}/${solutionSteps.length})</strong>
                            ${
                              revealedSolutionSteps < solutionSteps.length
                                ? `<button type="button" class="study-ghost-btn" data-reveal-step>Reveal next step</button>`
                                : ''
                            }
                          </div>
                          ${
                            revealedSolutionSteps > 0
                              ? `<ol class="study-steps-list">${solutionSteps
                                  .slice(0, revealedSolutionSteps)
                                  .map((st) => `<li>${renderRichHtml(st, { inline: true, glossary })}</li>`)
                                  .join('')}</ol>`
                              : ''
                          }
                        </div>`
                      : ''
                  }
                  ${
                    isCorrect && followupPrompt
                      ? `<div class="study-followup-box">
                          <div><strong>Go deeper:</strong> ${renderRichHtml(followupPrompt, { inline: true, glossary })}</div>
                          ${
                            followupAnswer
                              ? showFollowupAnswer
                                ? `<div class="study-followup-ans">${renderRichHtml(followupAnswer, { inline: false, glossary })}</div>`
                                : `<button type="button" class="study-ghost-btn" data-show-followup style="margin-top:4px">Reveal answer</button>`
                              : ''
                          }
                        </div>`
                      : ''
                  }
                </div>`
              : ''
          }
                  ${
                    highPriorityMisconception
                      ? `<div class="study-misconception-banner">High-priority misconception (marked Sure): queued for early repair in 2 questions.</div>`
                      : ''
                  }
                  <div class="study-meta-mount"></div>
          <div class="study-session-footer">
            ${
              !checked
                ? `<div class="study-confidence-bar" role="group" aria-label="Confidence before checking">
                     <span class="taro-muted" style="font-size:11px;font-weight:600">Confidence</span>
                     ${(['guess', 'unsure', 'sure'] as const)
                       .map(
                         (c) =>
                           `<button type="button" class="study-len-btn${confidence === c ? ' is-active' : ''}" data-set-conf="${c}">${
                             c === 'guess' ? 'Guess' : c === 'unsure' ? 'Unsure' : 'Sure'
                           }</button>`
                       )
                       .join('')}
                   </div>
                   <div class="study-btn-group">
                     <button type="button" class="taro-btn" data-unsure>Not sure</button>
                     <button type="button" class="taro-btn taro-btn-primary" data-check ${canCheck ? '' : 'disabled'}>Check answer</button>
                   </div>`
                : `<span></span>
                   <button type="button" class="taro-btn taro-btn-primary" data-next>${
                     idx + 1 >= activeQuestions.length ? 'Finish session' : 'Continue'
                   }</button>`
            }
          </div>
        </div>
      </div>
    `;

    const bodyMount = root.querySelector<HTMLElement>('.study-q-body')!;
    renderQuestionInteractive(bodyMount, q, currentAnswer, glossary, {
      locked: checked,
      showTruth: checked,
      onChange: (next) => {
        currentAnswer = next;
        render();
      },
    });

    if (!q.synthesized) {
      const metaMount = root.querySelector<HTMLElement>('.study-meta-mount')!;
      metaMount.appendChild(
        renderBookmarkAndNoteStrip(
          q.id,
          'question',
          progressMap,
          callbacks.onUpdateItemMeta,
          render,
          q.payload.prompt
        )
      );
    }

    root.querySelector('[data-exit]')?.addEventListener('click', () => {
      stopTimers();
      callbacks.onClose();
    });
    root.querySelector('[data-focus-pill]')?.addEventListener('click', toggleFocusTimer);
    root.querySelector('[data-toggle-zen]')?.addEventListener('click', () => {
      zenMode = !zenMode;
      render();
    });
    root.querySelector('[data-toggle-notes]')?.addEventListener('click', () => {
      showNotes = !showNotes;
      render();
    });
    root.querySelector('[data-close-notes]')?.addEventListener('click', () => {
      showNotes = false;
      render();
    });
    root.querySelector('[data-hint]')?.addEventListener('click', () => {
      showHint = !showHint;
      render();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-set-conf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.setConf as 'guess' | 'unsure' | 'sure';
        confidence = confidence === next ? null : next;
        render();
      });
    });
    root.querySelector('[data-unsure]')?.addEventListener('click', () => handleCheck(true));
    root.querySelector('[data-check]')?.addEventListener('click', () => handleCheck(false));
    root.querySelector('[data-guess]')?.addEventListener('click', () => handleMarkGuess());
    root.querySelector('[data-mark-easy]')?.addEventListener('click', () => handleMarkEasy());
    root.querySelector('[data-override-ok]')?.addEventListener('click', () => handleOverrideCorrect());
    root.querySelector('[data-undo-check]')?.addEventListener('click', () => handleUndoCheck());
    root.querySelector('[data-quick-edit]')?.addEventListener('click', () => {
      stopTimers();
      callbacks.onQuickEditQuestion?.(q.unitId, q.lesson_id);
    });
    root.querySelector('[data-reveal-step]')?.addEventListener('click', () => {
      revealedSolutionSteps += 1;
      render();
    });
    root.querySelector('[data-show-followup]')?.addEventListener('click', () => {
      showFollowupAnswer = true;
      render();
    });
    root.querySelector('[data-next]')?.addEventListener('click', () => void advance());
  };

  render();
  return () => {
    stopTimers();
    document.removeEventListener('keydown', onKeyDown);
    if (cancelCountUp) cancelCountUp();
  };
}

/**
 * Interactive 3D Flashcard flip session with Space flip, touch swipe gestures, 1-4 SM-2 ratings, and interval previews.
 */
export function renderFlashcardSession(
  root: HTMLElement,
  opts: {
    title: string;
    cards: EnrichedFlashcard[];
    progressMap: Record<string, StudyProgress>;
    glossary: StudyGlossaryTerm[];
    lessonNotesById?: Record<string, LessonNotesEntry>;
    mod?: StudyModule;
    profileBefore?: StudyProfile;
    nextLessonHint?: { label: string; onLaunch: () => void };
    callbacks: SessionSaveCallbacks;
  }
): () => void {
  const { title, progressMap, glossary, lessonNotesById, mod, profileBefore, nextLessonHint, callbacks } = opts;
  let activeCards: EnrichedFlashcard[] = [...opts.cards];
  const tiersBefore = snapshotLessonTiers(
    mod,
    activeCards.map((c) => c.lesson_id),
    progressMap
  );

  let idx = 0;
  let flipped = false;
  let showHint = false;
  let showNotes = false;
  let typeMode = false;
  let typedAnswer = '';
  let zenMode = false;
  let totalXp = 0;
  let goodCount = 0;
  let combo = 0;
  let maxCombo = 0;
  let finished = false;
  let progressUpdates: Record<string, StudyProgress> = {};
  let againCards: EnrichedFlashcard[] = [];
  let lessonStats: Record<string, { lessonId: string; lessonTitle: string; unitTitle: string; correct: number; total: number }> = {};
  let tierUps: LessonTierUp[] = [];
  let cancelCountUp: (() => void) | null = null;
  let swipeLocked = false;
  let lastCardUndo: {
    idx: number;
    cardId: string;
    prevProg: StudyProgress | undefined;
    totalXp: number;
    goodCount: number;
    combo: number;
    maxCombo: number;
    againLen: number;
  } | null = null;

  const startRetryAgain = () => {
    if (againCards.length === 0) return;
    if (cancelCountUp) { cancelCountUp(); cancelCountUp = null; }
    activeCards = [...againCards];
    idx = 0;
    flipped = false;
    showHint = false;
    showNotes = false;
    totalXp = 0;
    goodCount = 0;
    combo = 0;
    maxCombo = 0;
    finished = false;
    progressUpdates = {};
    againCards = [];
    lessonStats = {};
    tierUps = [];
    render();
  };

  const doFlip = () => {
    if (flipped) return;
    soundEngine.playFlip();
    flipped = true;
    const inner = root.querySelector<HTMLElement>('.study-card-inner');
    if (inner) {
      inner.classList.add('is-flipped');
      window.setTimeout(() => render(), 240);
    } else {
      render();
    }
  };

  const rate = async (rating: ReviewRating) => {
    const card = activeCards[idx];
    if (!card) return;
    lastCardUndo = {
      idx,
      cardId: card.id,
      prevProg: progressUpdates[card.id],
      totalXp,
      goodCount,
      combo,
      maxCombo,
      againLen: againCards.length,
    };
    const prev = progressUpdates[card.id] ?? progressMap[card.id];
    progressUpdates[card.id] = computeSm2Next(
      prev,
      card.id,
      'flashcard',
      rating,
      new Date(),
      resolveFlashcardMasteryOptions(card.lesson_id, mod)
    );
    const xp = rating === 1 ? 2 : rating === 2 ? 6 : rating === 3 ? 10 : 12;
    totalXp += xp;

    const ls = lessonStats[card.lesson_id] || {
      lessonId: card.lesson_id,
      lessonTitle: card.lessonTitle,
      unitTitle: card.unitTitle,
      correct: 0,
      total: 0,
    };
    ls.total += 1;
    if (rating >= 2) ls.correct += 1;
    lessonStats[card.lesson_id] = ls;

    if (rating >= 2) {
      goodCount += 1;
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      soundEngine.playCorrect(combo);
      if (isComboMilestone(combo)) {
        soundEngine.playComboMilestone(combo);
        celebrate.combo(combo);
        showComboToast(comboMilestoneLabel(combo));
      }
    } else {
      combo = 0;
      againCards.push(card);
      soundEngine.playWrong();
    }

    if (idx + 1 >= activeCards.length) {
      finished = true;
      const perfect = goodCount === activeCards.length && activeCards.length > 0;
      await callbacks.onRecordReview({
        progressUpdates,
        xpEarned: totalXp,
        answeredCount: activeCards.length,
        correctCount: goodCount,
        sessionCompleted: true,
        maxCombo,
      });
      const mergedAfter: Record<string, StudyProgress> = { ...progressMap, ...progressUpdates };
      tierUps = computeLessonTierUps(mod, tiersBefore, mergedAfter);
      const levelBefore = profileBefore ? computeLevelFromXp(profileBefore.xp_total).level : 0;
      const levelAfter = profileBefore ? computeLevelFromXp(profileBefore.xp_total + totalXp).level : 0;
      if (levelAfter > levelBefore) {
        soundEngine.playLevelUp();
        celebrate.levelUp();
      } else {
        soundEngine.playSessionComplete(perfect);
        celebrate.session(perfect);
      }
      if (tierUps.length > 0) {
        window.setTimeout(() => soundEngine.playTierUp(), 900);
      }
      render();
      return;
    }

    idx += 1;
    flipped = false;
    showHint = false;
    showNotes = false;
    typedAnswer = '';
    render();
    if (!zenMode) showFloatingXp(root.querySelector<HTMLElement>('[data-xp-pill]'), xp);
  };

  const undoLastRating = () => {
    if (!lastCardUndo || finished) return;
    const u = lastCardUndo;
    if (u.prevProg === undefined) delete progressUpdates[u.cardId];
    else progressUpdates[u.cardId] = u.prevProg;
    idx = u.idx;
    totalXp = u.totalXp;
    goodCount = u.goodCount;
    combo = u.combo;
    maxCombo = u.maxCombo;
    againCards.length = u.againLen;
    flipped = true;
    lastCardUndo = null;
    render();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!root.isConnected) {
      document.removeEventListener('keydown', onKeyDown);
      return;
    }
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      if (e.key === 'Enter' && !flipped) {
        e.preventDefault();
        doFlip();
      }
      return;
    }
    if (finished || swipeLocked) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && lastCardUndo) {
      e.preventDefault();
      undoLastRating();
      return;
    }
    const card = activeCards[idx];
    if (card && (e.key === 'n' || e.key === 'N')) {
      const notes = lessonNotesById?.[card.lesson_id];
      if (notes && (notes.summary_md?.trim() || (notes.glossary?.length ?? 0) > 0)) {
        showNotes = !showNotes;
        render();
        return;
      }
    }
    if (!flipped && (e.key === 'h' || e.key === 'H') && card?.hint) {
      showHint = !showHint;
      render();
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') {
      if (!flipped) {
        e.preventDefault();
        doFlip();
      }
      return;
    }
    if (flipped && ['1', '2', '3', '4'].includes(e.key)) {
      e.preventDefault();
      void rate(Number(e.key) as ReviewRating);
    }
  };
  document.addEventListener('keydown', onKeyDown);

  const render = () => {
    if (finished) {
      const pct = activeCards.length > 0 ? Math.round((goodCount / activeCards.length) * 100) : 0;
      const levelBefore = profileBefore ? computeLevelFromXp(profileBefore.xp_total).level : 0;
      const levelAfter = profileBefore ? computeLevelFromXp(profileBefore.xp_total + totalXp).level : 0;
      const leveledUp = levelAfter > levelBefore;
      const hitDailyGoal =
        Boolean(profileBefore) &&
        profileBefore!.xp_today < profileBefore!.daily_xp_goal &&
        profileBefore!.xp_today + totalXp >= profileBefore!.daily_xp_goal;
      const breakdown = Object.values(lessonStats).sort(
        (a, b) => a.correct / Math.max(1, a.total) - b.correct / Math.max(1, b.total)
      );

      root.innerHTML = `
        <div class="study-session-shell">
          <div class="study-complete-card taro-card animate-pop-in">
            ${leveledUp ? `<div class="study-celebration-pill is-level">Level up! You're now level ${levelAfter}</div>` : ''}
            ${hitDailyGoal ? `<div class="study-celebration-pill is-goal">Daily goal hit!</div>` : ''}
            <div class="study-complete-kicker">${pct === 100 ? 'Perfect deck' : 'Deck complete'}</div>
            <h2 class="study-complete-title">${escapeHtml(title)}</h2>
            <div class="study-stat-row">
              <div class="study-stat-box study-stat-in" style="animation-delay:0ms"><div class="study-stat-num" data-xp-countup>+0</div><div class="study-stat-label">XP earned</div></div>
              <div class="study-stat-box study-stat-in" style="animation-delay:90ms"><div class="study-stat-num">${pct}%</div><div class="study-stat-label">${goodCount}/${activeCards.length} recalled</div></div>
              <div class="study-stat-box study-stat-in" style="animation-delay:180ms"><div class="study-stat-num">${maxCombo}x</div><div class="study-stat-label">Best streak</div></div>
            </div>
            ${
              tierUps.length > 0
                ? `<div class="study-tierup-box animate-pop-in">
                    <div class="study-tierup-head">${tierUps.length === 1 ? 'Lesson levelled up' : `${tierUps.length} lessons levelled up`}</div>
                    ${tierUps
                      .slice(0, 4)
                      .map(
                        (u) => `<div class="study-tierup-row">
                          <span>${escapeHtml(u.lessonTitle)}</span>
                          <span>${TIER_LABELS[u.from]} → <strong>${TIER_LABELS[u.to]}</strong></span>
                        </div>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
            ${
              breakdown.length > 1
                ? `<div class="study-breakdown-box">
                    <div class="study-section-label">By topic, weakest first</div>
                    ${breakdown
                      .map((b) => {
                        const bpct = Math.round((b.correct / Math.max(1, b.total)) * 100);
                        const barColor = bpct >= 80 ? '#1FBB74' : bpct >= 50 ? '#FFB700' : '#FA5130';
                        return `<div class="study-breakdown-row">
                          <div class="study-breakdown-info">
                            <div class="study-breakdown-unit taro-muted">${escapeHtml(b.unitTitle)}</div>
                            <div class="study-breakdown-title">${escapeHtml(b.lessonTitle)}</div>
                            <div class="study-progress-track"><div class="study-progress-fill" style="width:${bpct}%;background:${barColor}"></div></div>
                          </div>
                          <span class="study-breakdown-pct" style="color:${barColor}">${b.correct}/${b.total} (${bpct}%)</span>
                        </div>`;
                      })
                      .join('')}
                  </div>`
                : ''
            }
            <div class="study-row-end">
              ${
                againCards.length > 0
                  ? `<button type="button" class="taro-btn" data-retry-again>Retry missed (${againCards.length})</button>`
                  : ''
              }
              ${
                nextLessonHint
                  ? `<button type="button" class="taro-btn taro-btn-primary study-btn-pop" data-next-lesson>${escapeHtml(nextLessonHint.label)}</button>`
                  : ''
              }
              <button type="button" class="taro-btn${nextLessonHint ? '' : ' taro-btn-primary'}" data-done>${nextLessonHint ? 'Done for now' : 'Back to module'}</button>
            </div>
          </div>
        </div>
      `;
      cancelCountUp = animateCountUp(root.querySelector<HTMLElement>('[data-xp-countup]'), totalXp);
      root.querySelector('[data-retry-again]')?.addEventListener('click', () => startRetryAgain());
      root.querySelector('[data-next-lesson]')?.addEventListener('click', () => nextLessonHint?.onLaunch());
      root.querySelector('[data-done]')?.addEventListener('click', () => callbacks.onClose());
      return;
    }

    const card = activeCards[idx];
    const prog = progressUpdates[card.id] ?? progressMap[card.id];
    const pct = Math.round(((idx + (flipped ? 0.5 : 0)) / Math.max(1, activeCards.length)) * 100);
    const currentNotes = lessonNotesById?.[card.lesson_id];
    const hasNotes = Boolean(currentNotes && (currentNotes.summary_md?.trim() || (currentNotes.glossary?.length ?? 0) > 0));
    const cloze = parseFlashcardCloze(card.front);
    const frontMarkdown = cloze.hasCloze ? cloze.promptHtmlText : card.front;
    const backMarkdown = cloze.hasCloze
      ? `${cloze.answerHtmlText}${card.back && card.back.trim() !== cloze.blanks.join(', ') ? `\n\n${card.back}` : ''}`
      : card.back;

    root.innerHTML = `
      <div class="study-session-shell${zenMode ? ' is-zen' : ''}">
        <div class="study-session-topbar">
          <button type="button" class="taro-btn" data-exit>Close</button>
          <div class="study-progress-track"><div class="study-progress-fill" style="width:${pct}%"></div></div>
          <div class="study-session-counters">
            ${lastCardUndo ? `<button type="button" class="taro-btn" data-fc-undo title="Undo last rating (Ctrl+Z)">Undo</button>` : ''}
            <button type="button" class="taro-btn${typeMode ? ' taro-btn-primary' : ''}" data-fc-type-toggle title="Type your answer before flipping">Type</button>
            <button type="button" class="taro-btn${zenMode ? ' taro-btn-primary' : ''}" data-fc-zen title="Toggle Zen mode">Zen</button>
            ${
              hasNotes
                ? `<button type="button" class="taro-btn${showNotes ? ' taro-btn-primary' : ''}" data-toggle-notes title="Peek at lesson notes (N)">Notes</button>`
                : ''
            }
            <span class="study-pill">${idx + 1}/${activeCards.length}</span>
            ${!zenMode && combo >= 2 ? `<span class="study-pill is-combo">${combo}x</span>` : ''}
            ${!zenMode ? `<span class="study-pill" data-xp-pill>+${totalXp} XP</span>` : ''}
          </div>
        </div>
        ${showNotes ? renderNotesDrawerHtml(currentNotes, glossary) : ''}

        <div class="study-perspective" data-swipe-stage>
          <div class="study-swipe-stamp" data-swipe-stamp></div>
          <div class="study-card-inner${flipped ? ' is-flipped' : ''}" data-card-inner>
            <div class="study-card-face study-card-front taro-card" data-flip-surface>
              <div class="study-q-meta">
                <span class="study-badge">${cloze.hasCloze ? 'Cloze card' : 'Flashcard'}</span>
                <span class="taro-muted">${escapeHtml(card.unitTitle)} / ${escapeHtml(card.lessonTitle)}</span>
              </div>
              <div class="study-card-body-center">
                <div class="study-card-side-label">Front</div>
                <div class="study-prose study-card-prose">${renderRichHtml(frontMarkdown, { inline: false, glossary })}</div>
              </div>
              ${
                typeMode && !flipped
                  ? `<div style="margin:8px 0">
                      <input type="text" class="taro-input" placeholder="Type your recall before flipping (Enter to flip)..." value="${escapeHtml(typedAnswer)}" data-fc-typed />
                    </div>`
                  : ''
              }
              ${
                card.hint
                  ? `<div class="study-hint-wrap">
                      <button type="button" class="study-ghost-btn" data-hint>${showHint ? 'Hide hint' : 'Show hint (H)'}</button>
                      ${showHint ? `<div class="study-hint-box">${renderRichHtml(card.hint, { inline: true, glossary })}</div>` : ''}
                    </div>`
                  : ''
              }
              <div class="study-flip-cta">
                <button type="button" class="taro-btn taro-btn-primary study-btn-pop" data-flip>Flip card (Space)</button>
              </div>
            </div>

            <div class="study-card-face study-card-back taro-card">
              <div class="study-q-meta">
                <span class="study-badge is-good">Answer</span>
                <span class="taro-muted">${escapeHtml(card.unitTitle)} / ${escapeHtml(card.lessonTitle)}</span>
              </div>
              <div class="study-card-front-recap taro-muted">${renderRichHtml(frontMarkdown, { inline: true, glossary })}</div>
              ${
                typeMode && typedAnswer.trim()
                  ? `<div class="study-hint-box" style="margin-bottom:8px"><strong>Your answer:</strong> ${escapeHtml(typedAnswer)}</div>`
                  : ''
              }
              <div class="study-card-body-center">
                <div class="study-prose study-card-prose">${renderRichHtml(backMarkdown, { inline: false, glossary })}</div>
              </div>
              <div class="study-swipe-hint taro-muted">Swipe: ← Again · ↓ Hard · → Good · ↑ Easy</div>
            </div>
          </div>
        </div>

        ${
          flipped
            ? `<div class="study-srs-grid animate-pop-in">
                <button type="button" class="study-srs-btn is-again study-btn-pop" data-rate="1"><span>1 · Again</span><small>${formatIntervalPreview(prog, 1)}</small></button>
                <button type="button" class="study-srs-btn is-hard study-btn-pop" data-rate="2"><span>2 · Hard</span><small>${formatIntervalPreview(prog, 2)}</small></button>
                <button type="button" class="study-srs-btn is-good study-btn-pop" data-rate="3"><span>3 · Good</span><small>${formatIntervalPreview(prog, 3)}</small></button>
                <button type="button" class="study-srs-btn is-easy study-btn-pop" data-rate="4"><span>4 · Easy</span><small>${formatIntervalPreview(prog, 4)}</small></button>
              </div>`
            : ''
        }
        <div class="study-meta-mount"></div>
      </div>
    `;

    root.querySelector<HTMLElement>('.study-meta-mount')?.appendChild(
      renderBookmarkAndNoteStrip(
        card.id,
        'flashcard',
        progressMap,
        callbacks.onUpdateItemMeta,
        render,
        flipped ? card.back : card.front
      )
    );

    root.querySelector('[data-exit]')?.addEventListener('click', () => callbacks.onClose());
    root.querySelector('[data-fc-undo]')?.addEventListener('click', () => undoLastRating());
    root.querySelector('[data-fc-type-toggle]')?.addEventListener('click', () => {
      typeMode = !typeMode;
      render();
    });
    root.querySelector('[data-fc-zen]')?.addEventListener('click', () => {
      zenMode = !zenMode;
      render();
    });
    root.querySelector<HTMLInputElement>('[data-fc-typed]')?.addEventListener('input', (e) => {
      typedAnswer = (e.target as HTMLInputElement).value;
    });
    root.querySelector('[data-toggle-notes]')?.addEventListener('click', () => {
      showNotes = !showNotes;
      render();
    });
    root.querySelector('[data-close-notes]')?.addEventListener('click', () => {
      showNotes = false;
      render();
    });
    root.querySelector('[data-hint]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      showHint = !showHint;
      render();
    });
    root.querySelector('[data-flip]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      doFlip();
    });
    root.querySelector('[data-flip-surface]')?.addEventListener('click', (e) => {
      if (flipped) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, input, textarea, .study-tip-term')) return;
      doFlip();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-rate]').forEach((btn) => {
      btn.addEventListener('click', () => void rate(Number(btn.dataset.rate) as ReviewRating));
    });

    if (flipped) {
      const stage = root.querySelector<HTMLElement>('[data-swipe-stage]');
      const stamp = root.querySelector<HTMLElement>('[data-swipe-stamp]');
      if (stage && stamp) {
        const SWIPE_THRESHOLD = 78;
        let active = false;
        let startX = 0;
        let startY = 0;
        let dx = 0;
        let dy = 0;
        let lockedAxis: 'none' | 'x' | 'y' = 'none';

        stage.addEventListener('touchstart', (e) => {
          if (swipeLocked || e.touches.length !== 1) return;
          const t = e.target as HTMLElement | null;
          if (t?.closest('button, input, textarea, a, .study-tip-term')) return;
          active = true;
          lockedAxis = 'none';
          dx = 0;
          dy = 0;
          startX = e.touches[0].clientX;
          startY = e.touches[0].clientY;
        }, { passive: true });

        stage.addEventListener('touchmove', (e) => {
          if (!active || e.touches.length !== 1) return;
          const rawDx = e.touches[0].clientX - startX;
          const rawDy = e.touches[0].clientY - startY;
          if (lockedAxis === 'none') {
            if (Math.hypot(rawDx, rawDy) < 12) return;
            lockedAxis = Math.abs(rawDx) >= Math.abs(rawDy) ? 'x' : 'y';
          }
          dx = lockedAxis === 'x' ? rawDx : rawDx * 0.18;
          dy = lockedAxis === 'y' ? rawDy : rawDy * 0.18;
          stage.style.transition = 'none';
          stage.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${dx * 0.035}deg)`;

          const ratio = Math.min(1, Math.max(Math.abs(dx), Math.abs(dy)) / SWIPE_THRESHOLD);
          let label = '';
          let cls = '';
          if (lockedAxis === 'x') {
            label = dx > 0 ? 'GOOD' : 'AGAIN';
            cls = dx > 0 ? 'is-good' : 'is-again';
          } else {
            label = dy < 0 ? 'EASY' : 'HARD';
            cls = dy < 0 ? 'is-easy' : 'is-hard';
          }
          stamp.textContent = label;
          stamp.className = `study-swipe-stamp is-visible ${cls}`;
          stamp.style.opacity = String(Math.min(1, ratio * 1.15));
        }, { passive: true });

        stage.addEventListener('touchend', () => {
          if (!active) return;
          active = false;
          let chosen: ReviewRating | null = null;
          let flyX = 0;
          let flyY = 0;
          if (lockedAxis === 'x' && Math.abs(dx) >= SWIPE_THRESHOLD) {
            chosen = dx > 0 ? 3 : 1;
            flyX = dx > 0 ? 340 : -340;
          } else if (lockedAxis === 'y' && Math.abs(dy) >= SWIPE_THRESHOLD) {
            chosen = dy < 0 ? 4 : 2;
            flyY = dy < 0 ? -300 : 300;
          }
          stage.style.transition = 'transform 160ms ease-out';
          if (chosen) {
            swipeLocked = true;
            stage.style.transform = `translate3d(${flyX}px, ${flyY}px, 0) rotate(${flyX * 0.04}deg)`;
            const ratingToApply = chosen;
            window.setTimeout(() => {
              swipeLocked = false;
              void rate(ratingToApply);
            }, 150);
          } else {
            stage.style.transform = '';
            stamp.className = 'study-swipe-stamp';
            stamp.style.opacity = '0';
          }
        });
      }
    }
  };

  render();
  return () => {
    document.removeEventListener('keydown', onKeyDown);
    if (cancelCountUp) cancelCountUp();
  };
}

/**
 * Timed Mock Exam runner with setup, countdown timer, navigator, flagging, and per-unit grading.
 */
export function renderMockExamSession(
  root: HTMLElement,
  opts: {
    taro: TaroPluginSdk;
    title: string;
    allQuestions: EnrichedQuestion[];
    progressMap: Record<string, StudyProgress>;
    glossary: StudyGlossaryTerm[];
    mod?: StudyModule;
    callbacks: SessionSaveCallbacks;
  }
): () => void {
  const { taro, title, allQuestions, progressMap, glossary, mod, callbacks } = opts;
  let phase: 'setup' | 'running' | 'results' = 'setup';
  let desiredCount = Math.min(15, allQuestions.length);
  let desiredMinutes = Math.max(5, Math.min(60, Math.round(desiredCount * 1.2)));
  let examQuestions: EnrichedQuestion[] = [];
  let answers: Record<string, ExamAnswer> = {};
  let flagged = new Set<string>();
  let idx = 0;
  let secondsLeft = 0;
  let timerId: number | null = null;
  let graded: MockExamGradeResult | null = null;

  const stopTimer = () => {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  };

  const finishExam = async () => {
    stopTimer();
    graded = gradeMockExam(examQuestions, answers);
    phase = 'results';

    const progressUpdates: Record<string, StudyProgress> = {};
    for (const row of graded.perQuestion) {
      if (row.question.synthesized) continue;
      const prev = progressMap[row.question.id] ?? createEmptyProgress(row.question.id, 'question');
      progressUpdates[row.question.id] = computeSm2Next(
        prev,
        row.question.id,
        'question',
        row.correct ? 3 : 1,
        new Date(),
        resolveQuestionMasteryOptions(row.question, mod)
      );
    }

    const xpEarned = Math.max(10, graded.correct * 12 + (graded.passed ? 25 : 0));
    const durationSec = Math.max(1, desiredMinutes * 60 - secondsLeft);
    soundEngine.playSessionComplete(graded.pct === 100);
    await callbacks.onRecordReview({
      progressUpdates,
      xpEarned,
      answeredCount: graded.total,
      correctCount: graded.correct,
      sessionCompleted: true,
      maxCombo: graded.correct,
      questionOutcomes: graded.perQuestion.map((r) => ({
        type: r.question.type,
        tags: r.question.tags || [],
        correct: r.correct,
      })),
      examRecord: {
        id: `exam_${Date.now().toString(36)}`,
        moduleId: mod?.id || 'module',
        moduleTitle: mod?.title || title,
        date: new Date().toISOString(),
        correct: graded.correct,
        total: graded.total,
        pct: graded.pct,
        passed: graded.passed,
        durationSec,
      },
    });
    render();
  };

  const startExam = () => {
    examQuestions = shuffle(allQuestions).slice(0, Math.max(1, Math.min(desiredCount, allQuestions.length)));
    answers = {};
    for (const q of examQuestions) {
      const init = createInitialAnswer(q);
      if (init) answers[q.id] = init;
    }
    flagged = new Set();
    idx = 0;
    secondsLeft = desiredMinutes * 60;
    phase = 'running';
    stopTimer();
    timerId = window.setInterval(() => {
      if (!root.isConnected) {
        stopTimer();
        return;
      }
      secondsLeft -= 1;
      const timerEl = root.querySelector<HTMLElement>('[data-exam-timer]');
      if (timerEl) {
        timerEl.textContent = formatSeconds(secondsLeft);
        if (secondsLeft <= 60) timerEl.classList.add('is-urgent');
      }
      if (secondsLeft <= 0) {
        void finishExam();
      }
    }, 1000);
    render();
  };

  const render = () => {
    if (phase === 'setup') {
      root.innerHTML = `
        <div class="study-session-shell">
          <div class="study-complete-card taro-card">
            <div class="study-complete-kicker">Timed Mock Exam</div>
            <h2 class="study-complete-title">${escapeHtml(title)}</h2>
            <p class="taro-muted">No immediate feedback until you submit. Results update your spaced-repetition schedule and show weak units.</p>
            <div class="study-form-grid">
              <label class="study-field">
                <span>Number of questions (max ${allQuestions.length})</span>
                <input type="number" class="taro-input" min="1" max="${allQuestions.length}" value="${desiredCount}" data-exam-count />
              </label>
              <label class="study-field">
                <span>Time limit (minutes)</span>
                <input type="number" class="taro-input" min="1" max="180" value="${desiredMinutes}" data-exam-mins />
              </label>
            </div>
            <div class="study-row-end">
              <button type="button" class="taro-btn" data-exit>Cancel</button>
              <button type="button" class="taro-btn taro-btn-primary" data-start>Start timed exam</button>
            </div>
          </div>
        </div>
      `;
      root.querySelector('[data-exit]')?.addEventListener('click', () => callbacks.onClose());
      root.querySelector('[data-start]')?.addEventListener('click', () => {
        const c = Number(root.querySelector<HTMLInputElement>('[data-exam-count]')?.value || desiredCount);
        const m = Number(root.querySelector<HTMLInputElement>('[data-exam-mins]')?.value || desiredMinutes);
        desiredCount = Math.max(1, Math.min(allQuestions.length, Math.round(c) || 10));
        desiredMinutes = Math.max(1, Math.min(180, Math.round(m) || 15));
        startExam();
      });
      return;
    }

    if (phase === 'results' && graded) {
      root.innerHTML = `
        <div class="study-session-shell">
          <div class="study-complete-card taro-card">
            <div class="study-complete-kicker">Mock exam results</div>
            <div class="study-exam-grade-row">
              <h2 class="study-complete-title">${graded.pct}% (${graded.correct}/${graded.total})</h2>
              <span class="study-badge ${graded.passed ? 'is-good' : 'is-warn'}">${graded.passed ? 'Passed (70%+)' : 'Needs review'}</span>
            </div>
            <div class="study-section-label">Breakdown by unit</div>
            <div class="study-unit-breakdown">
              ${graded.byUnit
                .map(
                  (u) => `<div class="study-breakdown-row">
                    <span>${escapeHtml(u.unitTitle)}</span>
                    <span class="study-breakdown-bar"><span style="width:${u.pct}%"></span></span>
                    <strong>${u.correct}/${u.total} (${u.pct}%)</strong>
                  </div>`
                )
                .join('')}
            </div>
            <div class="study-section-label">Question review</div>
            <div class="study-exam-review-list">
              ${graded.perQuestion
                .map(
                  (row, i) => `<div class="study-exam-review-item ${row.correct ? 'is-correct' : 'is-wrong'}">
                    <div class="study-exam-review-head">
                      <span><strong>Q${i + 1}</strong> · ${escapeHtml(row.question.lessonTitle)}</span>
                      <span class="study-badge ${row.correct ? 'is-good' : 'is-danger'}">${row.correct ? 'Correct' : 'Missed'}</span>
                    </div>
                    <div class="study-prose">${renderRichHtml(row.question.payload.prompt, { inline: true, glossary })}</div>
                    <div class="study-missed-a"><strong>Correct answer:</strong> ${escapeHtml(summarizeCorrectAnswer(row.question))}</div>
                    <div class="taro-muted">${renderRichHtml(row.question.payload.explanation || '', { inline: true, glossary })}</div>
                  </div>`
                )
                .join('')}
            </div>
            <div class="study-row-end">
              <button type="button" class="taro-btn taro-btn-primary" data-done>Back to module</button>
            </div>
          </div>
        </div>
      `;
      root.querySelector('[data-done]')?.addEventListener('click', () => callbacks.onClose());
      return;
    }

    const q = examQuestions[idx];
    const answeredCount = examQuestions.filter((eq) => isAnswerComplete(eq, answers[eq.id])).length;
    const isFlagged = flagged.has(q.id);

    root.innerHTML = `
      <div class="study-session-shell">
        <div class="study-session-topbar">
          <button type="button" class="taro-btn" data-abort>Quit</button>
          <span class="study-pill ${secondsLeft <= 60 ? 'is-urgent' : ''}" data-exam-timer>${formatSeconds(secondsLeft)}</span>
          <span class="study-pill">${answeredCount}/${examQuestions.length} answered</span>
          <button type="button" class="taro-btn taro-btn-primary" data-submit-exam>Submit exam</button>
        </div>
        <div class="study-exam-nav">
          ${examQuestions
            .map((eq, i) => {
              const done = isAnswerComplete(eq, answers[eq.id]);
              const fl = flagged.has(eq.id);
              let cls = 'study-nav-dot';
              if (i === idx) cls += ' is-current';
              if (done) cls += ' is-answered';
              if (fl) cls += ' is-flagged';
              return `<button type="button" class="${cls}" data-jump="${i}">${i + 1}</button>`;
            })
            .join('')}
        </div>
        <div class="study-session-card taro-card">
          <div class="study-q-meta">
            <span class="study-badge">Question ${idx + 1} of ${examQuestions.length}</span>
            <span class="taro-muted">${escapeHtml(q.unitTitle)} / ${escapeHtml(q.lessonTitle)}</span>
            <button type="button" class="study-ghost-btn${isFlagged ? ' is-starred' : ''}" data-flag>
              ${isFlagged ? '⚑ Flagged' : '⚐ Flag'}
            </button>
          </div>
          <div class="study-q-body"></div>
          <div class="study-session-footer">
            <button type="button" class="taro-btn" data-prev ${idx === 0 ? 'disabled' : ''}>Previous</button>
            <button type="button" class="taro-btn taro-btn-primary" data-next>${
              idx + 1 >= examQuestions.length ? 'Review & submit' : 'Next question'
            }</button>
          </div>
        </div>
      </div>
    `;

    const bodyMount = root.querySelector<HTMLElement>('.study-q-body')!;
    renderQuestionInteractive(bodyMount, q, answers[q.id], glossary, {
      locked: false,
      showTruth: false,
      onChange: (next) => {
        answers[q.id] = next;
        render();
      },
    });

    root.querySelector('[data-abort]')?.addEventListener('click', async () => {
      const ok = await taro.ui.confirm('Leave this mock exam? Unsubmitted answers will be lost.');
      if (ok) {
        stopTimer();
        callbacks.onClose();
      }
    });
    root.querySelector('[data-flag]')?.addEventListener('click', () => {
      if (flagged.has(q.id)) flagged.delete(q.id);
      else flagged.add(q.id);
      render();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-jump]').forEach((b) => {
      b.addEventListener('click', () => {
        idx = Number(b.dataset.jump);
        render();
      });
    });
    root.querySelector('[data-prev]')?.addEventListener('click', () => {
      if (idx > 0) {
        idx -= 1;
        render();
      }
    });
    root.querySelector('[data-next]')?.addEventListener('click', async () => {
      if (idx + 1 < examQuestions.length) {
        idx += 1;
        render();
      } else {
        const unanswered = examQuestions.length - answeredCount;
        const msg =
          unanswered > 0
            ? `Submit mock exam now? ${unanswered} question${unanswered === 1 ? '' : 's'} left unanswered.`
            : 'Submit mock exam for grading?';
        if (await taro.ui.confirm(msg)) void finishExam();
      }
    });
    root.querySelector('[data-submit-exam]')?.addEventListener('click', async () => {
      const unanswered = examQuestions.length - answeredCount;
      const msg =
        unanswered > 0
          ? `Submit mock exam now? ${unanswered} question${unanswered === 1 ? '' : 's'} left unanswered.`
          : 'Submit mock exam for grading?';
      if (await taro.ui.confirm(msg)) void finishExam();
    });
  };

  render();
  return stopTimer;
}


/**
 * Feynman / Teach-Back mode: explain a lesson's core concepts in your own words,
 * then compare side-by-side against the cheat sheet & key terms and self-grade.
 */
export function renderFeynmanSession(
  root: HTMLElement,
  opts: {
    lessons: Array<{ unitTitle: string; lesson: StudyLesson }>;
    glossary: StudyGlossaryTerm[];
    onComplete: (xpEarned: number, conceptsCovered: number) => Promise<void>;
    onClose: () => void;
  }
): () => void {
  const { lessons, glossary, onComplete, onClose } = opts;
  let idx = 0;
  let draftText = '';
  let revealed = false;
  let checkedTerms = new Set<number>();
  let totalCovered = 0;
  let finished = false;

  const render = () => {
    if (finished || lessons.length === 0) {
      root.innerHTML = `
        <div class="study-session-shell">
          <div class="study-complete-card taro-card animate-pop-in">
            <div class="study-complete-kicker">Teach-Back complete</div>
            <h2 class="study-complete-title">Feynman Session</h2>
            <p class="taro-muted">Explaining ideas in plain words exposes subtle gaps faster than re-reading. You covered ${totalCovered} key concept${totalCovered === 1 ? '' : 's'}.</p>
            <div class="study-row-end" style="margin-top:14px">
              <button type="button" class="taro-btn taro-btn-primary" data-feynman-done>Back to module</button>
            </div>
          </div>
        </div>
      `;
      root.querySelector('[data-feynman-done]')?.addEventListener('click', onClose);
      return;
    }

    const entry = lessons[idx];
    const keyTerms = (entry.lesson.glossary || []).slice(0, 8);
    const pct = Math.round(((idx + (revealed ? 0.5 : 0)) / Math.max(1, lessons.length)) * 100);

    root.innerHTML = `
      <div class="study-session-shell">
        <div class="study-session-topbar">
          <button type="button" class="taro-btn" data-exit>Close</button>
          <div class="study-progress-track"><div class="study-progress-fill" style="width:${pct}%"></div></div>
          <span class="study-pill">Feynman · ${idx + 1}/${lessons.length}</span>
        </div>
        <div class="study-session-card taro-card">
          <div class="study-q-meta">
            <span class="study-badge is-good">Teach-Back</span>
            <span class="taro-muted">${escapeHtml(entry.unitTitle)}</span>
          </div>
          <h3 style="margin:6px 0">${escapeHtml(entry.lesson.title)}</h3>
          ${entry.lesson.subtitle ? `<p class="taro-muted" style="margin:0 0 10px">${escapeHtml(entry.lesson.subtitle)}</p>` : ''}
          <p class="taro-muted">Pretend you are teaching this topic to a teammate in plain English. Write down the core mechanism, common pitfalls, and any key rules before comparing.</p>
          <textarea class="taro-input study-json-area" rows="6" placeholder="Explain ${escapeHtml(entry.lesson.title)} in your own words..." data-feynman-text ${revealed ? 'disabled' : ''}>${escapeHtml(draftText)}</textarea>
          ${
            !revealed
              ? `<div class="study-row-end" style="margin-top:12px">
                  <button type="button" class="taro-btn taro-btn-primary" data-feynman-reveal ${draftText.trim().length < 10 ? 'disabled' : ''}>Compare with notes</button>
                </div>`
              : `<div class="study-feynman-compare">
                  ${
                    keyTerms.length > 0
                      ? `<div class="study-feynman-checklist">
                          <div class="study-section-label">Tick the key concepts you explained clearly (${checkedTerms.size}/${keyTerms.length})</div>
                          ${keyTerms
                            .map(
                              (g, gi) => `<button type="button" class="study-opt-btn${checkedTerms.has(gi) ? ' is-selected is-correct' : ''}" data-feynman-term="${gi}">
                                <span class="study-opt-key">${checkedTerms.has(gi) ? '✓' : gi + 1}</span>
                                <span class="study-opt-text"><strong>${escapeHtml(g.term)}</strong>: ${escapeHtml(g.info)}</span>
                              </button>`
                            )
                            .join('')}
                        </div>`
                      : ''
                  }
                  ${
                    entry.lesson.summary_md?.trim()
                      ? `<div class="study-feynman-notes">
                          <div class="study-section-label">Reference Cheat Sheet</div>
                          <div class="study-prose">${renderRichHtml(entry.lesson.summary_md, { inline: false, glossary })}</div>
                        </div>`
                      : ''
                  }
                  <div class="study-row-end" style="margin-top:12px">
                    <button type="button" class="taro-btn taro-btn-primary" data-feynman-next>${idx + 1 >= lessons.length ? 'Finish Teach-Back' : 'Next topic'}</button>
                  </div>
                </div>`
          }
        </div>
      </div>
    `;

    root.querySelector('[data-exit]')?.addEventListener('click', onClose);
    root.querySelector<HTMLTextAreaElement>('[data-feynman-text]')?.addEventListener('input', (e) => {
      draftText = (e.target as HTMLTextAreaElement).value;
      const btn = root.querySelector<HTMLButtonElement>('[data-feynman-reveal]');
      if (btn) btn.disabled = draftText.trim().length < 10;
    });
    root.querySelector('[data-feynman-reveal]')?.addEventListener('click', () => {
      revealed = true;
      soundEngine.playFlip();
      render();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-feynman-term]').forEach((b) => {
      b.addEventListener('click', () => {
        const gi = Number(b.dataset.feynmanTerm);
        if (checkedTerms.has(gi)) checkedTerms.delete(gi);
        else checkedTerms.add(gi);
        soundEngine.playSelect();
        render();
      });
    });
    root.querySelector('[data-feynman-next]')?.addEventListener('click', async () => {
      totalCovered += Math.max(1, checkedTerms.size);
      if (idx + 1 >= lessons.length) {
        finished = true;
        const xp = Math.max(15, totalCovered * 8);
        soundEngine.playSessionComplete(true);
        celebrate.session(true);
        await onComplete(xp, totalCovered);
        render();
        return;
      }
      idx += 1;
      draftText = '';
      revealed = false;
      checkedTerms = new Set();
      render();
    });
  };

  render();
  return () => {};
}


/**
 * Quizlet-style Match Race: clear a grid of term/definition tiles as fast as possible.
 * Mismatches shake and add a +1.0s penalty. Tracks personal best time.
 */
export function renderMatchRaceSession(
  root: HTMLElement,
  opts: {
    title: string;
    pairs: Array<{ id: string; front: string; back: string }>;
    bestTimeMs?: number | null;
    onComplete: (elapsedMs: number, xpEarned: number) => Promise<void>;
    onClose: () => void;
  }
): () => void {
  const { title, bestTimeMs, onComplete, onClose } = opts;
  const pickedPairs = shuffle(opts.pairs).slice(0, 6);
  type Tile = { tileId: string; pairId: string; side: 'a' | 'b'; text: string };
  let tiles: Tile[] = shuffle([
    ...pickedPairs.map((p, i) => ({ tileId: `a_${i}`, pairId: p.id, side: 'a' as const, text: p.front.slice(0, 95) })),
    ...pickedPairs.map((p, i) => ({ tileId: `b_${i}`, pairId: p.id, side: 'b' as const, text: p.back.slice(0, 110) })),
  ]);

  let selectedId: string | null = null;
  let wrongIds = new Set<string>();
  const matchedPairIds = new Set<string>();
  let penaltyMs = 0;
  let mistakes = 0;
  const startMs = performance.now();
  let finalMs = 0;
  let finished = false;

  const timerId = window.setInterval(() => {
    if (finished || !root.isConnected) {
      window.clearInterval(timerId);
      return;
    }
    const el = root.querySelector<HTMLElement>('[data-race-timer]');
    if (el) {
      const sec = ((performance.now() - startMs + penaltyMs) / 1000).toFixed(1);
      el.textContent = `${sec}s`;
    }
  }, 100);

  const stopTimer = () => window.clearInterval(timerId);

  const render = () => {
    if (finished) {
      const sec = (finalMs / 1000).toFixed(1);
      const isNewBest = !bestTimeMs || finalMs < bestTimeMs;
      root.innerHTML = `
        <div class="study-session-shell">
          <div class="study-complete-card taro-card animate-pop-in">
            ${isNewBest ? `<div class="study-celebration-pill is-mastery">New personal best!</div>` : ''}
            <div class="study-complete-kicker">Match Race cleared</div>
            <h2 class="study-complete-title">${escapeHtml(title)}</h2>
            <div class="study-stat-row">
              <div class="study-stat-box"><div class="study-stat-num">${sec}s</div><div class="study-stat-label">Final time</div></div>
              <div class="study-stat-box"><div class="study-stat-num">${mistakes}</div><div class="study-stat-label">Mistakes (+${mistakes}s)</div></div>
              <div class="study-stat-box"><div class="study-stat-num">${bestTimeMs ? `${(Math.min(bestTimeMs, finalMs) / 1000).toFixed(1)}s` : `${sec}s`}</div><div class="study-stat-label">Best time</div></div>
            </div>
            <div class="study-row-end" style="margin-top:14px">
              <button type="button" class="taro-btn taro-btn-primary" data-race-done>Back to module</button>
            </div>
          </div>
        </div>
      `;
      root.querySelector('[data-race-done]')?.addEventListener('click', onClose);
      return;
    }

    const elapsedSec = ((performance.now() - startMs + penaltyMs) / 1000).toFixed(1);
    root.innerHTML = `
      <div class="study-session-shell">
        <div class="study-session-topbar">
          <button type="button" class="taro-btn" data-exit>Close</button>
          <span class="taro-muted" style="font-size:12px;font-weight:700">Match all ${pickedPairs.length} pairs · +1s per miss</span>
          <div class="study-session-counters">
            ${bestTimeMs ? `<span class="study-pill">Best: ${(bestTimeMs / 1000).toFixed(1)}s</span>` : ''}
            <span class="study-pill is-mastery-pill" data-race-timer>${elapsedSec}s</span>
          </div>
        </div>
        <div class="study-race-grid">
          ${tiles
            .map((t) => {
              const matched = matchedPairIds.has(t.pairId);
              const selected = selectedId === t.tileId;
              const wrong = wrongIds.has(t.tileId);
              return `<button type="button" class="study-race-tile${matched ? ' is-matched' : ''}${selected ? ' is-selected' : ''}${wrong ? ' is-wrong' : ''}" data-race-tile="${t.tileId}" ${matched ? 'disabled' : ''}>
                ${escapeHtml(t.text)}
              </button>`;
            })
            .join('')}
        </div>
      </div>
    `;

    root.querySelector('[data-exit]')?.addEventListener('click', () => {
      stopTimer();
      onClose();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-race-tile]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tid = btn.dataset.raceTile || '';
        const tile = tiles.find((x) => x.tileId === tid);
        if (!tile || matchedPairIds.has(tile.pairId)) return;
        if (selectedId === tid) {
          selectedId = null;
          render();
          return;
        }
        if (!selectedId) {
          selectedId = tid;
          soundEngine.playSelect();
          render();
          return;
        }
        const first = tiles.find((x) => x.tileId === selectedId);
        if (!first) {
          selectedId = tid;
          render();
          return;
        }
        if (first.pairId === tile.pairId && first.side !== tile.side) {
          matchedPairIds.add(tile.pairId);
          selectedId = null;
          soundEngine.playCorrect(matchedPairIds.size);
          if (matchedPairIds.size >= pickedPairs.length) {
            finished = true;
            stopTimer();
            finalMs = Math.round(performance.now() - startMs + penaltyMs);
            const xp = Math.max(15, 35 - mistakes * 3);
            soundEngine.playSessionComplete(mistakes === 0);
            celebrate.session(mistakes === 0);
            await onComplete(finalMs, xp);
          }
          render();
        } else {
          mistakes += 1;
          penaltyMs += 1000;
          wrongIds = new Set([first.tileId, tile.tileId]);
          selectedId = null;
          soundEngine.playWrong();
          render();
          window.setTimeout(() => {
            wrongIds = new Set();
            if (!finished) render();
          }, 420);
        }
      });
    });
  };

  render();
  return stopTimer;
}
