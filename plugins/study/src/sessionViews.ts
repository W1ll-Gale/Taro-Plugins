import type { TaroPluginSdk } from '../../../sdk/index';
import type {
  ClozePayload,
  EnrichedFlashcard,
  EnrichedQuestion,
  MatchPairsPayload,
  McqPayload,
  OrderStepsPayload,
  PredictOutputPayload,
  ReviewRating,
  SpotBugPayload,
  StudyGlossaryTerm,
  StudyProgress,
  TrueFalsePayload,
} from './types';
import {
  ExamAnswer,
  formatSeconds,
  gradeMockExam,
  gradeQuestion,
  isAnswerComplete,
  MockExamGradeResult,
  shuffle,
  summarizeCorrectAnswer,
} from './grading';
import { escapeHtml, highlightCode, renderRichHtml } from './rich';
import { soundEngine } from './sound';
import {
  computeGuessNext,
  computeSm2Next,
  createEmptyProgress,
  formatIntervalPreview,
  getComboMultiplier,
  getReviewValue,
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
  }) => Promise<void>;
  onUpdateItemMeta: (
    itemId: string,
    itemType: 'flashcard' | 'question',
    patch: { bookmarked?: boolean; user_note?: string | null }
  ) => Promise<void>;
  onClose: () => void;
}

function createInitialAnswer(q: EnrichedQuestion): ExamAnswer | undefined {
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
    return { kind: 'spot_bug', line: null, reason: null };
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

  if ((q.type === 'mcq' || q.type === 'predict_output' || q.type === 'true_false') && payload.code) {
    const lang = payload.code_lang || '';
    html += `<div class="study-code-block">${
      lang ? `<div class="study-code-lang">${escapeHtml(lang)}</div>` : ''
    }<pre><code class="hljs">${highlightCode(payload.code, lang)}</code></pre></div>`;
  }

  if (q.type === 'mcq' || q.type === 'predict_output') {
    const p = q.payload as McqPayload | PredictOutputPayload;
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

    html += `<div class="study-match-hint taro-muted">Select an item on the left, then its match on the right. Tap a paired item to clear it.</div>`;
    html += `<div class="study-match-grid">`;
    html += `<div class="study-match-col">`;
    p.pairs.forEach((pair, lIdx) => {
      const pairedRightOrig = state.mapping[lIdx];
      let cls = 'study-match-btn';
      if (activeLeft === lIdx) cls += ' is-selected';
      if (pairedRightOrig !== undefined) cls += ' is-paired';
      if (opts.showTruth && pairedRightOrig !== undefined) {
        cls += p.pairs[pairedRightOrig]?.right === pair.right ? ' is-correct' : ' is-wrong';
      }
      const badge = pairedRightOrig !== undefined ? `<span class="study-match-badge">${lIdx + 1}</span>` : '';
      html += `<button type="button" class="${cls}" data-match-left="${lIdx}" ${opts.locked ? 'disabled' : ''}>
        ${badge}<span>${rich(pair.left, true)}</span>
      </button>`;
    });
    html += `</div><div class="study-match-col">`;
    state.rightOrder.forEach((rItem) => {
      const ownerLeft = matchedRights.get(rItem.origIdx);
      let cls = 'study-match-btn';
      if (ownerLeft !== undefined) cls += ' is-paired';
      if (opts.showTruth && ownerLeft !== undefined) {
        cls += p.pairs[ownerLeft]?.right === rItem.text ? ' is-correct' : ' is-wrong';
      }
      const badge = ownerLeft !== undefined ? `<span class="study-match-badge">${ownerLeft + 1}</span>` : '';
      html += `<button type="button" class="${cls}" data-match-right="${rItem.origIdx}" ${opts.locked ? 'disabled' : ''}>
        ${badge}<span>${rich(rItem.text, true)}</span>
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
    const state = ans?.kind === 'spot_bug' ? ans : { kind: 'spot_bug' as const, line: null, reason: null };
    const lines = p.code.split('\n');
    const lang = p.code_lang || '';

    html += `<div class="study-spot-code">`;
    lines.forEach((lineText, idx) => {
      const lineNo = idx + 1;
      let cls = 'study-code-line-btn';
      if (state.line === lineNo) cls += ' is-selected';
      if (opts.showTruth) {
        if (lineNo === p.buggy_line) cls += ' is-correct';
        else if (state.line === lineNo && lineNo !== p.buggy_line) cls += ' is-wrong';
      }
      html += `<button type="button" class="${cls}" data-bug-line="${lineNo}" ${opts.locked ? 'disabled' : ''}>
        <span class="study-line-no">${lineNo}</span>
        <code class="study-line-code hljs">${highlightCode(lineText || ' ', lang)}</code>
      </button>`;
    });
    html += `</div>`;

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
  }

  container.innerHTML = html;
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
      const cur = ans?.kind === 'spot_bug' ? ans : { kind: 'spot_bug' as const, line: null, reason: null };
      soundEngine.playSelect();
      opts.onChange({ ...cur, line: Number(btn.dataset.bugLine) });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-bug-reason]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cur = ans?.kind === 'spot_bug' ? ans : { kind: 'spot_bug' as const, line: null, reason: null };
      soundEngine.playSelect();
      opts.onChange({ ...cur, reason: Number(btn.dataset.bugReason) });
    });
  });
}

function renderBookmarkAndNoteStrip(
  itemId: string,
  itemType: 'flashcard' | 'question',
  progressMap: Record<string, StudyProgress>,
  onUpdate: SessionSaveCallbacks['onUpdateItemMeta'],
  rerender: () => void
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'study-item-meta-strip';
  const prog = progressMap[itemId];
  const isStarred = Boolean(prog?.bookmarked);
  const note = prog?.user_note || '';
  let editingNote = false;

  const paint = () => {
    wrap.innerHTML = `
      <div class="study-meta-actions">
        <button type="button" class="study-ghost-btn${isStarred ? ' is-starred' : ''}" data-star>
          ${isStarred ? '★ Starred' : '☆ Star'}
        </button>
        <button type="button" class="study-ghost-btn" data-toggle-note>
          ${note ? 'Edit personal note' : '+ Personal note'}
        </button>
      </div>
      ${
        !editingNote && note
          ? `<div class="study-personal-note-preview">${escapeHtml(note)}</div>`
          : ''
      }
      ${
        editingNote
          ? `<div class="study-note-editor">
              <textarea class="taro-input study-note-textarea" rows="2" placeholder="Private note visible only to you...">${escapeHtml(note)}</textarea>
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
    callbacks: SessionSaveCallbacks;
  }
): () => void {
  const { title, progressMap, glossary, lessonNotesById, callbacks } = opts;
  let activeQuestions: EnrichedQuestion[] = [...opts.questions];
  let startSnapshot: Record<string, StudyProgress | undefined> = {};
  for (const q of activeQuestions) startSnapshot[q.id] = progressMap[q.id];

  let idx = 0;
  let currentAnswer: ExamAnswer | undefined = activeQuestions[0] ? createInitialAnswer(activeQuestions[0]) : undefined;
  let checked = false;
  let isCorrect = false;
  let wasUnsure = false;
  let markedGuess = false;
  let showHint = false;
  let showNotes = false;
  let combo = 0;
  let maxCombo = 0;
  let totalXp = 0;
  let correctCount = 0;
  let lastEarnedXp = 0;
  let finished = false;
  let progressUpdates: Record<string, StudyProgress> = {};
  let missedQuestions: EnrichedQuestion[] = [];

  const startRetryMissed = () => {
    if (missedQuestions.length === 0) return;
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
    finished = false;
    progressUpdates = {};
    missedQuestions = [];
    render();
  };

  const advance = async () => {
    if (idx + 1 >= activeQuestions.length) {
      finished = true;
      soundEngine.playSessionComplete(correctCount === activeQuestions.length && activeQuestions.length > 0);
      await callbacks.onRecordReview({
        progressUpdates,
        xpEarned: totalXp,
        answeredCount: activeQuestions.length,
        correctCount,
        sessionCompleted: true,
        maxCombo,
      });
      render();
      return;
    }
    idx += 1;
    currentAnswer = createInitialAnswer(activeQuestions[idx]);
    checked = false;
    isCorrect = false;
    wasUnsure = false;
    markedGuess = false;
    showHint = false;
    showNotes = false;
    lastEarnedXp = 0;
    render();
  };

  const handleCheck = (unsure = false) => {
    const q = activeQuestions[idx];
    if (!q || checked) return;
    checked = true;
    wasUnsure = unsure;
    isCorrect = unsure ? false : gradeQuestion(q, currentAnswer);

    const existing = progressUpdates[q.id] ?? progressMap[q.id];
    const rating: ReviewRating = isCorrect ? (showHint ? 2 : 3) : 1;

    if (!q.synthesized) {
      progressUpdates[q.id] = computeSm2Next(existing, q.id, 'question', rating);
    }

    if (isCorrect) {
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      correctCount += 1;
      const val = getReviewValue(startSnapshot[q.id]);
      const mult = getComboMultiplier(combo);
      lastEarnedXp = Math.max(4, Math.round(10 * val.mult * mult));
      totalXp += lastEarnedXp;
      soundEngine.playCorrect(combo);
      if (combo === 3 || combo === 5 || combo === 8 || combo === 10) {
        soundEngine.playComboMilestone(combo);
      }
    } else {
      combo = 0;
      lastEarnedXp = 0;
      missedQuestions.push(q);
      if (unsure) soundEngine.playUnsure();
      else soundEngine.playWrong();
    }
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
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (finished) return;
    const q = activeQuestions[idx];
    if (!q) return;

    if (e.key === 'n' || e.key === 'N') {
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
    if (!checked && (e.key === 'h' || e.key === 'H') && (q.payload as any).hint) {
      showHint = !showHint;
      render();
      return;
    }
    if (!checked && (q.type === 'mcq' || q.type === 'predict_output')) {
      const n = Number(e.key);
      const optsLen = (q.payload as McqPayload).options.length;
      if (n >= 1 && n <= optsLen) {
        soundEngine.playSelect();
        currentAnswer = { kind: 'option', index: n - 1 };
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
      root.innerHTML = `
        <div class="study-session-shell">
          <div class="study-complete-card taro-card">
            <div class="study-complete-kicker">Session complete</div>
            <h2 class="study-complete-title">${escapeHtml(title)}</h2>
            <div class="study-stat-row">
              <div class="study-stat-box"><div class="study-stat-num">+${totalXp}</div><div class="study-stat-label">XP earned</div></div>
              <div class="study-stat-box"><div class="study-stat-num">${accuracy}%</div><div class="study-stat-label">${correctCount}/${activeQuestions.length} correct</div></div>
              <div class="study-stat-box"><div class="study-stat-num">${maxCombo}x</div><div class="study-stat-label">Best combo</div></div>
            </div>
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
                missedQuestions.length > 0
                  ? `<button type="button" class="taro-btn" data-retry-missed>Retry missed (${missedQuestions.length})</button>`
                  : ''
              }
              <button type="button" class="taro-btn taro-btn-primary" data-done>Back to module</button>
            </div>
          </div>
        </div>
      `;
      root.querySelector('[data-retry-missed]')?.addEventListener('click', () => startRetryMissed());
      root.querySelector('[data-done]')?.addEventListener('click', () => callbacks.onClose());
      return;
    }

    const q = activeQuestions[idx];
    const pct = Math.round(((idx + (checked ? 1 : 0)) / Math.max(1, activeQuestions.length)) * 100);
    const val = getReviewValue(startSnapshot[q.id]);
    const canCheck = isAnswerComplete(q, currentAnswer);
    const currentNotes = lessonNotesById?.[q.lesson_id];
    const hasNotes = Boolean(currentNotes && (currentNotes.summary_md?.trim() || (currentNotes.glossary?.length ?? 0) > 0));

    root.innerHTML = `
      <div class="study-session-shell">
        <div class="study-session-topbar">
          <button type="button" class="taro-btn" data-exit>Close</button>
          <div class="study-progress-track"><div class="study-progress-fill" style="width:${pct}%"></div></div>
          <div class="study-session-counters">
            ${
              hasNotes
                ? `<button type="button" class="taro-btn${showNotes ? ' taro-btn-primary' : ''}" data-toggle-notes title="Peek at lesson notes (N)">Notes</button>`
                : ''
            }
            <span class="study-pill">${idx + 1}/${activeQuestions.length}</span>
            ${combo >= 2 ? `<span class="study-pill is-accent">${combo}x combo</span>` : ''}
            <span class="study-pill">+${totalXp} XP</span>
          </div>
        </div>
        ${showNotes ? renderNotesDrawerHtml(currentNotes, glossary) : ''}
        <div class="study-session-card taro-card">
          <div class="study-q-meta">
            <span class="study-badge">${escapeHtml(q.type.replace('_', ' '))}</span>
            <span class="taro-muted">${escapeHtml(q.unitTitle)} / ${escapeHtml(q.lessonTitle)}</span>
            ${val.label ? `<span class="study-badge is-warn">${escapeHtml(val.label)}</span>` : ''}
          </div>
          <div class="study-q-body"></div>
          ${
            (q.payload as any).hint && !checked
              ? `<div class="study-hint-wrap">
                  <button type="button" class="study-ghost-btn" data-hint>${showHint ? 'Hide hint' : 'Show hint (H)'}</button>
                  ${showHint ? `<div class="study-hint-box">${renderRichHtml((q.payload as any).hint, { inline: true, glossary })}</div>` : ''}
                </div>`
              : ''
          }
          ${
            checked
              ? `<div class="study-feedback-box ${isCorrect ? 'is-correct' : 'is-wrong'}">
                  <div class="study-feedback-head">
                    <strong>${
                      isCorrect
                        ? markedGuess
                          ? 'Scheduled back in 6 hours'
                          : `Correct (+${lastEarnedXp} XP)`
                        : wasUnsure
                          ? 'Revealed (scheduled for review)'
                          : 'Not quite'
                    }</strong>
                    ${
                      isCorrect && !markedGuess && !q.synthesized
                        ? `<button type="button" class="study-ghost-btn" data-guess>That was a guess</button>`
                        : ''
                    }
                  </div>
                  ${
                    !isCorrect
                      ? `<div class="study-feedback-answer"><strong>Answer:</strong> ${escapeHtml(summarizeCorrectAnswer(q))}</div>`
                      : ''
                  }
                  <div class="study-feedback-expl">${renderRichHtml(q.payload.explanation || '', { inline: false, glossary })}</div>
                </div>`
              : ''
          }
          <div class="study-meta-mount"></div>
          <div class="study-session-footer">
            ${
              !checked
                ? `<button type="button" class="taro-btn" data-unsure>Not sure</button>
                   <button type="button" class="taro-btn taro-btn-primary" data-check ${canCheck ? '' : 'disabled'}>Check answer</button>`
                : `<span></span>
                   <button type="button" class="taro-btn taro-btn-primary" data-next>${
                     idx + 1 >= questions.length ? 'Finish session' : 'Continue'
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
        renderBookmarkAndNoteStrip(q.id, 'question', progressMap, callbacks.onUpdateItemMeta, render)
      );
    }

    root.querySelector('[data-exit]')?.addEventListener('click', () => callbacks.onClose());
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
    root.querySelector('[data-unsure]')?.addEventListener('click', () => handleCheck(true));
    root.querySelector('[data-check]')?.addEventListener('click', () => handleCheck(false));
    root.querySelector('[data-guess]')?.addEventListener('click', () => handleMarkGuess());
    root.querySelector('[data-next]')?.addEventListener('click', () => void advance());
  };

  render();
  return () => document.removeEventListener('keydown', onKeyDown);
}

/**
 * Interactive Flashcard flip session with Space flip, 1-4 SM-2 ratings, and interval previews.
 */
export function renderFlashcardSession(
  root: HTMLElement,
  opts: {
    title: string;
    cards: EnrichedFlashcard[];
    progressMap: Record<string, StudyProgress>;
    glossary: StudyGlossaryTerm[];
    lessonNotesById?: Record<string, LessonNotesEntry>;
    callbacks: SessionSaveCallbacks;
  }
): () => void {
  const { title, progressMap, glossary, lessonNotesById, callbacks } = opts;
  let activeCards: EnrichedFlashcard[] = [...opts.cards];
  let idx = 0;
  let flipped = false;
  let showHint = false;
  let showNotes = false;
  let totalXp = 0;
  let goodCount = 0;
  let finished = false;
  let progressUpdates: Record<string, StudyProgress> = {};
  let againCards: EnrichedFlashcard[] = [];

  const startRetryAgain = () => {
    if (againCards.length === 0) return;
    activeCards = [...againCards];
    idx = 0;
    flipped = false;
    showHint = false;
    showNotes = false;
    totalXp = 0;
    goodCount = 0;
    finished = false;
    progressUpdates = {};
    againCards = [];
    render();
  };

  const rate = async (rating: ReviewRating) => {
    const card = activeCards[idx];
    if (!card) return;
    const prev = progressUpdates[card.id] ?? progressMap[card.id];
    progressUpdates[card.id] = computeSm2Next(prev, card.id, 'flashcard', rating);
    const xp = rating === 1 ? 2 : rating === 2 ? 6 : rating === 3 ? 10 : 12;
    totalXp += xp;
    if (rating >= 2) {
      goodCount += 1;
      soundEngine.playCorrect(1);
    } else {
      againCards.push(card);
      soundEngine.playWrong();
    }

    if (idx + 1 >= activeCards.length) {
      finished = true;
      soundEngine.playSessionComplete(goodCount === activeCards.length);
      await callbacks.onRecordReview({
        progressUpdates,
        xpEarned: totalXp,
        answeredCount: activeCards.length,
        correctCount: goodCount,
        sessionCompleted: true,
        maxCombo: goodCount,
      });
      render();
      return;
    }

    idx += 1;
    flipped = false;
    showHint = false;
    showNotes = false;
    render();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (finished) return;
    const card = activeCards[idx];
    if (card && (e.key === 'n' || e.key === 'N')) {
      const notes = lessonNotesById?.[card.lesson_id];
      if (notes && (notes.summary_md?.trim() || (notes.glossary?.length ?? 0) > 0)) {
        showNotes = !showNotes;
        render();
        return;
      }
    }
    if (e.key === ' ' || e.key === 'Enter') {
      if (!flipped) {
        e.preventDefault();
        soundEngine.playFlip();
        flipped = true;
        render();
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
      root.innerHTML = `
        <div class="study-session-shell">
          <div class="study-complete-card taro-card">
            <div class="study-complete-kicker">Deck complete</div>
            <h2 class="study-complete-title">${escapeHtml(title)}</h2>
            <div class="study-stat-row">
              <div class="study-stat-box"><div class="study-stat-num">+${totalXp}</div><div class="study-stat-label">XP earned</div></div>
              <div class="study-stat-box"><div class="study-stat-num">${pct}%</div><div class="study-stat-label">${goodCount}/${activeCards.length} recalled</div></div>
            </div>
            <div class="study-row-end">
              ${
                againCards.length > 0
                  ? `<button type="button" class="taro-btn" data-retry-again>Retry missed (${againCards.length})</button>`
                  : ''
              }
              <button type="button" class="taro-btn taro-btn-primary" data-done>Back to module</button>
            </div>
          </div>
        </div>
      `;
      root.querySelector('[data-retry-again]')?.addEventListener('click', () => startRetryAgain());
      root.querySelector('[data-done]')?.addEventListener('click', () => callbacks.onClose());
      return;
    }

    const card = activeCards[idx];
    const prog = progressUpdates[card.id] ?? progressMap[card.id];
    const pct = Math.round(((idx + (flipped ? 0.5 : 0)) / Math.max(1, activeCards.length)) * 100);
    const currentNotes = lessonNotesById?.[card.lesson_id];
    const hasNotes = Boolean(currentNotes && (currentNotes.summary_md?.trim() || (currentNotes.glossary?.length ?? 0) > 0));

    root.innerHTML = `
      <div class="study-session-shell">
        <div class="study-session-topbar">
          <button type="button" class="taro-btn" data-exit>Close</button>
          <div class="study-progress-track"><div class="study-progress-fill" style="width:${pct}%"></div></div>
          <div class="study-session-counters">
            ${
              hasNotes
                ? `<button type="button" class="taro-btn${showNotes ? ' taro-btn-primary' : ''}" data-toggle-notes title="Peek at lesson notes (N)">Notes</button>`
                : ''
            }
            <span class="study-pill">${idx + 1}/${activeCards.length}</span>
            <span class="study-pill">+${totalXp} XP</span>
          </div>
        </div>
        ${showNotes ? renderNotesDrawerHtml(currentNotes, glossary) : ''}
        <div class="study-flashcard-stage taro-card">
          <div class="study-q-meta">
            <span class="study-badge">Flashcard</span>
            <span class="taro-muted">${escapeHtml(card.unitTitle)} / ${escapeHtml(card.lessonTitle)}</span>
          </div>
          <div class="study-flashcard-front">
            <div class="study-card-side-label">Front</div>
            <div class="study-prose">${renderRichHtml(card.front, { inline: false, glossary })}</div>
          </div>
          ${
            !flipped && card.hint
              ? `<div class="study-hint-wrap">
                  <button type="button" class="study-ghost-btn" data-hint>${showHint ? 'Hide hint' : 'Show hint'}</button>
                  ${showHint ? `<div class="study-hint-box">${renderRichHtml(card.hint, { inline: true, glossary })}</div>` : ''}
                </div>`
              : ''
          }
          ${
            flipped
              ? `<div class="study-flashcard-back">
                  <div class="study-card-side-label">Answer</div>
                  <div class="study-prose">${renderRichHtml(card.back, { inline: false, glossary })}</div>
                </div>
                <div class="study-srs-grid">
                  <button type="button" class="study-srs-btn is-again" data-rate="1"><span>1 · Again</span><small>${formatIntervalPreview(prog, 1)}</small></button>
                  <button type="button" class="study-srs-btn is-hard" data-rate="2"><span>2 · Hard</span><small>${formatIntervalPreview(prog, 2)}</small></button>
                  <button type="button" class="study-srs-btn is-good" data-rate="3"><span>3 · Good</span><small>${formatIntervalPreview(prog, 3)}</small></button>
                  <button type="button" class="study-srs-btn is-easy" data-rate="4"><span>4 · Easy</span><small>${formatIntervalPreview(prog, 4)}</small></button>
                </div>`
              : `<div class="study-flip-cta">
                  <button type="button" class="taro-btn taro-btn-primary" data-flip>Show answer (Space)</button>
                </div>`
          }
          <div class="study-meta-mount"></div>
        </div>
      </div>
    `;

    root.querySelector<HTMLElement>('.study-meta-mount')?.appendChild(
      renderBookmarkAndNoteStrip(card.id, 'flashcard', progressMap, callbacks.onUpdateItemMeta, render)
    );

    root.querySelector('[data-exit]')?.addEventListener('click', () => callbacks.onClose());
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
    root.querySelector('[data-flip]')?.addEventListener('click', () => {
      soundEngine.playFlip();
      flipped = true;
      render();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-rate]').forEach((btn) => {
      btn.addEventListener('click', () => void rate(Number(btn.dataset.rate) as ReviewRating));
    });
  };

  render();
  return () => document.removeEventListener('keydown', onKeyDown);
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
    callbacks: SessionSaveCallbacks;
  }
): () => void {
  const { taro, title, allQuestions, progressMap, glossary, callbacks } = opts;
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
        row.correct ? 3 : 1
      );
    }

    const xpEarned = Math.max(10, graded.correct * 12 + (graded.passed ? 25 : 0));
    soundEngine.playSessionComplete(graded.pct === 100);
    await callbacks.onRecordReview({
      progressUpdates,
      xpEarned,
      answeredCount: graded.total,
      correctCount: graded.correct,
      sessionCompleted: true,
      maxCombo: graded.correct,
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
