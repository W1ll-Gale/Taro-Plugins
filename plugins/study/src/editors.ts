import type { TaroPluginSdk } from '../../../sdk/index';
import type {
  MasteryPace,
  QuestionDifficulty,
  QuestionType,
  StudyFlashcard,
  StudyGlossaryTerm,
  StudyLesson,
  StudyMasteryConfig,
  StudyModule,
  StudyProgress,
  StudyQuestion,
  StudyQuestionPayload,
  StudyUnit,
} from './types';
import {
  AI_AUTHORING_PROMPT,
  createSampleBundle,
  exportModuleToJson,
  parseAndValidateStudyImport,
  slugify,
  STUDY_COLOR_PALETTE,
} from './importer';
import { escapeHtml, renderRichHtml } from './rich';
import { buildWeakAreasPrompt, resolveMasteryConfig } from './srs';
import { downloadOrCopyFile, makeId, mergeImportBundleIntoModule } from './store';

/**
 * Parses tab-separated or comma-separated lines (`Front<tab>Back` or `Front,Back`)
 * for quick Anki/Quizlet/spreadsheet flashcard import.
 */
function parseQuickCardsText(raw: string): Array<{ front: string; back: string }> {
  const out: Array<{ front: string; back: string }> = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let sepIdx = trimmed.indexOf('\t');
    let sepLen = 1;
    if (sepIdx === -1) {
      sepIdx = trimmed.indexOf(' :: ');
      sepLen = 4;
    }
    if (sepIdx === -1) {
      sepIdx = trimmed.indexOf(',');
      sepLen = 1;
    }
    if (sepIdx <= 0) continue;
    const front = trimmed.slice(0, sepIdx).trim().replace(/^"(.*)"$/, '$1');
    const back = trimmed.slice(sepIdx + sepLen).trim().replace(/^"(.*)"$/, '$1');
    if (front && back) out.push({ front, back });
  }
  return out;
}

function formatByteSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/**
 * Import / Export view (unlimited JSON file/paste import, CSV/Tab quick card import,
 * load sample, copy AI prompts, download/copy JSON).
 */
export function renderImportExportView(
  container: HTMLElement,
  opts: {
    taro: TaroPluginSdk;
    mod: StudyModule;
    progressMap: Record<string, StudyProgress>;
    canEdit: boolean;
    onSaveModule: (next: StudyModule) => Promise<void>;
    onClose: () => void;
  }
) {
  const { taro, mod, progressMap, canEdit, onSaveModule, onClose } = opts;
  let tab: 'json' | 'csv' = 'json';
  let rawJson = '';
  let loadedFileMeta: { name: string; bytes: number } | null = null;
  let importMode: 'merge' | 'replace' = 'merge';
  let importing = false;
  let csvText = '';
  let csvUnitId = mod.units[0]?.id || '__new__';
  let csvUnitTitle = mod.units[0]?.title || 'Unit 1';
  let csvLessonTitle = 'Quick Imported Cards';
  let inputDebounce: number | null = null;

  const render = () => {
    const validation =
      tab === 'json' && rawJson.trim()
        ? parseAndValidateStudyImport(rawJson, {
            module: { slug: mod.slug, title: mod.title, code: mod.code, color: mod.color },
          })
        : null;
    const csvCards = tab === 'csv' ? parseQuickCardsText(csvText) : [];
    const isLargeLoadedFile = Boolean(loadedFileMeta && rawJson.length > 250_000);

    container.innerHTML = `
      <div class="study-editor-shell">
        <div class="study-editor-head">
          <h2>Import &amp; Export</h2>
          <button type="button" class="taro-btn" data-close>Back</button>
        </div>

        <div class="taro-card study-editor-section">
          <div class="study-section-label">Export this module</div>
          <p class="taro-muted">Download or copy this module in Taro Study JSON format to back up, share, or refine with an AI assistant.</p>
          <div class="study-btn-group">
            <button type="button" class="taro-btn taro-btn-primary" data-download-json>Download JSON</button>
            <button type="button" class="taro-btn" data-copy-json>Copy JSON</button>
            <button type="button" class="taro-btn" data-copy-prompt>Copy AI Authoring Prompt</button>
            <button type="button" class="taro-btn" data-copy-weak-prompt>Copy Weak Areas Prompt</button>
          </div>
        </div>

        ${
          canEdit
            ? `<div class="taro-card study-editor-section">
                <div class="study-tabs" style="margin-bottom:10px">
                  <button type="button" class="study-tab${tab === 'json' ? ' is-active' : ''}" data-io-tab="json">JSON Module Import</button>
                  <button type="button" class="study-tab${tab === 'csv' ? ' is-active' : ''}" data-io-tab="csv">CSV / Tab Quick Cards</button>
                </div>

                ${
                  tab === 'json'
                    ? `<p class="taro-muted">Drop any size <code>.json</code> file, pick one from your device, or paste JSON straight from ChatGPT, Claude, or Gemini. Markdown code fences and surrounding prose are stripped automatically.</p>
                      <div class="study-dropzone" data-json-dropzone>
                        <span>Drop a <code>.study.json</code> file here, or</span>
                        <label class="taro-btn study-file-label">
                          <span>Choose .json file</span>
                          <input type="file" accept=".json,application/json,text/plain" class="study-file-hidden" data-json-file />
                        </label>
                      </div>
                      <div class="study-btn-group" style="margin-bottom:10px">
                        <button type="button" class="taro-btn" data-load-sample>Load sample module JSON</button>
                        <select class="taro-input study-select" data-import-mode>
                          <option value="merge" ${importMode === 'merge' ? 'selected' : ''}>Merge into module (keeps progress on matching slugs)</option>
                          <option value="replace" ${importMode === 'replace' ? 'selected' : ''}>Replace all units &amp; lessons</option>
                        </select>
                      </div>
                      ${
                        isLargeLoadedFile && loadedFileMeta
                          ? `<div class="study-valid-box" style="margin-bottom:10px">
                              <strong>Loaded file:</strong> ${escapeHtml(loadedFileMeta.name)} (${formatByteSize(loadedFileMeta.bytes)}), ready to import without slowing down the text box.
                            </div>`
                          : `<textarea class="taro-input study-json-area" rows="12" placeholder='Paste { "schema_version": 1, "module": { ... } } here...' data-json-input>${escapeHtml(rawJson)}</textarea>`
                      }

                      ${
                        validation
                          ? validation.ok
                            ? `<div class="study-valid-box">
                                <strong>Valid JSON:</strong> ${escapeHtml(validation.stats.moduleTitle)} · ${validation.stats.units} unit(s), ${validation.stats.lessons} lesson(s), ${validation.stats.flashcards} flashcard(s), ${validation.stats.questions} question(s).
                                ${
                                  validation.warnings.length > 0
                                    ? `<ul class="study-warn-list">${validation.warnings.slice(0, 8).map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>`
                                    : ''
                                }
                              </div>`
                            : `<div class="study-error-box">
                                <strong>Fix these issues before importing:</strong>
                                <ul>${validation.errors.slice(0, 8).map((er) => `<li>${escapeHtml(er)}</li>`).join('')}</ul>
                              </div>`
                          : ''
                      }

                      <div class="study-row-end" style="margin-top:12px">
                        <button type="button" class="taro-btn" data-clear-json ${rawJson ? '' : 'disabled'}>Clear</button>
                        <button type="button" class="taro-btn taro-btn-primary" data-apply-import ${validation?.ok && !importing ? '' : 'disabled'}>
                          ${importing ? 'Importing...' : importMode === 'replace' ? 'Replace module contents' : 'Merge into module'}
                        </button>
                      </div>`
                    : `<p class="taro-muted">Paste one flashcard per line separated by a <strong>Tab</strong> (from Quizlet, Anki, or Excel), <code> :: </code>, or a <strong>Comma</strong>.</p>
                      <div class="study-form-grid" style="margin-bottom:10px">
                        <label class="study-field">
                          <span>Target unit</span>
                          <select class="taro-input study-select" data-csv-unit>
                            ${mod.units.map((u) => `<option value="${escapeHtml(u.id)}" ${csvUnitId === u.id ? 'selected' : ''}>${escapeHtml(u.title)}</option>`).join('')}
                            <option value="__new__" ${csvUnitId === '__new__' ? 'selected' : ''}>+ Create new unit...</option>
                          </select>
                        </label>
                        ${
                          csvUnitId === '__new__'
                            ? `<label class="study-field">
                                <span>New unit title</span>
                                <input type="text" class="taro-input" value="${escapeHtml(csvUnitTitle)}" data-csv-unit-title />
                              </label>`
                            : ''
                        }
                        <label class="study-field">
                          <span>Lesson title</span>
                          <input type="text" class="taro-input" value="${escapeHtml(csvLessonTitle)}" data-csv-lesson-title />
                        </label>
                      </div>
                      <textarea class="taro-input study-json-area" rows="10" placeholder="Term 1&#9;Definition 1&#10;Term 2&#9;Definition 2" data-csv-input>${escapeHtml(csvText)}</textarea>
                      ${
                        csvCards.length > 0
                          ? `<div class="study-valid-box" style="margin-top:10px"><strong>Ready:</strong> ${csvCards.length} flashcard${csvCards.length === 1 ? '' : 's'} detected.</div>`
                          : ''
                      }
                      <div class="study-row-end" style="margin-top:12px">
                        <button type="button" class="taro-btn taro-btn-primary" data-apply-csv ${csvCards.length > 0 ? '' : 'disabled'}>Import ${csvCards.length} flashcard${csvCards.length === 1 ? '' : 's'}</button>
                      </div>`
                }
              </div>`
            : `<div class="taro-card taro-muted">You have read-only access to this workspace, so importing is disabled.</div>`
        }
      </div>
    `;

    container.querySelector('[data-close]')?.addEventListener('click', onClose);
    container.querySelectorAll<HTMLButtonElement>('[data-io-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tab = btn.dataset.ioTab === 'csv' ? 'csv' : 'json';
        render();
      });
    });
    container.querySelector('[data-download-json]')?.addEventListener('click', async () => {
      const json = exportModuleToJson(mod);
      await downloadOrCopyFile(taro, `${slugify(mod.title, 'study-module')}.study.json`, json, 'application/json;charset=utf-8');
    });
    container.querySelector('[data-copy-json]')?.addEventListener('click', async () => {
      const res = await taro.ui.copyText(exportModuleToJson(mod));
      await taro.ui.toast(res.ok ? 'Copied module JSON' : 'Could not copy JSON', res.ok ? 'success' : 'error');
    });
    container.querySelector('[data-copy-prompt]')?.addEventListener('click', async () => {
      const res = await taro.ui.copyText(AI_AUTHORING_PROMPT);
      await taro.ui.toast(res.ok ? 'Copied AI Authoring Prompt' : 'Could not copy prompt', res.ok ? 'success' : 'error');
    });
    container.querySelector('[data-copy-weak-prompt]')?.addEventListener('click', async () => {
      const { prompt, count } = buildWeakAreasPrompt(mod, progressMap);
      const res = await taro.ui.copyText(prompt);
      await taro.ui.toast(
        res.ok ? `Copied Weak Areas Prompt (${count} item${count === 1 ? '' : 's'})` : 'Could not copy prompt',
        res.ok ? 'success' : 'error'
      );
    });
    container.querySelector('[data-load-sample]')?.addEventListener('click', () => {
      const sample = createSampleBundle();
      loadedFileMeta = null;
      rawJson = JSON.stringify({ schema_version: 1, module: { ...sample.module, units: sample.units } }, null, 2);
      render();
    });
    const loadJsonFile = async (file: File | undefined | null) => {
      if (!file) return;
      rawJson = await file.text();
      loadedFileMeta = { name: file.name, bytes: file.size };
      await taro.ui.toast(`Loaded ${file.name} (${formatByteSize(file.size)})`, 'info');
      render();
    };
    container.querySelector<HTMLInputElement>('[data-json-file]')?.addEventListener('change', (e) => {
      const files = (e.target as HTMLInputElement).files;
      void loadJsonFile(files?.[0]);
    });
    const dropzone = container.querySelector<HTMLElement>('[data-json-dropzone]');
    if (dropzone) {
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('is-dragover');
      });
      dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('is-dragover');
      });
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('is-dragover');
        void loadJsonFile(e.dataTransfer?.files?.[0]);
      });
    }
    container.querySelector<HTMLSelectElement>('[data-import-mode]')?.addEventListener('change', (e) => {
      importMode = (e.target as HTMLSelectElement).value as 'merge' | 'replace';
      render();
    });
    container.querySelector<HTMLTextAreaElement>('[data-json-input]')?.addEventListener('input', (e) => {
      loadedFileMeta = null;
      rawJson = (e.target as HTMLTextAreaElement).value;
      if (inputDebounce !== null) window.clearTimeout(inputDebounce);
      inputDebounce = window.setTimeout(() => {
        inputDebounce = null;
        render();
        const ta = container.querySelector<HTMLTextAreaElement>('[data-json-input]');
        if (ta) {
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);
        }
      }, 260);
    });
    container.querySelector('[data-clear-json]')?.addEventListener('click', () => {
      rawJson = '';
      loadedFileMeta = null;
      render();
    });
    container.querySelector('[data-apply-import]')?.addEventListener('click', async () => {
      if (!validation?.ok || !validation.bundle || importing) return;
      if (importMode === 'replace' && mod.units.length > 0) {
        const ok = await taro.ui.confirm('Replace all existing units and lessons in this module?');
        if (!ok) return;
      }
      importing = true;
      render();
      try {
        const merged = mergeImportBundleIntoModule(mod, validation.bundle, importMode);
        await onSaveModule(merged);
        await taro.ui.toast(`Imported ${validation.stats.lessons} lesson(s)`, 'success');
        onClose();
      } catch (err) {
        importing = false;
        const msg = err instanceof Error ? err.message : 'Could not save imported module';
        await taro.ui.toast(msg, 'error');
        render();
      }
    });

    // CSV / Tab quick cards handlers
    container.querySelector<HTMLSelectElement>('[data-csv-unit]')?.addEventListener('change', (e) => {
      csvUnitId = (e.target as HTMLSelectElement).value;
      render();
    });
    container.querySelector<HTMLInputElement>('[data-csv-unit-title]')?.addEventListener('input', (e) => {
      csvUnitTitle = (e.target as HTMLInputElement).value;
    });
    container.querySelector<HTMLInputElement>('[data-csv-lesson-title]')?.addEventListener('input', (e) => {
      csvLessonTitle = (e.target as HTMLInputElement).value;
    });
    container.querySelector<HTMLTextAreaElement>('[data-csv-input]')?.addEventListener('input', (e) => {
      csvText = (e.target as HTMLTextAreaElement).value;
      if (inputDebounce !== null) window.clearTimeout(inputDebounce);
      inputDebounce = window.setTimeout(() => {
        inputDebounce = null;
        render();
        const ta = container.querySelector<HTMLTextAreaElement>('[data-csv-input]');
        if (ta) {
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);
        }
      }, 220);
    });
    container.querySelector('[data-apply-csv]')?.addEventListener('click', async () => {
      const cards = parseQuickCardsText(csvText);
      if (cards.length === 0) return;
      const lessonId = makeId('les');
      const lessonTitle = csvLessonTitle.trim() || 'Quick Imported Cards';
      const newLesson: StudyLesson = {
        id: lessonId,
        unit_id: '',
        slug: slugify(lessonTitle, 'quick-cards'),
        title: lessonTitle,
        position: 0,
        flashcards: cards.map((c, i) => ({
          id: makeId('fc'),
          lesson_id: lessonId,
          slug: `card-${i + 1}`,
          front: c.front,
          back: c.back,
          tags: [],
          position: i,
        })),
        questions: [],
      };
      let nextUnits: StudyUnit[];
      if (csvUnitId === '__new__' || !mod.units.some((u) => u.id === csvUnitId)) {
        const unitId = makeId('unit');
        const uTitle = csvUnitTitle.trim() || `Unit ${mod.units.length + 1}`;
        newLesson.unit_id = unitId;
        nextUnits = [
          ...mod.units,
          {
            id: unitId,
            slug: slugify(uTitle, `unit-${mod.units.length + 1}`),
            title: uTitle,
            color: STUDY_COLOR_PALETTE[mod.units.length % STUDY_COLOR_PALETTE.length],
            position: mod.units.length,
            lessons: [newLesson],
          },
        ];
      } else {
        nextUnits = mod.units.map((u) => {
          if (u.id !== csvUnitId) return u;
          newLesson.unit_id = u.id;
          newLesson.position = u.lessons.length;
          return { ...u, lessons: [...u.lessons, newLesson] };
        });
      }
      await onSaveModule({ ...mod, units: nextUnits });
      await taro.ui.toast(`Imported ${cards.length} flashcard(s)`, 'success');
      onClose();
    });
  };

  render();
}

/**
 * Edit module metadata (title, code, description, accent colour) and add/reorder/delete units.
 */
export function renderModuleSettingsView(
  container: HTMLElement,
  opts: {
    taro: TaroPluginSdk;
    mod: StudyModule;
    onSaveModule: (next: StudyModule) => Promise<void>;
    onResetProgress?: () => Promise<void>;
    onClose: () => void;
  }
) {
  const { taro, mod, onSaveModule, onResetProgress, onClose } = opts;
  const resolvedMastery = resolveMasteryConfig(mod.mastery);
  let title = mod.title;
  let code = mod.code || '';
  let description = mod.description || '';
  let color = mod.color || STUDY_COLOR_PALETTE[0];
  let masteryPace: MasteryPace = resolvedMastery.pace;
  let masteryReps: string = resolvedMastery.repsToMaster ? String(resolvedMastery.repsToMaster) : '';
  let allowMasteryChallenge = resolvedMastery.allowMasteryChallenge;
  let challengePassPct = resolvedMastery.challengePassPct;
  let units: StudyUnit[] = mod.units.map((u) => ({ ...u, lessons: [...u.lessons] }));

  const render = () => {
    container.innerHTML = `
      <div class="study-editor-shell">
        <div class="study-editor-head">
          <h2>Module Settings &amp; Structure</h2>
          <button type="button" class="taro-btn" data-close>Cancel</button>
        </div>

        <div class="taro-card study-editor-section">
          <div class="study-form-grid">
            <label class="study-field">
              <span>Module title</span>
              <input type="text" class="taro-input" value="${escapeHtml(title)}" data-mod-title />
            </label>
            <label class="study-field">
              <span>Course / module code (optional)</span>
              <input type="text" class="taro-input" placeholder="e.g. CS-201" value="${escapeHtml(code)}" data-mod-code />
            </label>
          </div>
          <label class="study-field" style="margin-top:10px">
            <span>Description</span>
            <textarea class="taro-input" rows="2" placeholder="What this module covers..." data-mod-desc>${escapeHtml(description)}</textarea>
          </label>
          <div class="study-field" style="margin-top:10px">
            <span>Accent colour</span>
            <div class="study-swatch-row">
              ${STUDY_COLOR_PALETTE.map(
                (c) =>
                  `<button type="button" class="study-swatch${color === c ? ' is-selected' : ''}" style="background:${c}" data-swatch="${c}" aria-label="Colour ${c}"></button>`
              ).join('')}
            </div>
          </div>
        </div>

        <div class="taro-card study-editor-section">
          <div class="study-section-label">Mastery &amp; Difficulty</div>
          <p class="taro-muted">Control how quickly questions and flashcards reach Mastered, and whether learners can take a Mastery Test to crown lessons early.</p>
          <div class="study-form-grid" style="margin-top:8px">
            <label class="study-field">
              <span>Mastery pace</span>
              <select class="taro-input" data-mastery-pace>
                <option value="fast" ${masteryPace === 'fast' ? 'selected' : ''}>Fast (1-2 clean answers)</option>
                <option value="balanced" ${masteryPace === 'balanced' ? 'selected' : ''}>Balanced (2-3 clean answers)</option>
                <option value="thorough" ${masteryPace === 'thorough' ? 'selected' : ''}>Thorough (3-4 clean answers)</option>
              </select>
            </label>
            <label class="study-field">
              <span>Exact answers to master (optional)</span>
              <select class="taro-input" data-mastery-reps>
                <option value="" ${masteryReps === '' ? 'selected' : ''}>Auto (use pace preset)</option>
                ${[1, 2, 3, 4, 5, 6]
                  .map(
                    (n) =>
                      `<option value="${n}" ${masteryReps === String(n) ? 'selected' : ''}>${n} clean correct answer${n === 1 ? '' : 's'}</option>`
                  )
                  .join('')}
              </select>
            </label>
          </div>
          <div class="study-form-grid" style="margin-top:10px">
            <label class="study-field">
              <span>Mastery Test (jump to Mastered)</span>
              <select class="taro-input" data-allow-challenge>
                <option value="true" ${allowMasteryChallenge ? 'selected' : ''}>Enabled</option>
                <option value="false" ${!allowMasteryChallenge ? 'selected' : ''}>Disabled</option>
              </select>
            </label>
            <label class="study-field">
              <span>Mastery Test pass score (%)</span>
              <input type="number" class="taro-input" min="60" max="100" value="${challengePassPct}" data-challenge-pass ${allowMasteryChallenge ? '' : 'disabled'} />
            </label>
          </div>
        </div>

        <div class="taro-card study-editor-section">
          <div class="study-editor-head" style="margin-bottom:8px">
            <div class="study-section-label" style="margin:0">Units &amp; Lessons (${units.length})</div>
            <button type="button" class="taro-btn" data-add-unit>+ Add unit</button>
          </div>
          ${
            units.length === 0
              ? `<p class="taro-muted">No units yet. Add one to start creating lessons.</p>`
              : `<div class="study-manage-list">
                  ${units
                    .map(
                      (u, idx) => `<div class="study-unit-manage-block">
                        <div class="study-manage-row">
                          <input type="text" class="taro-input" value="${escapeHtml(u.title)}" data-unit-title="${idx}" />
                          <span class="taro-muted study-nowrap">${u.lessons.length} lesson${u.lessons.length === 1 ? '' : 's'}</span>
                          <button type="button" class="taro-btn" data-unit-add-les="${idx}">+ Lesson</button>
                          <button type="button" class="taro-btn" data-unit-up="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
                          <button type="button" class="taro-btn" data-unit-down="${idx}" ${idx === units.length - 1 ? 'disabled' : ''}>↓</button>
                          <button type="button" class="taro-btn study-danger-btn" data-unit-del="${idx}">Delete</button>
                        </div>
                        ${
                          u.lessons.length > 0
                            ? `<div class="study-lesson-manage-list">
                                ${u.lessons
                                  .map(
                                    (l, lIdx) => `<div class="study-manage-row study-lesson-manage-row">
                                      <input type="text" class="taro-input" value="${escapeHtml(l.title)}" data-les-title="${idx}|${lIdx}" />
                                      <span class="taro-muted study-nowrap">${l.flashcards.length}c · ${l.questions.length}q</span>
                                      ${
                                        units.length > 1
                                          ? `<select class="taro-input study-move-unit-select" aria-label="Move lesson to unit" data-les-move="${idx}|${lIdx}">
                                              ${units
                                                .map(
                                                  (tu, tIdx) =>
                                                    `<option value="${tIdx}" ${tIdx === idx ? 'selected' : ''}>${escapeHtml(tu.title)}</option>`
                                                )
                                                .join('')}
                                            </select>`
                                          : ''
                                      }
                                      <button type="button" class="taro-btn" data-les-up="${idx}|${lIdx}" ${lIdx === 0 ? 'disabled' : ''}>↑</button>
                                      <button type="button" class="taro-btn" data-les-down="${idx}|${lIdx}" ${lIdx === u.lessons.length - 1 ? 'disabled' : ''}>↓</button>
                                      <button type="button" class="taro-btn study-danger-btn" data-les-del="${idx}|${lIdx}">Delete</button>
                                    </div>`
                                  )
                                  .join('')}
                              </div>`
                            : ''
                        }
                      </div>`
                    )
                    .join('')}
                </div>`
          }
        </div>

        ${
          onResetProgress
            ? `<div class="taro-card study-editor-section">
                <div class="study-section-label">Personal SRS Progress</div>
                <p class="taro-muted">Clear your personal mastery, due dates, stars, and notes for this module (other workspace members are unaffected).</p>
                <div>
                  <button type="button" class="taro-btn study-danger-btn" data-reset-progress>Reset my progress for this module</button>
                </div>
              </div>`
            : ''
        }

        <div class="study-row-end">
          <button type="button" class="taro-btn" data-close-2>Cancel</button>
          <button type="button" class="taro-btn taro-btn-primary" data-save-all>Save changes</button>
        </div>
      </div>
    `;

    container.querySelector('[data-close]')?.addEventListener('click', onClose);
    container.querySelector('[data-close-2]')?.addEventListener('click', onClose);
    container.querySelector('[data-reset-progress]')?.addEventListener('click', async () => {
      if (!onResetProgress) return;
      const ok = await taro.ui.confirm(`Reset all of your personal SRS progress for "${mod.title}"?`);
      if (!ok) return;
      await onResetProgress();
    });
    container.querySelector<HTMLInputElement>('[data-mod-title]')?.addEventListener('input', (e) => {
      title = (e.target as HTMLInputElement).value;
    });
    container.querySelector<HTMLInputElement>('[data-mod-code]')?.addEventListener('input', (e) => {
      code = (e.target as HTMLInputElement).value;
    });
    container.querySelector<HTMLTextAreaElement>('[data-mod-desc]')?.addEventListener('input', (e) => {
      description = (e.target as HTMLTextAreaElement).value;
    });
    container.querySelectorAll<HTMLButtonElement>('[data-swatch]').forEach((b) => {
      b.addEventListener('click', () => {
        color = b.dataset.swatch || STUDY_COLOR_PALETTE[0];
        render();
      });
    });
    container.querySelector<HTMLSelectElement>('[data-mastery-pace]')?.addEventListener('change', (e) => {
      masteryPace = (e.target as HTMLSelectElement).value as MasteryPace;
    });
    container.querySelector<HTMLSelectElement>('[data-mastery-reps]')?.addEventListener('change', (e) => {
      masteryReps = (e.target as HTMLSelectElement).value;
    });
    container.querySelector<HTMLSelectElement>('[data-allow-challenge]')?.addEventListener('change', (e) => {
      allowMasteryChallenge = (e.target as HTMLSelectElement).value === 'true';
      render();
    });
    container.querySelector<HTMLInputElement>('[data-challenge-pass]')?.addEventListener('input', (e) => {
      const n = Number((e.target as HTMLInputElement).value);
      if (Number.isFinite(n)) challengePassPct = Math.max(60, Math.min(100, Math.round(n)));
    });
    container.querySelector('[data-add-unit]')?.addEventListener('click', () => {
      const n = units.length + 1;
      units.push({
        id: makeId('unit'),
        slug: `unit-${n}`,
        title: `Unit ${n}`,
        position: units.length,
        lessons: [],
      });
      render();
    });
    container.querySelectorAll<HTMLInputElement>('[data-unit-title]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const idx = Number(inp.dataset.unitTitle);
        if (units[idx]) units[idx].title = inp.value;
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-unit-up]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.unitUp);
        if (idx <= 0) return;
        [units[idx - 1], units[idx]] = [units[idx], units[idx - 1]];
        render();
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-unit-down]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.unitDown);
        if (idx >= units.length - 1) return;
        [units[idx], units[idx + 1]] = [units[idx + 1], units[idx]];
        render();
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-unit-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.unitDel);
        const u = units[idx];
        if (!u) return;
        if (u.lessons.length > 0 && !(await taro.ui.confirm(`Delete "${u.title}" and its ${u.lessons.length} lesson(s)?`))) {
          return;
        }
        units.splice(idx, 1);
        render();
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-unit-add-les]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.unitAddLes);
        const u = units[idx];
        if (!u) return;
        const n = u.lessons.length + 1;
        u.lessons.push({
          id: makeId('les'),
          unit_id: u.id,
          slug: `lesson-${n}`,
          title: `Lesson ${n}`,
          position: u.lessons.length,
          flashcards: [],
          questions: [],
        });
        render();
      });
    });
    container.querySelectorAll<HTMLInputElement>('[data-les-title]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const [uIdx, lIdx] = (inp.dataset.lesTitle || '').split('|').map(Number);
        if (units[uIdx]?.lessons[lIdx]) units[uIdx].lessons[lIdx].title = inp.value;
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-les-up]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [uIdx, lIdx] = (btn.dataset.lesUp || '').split('|').map(Number);
        const list = units[uIdx]?.lessons;
        if (!list || lIdx <= 0) return;
        [list[lIdx - 1], list[lIdx]] = [list[lIdx], list[lIdx - 1]];
        render();
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-les-down]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [uIdx, lIdx] = (btn.dataset.lesDown || '').split('|').map(Number);
        const list = units[uIdx]?.lessons;
        if (!list || lIdx >= list.length - 1) return;
        [list[lIdx], list[lIdx + 1]] = [list[lIdx + 1], list[lIdx]];
        render();
      });
    });
    container.querySelectorAll<HTMLSelectElement>('[data-les-move]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const [fromU, lIdx] = (sel.dataset.lesMove || '').split('|').map(Number);
        const toU = Number(sel.value);
        if (fromU === toU || !units[fromU]?.lessons[lIdx] || !units[toU]) return;
        const [moved] = units[fromU].lessons.splice(lIdx, 1);
        moved.unit_id = units[toU].id;
        units[toU].lessons.push(moved);
        render();
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-les-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const [uIdx, lIdx] = (btn.dataset.lesDel || '').split('|').map(Number);
        const lesson = units[uIdx]?.lessons[lIdx];
        if (!lesson) return;
        const count = lesson.flashcards.length + lesson.questions.length;
        if (count > 0 && !(await taro.ui.confirm(`Delete "${lesson.title}" and its ${count} item(s)?`))) {
          return;
        }
        units[uIdx].lessons.splice(lIdx, 1);
        render();
      });
    });
    container.querySelector('[data-save-all]')?.addEventListener('click', async () => {
      const cleanTitle = title.trim() || 'Untitled Study Module';
      const parsedReps = masteryReps ? Math.max(1, Math.min(6, Math.round(Number(masteryReps)))) : undefined;
      const nextMastery: StudyMasteryConfig = {
        pace: masteryPace,
        ...(parsedReps ? { reps_to_master: parsedReps } : {}),
        allow_mastery_challenge: allowMasteryChallenge,
        challenge_pass_pct: Math.max(60, Math.min(100, Math.round(challengePassPct || 85))),
      };
      const next: StudyModule = {
        ...mod,
        title: cleanTitle,
        slug: mod.slug || slugify(cleanTitle, 'study-module'),
        code: code.trim() || undefined,
        description: description.trim() || undefined,
        color,
        mastery: nextMastery,
        units: units.map((u, i) => ({
          ...u,
          title: u.title.trim() || `Unit ${i + 1}`,
          slug: u.slug || slugify(u.title, `unit-${i + 1}`),
          position: i,
          lessons: u.lessons.map((l, li) => ({
            ...l,
            unit_id: u.id,
            title: l.title.trim() || `Lesson ${li + 1}`,
            slug: l.slug || slugify(l.title, `lesson-${li + 1}`),
            position: li,
          })),
        })),
        updatedAt: new Date().toISOString(),
      };
      await onSaveModule(next);
      await taro.ui.toast('Saved module settings', 'success');
      onClose();
    });
  };

  render();
}

/**
 * Full manual Lesson Editor: title/subtitle, Markdown cheat sheet with preview,
 * glossary terms, flashcards, and all 7 question types.
 */
export function renderLessonEditorView(
  container: HTMLElement,
  opts: {
    taro: TaroPluginSdk;
    mod: StudyModule;
    unitId: string;
    lessonId: string;
    onSaveModule: (next: StudyModule) => Promise<void>;
    onClose: () => void;
  }
) {
  const { taro, mod, unitId, lessonId, onSaveModule, onClose } = opts;
  const srcUnit = mod.units.find((u) => u.id === unitId);
  const srcLesson = srcUnit?.lessons.find((l) => l.id === lessonId);
  if (!srcUnit || !srcLesson) {
    onClose();
    return;
  }

  let draft: StudyLesson = JSON.parse(JSON.stringify(srcLesson));
  draft.glossary = draft.glossary || [];
  let tab: 'notes' | 'flashcards' | 'questions' | 'glossary' = 'notes';
  let previewNotes = false;
  let editingQIdx: number | null = null;
  let qDraftType: QuestionType = 'mcq';
  let qDraftDifficulty: QuestionDifficulty = 'medium';
  let qDraftMasteryReps = '';
  let qDraftPrompt = '';
  let qDraftExplanation = '';
  let qDraftHint = '';
  let qDraftCode = '';
  let qDraftCodeLang = '';
  let qDraftOptionsText = 'Option A\nOption B\nOption C\nOption D';
  let qDraftCorrectIdx = 0;
  let qDraftBool = true;
  let qDraftTemplate = '{{0}} is paired with {{1}}.';
  let qDraftBlanks = 'Term A\nTerm B';
  let qDraftWordBank = 'Term A\nTerm B\nDistractor';
  let qDraftPairs = 'Term A | Definition A\nTerm B | Definition B';
  let qDraftSteps = 'Step 1\nStep 2\nStep 3';
  let qDraftBugLine = 1;
  let qDraftReasons = '';
  let qDraftReasonIdx = 0;

  const loadQuestionIntoForm = (q: StudyQuestion | null) => {
    if (!q) {
      editingQIdx = -1;
      qDraftType = 'mcq';
      qDraftDifficulty = 'medium';
      qDraftMasteryReps = '';
      qDraftPrompt = '';
      qDraftExplanation = '';
      qDraftHint = '';
      qDraftCode = '';
      qDraftCodeLang = '';
      qDraftOptionsText = 'Option A\nOption B\nOption C\nOption D';
      qDraftCorrectIdx = 0;
      qDraftBool = true;
      qDraftTemplate = '{{0}} is paired with {{1}}.';
      qDraftBlanks = 'Term A\nTerm B';
      qDraftWordBank = 'Term A\nTerm B\nDistractor';
      qDraftPairs = 'Term A | Definition A\nTerm B | Definition B';
      qDraftSteps = 'Step 1\nStep 2\nStep 3';
      qDraftBugLine = 1;
      qDraftReasons = '';
      qDraftReasonIdx = 0;
      return;
    }
    const p = q.payload as any;
    qDraftType = q.type;
    qDraftDifficulty = q.difficulty || 'medium';
    qDraftMasteryReps = typeof q.mastery_reps === 'number' ? String(q.mastery_reps) : '';
    qDraftPrompt = p.prompt || '';
    qDraftExplanation = p.explanation || '';
    qDraftHint = p.hint || '';
    qDraftCode = p.code || '';
    qDraftCodeLang = p.code_lang || '';
    if (Array.isArray(p.options)) qDraftOptionsText = p.options.join('\n');
    if (typeof p.correct_index === 'number') qDraftCorrectIdx = p.correct_index;
    if (typeof p.correct === 'boolean') qDraftBool = p.correct;
    if (typeof p.template === 'string') qDraftTemplate = p.template;
    if (Array.isArray(p.blanks)) qDraftBlanks = p.blanks.join('\n');
    if (Array.isArray(p.word_bank)) qDraftWordBank = p.word_bank.join('\n');
    if (Array.isArray(p.pairs)) qDraftPairs = p.pairs.map((pr: any) => `${pr.left} | ${pr.right}`).join('\n');
    if (Array.isArray(p.steps)) qDraftSteps = p.steps.join('\n');
    if (typeof p.buggy_line === 'number') qDraftBugLine = p.buggy_line;
    if (Array.isArray(p.reasons)) qDraftReasons = p.reasons.join('\n');
    if (typeof p.correct_reason_index === 'number') qDraftReasonIdx = p.correct_reason_index;
  };

  const buildQuestionFromForm = (): { ok: true; payload: StudyQuestionPayload } | { ok: false; error: string } => {
    const prompt = qDraftPrompt.trim();
    const explanation = qDraftExplanation.trim() || 'Review the lesson notes for details.';
    const hint = qDraftHint.trim() || undefined;
    if (!prompt) return { ok: false, error: 'Prompt is required.' };

    if (qDraftType === 'mcq' || qDraftType === 'predict_output') {
      const options = qDraftOptionsText.split('\n').map((s) => s.trim()).filter(Boolean);
      if (options.length < 2) return { ok: false, error: 'Add at least 2 options (one per line).' };
      const ci = Math.max(0, Math.min(options.length - 1, qDraftCorrectIdx));
      if (qDraftType === 'predict_output' && !qDraftCode.trim()) {
        return { ok: false, error: 'Predict Output questions need a code snippet.' };
      }
      return {
        ok: true,
        payload:
          qDraftType === 'predict_output'
            ? { prompt, code: qDraftCode, code_lang: qDraftCodeLang.trim() || undefined, options, correct_index: ci, hint, explanation }
            : { prompt, code: qDraftCode.trim() ? qDraftCode : undefined, code_lang: qDraftCodeLang.trim() || undefined, options, correct_index: ci, hint, explanation },
      };
    }
    if (qDraftType === 'true_false') {
      return {
        ok: true,
        payload: {
          prompt,
          code: qDraftCode.trim() ? qDraftCode : undefined,
          code_lang: qDraftCodeLang.trim() || undefined,
          correct: qDraftBool,
          hint,
          explanation,
        },
      };
    }
    if (qDraftType === 'cloze') {
      const blanks = qDraftBlanks.split('\n').map((s) => s.trim()).filter(Boolean);
      const bank = qDraftWordBank.split('\n').map((s) => s.trim()).filter(Boolean);
      if (!qDraftTemplate.trim() || blanks.length === 0) {
        return { ok: false, error: 'Provide a template with {{0}} placeholders and at least one blank answer.' };
      }
      for (const b of blanks) if (!bank.includes(b)) bank.push(b);
      return {
        ok: true,
        payload: { prompt, template: qDraftTemplate.trim(), blanks, word_bank: bank, hint, explanation },
      };
    }
    if (qDraftType === 'match_pairs') {
      const pairs = qDraftPairs
        .split('\n')
        .map((line) => line.split('|'))
        .filter((parts) => parts.length >= 2)
        .map(([l, ...r]) => ({ left: l.trim(), right: r.join('|').trim() }))
        .filter((pr) => pr.left && pr.right);
      if (pairs.length < 2) return { ok: false, error: 'Add at least 2 pairs formatted as "Left | Right" (one per line).' };
      return { ok: true, payload: { prompt, pairs: pairs.slice(0, 6), hint, explanation } };
    }
    if (qDraftType === 'order_steps') {
      const steps = qDraftSteps.split('\n').map((s) => s.trim()).filter(Boolean);
      if (steps.length < 2) return { ok: false, error: 'Add at least 2 steps in the correct order (one per line).' };
      return { ok: true, payload: { prompt, steps, hint, explanation } };
    }
    const code = qDraftCode.replace(/\r\n/g, '\n').trimEnd();
    const lines = code ? code.split('\n').length : 0;
    if (!code) return { ok: false, error: 'Spot the Bug questions need a code snippet.' };
    if (qDraftBugLine < 1 || qDraftBugLine > lines) {
      return { ok: false, error: `Buggy line must be between 1 and ${lines}.` };
    }
    const reasons = qDraftReasons.split('\n').map((s) => s.trim()).filter(Boolean);
    const hasReasons = reasons.length >= 2;
    return {
      ok: true,
      payload: {
        prompt,
        code,
        code_lang: qDraftCodeLang.trim() || undefined,
        buggy_line: qDraftBugLine,
        reasons: hasReasons ? reasons : undefined,
        correct_reason_index: hasReasons ? Math.max(0, Math.min(reasons.length - 1, qDraftReasonIdx)) : undefined,
        hint,
        explanation,
      },
    };
  };

  const persistLesson = async () => {
    const nextMod: StudyModule = {
      ...mod,
      units: mod.units.map((u) =>
        u.id !== unitId
          ? u
          : {
              ...u,
              lessons: u.lessons.map((l) => (l.id === lessonId ? { ...draft, title: draft.title.trim() || 'Untitled Lesson' } : l)),
            }
      ),
      updatedAt: new Date().toISOString(),
    };
    await onSaveModule(nextMod);
    await taro.ui.toast('Saved lesson', 'success');
    onClose();
  };

  const render = () => {
    container.innerHTML = `
      <div class="study-editor-shell">
        <div class="study-editor-head">
          <h2>Edit Lesson</h2>
          <div class="study-btn-group">
            <button type="button" class="taro-btn" data-close>Cancel</button>
            <button type="button" class="taro-btn taro-btn-primary" data-save-lesson>Save lesson</button>
          </div>
        </div>

        <div class="taro-card study-editor-section">
          <div class="study-form-grid">
            <label class="study-field">
              <span>Lesson title</span>
              <input type="text" class="taro-input" value="${escapeHtml(draft.title)}" data-les-title />
            </label>
            <label class="study-field">
              <span>Subtitle (optional)</span>
              <input type="text" class="taro-input" value="${escapeHtml(draft.subtitle || '')}" data-les-sub />
            </label>
          </div>
          <label class="study-field" style="margin-top:8px">
            <span>Lesson mastery speed (optional override)</span>
            <select class="taro-input" data-les-mastery-reps>
              <option value="" ${!draft.mastery_reps ? 'selected' : ''}>Use module default</option>
              ${[1, 2, 3, 4, 5, 6]
                .map(
                  (n) =>
                    `<option value="${n}" ${draft.mastery_reps === n ? 'selected' : ''}>${n} clean correct answer${n === 1 ? '' : 's'} to master</option>`
                )
                .join('')}
            </select>
          </label>
        </div>

        <div class="study-tabs">
          <button type="button" class="study-tab${tab === 'notes' ? ' is-active' : ''}" data-ed-tab="notes">Cheat sheet</button>
          <button type="button" class="study-tab${tab === 'flashcards' ? ' is-active' : ''}" data-ed-tab="flashcards">Flashcards (${draft.flashcards.length})</button>
          <button type="button" class="study-tab${tab === 'questions' ? ' is-active' : ''}" data-ed-tab="questions">Questions (${draft.questions.length})</button>
          <button type="button" class="study-tab${tab === 'glossary' ? ' is-active' : ''}" data-ed-tab="glossary">Glossary (${draft.glossary?.length || 0})</button>
        </div>

        <div class="taro-card study-editor-section" data-tab-body></div>
      </div>
    `;

    const body = container.querySelector<HTMLElement>('[data-tab-body]')!;

    if (tab === 'notes') {
      body.innerHTML = `
        <div class="study-editor-head" style="margin-bottom:8px">
          <span class="taro-muted">Supports Markdown, code blocks, $LaTeX$, and [[term|info|syntax]] tooltips.</span>
          <button type="button" class="taro-btn" data-toggle-prev>${previewNotes ? 'Edit Markdown' : 'Preview'}</button>
        </div>
        ${
          previewNotes
            ? `<div class="study-prose">${renderRichHtml(draft.summary_md || '*Nothing written yet.*', { inline: false, glossary: draft.glossary })}</div>`
            : `<textarea class="taro-input study-json-area" rows="12" placeholder="## Core Idea&#10;- Key point..." data-notes-md>${escapeHtml(draft.summary_md || '')}</textarea>`
        }
      `;
      body.querySelector('[data-toggle-prev]')?.addEventListener('click', () => {
        previewNotes = !previewNotes;
        render();
      });
      body.querySelector<HTMLTextAreaElement>('[data-notes-md]')?.addEventListener('input', (e) => {
        draft.summary_md = (e.target as HTMLTextAreaElement).value;
      });
    } else if (tab === 'flashcards') {
      body.innerHTML = `
        <div class="study-editor-head" style="margin-bottom:8px">
          <span class="taro-muted">Front and back support Markdown, code, and maths.</span>
          <button type="button" class="taro-btn" data-add-card>+ Add flashcard</button>
        </div>
        <div class="study-manage-list">
          ${draft.flashcards
            .map(
              (fc, i) => `<div class="study-card-edit-row">
                <div class="study-form-grid">
                  <label class="study-field"><span>Front #${i + 1}</span><textarea class="taro-input" rows="2" data-fc-front="${i}">${escapeHtml(fc.front)}</textarea></label>
                  <label class="study-field"><span>Back #${i + 1}</span><textarea class="taro-input" rows="2" data-fc-back="${i}">${escapeHtml(fc.back)}</textarea></label>
                </div>
                <div class="study-manage-row" style="margin-top:6px">
                  <input type="text" class="taro-input" placeholder="Optional hint" value="${escapeHtml(fc.hint || '')}" data-fc-hint="${i}" />
                  <button type="button" class="taro-btn study-danger-btn" data-fc-del="${i}">Remove</button>
                </div>
              </div>`
            )
            .join('')}
        </div>
      `;
      body.querySelector('[data-add-card]')?.addEventListener('click', () => {
        const fc: StudyFlashcard = {
          id: makeId('fc'),
          lesson_id: draft.id,
          slug: `${draft.slug}-fc-${draft.flashcards.length + 1}`,
          front: '',
          back: '',
          tags: [],
          position: draft.flashcards.length,
        };
        draft.flashcards.push(fc);
        render();
      });
      body.querySelectorAll<HTMLTextAreaElement>('[data-fc-front]').forEach((el) => {
        el.addEventListener('input', () => {
          draft.flashcards[Number(el.dataset.fcFront)].front = el.value;
        });
      });
      body.querySelectorAll<HTMLTextAreaElement>('[data-fc-back]').forEach((el) => {
        el.addEventListener('input', () => {
          draft.flashcards[Number(el.dataset.fcBack)].back = el.value;
        });
      });
      body.querySelectorAll<HTMLInputElement>('[data-fc-hint]').forEach((el) => {
        el.addEventListener('input', () => {
          draft.flashcards[Number(el.dataset.fcHint)].hint = el.value.trim() || undefined;
        });
      });
      body.querySelectorAll<HTMLButtonElement>('[data-fc-del]').forEach((el) => {
        el.addEventListener('click', () => {
          draft.flashcards.splice(Number(el.dataset.fcDel), 1);
          render();
        });
      });
    } else if (tab === 'glossary') {
      const list = draft.glossary || [];
      body.innerHTML = `
        <div class="study-editor-head" style="margin-bottom:8px">
          <span class="taro-muted">Glossary terms automatically turn into hover/tap tooltips across this module.</span>
          <button type="button" class="taro-btn" data-add-gl>+ Add term</button>
        </div>
        <div class="study-manage-list">
          ${list
            .map(
              (g, i) => `<div class="study-manage-row">
                <input type="text" class="taro-input" placeholder="Term" value="${escapeHtml(g.term)}" data-gl-term="${i}" />
                <input type="text" class="taro-input" placeholder="Plain explanation" value="${escapeHtml(g.info)}" data-gl-info="${i}" />
                <input type="text" class="taro-input" placeholder="Syntax (optional)" value="${escapeHtml(g.syntax || '')}" data-gl-syn="${i}" />
                <button type="button" class="taro-btn study-danger-btn" data-gl-del="${i}">Remove</button>
              </div>`
            )
            .join('')}
        </div>
      `;
      body.querySelector('[data-add-gl]')?.addEventListener('click', () => {
        draft.glossary = [...(draft.glossary || []), { term: '', info: '' }];
        render();
      });
      body.querySelectorAll<HTMLInputElement>('[data-gl-term]').forEach((el) => {
        el.addEventListener('input', () => {
          draft.glossary![Number(el.dataset.glTerm)].term = el.value;
        });
      });
      body.querySelectorAll<HTMLInputElement>('[data-gl-info]').forEach((el) => {
        el.addEventListener('input', () => {
          draft.glossary![Number(el.dataset.glInfo)].info = el.value;
        });
      });
      body.querySelectorAll<HTMLInputElement>('[data-gl-syn]').forEach((el) => {
        el.addEventListener('input', () => {
          draft.glossary![Number(el.dataset.glSyn)].syntax = el.value.trim() || undefined;
        });
      });
      body.querySelectorAll<HTMLButtonElement>('[data-gl-del]').forEach((el) => {
        el.addEventListener('click', () => {
          draft.glossary!.splice(Number(el.dataset.glDel), 1);
          render();
        });
      });
    } else if (tab === 'questions') {
      if (editingQIdx !== null) {
        const types: Array<{ id: QuestionType; label: string }> = [
          { id: 'mcq', label: 'Multiple Choice' },
          { id: 'true_false', label: 'True / False' },
          { id: 'cloze', label: 'Cloze (Fill in the blank)' },
          { id: 'match_pairs', label: 'Match Pairs' },
          { id: 'order_steps', label: 'Order Steps' },
          { id: 'predict_output', label: 'Predict Output' },
          { id: 'spot_bug', label: 'Spot the Bug' },
        ];
        body.innerHTML = `
          <div class="study-editor-head" style="margin-bottom:8px">
            <strong>${editingQIdx === -1 ? 'New question' : `Edit question #${editingQIdx + 1}`}</strong>
            <button type="button" class="taro-btn" data-q-cancel>Back to list</button>
          </div>
          <div class="study-form-grid">
            <label class="study-field">
              <span>Question type</span>
              <select class="taro-input" data-q-type>
                ${types.map((t) => `<option value="${t.id}" ${qDraftType === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}
              </select>
            </label>
            <label class="study-field">
              <span>Difficulty</span>
              <select class="taro-input" data-q-diff>
                <option value="easy" ${qDraftDifficulty === 'easy' ? 'selected' : ''}>Easy (masters faster)</option>
                <option value="medium" ${qDraftDifficulty === 'medium' ? 'selected' : ''}>Medium (standard)</option>
                <option value="hard" ${qDraftDifficulty === 'hard' ? 'selected' : ''}>Hard (extra rep, +35% XP)</option>
              </select>
            </label>
            <label class="study-field">
              <span>Answers to master (optional)</span>
              <select class="taro-input" data-q-mreps>
                <option value="" ${qDraftMasteryReps === '' ? 'selected' : ''}>Auto (from difficulty &amp; pace)</option>
                ${[1, 2, 3, 4, 5, 6]
                  .map(
                    (n) =>
                      `<option value="${n}" ${qDraftMasteryReps === String(n) ? 'selected' : ''}>${n} clean answer${n === 1 ? '' : 's'}</option>`
                  )
                  .join('')}
              </select>
            </label>
          </div>
          <label class="study-field" style="margin-top:8px">
            <span>Prompt</span>
            <textarea class="taro-input" rows="2" data-q-prompt>${escapeHtml(qDraftPrompt)}</textarea>
          </label>
          ${
            qDraftType === 'mcq' || qDraftType === 'predict_output' || qDraftType === 'true_false' || qDraftType === 'spot_bug'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field">
                    <span>Code snippet ${qDraftType === 'predict_output' || qDraftType === 'spot_bug' ? '(required)' : '(optional)'}</span>
                    <textarea class="taro-input study-json-area" rows="4" data-q-code>${escapeHtml(qDraftCode)}</textarea>
                  </label>
                  <label class="study-field">
                    <span>Code language (e.g. cpp, python, js)</span>
                    <input type="text" class="taro-input" value="${escapeHtml(qDraftCodeLang)}" data-q-lang />
                  </label>
                </div>`
              : ''
          }
          ${
            qDraftType === 'mcq' || qDraftType === 'predict_output'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Options (one per line)</span><textarea class="taro-input" rows="4" data-q-opts>${escapeHtml(qDraftOptionsText)}</textarea></label>
                  <label class="study-field"><span>Correct option number (1-based)</span><input type="number" class="taro-input" min="1" value="${qDraftCorrectIdx + 1}" data-q-cidx /></label>
                </div>`
              : ''
          }
          ${
            qDraftType === 'true_false'
              ? `<label class="study-field" style="margin-top:8px">
                  <span>Correct answer</span>
                  <select class="taro-input" data-q-bool>
                    <option value="true" ${qDraftBool ? 'selected' : ''}>True</option>
                    <option value="false" ${!qDraftBool ? 'selected' : ''}>False</option>
                  </select>
                </label>`
              : ''
          }
          ${
            qDraftType === 'cloze'
              ? `<label class="study-field" style="margin-top:8px"><span>Template (use {{0}}, {{1}} for blanks)</span><textarea class="taro-input" rows="2" data-q-tmpl>${escapeHtml(qDraftTemplate)}</textarea></label>
                 <div class="study-form-grid" style="margin-top:8px">
                   <label class="study-field"><span>Blank answers (one per line, in order)</span><textarea class="taro-input" rows="3" data-q-blanks>${escapeHtml(qDraftBlanks)}</textarea></label>
                   <label class="study-field"><span>Word bank (answers + distractors, one per line)</span><textarea class="taro-input" rows="3" data-q-bank>${escapeHtml(qDraftWordBank)}</textarea></label>
                 </div>`
              : ''
          }
          ${
            qDraftType === 'match_pairs'
              ? `<label class="study-field" style="margin-top:8px"><span>Pairs (one per line: Left | Right)</span><textarea class="taro-input" rows="4" data-q-pairs>${escapeHtml(qDraftPairs)}</textarea></label>`
              : ''
          }
          ${
            qDraftType === 'order_steps'
              ? `<label class="study-field" style="margin-top:8px"><span>Steps in correct order (one per line)</span><textarea class="taro-input" rows="4" data-q-steps>${escapeHtml(qDraftSteps)}</textarea></label>`
              : ''
          }
          ${
            qDraftType === 'spot_bug'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Buggy line number (1-based)</span><input type="number" class="taro-input" min="1" value="${qDraftBugLine}" data-q-bugline /></label>
                  <label class="study-field"><span>Optional reason choices (one per line)</span><textarea class="taro-input" rows="3" data-q-reasons>${escapeHtml(qDraftReasons)}</textarea></label>
                </div>
                <label class="study-field" style="margin-top:8px"><span>Correct reason number (1-based, if reasons set)</span><input type="number" class="taro-input" min="1" value="${qDraftReasonIdx + 1}" data-q-ridx /></label>`
              : ''
          }
          <div class="study-form-grid" style="margin-top:8px">
            <label class="study-field"><span>Explanation</span><textarea class="taro-input" rows="2" data-q-expl>${escapeHtml(qDraftExplanation)}</textarea></label>
            <label class="study-field"><span>Hint (optional)</span><input type="text" class="taro-input" value="${escapeHtml(qDraftHint)}" data-q-hint /></label>
          </div>
          <div class="study-row-end" style="margin-top:12px">
            <button type="button" class="taro-btn" data-q-cancel-2>Cancel</button>
            <button type="button" class="taro-btn taro-btn-primary" data-q-save>Save question</button>
          </div>
        `;

        body.querySelector('[data-q-cancel]')?.addEventListener('click', () => {
          editingQIdx = null;
          render();
        });
        body.querySelector('[data-q-cancel-2]')?.addEventListener('click', () => {
          editingQIdx = null;
          render();
        });
        body.querySelector<HTMLSelectElement>('[data-q-type]')?.addEventListener('change', (e) => {
          qDraftType = (e.target as HTMLSelectElement).value as QuestionType;
          render();
        });
        body.querySelector<HTMLSelectElement>('[data-q-diff]')?.addEventListener('change', (e) => {
          qDraftDifficulty = (e.target as HTMLSelectElement).value as QuestionDifficulty;
        });
        body.querySelector<HTMLSelectElement>('[data-q-mreps]')?.addEventListener('change', (e) => {
          qDraftMasteryReps = (e.target as HTMLSelectElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-prompt]')?.addEventListener('input', (e) => {
          qDraftPrompt = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-code]')?.addEventListener('input', (e) => {
          qDraftCode = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-lang]')?.addEventListener('input', (e) => {
          qDraftCodeLang = (e.target as HTMLInputElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-opts]')?.addEventListener('input', (e) => {
          qDraftOptionsText = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-cidx]')?.addEventListener('input', (e) => {
          qDraftCorrectIdx = Math.max(0, Number((e.target as HTMLInputElement).value) - 1);
        });
        body.querySelector<HTMLSelectElement>('[data-q-bool]')?.addEventListener('change', (e) => {
          qDraftBool = (e.target as HTMLSelectElement).value === 'true';
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-tmpl]')?.addEventListener('input', (e) => {
          qDraftTemplate = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-blanks]')?.addEventListener('input', (e) => {
          qDraftBlanks = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-bank]')?.addEventListener('input', (e) => {
          qDraftWordBank = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-pairs]')?.addEventListener('input', (e) => {
          qDraftPairs = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-steps]')?.addEventListener('input', (e) => {
          qDraftSteps = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-bugline]')?.addEventListener('input', (e) => {
          qDraftBugLine = Math.max(1, Number((e.target as HTMLInputElement).value) || 1);
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-reasons]')?.addEventListener('input', (e) => {
          qDraftReasons = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-ridx]')?.addEventListener('input', (e) => {
          qDraftReasonIdx = Math.max(0, Number((e.target as HTMLInputElement).value) - 1);
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-expl]')?.addEventListener('input', (e) => {
          qDraftExplanation = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-hint]')?.addEventListener('input', (e) => {
          qDraftHint = (e.target as HTMLInputElement).value;
        });
        body.querySelector('[data-q-save]')?.addEventListener('click', async () => {
          const built = buildQuestionFromForm();
          if (!built.ok) {
            await taro.ui.toast(built.error, 'error');
            return;
          }
          const parsedQMReps = qDraftMasteryReps
            ? Math.max(1, Math.min(6, Math.round(Number(qDraftMasteryReps))))
            : undefined;
          if (editingQIdx === -1) {
            draft.questions.push({
              id: makeId('q'),
              lesson_id: draft.id,
              slug: `${draft.slug}-q-${draft.questions.length + 1}`,
              type: qDraftType,
              difficulty: qDraftDifficulty,
              mastery_reps: parsedQMReps,
              tags: [],
              position: draft.questions.length,
              payload: built.payload,
            });
          } else if (editingQIdx !== null && draft.questions[editingQIdx]) {
            const prev = draft.questions[editingQIdx];
            draft.questions[editingQIdx] = {
              ...prev,
              type: qDraftType,
              difficulty: qDraftDifficulty,
              mastery_reps: parsedQMReps,
              payload: built.payload,
            };
          }
          editingQIdx = null;
          render();
        });
      } else {
        body.innerHTML = `
          <div class="study-editor-head" style="margin-bottom:8px">
            <span class="taro-muted">All 7 interactive question types supported.</span>
            <button type="button" class="taro-btn" data-add-q>+ Add question</button>
          </div>
          <div class="study-manage-list">
            ${draft.questions
              .map(
                (q, i) => `<div class="study-manage-row">
                  <span class="study-badge">${escapeHtml(q.type.replace('_', ' '))}</span>
                  <span class="study-badge ${q.difficulty === 'easy' ? 'is-good' : q.difficulty === 'hard' ? 'is-warn' : ''}">${escapeHtml(q.difficulty)}${q.mastery_reps ? ` · ${q.mastery_reps}x` : ''}</span>
                  <span class="study-manage-text">${escapeHtml(q.payload.prompt.slice(0, 100))}</span>
                  <button type="button" class="taro-btn" data-q-edit="${i}">Edit</button>
                  <button type="button" class="taro-btn study-danger-btn" data-q-del="${i}">Remove</button>
                </div>`
              )
              .join('')}
          </div>
        `;
        body.querySelector('[data-add-q]')?.addEventListener('click', () => {
          loadQuestionIntoForm(null);
          render();
        });
        body.querySelectorAll<HTMLButtonElement>('[data-q-edit]').forEach((b) => {
          b.addEventListener('click', () => {
            const i = Number(b.dataset.qEdit);
            editingQIdx = i;
            loadQuestionIntoForm(draft.questions[i]);
            render();
          });
        });
        body.querySelectorAll<HTMLButtonElement>('[data-q-del]').forEach((b) => {
          b.addEventListener('click', () => {
            draft.questions.splice(Number(b.dataset.qDel), 1);
            render();
          });
        });
      }
    }

    container.querySelector('[data-close]')?.addEventListener('click', onClose);
    container.querySelector('[data-save-lesson]')?.addEventListener('click', () => {
      draft.flashcards = draft.flashcards.filter((fc) => fc.front.trim() && fc.back.trim());
      draft.glossary = (draft.glossary || []).filter((g: StudyGlossaryTerm) => g.term.trim() && g.info.trim());
      void persistLesson();
    });
    container.querySelector<HTMLInputElement>('[data-les-title]')?.addEventListener('input', (e) => {
      draft.title = (e.target as HTMLInputElement).value;
    });
    container.querySelector<HTMLInputElement>('[data-les-sub]')?.addEventListener('input', (e) => {
      draft.subtitle = (e.target as HTMLInputElement).value.trim() || undefined;
    });
    container.querySelector<HTMLSelectElement>('[data-les-mastery-reps]')?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value;
      draft.mastery_reps = val ? Math.max(1, Math.min(6, Math.round(Number(val)))) : undefined;
    });
    container.querySelectorAll<HTMLButtonElement>('[data-ed-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tab = btn.dataset.edTab as typeof tab;
        editingQIdx = null;
        render();
      });
    });
  };

  render();
}
