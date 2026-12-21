import type { TaroPluginSdk } from '../../../sdk/index';
import type { StudyGlossaryTerm, StudyLesson, StudyModule, StudyProgress, StudyUnit } from './types';
import { exportStudyGuideToMarkdown, slugify } from './importer';
import { escapeHtml, renderRichHtml } from './rich';
import { isItemLeech, isItemMistake } from './srs';
import { downloadOrCopyFile } from './store';
import { summarizeCorrectAnswer } from './grading';

/**
 * Study Guide reader with unit/lesson filtering, search, optional Q&A flashcard recap,
 * Markdown download via `taro.ui.downloadFile`, and clipboard copy.
 */
export function renderStudyGuideView(
  container: HTMLElement,
  opts: {
    taro: TaroPluginSdk;
    mod: StudyModule;
    glossary: StudyGlossaryTerm[];
    initialUnitId?: string;
    initialLessonId?: string;
    onBack?: () => void;
  }
) {
  const { taro, mod, glossary, onBack } = opts;
  let unitFilter = opts.initialUnitId || 'all';
  let lessonFilter = opts.initialLessonId || 'all';
  let includeCards = true;
  let compactPrint = false;
  let query = '';

  const getFilteredUnits = (): StudyUnit[] => {
    const q = query.trim().toLowerCase();
    const out: StudyUnit[] = [];
    for (const u of mod.units) {
      if (unitFilter !== 'all' && u.id !== unitFilter) continue;
      const lessons: StudyLesson[] = [];
      for (const l of u.lessons) {
        if (lessonFilter !== 'all' && l.id !== lessonFilter) continue;
        if (q) {
          const hay = [
            u.title,
            l.title,
            l.subtitle || '',
            l.summary_md || '',
            ...(l.glossary || []).map((g) => `${g.term} ${g.info}`),
            ...l.flashcards.map((fc) => `${fc.front} ${fc.back}`),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) continue;
        }
        lessons.push(l);
      }
      if (lessons.length > 0) out.push({ ...u, lessons });
    }
    return out;
  };

  const render = () => {
    const units = getFilteredUnits();
    const activeUnit = unitFilter !== 'all' ? mod.units.find((u) => u.id === unitFilter) : undefined;
    const singleLessonObj =
      lessonFilter !== 'all' && activeUnit
        ? activeUnit.lessons.find((l) => l.id === lessonFilter)
        : undefined;

    const flatLessons: Array<{ unitId: string; lessonId: string; title: string }> = [];
    for (const u of mod.units) {
      for (const l of u.lessons) {
        flatLessons.push({ unitId: u.id, lessonId: l.id, title: l.title });
      }
    }
    const flatIdx = singleLessonObj ? flatLessons.findIndex((x) => x.lessonId === singleLessonObj.id) : -1;
    const prevLesson = flatIdx > 0 ? flatLessons[flatIdx - 1] : null;
    const nextLesson = flatIdx >= 0 && flatIdx + 1 < flatLessons.length ? flatLessons[flatIdx + 1] : null;

    container.innerHTML = `
      <div class="study-guide-shell study-print-sheet${compactPrint ? ' is-compact-sheet' : ''}">
        <div class="study-guide-controls taro-card study-no-print">
          <div class="study-guide-row">
            ${onBack ? `<button type="button" class="taro-btn" data-back>Back</button>` : ''}
            <select class="taro-input study-select" data-unit-filter>
              <option value="all">All units (${mod.units.length})</option>
              ${mod.units
                .map(
                  (u) =>
                    `<option value="${escapeHtml(u.id)}" ${unitFilter === u.id ? 'selected' : ''}>${escapeHtml(u.title)}</option>`
                )
                .join('')}
            </select>
            ${
              activeUnit
                ? `<select class="taro-input study-select" data-lesson-filter>
                    <option value="all">All lessons in unit</option>
                    ${activeUnit.lessons
                      .map(
                        (l) =>
                          `<option value="${escapeHtml(l.id)}" ${lessonFilter === l.id ? 'selected' : ''}>${escapeHtml(l.title)}</option>`
                      )
                      .join('')}
                  </select>`
                : ''
            }
            <input type="search" class="taro-input study-search-input" placeholder="Filter cheat sheet..." value="${escapeHtml(query)}" data-guide-search />
          </div>
          <div class="study-guide-row study-guide-actions">
            <label class="study-check-label">
              <input type="checkbox" ${includeCards ? 'checked' : ''} data-toggle-cards />
              <span>Include flashcard Q&amp;A recap</span>
            </label>
            <label class="study-check-label">
              <input type="checkbox" ${compactPrint ? 'checked' : ''} data-toggle-compact />
              <span>2-column A4 cram sheet</span>
            </label>
            <div class="study-btn-group">
              <button type="button" class="taro-btn" data-print-guide>Print / PDF</button>
              <button type="button" class="taro-btn" data-copy-md>Copy Markdown</button>
              <button type="button" class="taro-btn taro-btn-primary" data-download-md>Download .md</button>
            </div>
          </div>
        </div>

        ${
          units.length === 0
            ? `<div class="study-empty taro-card">No matching lessons found in this module.</div>`
            : units
                .map(
                  (u) => `<section class="study-guide-unit">
                    <h2 class="study-guide-unit-title">${escapeHtml(u.title)}</h2>
                    ${u.description ? `<p class="taro-muted">${escapeHtml(u.description)}</p>` : ''}
                    ${u.lessons
                      .map(
                        (l) => `<article class="study-guide-lesson taro-card">
                          <h3 class="study-guide-lesson-title">${escapeHtml(l.title)}</h3>
                          ${l.subtitle ? `<div class="study-guide-subtitle taro-muted">${escapeHtml(l.subtitle)}</div>` : ''}
                          ${
                            l.summary_md?.trim()
                              ? `<div class="study-prose">${renderRichHtml(l.summary_md, { inline: false, glossary })}</div>`
                              : `<p class="taro-muted">No cheat sheet notes written for this lesson yet.</p>`
                          }
                          ${
                            l.glossary && l.glossary.length > 0
                              ? `<div class="study-guide-section">
                                  <h4>Key Terms &amp; Syntax</h4>
                                  <div class="study-glossary-table-wrap">
                                    <table class="study-glossary-table">
                                      <thead><tr><th>Term</th><th>Explanation</th><th>Syntax</th></tr></thead>
                                      <tbody>
                                        ${l.glossary
                                          .map(
                                            (g) => `<tr>
                                              <td><code>${escapeHtml(g.term)}</code></td>
                                              <td>${escapeHtml(g.info)}</td>
                                              <td>${g.syntax ? `<code>${escapeHtml(g.syntax)}</code>` : ''}</td>
                                            </tr>`
                                          )
                                          .join('')}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>`
                              : ''
                          }
                          ${
                            includeCards && l.flashcards.length > 0
                              ? `<div class="study-guide-section">
                                  <h4>Quick Q&amp;A Recap (${l.flashcards.length})</h4>
                                  <div class="study-qa-list">
                                    ${l.flashcards
                                      .map(
                                        (fc) => `<div class="study-qa-item">
                                          <div class="study-qa-q"><strong>Q:</strong> ${renderRichHtml(fc.front, { inline: true, glossary })}</div>
                                          <div class="study-qa-a"><strong>A:</strong> ${renderRichHtml(fc.back, { inline: true, glossary })}</div>
                                        </div>`
                                      )
                                      .join('')}
                                  </div>
                                </div>`
                              : ''
                          }
                        </article>`
                      )
                      .join('')}
                  </section>`
                )
                .join('')
        }
        ${
          singleLessonObj && (prevLesson || nextLesson)
            ? `<div class="study-guide-nav study-no-print">
                ${
                  prevLesson
                    ? `<button type="button" class="taro-btn" data-nav-lesson="${escapeHtml(prevLesson.unitId)}|${escapeHtml(prevLesson.lessonId)}">← ${escapeHtml(prevLesson.title)}</button>`
                    : `<span></span>`
                }
                ${
                  nextLesson
                    ? `<button type="button" class="taro-btn taro-btn-primary" data-nav-lesson="${escapeHtml(nextLesson.unitId)}|${escapeHtml(nextLesson.lessonId)}">${escapeHtml(nextLesson.title)} →</button>`
                    : `<span></span>`
                }
              </div>`
            : ''
        }
      </div>
    `;

    container.querySelector('[data-back]')?.addEventListener('click', () => onBack?.());
    container.querySelectorAll<HTMLButtonElement>('[data-nav-lesson]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [uId, lId] = (btn.dataset.navLesson || '').split('|');
        unitFilter = uId;
        lessonFilter = lId;
        render();
        window.scrollTo?.({ top: 0, behavior: 'smooth' });
      });
    });
    container.querySelector<HTMLSelectElement>('[data-unit-filter]')?.addEventListener('change', (e) => {
      unitFilter = (e.target as HTMLSelectElement).value;
      lessonFilter = 'all';
      render();
    });
    container.querySelector<HTMLSelectElement>('[data-lesson-filter]')?.addEventListener('change', (e) => {
      lessonFilter = (e.target as HTMLSelectElement).value;
      render();
    });
    container.querySelector<HTMLInputElement>('[data-guide-search]')?.addEventListener('input', (e) => {
      query = (e.target as HTMLInputElement).value;
      render();
      const inp = container.querySelector<HTMLInputElement>('[data-guide-search]');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(query.length, query.length);
      }
    });
    container.querySelector<HTMLInputElement>('[data-toggle-cards]')?.addEventListener('change', (e) => {
      includeCards = (e.target as HTMLInputElement).checked;
      render();
    });
    container.querySelector<HTMLInputElement>('[data-toggle-compact]')?.addEventListener('change', (e) => {
      compactPrint = (e.target as HTMLInputElement).checked;
      render();
    });

    const buildMd = () =>
      exportStudyGuideToMarkdown({
        mod,
        units: singleLessonObj ? undefined : units,
        singleLesson: singleLessonObj && activeUnit ? { unit: activeUnit, lesson: singleLessonObj } : undefined,
        includeFlashcards: includeCards,
      });

    container.querySelector('[data-print-guide]')?.addEventListener('click', () => {
      window.print();
    });
    container.querySelector('[data-copy-md]')?.addEventListener('click', async () => {
      const res = await taro.ui.copyText(buildMd());
      await taro.ui.toast(res.ok ? 'Copied Markdown study guide' : 'Could not copy Markdown', res.ok ? 'success' : 'error');
    });
    container.querySelector('[data-download-md]')?.addEventListener('click', async () => {
      const name = `${slugify(singleLessonObj?.title || mod.title, 'study-guide')}-guide.md`;
      await downloadOrCopyFile(taro, name, buildMd(), 'text/markdown;charset=utf-8');
    });
  };

  render();
}

/**
 * Instant Cram & Search view across all flashcards, questions, notes, and glossary terms.
 */
export function renderCramView(
  container: HTMLElement,
  opts: {
    mod: StudyModule;
    progressMap: Record<string, StudyProgress>;
    glossary: StudyGlossaryTerm[];
    onToggleStar: (itemId: string, itemType: 'flashcard' | 'question') => Promise<void>;
    onUnsuspend?: (itemId: string, itemType: 'flashcard' | 'question') => Promise<void>;
  }
) {
  const { mod, progressMap, glossary, onToggleStar, onUnsuspend } = opts;
  let query = '';
  let filter: 'all' | 'flashcards' | 'questions' | 'glossary' | 'starred' | 'weak' | 'leeches' | 'suspended' = 'all';
  let revealAll = false;
  const revealedIds = new Set<string>();

  type CramEntry =
    | { kind: 'flashcard'; id: string; unitTitle: string; lessonTitle: string; front: string; back: string; starred: boolean; weak: boolean; leech: boolean; suspended: boolean; note: string; mastery: number }
    | { kind: 'question'; id: string; unitTitle: string; lessonTitle: string; qType: string; prompt: string; answer: string; explanation: string; starred: boolean; weak: boolean; leech: boolean; suspended: boolean; note: string; mastery: number }
    | { kind: 'glossary'; id: string; unitTitle: string; lessonTitle: string; term: string; info: string; syntax?: string };

  const buildEntries = (): CramEntry[] => {
    const entries: CramEntry[] = [];
    for (const u of mod.units) {
      for (const l of u.lessons) {
        for (const fc of l.flashcards) {
          const p = progressMap[fc.id];
          entries.push({
            kind: 'flashcard',
            id: fc.id,
            unitTitle: u.title,
            lessonTitle: l.title,
            front: fc.front,
            back: fc.back,
            starred: Boolean(p?.bookmarked),
            weak: isItemMistake(p),
            leech: isItemLeech(p),
            suspended: Boolean(p?.suspended),
            note: p?.user_note || '',
            mastery: p?.mastery_score ?? 0,
          });
        }
        for (const q of l.questions) {
          const p = progressMap[q.id];
          const enriched = { ...q, lessonTitle: l.title, unitTitle: u.title, unitId: u.id };
          entries.push({
            kind: 'question',
            id: q.id,
            unitTitle: u.title,
            lessonTitle: l.title,
            qType: q.type,
            prompt: q.payload.prompt,
            answer: summarizeCorrectAnswer(enriched),
            explanation: q.payload.explanation || '',
            starred: Boolean(p?.bookmarked),
            weak: isItemMistake(p),
            leech: isItemLeech(p),
            suspended: Boolean(p?.suspended),
            note: p?.user_note || '',
            mastery: p?.mastery_score ?? 0,
          });
        }
        (l.glossary || []).forEach((g, gIdx) => {
          entries.push({
            kind: 'glossary',
            id: `gl_${l.id}_${gIdx}`,
            unitTitle: u.title,
            lessonTitle: l.title,
            term: g.term,
            info: g.info,
            syntax: g.syntax,
          });
        });
      }
    }
    return entries;
  };

  const render = () => {
    const qLower = query.trim().toLowerCase();
    const all = buildEntries();
    const filtered = all.filter((e) => {
      if (filter === 'flashcards' && e.kind !== 'flashcard') return false;
      if (filter === 'questions' && e.kind !== 'question') return false;
      if (filter === 'glossary' && e.kind !== 'glossary') return false;
      if (filter === 'starred' && (e.kind === 'glossary' || !e.starred)) return false;
      if (filter === 'weak' && (e.kind === 'glossary' || !e.weak)) return false;
      if (filter === 'leeches' && (e.kind === 'glossary' || !e.leech)) return false;
      if (filter === 'suspended' && (e.kind === 'glossary' || !e.suspended)) return false;
      if (!qLower) return true;
      if (e.kind === 'flashcard') {
        return `${e.unitTitle} ${e.lessonTitle} ${e.front} ${e.back} ${e.note}`.toLowerCase().includes(qLower);
      }
      if (e.kind === 'question') {
        return `${e.unitTitle} ${e.lessonTitle} ${e.prompt} ${e.answer} ${e.explanation} ${e.note}`.toLowerCase().includes(qLower);
      }
      return `${e.unitTitle} ${e.lessonTitle} ${e.term} ${e.info} ${e.syntax || ''}`.toLowerCase().includes(qLower);
    });

    const pills: Array<{ id: typeof filter; label: string }> = [
      { id: 'all', label: 'All' },
      { id: 'weak', label: 'Mistake Notebook' },
      { id: 'leeches', label: 'Leeches' },
      { id: 'starred', label: 'Starred' },
      { id: 'questions', label: 'Questions' },
      { id: 'flashcards', label: 'Flashcards' },
      { id: 'glossary', label: 'Glossary' },
      { id: 'suspended', label: 'Suspended' },
    ];

    container.innerHTML = `
      <div class="study-cram-shell">
        <div class="taro-card study-cram-bar">
          <div class="study-guide-row">
            <input type="search" class="taro-input study-search-input" placeholder="Search flashcards, questions, glossary..." value="${escapeHtml(query)}" data-cram-search />
            <button type="button" class="taro-btn" data-toggle-reveal>${revealAll ? 'Hide answers' : 'Reveal all answers'}</button>
          </div>
          <div class="study-pill-row">
            ${pills
              .map(
                (p) =>
                  `<button type="button" class="study-filter-pill${filter === p.id ? ' is-active' : ''}" data-cram-filter="${p.id}">${p.label}</button>`
              )
              .join('')}
            <span class="taro-muted study-cram-count">${filtered.length} shown</span>
          </div>
        </div>

        ${
          filtered.length === 0
            ? `<div class="study-empty taro-card">No matching items.</div>`
            : `<div class="study-cram-list">
                ${filtered
                  .slice(0, 120)
                  .map((e) => {
                    const isOpen = revealAll || revealedIds.has(e.id);
                    if (e.kind === 'glossary') {
                      return `<div class="taro-card study-cram-card">
                        <div class="study-q-meta"><span class="study-badge">Glossary</span><span class="taro-muted">${escapeHtml(e.lessonTitle)}</span></div>
                        <div class="study-cram-term"><code>${escapeHtml(e.term)}</code></div>
                        <div class="study-prose">${escapeHtml(e.info)}</div>
                        ${e.syntax ? `<pre class="study-cram-syntax"><code>${escapeHtml(e.syntax)}</code></pre>` : ''}
                      </div>`;
                    }
                    if (e.kind === 'flashcard') {
                      return `<div class="taro-card study-cram-card">
                        <div class="study-q-meta">
                          <span class="study-badge">Flashcard</span>
                          <span class="taro-muted">${escapeHtml(e.lessonTitle)} · ${e.mastery}%</span>
                          <button type="button" class="study-ghost-btn${e.starred ? ' is-starred' : ''}" data-star-id="${escapeHtml(e.id)}" data-star-type="flashcard">${e.starred ? '★' : '☆'}</button>
                          ${e.leech ? `<span class="study-badge is-danger">Leech</span>` : ''}
                          ${e.suspended && onUnsuspend ? `<button type="button" class="study-ghost-btn" data-unsuspend-id="${escapeHtml(e.id)}" data-unsuspend-type="flashcard">Unsuspend</button>` : ''}
                        </div>
                        <div class="study-prose">${renderRichHtml(e.front, { inline: true, glossary })}</div>
                        ${e.note ? `<div class="study-personal-note-preview">${escapeHtml(e.note)}</div>` : ''}
                        ${
                          isOpen
                            ? `<div class="study-cram-answer">${renderRichHtml(e.back, { inline: false, glossary })}</div>`
                            : `<button type="button" class="study-ghost-btn" data-reveal-id="${escapeHtml(e.id)}">Show answer</button>`
                        }
                      </div>`;
                    }
                    return `<div class="taro-card study-cram-card">
                      <div class="study-q-meta">
                        <span class="study-badge">${escapeHtml(e.qType.replace('_', ' '))}</span>
                        <span class="taro-muted">${escapeHtml(e.lessonTitle)} · ${e.mastery}%</span>
                        <button type="button" class="study-ghost-btn${e.starred ? ' is-starred' : ''}" data-star-id="${escapeHtml(e.id)}" data-star-type="question">${e.starred ? '★' : '☆'}</button>
                        ${e.leech ? `<span class="study-badge is-danger">Leech</span>` : ''}
                        ${e.suspended && onUnsuspend ? `<button type="button" class="study-ghost-btn" data-unsuspend-id="${escapeHtml(e.id)}" data-unsuspend-type="question">Unsuspend</button>` : ''}
                      </div>
                      <div class="study-prose">${renderRichHtml(e.prompt, { inline: true, glossary })}</div>
                      ${e.note ? `<div class="study-personal-note-preview">${escapeHtml(e.note)}</div>` : ''}
                      ${
                        isOpen
                          ? `<div class="study-cram-answer">
                              <div><strong>Answer:</strong> ${escapeHtml(e.answer)}</div>
                              ${e.explanation ? `<div class="taro-muted">${renderRichHtml(e.explanation, { inline: true, glossary })}</div>` : ''}
                            </div>`
                          : `<button type="button" class="study-ghost-btn" data-reveal-id="${escapeHtml(e.id)}">Show answer</button>`
                      }
                    </div>`;
                  })
                  .join('')}
              </div>`
        }
      </div>
    `;

    container.querySelector<HTMLInputElement>('[data-cram-search]')?.addEventListener('input', (e) => {
      query = (e.target as HTMLInputElement).value;
      render();
      const inp = container.querySelector<HTMLInputElement>('[data-cram-search]');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(query.length, query.length);
      }
    });
    container.querySelector('[data-toggle-reveal]')?.addEventListener('click', () => {
      revealAll = !revealAll;
      render();
    });
    container.querySelectorAll<HTMLButtonElement>('[data-cram-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        filter = btn.dataset.cramFilter as typeof filter;
        render();
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-reveal-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        revealedIds.add(btn.dataset.revealId || '');
        render();
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-star-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await onToggleStar(btn.dataset.starId || '', btn.dataset.starType as 'flashcard' | 'question');
        render();
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-unsuspend-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!onUnsuspend) return;
        await onUnsuspend(btn.dataset.unsuspendId || '', btn.dataset.unsuspendType as 'flashcard' | 'question');
        render();
      });
    });
  };

  render();
}
