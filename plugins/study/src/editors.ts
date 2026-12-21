import type { TaroPluginSdk } from '../../../sdk/index';
import type {
  MasteryPace,
  QuestionDifficulty,
  QuestionType,
  StudyFlashcard,
  StudyGlossaryTerm,
  StudyLabId,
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
  CODING_AI_AUTHORING_PROMPT,
  computeImportDiff,
  createCodingSampleBundle,
  createSampleBundle,
  exportModuleToJson,
  generateCardsFromMarkdown,
  GRAPHICS_AI_AUTHORING_PROMPT,
  parseAndValidateStudyImport,
  slugify,
  STUDY_COLOR_PALETTE,
} from './importer';
import { QUESTION_TYPE_GROUPS, QUESTION_TYPE_LABELS } from './grading';
import { STUDY_LAB_GROUPS } from './codingTools';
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
  let mainTab: 'import' | 'prompts' | 'export' = canEdit ? 'import' : 'export';
  let tab: 'json' | 'csv' | 'md' = 'json';
  let promptStyle: 'general' | 'coding' | 'graphics' = 'general';
  let rawJson = '';
  let loadedFileMeta: { name: string; bytes: number } | null = null;
  let importMode: 'merge' | 'replace' = 'merge';
  let importing = false;
  let csvText = '';
  let mdText = '';
  let csvUnitId = mod.units[0]?.id || '__new__';
  let csvUnitTitle = mod.units[0]?.title || 'Unit 1';
  let csvLessonTitle = 'Quick Imported Cards';
  let inputDebounce: number | null = null;

  const totalLessons = mod.units.reduce((acc, u) => acc + u.lessons.length, 0);
  const totalCards = mod.units.reduce((acc, u) => acc + u.lessons.reduce((a, l) => a + l.flashcards.length, 0), 0);
  const totalQs = mod.units.reduce((acc, u) => acc + u.lessons.reduce((a, l) => a + l.questions.length, 0), 0);

  const render = () => {
    const validation =
      mainTab === 'import' && tab === 'json' && rawJson.trim()
        ? parseAndValidateStudyImport(rawJson, {
            module: { slug: mod.slug, title: mod.title, code: mod.code, color: mod.color },
          })
        : null;
    const importDiff =
      validation?.ok && validation.bundle && importMode === 'merge' && mod.units.length > 0
        ? computeImportDiff(mod, validation.bundle)
        : null;
    const csvCards = mainTab === 'import' && tab === 'csv' ? parseQuickCardsText(csvText) : [];
    const mdGen = mainTab === 'import' && tab === 'md' && mdText.trim() ? generateCardsFromMarkdown(mdText) : null;
    const isLargeLoadedFile = Boolean(loadedFileMeta && rawJson.length > 250_000);

    container.innerHTML = `
      <div class="study-editor-shell">
        <div class="study-editor-head">
          <h2>Import &amp; Export</h2>
          <button type="button" class="taro-btn" data-close>Back</button>
        </div>

        <nav class="study-tabs" role="tablist">
          ${canEdit ? `<button type="button" class="study-tab${mainTab === 'import' ? ' is-active' : ''}" data-io-main="import">Import</button>` : ''}
          <button type="button" class="study-tab${mainTab === 'prompts' ? ' is-active' : ''}" data-io-main="prompts">AI Prompts</button>
          <button type="button" class="study-tab${mainTab === 'export' ? ' is-active' : ''}" data-io-main="export">Export</button>
        </nav>

        ${
          mainTab === 'prompts'
            ? `<div class="taro-card study-editor-section">
                <div class="study-section-label">Generate a Module with AI</div>
                <p class="taro-muted">Copy a prompt, paste it into ChatGPT, Claude, or Gemini along with your notes or slides, then import the JSON back here.</p>
                <div class="study-form-grid" style="margin-top:10px;align-items:end">
                  <label class="study-field">
                    <span>Subject style</span>
                    <select class="taro-input" data-prompt-style>
                      <option value="general" ${promptStyle === 'general' ? 'selected' : ''}>General (any subject)</option>
                      <option value="coding" ${promptStyle === 'coding' ? 'selected' : ''}>Programming &amp; Computer Science</option>
                      <option value="graphics" ${promptStyle === 'graphics' ? 'selected' : ''}>3D Graphics &amp; Shaders (Vulkan / OpenGL)</option>
                    </select>
                  </label>
                  <div>
                    <button type="button" class="taro-btn taro-btn-primary" data-copy-selected-prompt>Copy AI Prompt</button>
                  </div>
                </div>
              </div>

              <div class="taro-card study-editor-section">
                <div class="study-section-label">Weak Areas Follow-up</div>
                <p class="taro-muted">Generates a targeted prompt focused on the cards and questions you have missed most in this module.</p>
                <div style="margin-top:8px">
                  <button type="button" class="taro-btn" data-copy-weak-prompt>Copy Weak Areas Prompt</button>
                </div>
              </div>`
            : mainTab === 'export'
              ? `<div class="taro-card study-editor-section">
                  <div class="study-section-label">Export Module</div>
                  <p class="taro-muted">${escapeHtml(mod.title)} · ${mod.units.length} unit(s), ${totalLessons} lesson(s), ${totalCards} card(s), ${totalQs} question(s).</p>
                  <div class="study-btn-group" style="margin-top:10px">
                    <button type="button" class="taro-btn taro-btn-primary" data-download-json>Download .study.json</button>
                    <button type="button" class="taro-btn" data-copy-json>Copy JSON</button>
                  </div>
                </div>`
              : canEdit
                ? `<div class="taro-card study-editor-section">
                    <div class="study-pill-row" style="margin-bottom:12px">
                      <button type="button" class="study-filter-pill${tab === 'json' ? ' is-active' : ''}" data-io-tab="json">JSON Module</button>
                      <button type="button" class="study-filter-pill${tab === 'md' ? ' is-active' : ''}" data-io-tab="md">Markdown Notes -&gt; Cards</button>
                      <button type="button" class="study-filter-pill${tab === 'csv' ? ' is-active' : ''}" data-io-tab="csv">CSV / Tab Cards</button>
                    </div>

                    ${
                      tab === 'json'
                        ? `<div class="study-dropzone" data-json-dropzone>
                            <span>Drop a <code>.study.json</code> file here, or</span>
                            <label class="taro-btn study-file-label">
                              <span>Choose .json file</span>
                              <input type="file" accept=".json,application/json,text/plain" class="study-file-hidden" data-json-file />
                            </label>
                          </div>
                          <div class="study-field" style="margin-bottom:10px">
                            <span>Import behaviour</span>
                            <select class="taro-input study-select" data-import-mode>
                              <option value="merge" ${importMode === 'merge' ? 'selected' : ''}>Merge into module (keeps progress on matching slugs)</option>
                              <option value="replace" ${importMode === 'replace' ? 'selected' : ''}>Replace all units &amp; lessons</option>
                            </select>
                          </div>
                          ${
                            isLargeLoadedFile && loadedFileMeta
                              ? `<div class="study-valid-box" style="margin-bottom:10px">
                                  <strong>Loaded file:</strong> ${escapeHtml(loadedFileMeta.name)} (${formatByteSize(loadedFileMeta.bytes)}), ready to import.
                                </div>`
                              : `<textarea class="taro-input study-json-area" rows="10" placeholder='Or paste JSON straight from an AI chat here (code fences are stripped automatically)...' data-json-input>${escapeHtml(rawJson)}</textarea>`
                          }

                          ${
                            validation
                              ? validation.ok
                                ? `<div class="study-valid-box">
                                    <strong>Valid JSON:</strong> ${escapeHtml(validation.stats.moduleTitle)} · ${validation.stats.units} unit(s), ${validation.stats.lessons} lesson(s), ${validation.stats.flashcards} flashcard(s), ${validation.stats.questions} question(s).
                                    ${
                                      importDiff
                                        ? `<div style="margin-top:4px;font-size:12px"><strong>Merge diff:</strong> +${importDiff.newUnits} new / ${importDiff.updatedUnits} updated units · +${importDiff.newLessons} new / ${importDiff.updatedLessons} updated lessons · +${importDiff.newFlashcards} new cards · +${importDiff.newQuestions} new questions.</div>`
                                        : ''
                                    }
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
                          </div>

                          <details class="study-collapsible" style="margin-top:14px">
                            <summary class="study-collapsible-summary">Need an example? Load a starter module</summary>
                            <div class="study-btn-group" style="margin-top:8px">
                              <button type="button" class="taro-btn" data-load-sample>General sample</button>
                              <button type="button" class="taro-btn" data-load-coding-sample>C++ &amp; Graphics starter</button>
                            </div>
                          </details>`
                        : tab === 'md'
                          ? `<p class="taro-muted">Paste Markdown notes (e.g. from a Taro Note). Supports <code>- **Term**: definition</code>, <code>## Headings</code>, and Anki-style <code>{{c1::cloze}}</code> statements.</p>
                            <div class="study-form-grid" style="margin-bottom:10px">
                              <label class="study-field">
                                <span>Target unit</span>
                                <select class="taro-input study-select" data-csv-unit>
                                  ${mod.units.map((u) => `<option value="${escapeHtml(u.id)}" ${csvUnitId === u.id ? 'selected' : ''}>${escapeHtml(u.title)}</option>`).join('')}
                                  <option value="__new__" ${csvUnitId === '__new__' ? 'selected' : ''}>+ Create new unit...</option>
                                </select>
                              </label>
                              <label class="study-field">
                                <span>Lesson title</span>
                                <input type="text" class="taro-input" value="${escapeHtml(csvLessonTitle)}" data-csv-lesson-title />
                              </label>
                            </div>
                            <textarea class="taro-input study-json-area" rows="10" placeholder="- **Term**: Short plain definition.&#10;Key concept with a {{c1::blank}}." data-md-input>${escapeHtml(mdText)}</textarea>
                            ${
                              mdGen && (mdGen.flashcards.length > 0 || mdGen.clozeQuestions.length > 0)
                                ? `<div class="study-valid-box" style="margin-top:10px"><strong>Generated:</strong> ${mdGen.flashcards.length} flashcard(s) and ${mdGen.clozeQuestions.length} cloze question(s).</div>`
                                : ''
                            }
                            <div class="study-row-end" style="margin-top:12px">
                              <button type="button" class="taro-btn taro-btn-primary" data-apply-md ${mdGen && (mdGen.flashcards.length > 0 || mdGen.clozeQuestions.length > 0) ? '' : 'disabled'}>Import generated items</button>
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
    container.querySelectorAll<HTMLButtonElement>('[data-io-main]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.ioMain;
        if (next === 'import' || next === 'prompts' || next === 'export') {
          mainTab = next;
          render();
        }
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-io-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.ioTab;
        tab = nextTab === 'csv' ? 'csv' : nextTab === 'md' ? 'md' : 'json';
        render();
      });
    });
    container.querySelector<HTMLSelectElement>('[data-prompt-style]')?.addEventListener('change', (e) => {
      promptStyle = (e.target as HTMLSelectElement).value as 'general' | 'coding' | 'graphics';
    });
    container.querySelector('[data-copy-selected-prompt]')?.addEventListener('click', async () => {
      const prompt =
        promptStyle === 'coding'
          ? CODING_AI_AUTHORING_PROMPT
          : promptStyle === 'graphics'
            ? GRAPHICS_AI_AUTHORING_PROMPT
            : AI_AUTHORING_PROMPT;
      const label =
        promptStyle === 'coding'
          ? 'Programming & CS'
          : promptStyle === 'graphics'
            ? 'Graphics & Shaders'
            : 'General';
      const res = await taro.ui.copyText(prompt);
      await taro.ui.toast(res.ok ? `Copied ${label} AI Prompt` : 'Could not copy prompt', res.ok ? 'success' : 'error');
    });
    container.querySelector('[data-download-json]')?.addEventListener('click', async () => {
      const json = exportModuleToJson(mod);
      await downloadOrCopyFile(taro, `${slugify(mod.title, 'study-module')}.study.json`, json, 'application/json;charset=utf-8');
    });
    container.querySelector('[data-copy-json]')?.addEventListener('click', async () => {
      const res = await taro.ui.copyText(exportModuleToJson(mod));
      await taro.ui.toast(res.ok ? 'Copied module JSON' : 'Could not copy JSON', res.ok ? 'success' : 'error');
    });
    container.querySelector('[data-copy-weak-prompt]')?.addEventListener('click', async () => {
      const { prompt, count } = buildWeakAreasPrompt(mod, progressMap);
      const res = await taro.ui.copyText(prompt);
      await taro.ui.toast(
        res.ok ? `Copied Weak Areas Prompt (${count} item${count === 1 ? '' : 's'})` : 'Could not copy prompt',
        res.ok ? 'success' : 'error'
      );
    });
    container.querySelector('[data-load-coding-sample]')?.addEventListener('click', () => {
      const sample = createCodingSampleBundle();
      loadedFileMeta = null;
      rawJson = JSON.stringify({ schema_version: 1, module: { ...sample.module, units: sample.units } }, null, 2);
      render();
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
    container.querySelector<HTMLTextAreaElement>('[data-md-input]')?.addEventListener('input', (e) => {
      mdText = (e.target as HTMLTextAreaElement).value;
      if (inputDebounce !== null) window.clearTimeout(inputDebounce);
      inputDebounce = window.setTimeout(() => {
        inputDebounce = null;
        render();
        const ta = container.querySelector<HTMLTextAreaElement>('[data-md-input]');
        if (ta) {
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);
        }
      }, 240);
    });
    container.querySelector('[data-apply-md]')?.addEventListener('click', async () => {
      const gen = generateCardsFromMarkdown(mdText);
      if (gen.flashcards.length === 0 && gen.clozeQuestions.length === 0) return;
      const lessonId = makeId('les');
      const lessonTitle = csvLessonTitle.trim() || 'Notes Import';
      const newLesson: StudyLesson = {
        id: lessonId,
        unit_id: '',
        slug: slugify(lessonTitle, 'notes-import'),
        title: lessonTitle,
        summary_md: mdText.trim(),
        position: 0,
        flashcards: gen.flashcards.map((c, i) => ({
          id: makeId('fc'),
          lesson_id: lessonId,
          slug: `md-card-${i + 1}`,
          front: c.front,
          back: c.back,
          tags: [],
          position: i,
        })),
        questions: gen.clozeQuestions.map((cq, i) => ({
          id: makeId('q'),
          lesson_id: lessonId,
          slug: `md-cloze-${i + 1}`,
          type: 'cloze',
          difficulty: 'medium',
          tags: [],
          position: i,
          payload: cq,
        })),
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
      await taro.ui.toast(`Imported ${gen.flashcards.length} card(s) and ${gen.clozeQuestions.length} cloze question(s)`, 'success');
      onClose();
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
  let examDate = mod.exam_date || '';
  let targetMasteryPct = mod.target_mastery_pct || 90;
  const selectedLabs = new Set<StudyLabId>(mod.labs || []);
  let labsPanelOpen = selectedLabs.size > 0;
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
          <div class="study-form-grid" style="margin-top:10px">
            <label class="study-field">
              <span>Target exam date (optional)</span>
              <input type="date" class="taro-input" value="${escapeHtml(examDate)}" data-exam-date />
            </label>
            <label class="study-field">
              <span>Exam readiness goal (%)</span>
              <input type="number" class="taro-input" min="60" max="100" value="${targetMasteryPct}" data-target-mastery />
            </label>
          </div>
        </div>

        <details class="taro-card study-editor-section study-collapsible" data-labs-details ${labsPanelOpen ? 'open' : ''}>
          <summary class="study-collapsible-summary">
            <span>Optional Interactive Labs (${selectedLabs.size} enabled)</span>
          </summary>
          <div style="margin-top:10px">
            <p class="taro-muted">Study is subject-agnostic. Leave all unchecked unless this module needs interactive coding, systems, or graphics sandboxes.</p>
            ${
              selectedLabs.size > 0
                ? `<div style="margin:8px 0"><button type="button" class="taro-btn" data-clear-labs>Disable all labs</button></div>`
                : ''
            }
            <div class="study-labs-optin-grid">
              ${STUDY_LAB_GROUPS.map(
                (g) => `<div class="study-labs-optin-group">
                  <div class="study-section-label" style="margin-bottom:6px">${escapeHtml(g.label)}</div>
                  <div class="study-labs-optin-list">
                    ${g.labs
                      .map(
                        (l) => `<label class="study-labs-optin-item">
                          <input type="checkbox" data-toggle-lab="${l.id}" ${selectedLabs.has(l.id) ? 'checked' : ''} />
                          <span>${escapeHtml(l.label)}</span>
                        </label>`
                      )
                      .join('')}
                  </div>
                </div>`
              ).join('')}
            </div>
          </div>
        </details>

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
    container.querySelector<HTMLInputElement>('[data-exam-date]')?.addEventListener('input', (e) => {
      examDate = (e.target as HTMLInputElement).value.trim();
    });
    container.querySelector<HTMLInputElement>('[data-target-mastery]')?.addEventListener('input', (e) => {
      const n = Number((e.target as HTMLInputElement).value);
      if (Number.isFinite(n)) targetMasteryPct = Math.max(60, Math.min(100, Math.round(n)));
    });
    container.querySelector<HTMLDetailsElement>('[data-labs-details]')?.addEventListener('toggle', (e) => {
      labsPanelOpen = (e.currentTarget as HTMLDetailsElement).open;
    });
    container.querySelector('[data-clear-labs]')?.addEventListener('click', () => {
      selectedLabs.clear();
      render();
    });
    container.querySelectorAll<HTMLInputElement>('[data-toggle-lab]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = cb.dataset.toggleLab as StudyLabId;
        if (!id) return;
        if (cb.checked) selectedLabs.add(id);
        else selectedLabs.delete(id);
        render();
      });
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
        exam_date: /^\d{4}-\d{2}-\d{2}$/.test(examDate) ? examDate : undefined,
        target_mastery_pct: Math.max(60, Math.min(100, Math.round(targetMasteryPct || 90))),
        labs: selectedLabs.size > 0 ? Array.from(selectedLabs) : undefined,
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
  draft.linked_items = draft.linked_items || [];
  let workspaceItems: Array<{ id: string; title: string; kind: string }> = [];
  let tab: 'notes' | 'flashcards' | 'questions' | 'glossary' | 'details' = 'notes';
  let notesView: 'write' | 'split' | 'preview' = 'split';
  let bulkQuestionsMode = false;
  let previewQuestion = false;
  let showAdvancedQ = false;
  let qSearch = '';
  let fcSearch = '';
  let editingQIdx: number | null = draft.questions.length > 0 ? 0 : null;
  let qDraftType: QuestionType = 'mcq';
  let qDraftDifficulty: QuestionDifficulty = 'medium';
  let qDraftMasteryReps = '';
  let qDraftPrompt = '';
  let qDraftExplanation = '';
  let qDraftHint = '';
  let qDraftSolutionSteps = '';
  let qDraftFollowupPrompt = '';
  let qDraftFollowupAnswer = '';
  let qDraftCode = '';
  let qDraftCodeLang = '';
  let qDraftOptionsText = 'Option A\nOption B\nOption C\nOption D';
  let qDraftCorrectIdx = 0;
  let qDraftCorrectIndices = '1, 2';
  let qDraftShortAnswers = 'std::move\nmove';
  let qDraftNumericExpected = '16';
  let qDraftNumericTol = '0';
  let qDraftNumericUnit = 'bytes';
  let qDraftBool = true;
  let qDraftTemplate = '{{0}} is paired with {{1}}.';
  let qDraftBlanks = 'Term A\nTerm B';
  let qDraftWordBank = 'Term A\nTerm B\nDistractor';
  let qDraftPairs = 'Term A | Definition A\nTerm B | Definition B';
  let qDraftSteps = 'Step 1\nStep 2\nStep 3';
  let qDraftBugLine = 1;
  let qDraftBugLines: number[] = [1];
  let qDraftFixedLine = '';
  let qDraftReasons = '';
  let qDraftReasonIdx = 0;
  let qDraftTraceCols = 'i, acc';
  let qDraftTraceRows = 'Iter 1 | 1, 3 | i\nIter 2 | 2, 7 | i\nIter 3 | 3, 13 | i';
  let qDraftVkSrcStage = 'TRANSFER';
  let qDraftVkSrcAccess = 'TRANSFER_WRITE';
  let qDraftVkDstStage = 'FRAGMENT_SHADER';
  let qDraftVkDstAccess = 'SHADER_SAMPLED_READ';
  let qDraftVkIsImage = true;
  let qDraftVkOldLayout = 'TRANSFER_DST_OPTIMAL';
  let qDraftVkNewLayout = 'SHADER_READ_ONLY_OPTIMAL';
  let qDraftGraphNodes = 'A, B, C, D, E';
  let qDraftGraphEdges = 'A-B, A-C, B-D, C-E';
  let qDraftGraphOrder = 'A, B, C, D, E';
  let qDraftParsonsLines = 'int sum(int a, int b) {\n  return a + b;\n}';
  let qDraftParsonsDistractors = '';
  let qDraftBuckets = 'Well-defined\nUndefined Behaviour';
  let qDraftClassifyItems = 'Unsigned overflow | 1\nNull dereference | 2';
  let qDraftTimeWorst = 'O(log n)';
  let qDraftSpace = 'O(1)';
  let qDraftBitWidth: 8 | 16 | 32 = 8;
  let qDraftBitExpected = '13';
  let qDraftBitLabels = '';
  let qDraftCodeClozeTmpl = 'auto ptr = {{0}}<int>(42);';
  let qDraftCodeClozeBlanks = 'std::make_unique';
  let qDraftCodeClozeBank = 'std::make_unique\nstd::move\nnew';
  let qDraftKataStarter = 'int binary_search(const std::vector<int>& a, int target) {\n  // ...\n}';
  let qDraftKataRef = 'int binary_search(const std::vector<int>& a, int target) {\n  int lo = 0, hi = (int)a.size() - 1;\n  while (lo <= hi) {\n    int mid = lo + (hi - lo) / 2;\n    if (a[mid] == target) return mid;\n    if (a[mid] < target) lo = mid + 1;\n    else hi = mid - 1;\n  }\n  return -1;\n}';
  let qDraftVisualJson = '';
  let qDraftVecMode: 'vector' | 'point' = 'vector';
  let qDraftVecExpected = '2, 2';
  let qDraftVecTolerance = '0.35';
  let qDraftShaderStarter = '#version 300 es\nprecision highp float;\nin vec2 v_uv;\nout vec4 fragColor;\nvoid main() {\n  fragColor = vec4(0.0, 0.0, 0.0, 1.0);\n}';
  let qDraftShaderRef = '#version 300 es\nprecision highp float;\nin vec2 v_uv;\nout vec4 fragColor;\nvoid main() {\n  fragColor = vec4(v_uv.x, v_uv.y, 0.5, 1.0);\n}';
  let qDraftHotspotJson = '{\n  "diagram": { "kind": "diagram2d", "x_range": [0, 10], "y_range": [0, 6], "shapes": [{ "kind": "rect", "x": 1, "y": 2, "w": 3, "h": 2, "label": "Stage A" }, { "kind": "rect", "x": 6, "y": 2, "w": 3, "h": 2, "label": "Stage B" }] },\n  "regions": [{ "id": "a", "x": 2.5, "y": 3, "label": "A" }, { "id": "b", "x": 7.5, "y": 3, "label": "B" }],\n  "correct_ids": ["b"]\n}';

  void taro.workspace
    .listItems()
    .then((items) => {
      workspaceItems = items.filter((i) => i.id !== mod.id);
      render();
    })
    .catch(() => {});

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
    qDraftVisualJson = p.visual ? JSON.stringify(p.visual, null, 2) : '';
    qDraftSolutionSteps = Array.isArray(p.solution_steps) ? p.solution_steps.join('\n') : '';
    qDraftFollowupPrompt = p.followup_prompt || '';
    qDraftFollowupAnswer = p.followup_answer || '';
    qDraftCode = p.code || p.diff || '';
    qDraftCodeLang = p.code_lang || '';
    if (Array.isArray(p.options)) qDraftOptionsText = p.options.join('\n');
    if (typeof p.correct_index === 'number') qDraftCorrectIdx = p.correct_index;
    if (Array.isArray(p.correct_indices)) qDraftCorrectIndices = p.correct_indices.map((i: number) => i + 1).join(', ');
    if (Array.isArray(p.answers)) qDraftShortAnswers = p.answers.join('\n');
    if (typeof p.expected === 'number') qDraftNumericExpected = String(p.expected);
    if (typeof p.tolerance === 'number') qDraftNumericTol = String(p.tolerance);
    if (typeof p.unit === 'string') qDraftNumericUnit = p.unit;
    if (typeof p.correct === 'boolean') qDraftBool = p.correct;
    if (typeof p.template === 'string') qDraftTemplate = p.template;
    if (Array.isArray(p.blanks)) qDraftBlanks = p.blanks.join('\n');
    if (Array.isArray(p.word_bank)) qDraftWordBank = p.word_bank.join('\n');
    if (Array.isArray(p.pairs)) qDraftPairs = p.pairs.map((pr: any) => `${pr.left} | ${pr.right}`).join('\n');
    if (Array.isArray(p.steps)) qDraftSteps = p.steps.join('\n');
    if (typeof p.buggy_line === 'number') {
      qDraftBugLine = p.buggy_line;
      qDraftBugLines = Array.isArray(p.buggy_lines) && p.buggy_lines.length > 0 ? [...p.buggy_lines] : [p.buggy_line];
    }
    if (typeof p.fixed_line === 'string') qDraftFixedLine = p.fixed_line;
    if (Array.isArray(p.reasons)) qDraftReasons = p.reasons.join('\n');
    if (typeof p.correct_reason_index === 'number') qDraftReasonIdx = p.correct_reason_index;
    if (Array.isArray(p.columns) && Array.isArray(p.rows)) {
      qDraftTraceCols = p.columns.join(', ');
      qDraftTraceRows = p.rows
        .map((r: any) => `${r.label} | ${p.columns.map((c: string) => r.cells?.[c] ?? '').join(', ')}${Array.isArray(r.given) && r.given.length ? ` | ${r.given.join(', ')}` : ''}`)
        .join('\n');
    }
    if (q.type === 'vulkan_barrier') {
      qDraftVkSrcStage = p.expected_src_stage?.[0] || 'TRANSFER';
      qDraftVkSrcAccess = p.expected_src_access?.[0] || 'TRANSFER_WRITE';
      qDraftVkDstStage = p.expected_dst_stage?.[0] || 'FRAGMENT_SHADER';
      qDraftVkDstAccess = p.expected_dst_access?.[0] || 'SHADER_SAMPLED_READ';
      qDraftVkIsImage = Boolean(p.is_image);
      qDraftVkOldLayout = p.expected_old_layout || 'TRANSFER_DST_OPTIMAL';
      qDraftVkNewLayout = p.expected_new_layout || 'SHADER_READ_ONLY_OPTIMAL';
    }
    if (q.type === 'graph_traverse') {
      qDraftGraphNodes = (p.nodes || []).map((n: any) => n.id).join(', ');
      qDraftGraphEdges = (p.edges || []).map((e: any) => `${e[0]}-${e[1]}`).join(', ');
      qDraftGraphOrder = (p.expected_order || []).join(', ');
    }
    if (Array.isArray(p.lines)) qDraftParsonsLines = p.lines.map((l: any) => `${'  '.repeat(l.indent || 0)}${l.text}`).join('\n');
    if (Array.isArray(p.distractors)) qDraftParsonsDistractors = p.distractors.join('\n');
    if (Array.isArray(p.buckets)) qDraftBuckets = p.buckets.join('\n');
    if (Array.isArray(p.items)) qDraftClassifyItems = p.items.map((it: any) => `${it.text} | ${(it.bucket || 0) + 1}`).join('\n');
    if (typeof p.time_worst === 'string') qDraftTimeWorst = p.time_worst;
    if (typeof p.space === 'string') qDraftSpace = p.space;
    if (p.bits === 8 || p.bits === 16 || p.bits === 32) qDraftBitWidth = p.bits;
    if (typeof p.expected === 'number' && q.type === 'bit_builder') qDraftBitExpected = String(p.expected);
    if (Array.isArray(p.labels)) qDraftBitLabels = p.labels.join(', ');
    if (typeof p.template === 'string' && q.type === 'code_cloze') qDraftCodeClozeTmpl = p.template;
    if (Array.isArray(p.blanks) && q.type === 'code_cloze') qDraftCodeClozeBlanks = p.blanks.join('\n');
    if (Array.isArray(p.word_bank) && q.type === 'code_cloze') qDraftCodeClozeBank = p.word_bank.join('\n');
    if (typeof p.starter === 'string') qDraftKataStarter = p.starter;
    if (typeof p.reference === 'string') qDraftKataRef = p.reference;
    if (q.type === 'vector_canvas') {
      qDraftVecMode = p.mode === 'point' ? 'point' : 'vector';
      qDraftVecExpected = Array.isArray(p.expected) ? `${p.expected[0]}, ${p.expected[1]}` : '2, 2';
      qDraftVecTolerance = typeof p.tolerance === 'number' ? String(p.tolerance) : '0.35';
    }
    if (q.type === 'shader_challenge') {
      qDraftShaderStarter = p.starter || qDraftShaderStarter;
      qDraftShaderRef = p.reference || qDraftShaderRef;
    }
    if (q.type === 'hotspot') {
      qDraftHotspotJson = JSON.stringify({ diagram: p.diagram, regions: p.regions, correct_ids: p.correct_ids }, null, 2);
    }
  };

  const buildQuestionFromForm = (): { ok: true; payload: StudyQuestionPayload } | { ok: false; error: string } => {
    const prompt = qDraftPrompt.trim();
    const explanation = qDraftExplanation.trim() || 'Review the lesson notes for details.';
    const hint = qDraftHint.trim() || undefined;
    const solution_steps = qDraftSolutionSteps
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    let parsedVisual: any = undefined;
    if (qDraftVisualJson.trim()) {
      try {
        parsedVisual = JSON.parse(qDraftVisualJson);
      } catch {
        return { ok: false, error: 'Optional Visual JSON is not valid JSON.' };
      }
    }
    const extras = {
      ...(parsedVisual ? { visual: parsedVisual } : {}),
      ...(solution_steps.length > 0 ? { solution_steps } : {}),
      ...(qDraftFollowupPrompt.trim() ? { followup_prompt: qDraftFollowupPrompt.trim() } : {}),
      ...(qDraftFollowupAnswer.trim() ? { followup_answer: qDraftFollowupAnswer.trim() } : {}),
    };
    if (!prompt) return { ok: false, error: 'Prompt is required.' };

    if (qDraftType === 'mcq' || qDraftType === 'predict_output' || qDraftType === 'code_review') {
      const options = qDraftOptionsText.split('\n').map((s) => s.trim()).filter(Boolean);
      if (options.length < 2) return { ok: false, error: 'Add at least 2 options (one per line).' };
      const ci = Math.max(0, Math.min(options.length - 1, qDraftCorrectIdx));
      if ((qDraftType === 'predict_output' || qDraftType === 'code_review') && !qDraftCode.trim()) {
        return { ok: false, error: `${QUESTION_TYPE_LABELS[qDraftType]} needs a code/diff snippet.` };
      }
      if (qDraftType === 'code_review') {
        return {
          ok: true,
          payload: { prompt, diff: qDraftCode, code_lang: qDraftCodeLang.trim() || undefined, options, correct_index: ci, hint, explanation, ...extras },
        };
      }
      return {
        ok: true,
        payload:
          qDraftType === 'predict_output'
            ? { prompt, code: qDraftCode, code_lang: qDraftCodeLang.trim() || undefined, options, correct_index: ci, hint, explanation, ...extras }
            : { prompt, code: qDraftCode.trim() ? qDraftCode : undefined, code_lang: qDraftCodeLang.trim() || undefined, options, correct_index: ci, hint, explanation, ...extras },
      };
    }
    if (qDraftType === 'multi_mcq') {
      const options = qDraftOptionsText.split('\n').map((s) => s.trim()).filter(Boolean);
      if (options.length < 2) return { ok: false, error: 'Add at least 2 options.' };
      const indices = Array.from(
        new Set(
          qDraftCorrectIndices
            .split(/[,\s]+/)
            .map((s) => Number(s.trim()) - 1)
            .filter((n) => Number.isInteger(n) && n >= 0 && n < options.length)
        )
      ).sort((a, b) => a - b);
      if (indices.length === 0) return { ok: false, error: 'Specify at least 1 correct option number (e.g. "1, 3").' };
      return {
        ok: true,
        payload: { prompt, code: qDraftCode.trim() || undefined, code_lang: qDraftCodeLang.trim() || undefined, options, correct_indices: indices, hint, explanation, ...extras },
      };
    }
    if (qDraftType === 'short_answer') {
      const answers = qDraftShortAnswers.split('\n').map((s) => s.trim()).filter(Boolean);
      if (answers.length === 0) return { ok: false, error: 'Add at least 1 accepted answer.' };
      return {
        ok: true,
        payload: { prompt, code: qDraftCode.trim() || undefined, code_lang: qDraftCodeLang.trim() || undefined, answers, hint, explanation, ...extras },
      };
    }
    if (qDraftType === 'numeric') {
      const expected = Number(qDraftNumericExpected);
      if (!Number.isFinite(expected)) return { ok: false, error: 'Expected value must be a valid number.' };
      const tol = Number(qDraftNumericTol);
      return {
        ok: true,
        payload: {
          prompt,
          code: qDraftCode.trim() || undefined,
          code_lang: qDraftCodeLang.trim() || undefined,
          expected,
          tolerance: Number.isFinite(tol) && tol > 0 ? tol : undefined,
          unit: qDraftNumericUnit.trim() || undefined,
          hint,
          explanation,
          ...extras,
        },
      };
    }
    if (qDraftType === 'parsons') {
      const lines = qDraftParsonsLines
        .split('\n')
        .filter((l) => l.trim().length > 0)
        .map((l) => ({ text: l.trim(), indent: Math.min(4, Math.floor((l.match(/^(\s*)/)?.[1].length || 0) / 2)) }));
      if (lines.length < 2) return { ok: false, error: 'Add at least 2 code lines (use 2 spaces per indent level).' };
      const distractors = qDraftParsonsDistractors.split('\n').map((s) => s.trim()).filter(Boolean);
      return {
        ok: true,
        payload: { prompt, code_lang: qDraftCodeLang.trim() || undefined, lines, distractors: distractors.length > 0 ? distractors : undefined, hint, explanation, ...extras },
      };
    }
    if (qDraftType === 'classify') {
      const buckets = qDraftBuckets.split('\n').map((s) => s.trim()).filter(Boolean);
      const items = qDraftClassifyItems
        .split('\n')
        .map((line) => line.split('|'))
        .filter((parts) => parts.length >= 2)
        .map(([t, b]) => ({ text: t.trim(), bucket: Math.max(0, Math.min(buckets.length - 1, Number(b.trim()) - 1)) }))
        .filter((it) => it.text && Number.isInteger(it.bucket));
      if (buckets.length < 2 || items.length < 2) return { ok: false, error: 'Add at least 2 buckets and 2 items formatted as "Item | BucketNumber".' };
      return {
        ok: true,
        payload: { prompt, code_lang: qDraftCodeLang.trim() || undefined, buckets, items, hint, explanation, ...extras },
      };
    }
    if (qDraftType === 'complexity') {
      if (!qDraftTimeWorst.trim() || !qDraftSpace.trim()) return { ok: false, error: 'Set both worst-case time and space complexity.' };
      return {
        ok: true,
        payload: {
          prompt,
          code: qDraftCode.trim() || undefined,
          code_lang: qDraftCodeLang.trim() || undefined,
          time_worst: qDraftTimeWorst.trim(),
          space: qDraftSpace.trim(),
          hint,
          explanation,
          ...extras,
        },
      };
    }
    if (qDraftType === 'bit_builder') {
      const exp = Number(qDraftBitExpected);
      if (!Number.isFinite(exp)) return { ok: false, error: 'Expected bit value must be a valid integer (e.g. 13 or 0x0D).' };
      const labels = qDraftBitLabels.split(',').map((s) => s.trim()).filter(Boolean);
      return {
        ok: true,
        payload: {
          prompt,
          bits: qDraftBitWidth,
          expected: exp >>> 0,
          labels: labels.length > 0 ? labels : undefined,
          hint,
          explanation,
          ...extras,
        },
      };
    }
    if (qDraftType === 'code_cloze') {
      const blanks = qDraftCodeClozeBlanks.split('\n').map((s) => s.trim()).filter(Boolean);
      if (!qDraftCodeClozeTmpl.trim() || blanks.length === 0) return { ok: false, error: 'Code Cloze needs a template and at least 1 blank.' };
      const bank = qDraftCodeClozeBank.split('\n').map((s) => s.trim()).filter(Boolean);
      return {
        ok: true,
        payload: {
          prompt,
          code_lang: qDraftCodeLang.trim() || undefined,
          template: qDraftCodeClozeTmpl,
          blanks,
          word_bank: bank.length > 0 ? bank : undefined,
          hint,
          explanation,
          ...extras,
        },
      };
    }
    if (qDraftType === 'kata') {
      if (!qDraftKataRef.trim()) return { ok: false, error: 'Code Kata needs a reference solution.' };
      return {
        ok: true,
        payload: {
          prompt,
          code_lang: qDraftCodeLang.trim() || undefined,
          starter: qDraftKataStarter.trim() ? qDraftKataStarter : undefined,
          reference: qDraftKataRef,
          hint,
          explanation,
          ...extras,
        },
      };
    }
    if (qDraftType === 'trace_table') {
      const code = qDraftCode.replace(/\r\n/g, '\n').trimEnd();
      const columns = qDraftTraceCols.split(',').map((s) => s.trim()).filter(Boolean);
      const rows = qDraftTraceRows
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line, rIdx) => {
          const parts = line.split('|').map((s) => s.trim());
          const label = parts[0] || `Step ${rIdx + 1}`;
          const vals = (parts[1] || '').split(',').map((s) => s.trim());
          const cells: Record<string, string> = {};
          columns.forEach((col, cIdx) => {
            cells[col] = vals[cIdx] ?? '';
          });
          const given = parts[2]
            ? parts[2].split(',').map((s) => s.trim()).filter((g) => columns.includes(g))
            : undefined;
          return { label, cells, ...(given && given.length ? { given } : {}) };
        });
      if (!code || columns.length === 0 || rows.length === 0) {
        return { ok: false, error: 'Trace Table needs code, comma-separated columns, and at least 1 row.' };
      }
      return {
        ok: true,
        payload: { prompt, code, code_lang: qDraftCodeLang.trim() || undefined, columns, rows, hint, explanation, ...extras },
      };
    }
    if (qDraftType === 'vulkan_barrier') {
      return {
        ok: true,
        payload: {
          prompt,
          is_image: qDraftVkIsImage,
          expected_src_stage: [qDraftVkSrcStage.trim() || 'TRANSFER'],
          expected_src_access: [qDraftVkSrcAccess.trim() || 'TRANSFER_WRITE'],
          expected_dst_stage: [qDraftVkDstStage.trim() || 'FRAGMENT_SHADER'],
          expected_dst_access: [qDraftVkDstAccess.trim() || 'SHADER_SAMPLED_READ'],
          expected_old_layout: qDraftVkIsImage ? qDraftVkOldLayout.trim() || undefined : undefined,
          expected_new_layout: qDraftVkIsImage ? qDraftVkNewLayout.trim() || undefined : undefined,
          hint,
          explanation,
          ...extras,
        },
      };
    }
    if (qDraftType === 'graph_traverse') {
      const nodeIds = qDraftGraphNodes.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
      const nodes = nodeIds.map((id, i) => {
        const angle = (i / Math.max(1, nodeIds.length)) * Math.PI * 2 - Math.PI / 2;
        return { id, x: Math.round(160 + Math.cos(angle) * 105), y: Math.round(92 + Math.sin(angle) * 64) };
      });
      const edges = qDraftGraphEdges
        .split(',')
        .map((s) => s.trim().split('-').map((x) => x.trim()))
        .filter((pair) => pair.length >= 2 && pair[0] && pair[1])
        .map((pair) => [pair[0], pair[1]] as [string, string]);
      const expected_order = qDraftGraphOrder.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
      if (nodes.length < 2 || expected_order.length < 2) {
        return { ok: false, error: 'Graph Traversal needs at least 2 nodes and an expected order.' };
      }
      return {
        ok: true,
        payload: { prompt, nodes, edges, expected_order, hint, explanation, ...extras },
      };
    }
    if (qDraftType === 'vector_canvas') {
      const parts = qDraftVecExpected.split(',').map((s) => Number(s.trim()));
      if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) {
        return { ok: false, error: 'Expected vector/point must be two numbers, e.g. 2, 2.' };
      }
      const tol = Number(qDraftVecTolerance);
      return {
        ok: true,
        payload: {
          prompt,
          mode: qDraftVecMode,
          expected: [parts[0], parts[1]],
          tolerance: Number.isFinite(tol) && tol >= 0 ? tol : 0.35,
          hint,
          explanation,
          ...extras,
        },
      };
    }
    if (qDraftType === 'shader_challenge') {
      if (!qDraftShaderStarter.trim() || !qDraftShaderRef.trim()) {
        return { ok: false, error: 'Shader Challenge needs both starter and reference GLSL code.' };
      }
      return {
        ok: true,
        payload: {
          prompt,
          starter: qDraftShaderStarter,
          reference: qDraftShaderRef,
          hint,
          explanation,
          ...extras,
        },
      };
    }
    if (qDraftType === 'hotspot') {
      try {
        const parsed = JSON.parse(qDraftHotspotJson);
        if (!parsed?.diagram || !Array.isArray(parsed.regions) || !Array.isArray(parsed.correct_ids)) {
          return { ok: false, error: 'Hotspot JSON needs diagram, regions, and correct_ids.' };
        }
        return {
          ok: true,
          payload: {
            prompt,
            diagram: parsed.diagram,
            regions: parsed.regions,
            correct_ids: parsed.correct_ids,
            hint,
            explanation,
            ...extras,
          },
        };
      } catch {
        return { ok: false, error: 'Hotspot JSON is not valid JSON.' };
      }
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
    const validBugLines = qDraftBugLines.filter((n) => n >= 1 && n <= lines).sort((a, b) => a - b);
    const primaryBugLine = validBugLines[0] || qDraftBugLine;
    if (primaryBugLine < 1 || primaryBugLine > lines) {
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
        buggy_line: primaryBugLine,
        buggy_lines: validBugLines.length > 1 ? validBugLines : undefined,
        fixed_line: qDraftFixedLine.trim() || undefined,
        reasons: hasReasons ? reasons : undefined,
        correct_reason_index: hasReasons ? Math.max(0, Math.min(reasons.length - 1, qDraftReasonIdx)) : undefined,
        hint,
        explanation,
        ...extras,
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
      <div class="study-editor-shell study-lesson-ed-shell">
        <div class="study-editor-head study-lesson-ed-topbar">
          <div class="study-lesson-ed-title-wrap">
            <span class="study-badge">Lesson</span>
            <input type="text" class="taro-input study-lesson-ed-title-inp" value="${escapeHtml(draft.title)}" placeholder="Lesson title" data-les-title />
          </div>
          <div class="study-btn-group">
            <button type="button" class="taro-btn" data-close>Cancel</button>
            <button type="button" class="taro-btn taro-btn-primary" data-save-lesson>Save lesson</button>
          </div>
        </div>

        <div class="study-tabs">
          <button type="button" class="study-tab${tab === 'notes' ? ' is-active' : ''}" data-ed-tab="notes">Cheat sheet</button>
          <button type="button" class="study-tab${tab === 'questions' ? ' is-active' : ''}" data-ed-tab="questions">Questions (${draft.questions.length})</button>
          <button type="button" class="study-tab${tab === 'flashcards' ? ' is-active' : ''}" data-ed-tab="flashcards">Flashcards (${draft.flashcards.length})</button>
          <button type="button" class="study-tab${tab === 'glossary' ? ' is-active' : ''}" data-ed-tab="glossary">Glossary (${draft.glossary?.length || 0})</button>
          <button type="button" class="study-tab${tab === 'details' ? ' is-active' : ''}" data-ed-tab="details">Details &amp; Links</button>
        </div>

        <div class="taro-card study-editor-section study-ed-body-card" data-tab-body></div>
      </div>
    `;

    const body = container.querySelector<HTMLElement>('[data-tab-body]')!;

    if (tab === 'details') {
      body.innerHTML = `
        <div class="study-form-grid">
          <label class="study-field">
            <span>Subtitle (optional)</span>
            <input type="text" class="taro-input" placeholder="Short summary shown under the lesson title" value="${escapeHtml(draft.subtitle || '')}" data-les-sub />
          </label>
          <label class="study-field">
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
        ${
          workspaceItems.length > 0
            ? `<div class="study-field" style="margin-top:12px">
                <span>Linked workspace items (Notes, Drive PDFs, Boards)</span>
                <div class="study-linked-row">
                  ${(draft.linked_items || [])
                    .map(
                      (li, liIdx) =>
                        `<span class="study-pill">${escapeHtml(li.title)} <button type="button" class="study-ghost-btn" data-rm-link="${liIdx}">×</button></span>`
                    )
                    .join('')}
                </div>
                <select class="taro-input" data-add-link style="margin-top:6px">
                  <option value="">+ Link a Note, Drive, or Board...</option>
                  ${workspaceItems
                    .filter((wi) => !(draft.linked_items || []).some((li) => li.itemId === wi.id))
                    .map((wi) => `<option value="${escapeHtml(wi.id)}">${escapeHtml(wi.title)} (${escapeHtml(wi.kind)})</option>`)
                    .join('')}
                </select>
              </div>`
            : `<p class="taro-muted" style="margin-top:12px">No other workspace items available to link yet.</p>`
        }
      `;
      body.querySelector<HTMLInputElement>('[data-les-sub]')?.addEventListener('input', (e) => {
        draft.subtitle = (e.target as HTMLInputElement).value.trim() || undefined;
      });
      body.querySelector<HTMLSelectElement>('[data-les-mastery-reps]')?.addEventListener('change', (e) => {
        const val = (e.target as HTMLSelectElement).value;
        draft.mastery_reps = val ? Math.max(1, Math.min(6, Math.round(Number(val)))) : undefined;
      });
      body.querySelector<HTMLSelectElement>('[data-add-link]')?.addEventListener('change', (e) => {
        const id = (e.target as HTMLSelectElement).value;
        const found = workspaceItems.find((w) => w.id === id);
        if (found) {
          draft.linked_items = [...(draft.linked_items || []), { itemId: found.id, title: found.title, kind: found.kind }];
          render();
        }
      });
      body.querySelectorAll<HTMLButtonElement>('[data-rm-link]').forEach((b) => {
        b.addEventListener('click', () => {
          draft.linked_items = (draft.linked_items || []).filter((_, i) => i !== Number(b.dataset.rmLink));
          render();
        });
      });
    } else if (tab === 'notes') {
      body.innerHTML = `
        <div class="study-editor-head" style="margin-bottom:8px">
          <span class="taro-muted" style="font-size:12px">Markdown, code blocks (<code>cpp {2,4-5}</code>, <code>tabs</code>, <code>stepper</code>), <code>$LaTeX$</code>, and <code>[[term|info]]</code> tooltips.</span>
          <div class="study-seg-group">
            <button type="button" class="study-seg-btn${notesView === 'write' ? ' is-active' : ''}" data-notes-view="write">Write</button>
            <button type="button" class="study-seg-btn${notesView === 'split' ? ' is-active' : ''}" data-notes-view="split">Split</button>
            <button type="button" class="study-seg-btn${notesView === 'preview' ? ' is-active' : ''}" data-notes-view="preview">Preview</button>
          </div>
        </div>
        <div class="study-notes-split is-${notesView}">
          ${
            notesView !== 'preview'
              ? `<textarea class="taro-input study-json-area study-notes-ta" rows="16" placeholder="## Core Idea&#10;- Key point..." data-notes-md>${escapeHtml(draft.summary_md || '')}</textarea>`
              : ''
          }
          ${
            notesView !== 'write'
              ? `<div class="study-notes-preview-pane study-prose" data-notes-live>${renderRichHtml(draft.summary_md || '*Nothing written yet.*', { inline: false, glossary: draft.glossary })}</div>`
              : ''
          }
        </div>
      `;
      body.querySelectorAll<HTMLButtonElement>('[data-notes-view]').forEach((b) => {
        b.addEventListener('click', () => {
          notesView = b.dataset.notesView as typeof notesView;
          render();
        });
      });
      body.querySelector<HTMLTextAreaElement>('[data-notes-md]')?.addEventListener('input', (e) => {
        draft.summary_md = (e.target as HTMLTextAreaElement).value;
        const live = body.querySelector<HTMLElement>('[data-notes-live]');
        if (live) {
          live.innerHTML = renderRichHtml(draft.summary_md || '*Nothing written yet.*', { inline: false, glossary: draft.glossary });
        }
      });
    } else if (tab === 'flashcards') {
      const fcQuery = fcSearch.trim().toLowerCase();
      const visibleCards = draft.flashcards
        .map((fc, i) => ({ fc, i }))
        .filter(({ fc }) => !fcQuery || `${fc.front} ${fc.back} ${fc.hint || ''}`.toLowerCase().includes(fcQuery));
      body.innerHTML = `
        <div class="study-editor-head" style="margin-bottom:10px">
          <input type="search" class="taro-input study-search-input" placeholder="Filter flashcards..." value="${escapeHtml(fcSearch)}" data-fc-search />
          <button type="button" class="taro-btn taro-btn-primary" data-add-card>+ Add flashcard</button>
        </div>
        <div class="study-manage-list">
          ${visibleCards
            .map(
              ({ fc, i }) => `<div class="study-card-edit-row">
                <div class="study-form-grid">
                  <label class="study-field"><span>Front #${i + 1}</span><textarea class="taro-input" rows="2" data-fc-front="${i}">${escapeHtml(fc.front)}</textarea></label>
                  <label class="study-field"><span>Back #${i + 1}</span><textarea class="taro-input" rows="2" data-fc-back="${i}">${escapeHtml(fc.back)}</textarea></label>
                </div>
                <div class="study-manage-row" style="margin-top:6px">
                  <input type="text" class="taro-input" placeholder="Optional hint" value="${escapeHtml(fc.hint || '')}" data-fc-hint="${i}" />
                  <button type="button" class="taro-btn" data-fc-dup="${i}" title="Duplicate card">Copy</button>
                  <button type="button" class="taro-btn study-danger-btn" data-fc-del="${i}">Remove</button>
                </div>
              </div>`
            )
            .join('')}
        </div>
      `;
      body.querySelector<HTMLInputElement>('[data-fc-search]')?.addEventListener('input', (e) => {
        fcSearch = (e.target as HTMLInputElement).value;
        render();
        const inp = body.querySelector<HTMLInputElement>('[data-fc-search]');
        if (inp) { inp.focus(); inp.setSelectionRange(fcSearch.length, fcSearch.length); }
      });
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
      body.querySelectorAll<HTMLButtonElement>('[data-fc-dup]').forEach((el) => {
        el.addEventListener('click', () => {
          const idx = Number(el.dataset.fcDup);
          const src = draft.flashcards[idx];
          if (!src) return;
          draft.flashcards.splice(idx + 1, 0, {
            ...src,
            id: makeId('fc'),
            slug: `${src.slug}-copy-${draft.flashcards.length + 1}`,
          });
          render();
        });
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
      if (bulkQuestionsMode) {
        body.innerHTML = `
          <div class="study-editor-head" style="margin-bottom:8px">
            <span class="taro-muted">Quickly tune difficulty and mastery reps across all questions.</span>
            <div class="study-btn-group">
              <button type="button" class="taro-btn taro-btn-primary" data-toggle-bulk-q>Back to split editor</button>
            </div>
          </div>
          <div class="study-manage-list">
            ${draft.questions
              .map(
                (q, i) => `<div class="study-manage-row">
                  <span class="study-badge">${escapeHtml(QUESTION_TYPE_LABELS[q.type] || q.type)}</span>
                  <span class="study-manage-text">${escapeHtml(q.payload.prompt.slice(0, 80))}</span>
                  <select class="taro-input study-move-unit-select" data-bulk-diff="${i}">
                    <option value="easy" ${q.difficulty === 'easy' ? 'selected' : ''}>Easy</option>
                    <option value="medium" ${q.difficulty === 'medium' ? 'selected' : ''}>Medium</option>
                    <option value="hard" ${q.difficulty === 'hard' ? 'selected' : ''}>Hard</option>
                  </select>
                  <select class="taro-input study-move-unit-select" data-bulk-mreps="${i}">
                    <option value="" ${!q.mastery_reps ? 'selected' : ''}>Auto reps</option>
                    ${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${q.mastery_reps === n ? 'selected' : ''}>${n}x</option>`).join('')}
                  </select>
                </div>`
              )
              .join('')}
          </div>
        `;
        body.querySelector('[data-toggle-bulk-q]')?.addEventListener('click', () => {
          bulkQuestionsMode = false;
          render();
        });
        body.querySelectorAll<HTMLSelectElement>('[data-bulk-diff]').forEach((sel) => {
          sel.addEventListener('change', () => {
            const idx = Number(sel.dataset.bulkDiff);
            if (draft.questions[idx]) draft.questions[idx].difficulty = sel.value as QuestionDifficulty;
          });
        });
        body.querySelectorAll<HTMLSelectElement>('[data-bulk-mreps]').forEach((sel) => {
          sel.addEventListener('change', () => {
            const idx = Number(sel.dataset.bulkMreps);
            if (draft.questions[idx]) {
              draft.questions[idx].mastery_reps = sel.value ? Number(sel.value) : undefined;
            }
          });
        });
      } else {
        if (editingQIdx === null && draft.questions.length > 0) {
          editingQIdx = 0;
          loadQuestionIntoForm(draft.questions[0]);
        }
        const ql = qSearch.trim().toLowerCase();
        const visibleQs = draft.questions
          .map((q, i) => ({ q, i }))
          .filter(({ q }) => !ql || `${q.type} ${q.difficulty} ${q.payload.prompt}`.toLowerCase().includes(ql));
        body.innerHTML = `
          <div class="study-q-split">
            <aside class="study-q-sidebar">
              <div class="study-btn-group">
                <button type="button" class="taro-btn taro-btn-primary" data-add-q style="flex:1">+ New</button>
                <button type="button" class="taro-btn" data-toggle-bulk-q ${draft.questions.length === 0 ? 'disabled' : ''}>Bulk</button>
              </div>
              <input type="search" class="taro-input" placeholder="Filter questions..." value="${escapeHtml(qSearch)}" data-q-search />
              <div class="study-q-sidebar-list">
                ${
                  visibleQs.length === 0
                    ? `<div class="taro-muted" style="font-size:12px;padding:8px 0">No questions yet. Click + New.</div>`
                    : visibleQs
                        .map(
                          ({ q, i }) => `<button type="button" class="study-q-nav-item${editingQIdx === i ? ' is-active' : ''}" data-q-edit="${i}">
                            <div class="study-q-nav-top">
                              <span class="study-badge">#${i + 1}</span>
                              <span class="study-badge">${escapeHtml(QUESTION_TYPE_LABELS[q.type] || q.type)}</span>
                              <span class="study-badge ${q.difficulty === 'easy' ? 'is-good' : q.difficulty === 'hard' ? 'is-warn' : ''}">${escapeHtml(q.difficulty)}</span>
                            </div>
                            <div class="study-q-nav-prompt">${escapeHtml(q.payload.prompt.slice(0, 90))}</div>
                          </button>`
                        )
                        .join('')
                }
              </div>
            </aside>
            <div class="study-q-detail-pane" data-q-detail></div>
          </div>
        `;

        body.querySelector<HTMLInputElement>('[data-q-search]')?.addEventListener('input', (e) => {
          qSearch = (e.target as HTMLInputElement).value;
          render();
          const inp = body.querySelector<HTMLInputElement>('[data-q-search]');
          if (inp) { inp.focus(); inp.setSelectionRange(qSearch.length, qSearch.length); }
        });
        body.querySelector('[data-toggle-bulk-q]')?.addEventListener('click', () => {
          bulkQuestionsMode = true;
          render();
        });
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

        const detail = body.querySelector<HTMLElement>('[data-q-detail]')!;
        if (editingQIdx === null) {
          detail.innerHTML = `<div class="taro-muted" style="text-align:center;padding:36px 12px">Select a question on the left or click <strong>+ New</strong> to create one.</div>`;
        } else {
        detail.innerHTML = `
          <div class="study-editor-head" style="margin-bottom:8px">
            <strong>${editingQIdx === -1 ? 'New question' : `Question #${editingQIdx + 1}`}</strong>
            <div class="study-btn-group">
              <button type="button" class="taro-btn" data-q-preview>${previewQuestion ? 'Hide preview' : 'Preview'}</button>
              ${editingQIdx >= 0 ? `<button type="button" class="taro-btn" data-q-dup>Duplicate</button>` : ''}
              ${editingQIdx >= 0 ? `<button type="button" class="taro-btn study-danger-btn" data-q-del-cur>Delete</button>` : ''}
            </div>
          </div>
          ${
            previewQuestion
              ? `<div class="study-valid-box" style="margin-bottom:10px">
                  <div class="study-section-label">Live Prompt Preview</div>
                  <div class="study-prose">${renderRichHtml(qDraftPrompt, { inline: false, glossary: draft.glossary || [] })}</div>
                </div>`
              : ''
          }
          <div class="study-form-grid">
            <label class="study-field">
              <span>Question type</span>
              <select class="taro-input" data-q-type>
                ${QUESTION_TYPE_GROUPS.map(
                  (grp) => `<optgroup label="${escapeHtml(grp.label)}">
                    ${grp.types.map((t) => `<option value="${t.id}" ${qDraftType === t.id ? 'selected' : ''}>${escapeHtml(t.label)}</option>`).join('')}
                  </optgroup>`
                ).join('')}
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
            qDraftType === 'mcq' || qDraftType === 'multi_mcq' || qDraftType === 'predict_output' || qDraftType === 'true_false' || qDraftType === 'spot_bug' || qDraftType === 'trace_table' || qDraftType === 'short_answer' || qDraftType === 'numeric' || qDraftType === 'code_review' || qDraftType === 'complexity'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field">
                    <span>${qDraftType === 'code_review' ? 'Git diff (+ / - lines, required)' : `Code snippet ${qDraftType === 'predict_output' || qDraftType === 'spot_bug' ? '(required)' : '(optional)'}`}</span>
                    <textarea class="taro-input study-json-area" rows="4" data-q-code>${escapeHtml(qDraftCode)}</textarea>
                  </label>
                  <label class="study-field">
                    <span>Code language (e.g. cpp, csharp, glsl, rust)</span>
                    <input type="text" class="taro-input" value="${escapeHtml(qDraftCodeLang)}" data-q-lang />
                  </label>
                </div>`
              : ''
          }
          ${
            qDraftType === 'mcq' || qDraftType === 'predict_output' || qDraftType === 'code_review'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Options (one per line)</span><textarea class="taro-input" rows="4" data-q-opts>${escapeHtml(qDraftOptionsText)}</textarea></label>
                  <label class="study-field"><span>Correct option number (1-based)</span><input type="number" class="taro-input" min="1" value="${qDraftCorrectIdx + 1}" data-q-cidx /></label>
                </div>`
              : ''
          }
          ${
            qDraftType === 'multi_mcq'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Options (one per line)</span><textarea class="taro-input" rows="4" data-q-opts>${escapeHtml(qDraftOptionsText)}</textarea></label>
                  <label class="study-field"><span>Correct option numbers (e.g. 1, 3)</span><input type="text" class="taro-input" value="${escapeHtml(qDraftCorrectIndices)}" data-q-cindices /></label>
                </div>`
              : ''
          }
          ${
            qDraftType === 'short_answer'
              ? `<label class="study-field" style="margin-top:8px"><span>Accepted answers (one per line)</span><textarea class="taro-input" rows="3" data-q-short-ans>${escapeHtml(qDraftShortAnswers)}</textarea></label>`
              : ''
          }
          ${
            qDraftType === 'numeric'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Expected number</span><input type="text" class="taro-input" value="${escapeHtml(qDraftNumericExpected)}" data-q-num-exp /></label>
                  <label class="study-field"><span>Tolerance (±, 0 for exact)</span><input type="text" class="taro-input" value="${escapeHtml(qDraftNumericTol)}" data-q-num-tol /></label>
                  <label class="study-field"><span>Unit (optional, e.g. bytes, ms)</span><input type="text" class="taro-input" value="${escapeHtml(qDraftNumericUnit)}" data-q-num-unit /></label>
                </div>`
              : ''
          }
          ${
            qDraftType === 'parsons'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Code lines in order (2 spaces = 1 indent)</span><textarea class="taro-input study-json-area" rows="5" data-q-parsons>${escapeHtml(qDraftParsonsLines)}</textarea></label>
                  <label class="study-field"><span>Optional distractor lines (one per line)</span><textarea class="taro-input study-json-area" rows="5" data-q-parsons-dist>${escapeHtml(qDraftParsonsDistractors)}</textarea></label>
                </div>`
              : ''
          }
          ${
            qDraftType === 'classify'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Buckets (one per line)</span><textarea class="taro-input" rows="3" data-q-buckets>${escapeHtml(qDraftBuckets)}</textarea></label>
                  <label class="study-field"><span>Items ("Item text | BucketNumber", 1-based)</span><textarea class="taro-input" rows="4" data-q-citems>${escapeHtml(qDraftClassifyItems)}</textarea></label>
                </div>`
              : ''
          }
          ${
            qDraftType === 'complexity'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Worst-case time (e.g. O(n log n))</span><input type="text" class="taro-input" value="${escapeHtml(qDraftTimeWorst)}" data-q-tworst /></label>
                  <label class="study-field"><span>Auxiliary space (e.g. O(1))</span><input type="text" class="taro-input" value="${escapeHtml(qDraftSpace)}" data-q-space /></label>
                </div>`
              : ''
          }
          ${
            qDraftType === 'bit_builder'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Bit width</span><select class="taro-input" data-q-bb-width><option value="8" ${qDraftBitWidth === 8 ? 'selected' : ''}>8-bit</option><option value="16" ${qDraftBitWidth === 16 ? 'selected' : ''}>16-bit</option><option value="32" ${qDraftBitWidth === 32 ? 'selected' : ''}>32-bit</option></select></label>
                  <label class="study-field"><span>Expected integer (dec or 0x hex)</span><input type="text" class="taro-input" value="${escapeHtml(qDraftBitExpected)}" data-q-bb-exp /></label>
                  <label class="study-field"><span>Optional bit labels (comma-separated, MSB first)</span><input type="text" class="taro-input" value="${escapeHtml(qDraftBitLabels)}" data-q-bb-lbls /></label>
                </div>`
              : ''
          }
          ${
            qDraftType === 'code_cloze'
              ? `<label class="study-field" style="margin-top:8px"><span>Code template (use {{0}}, {{1}} for blanks)</span><textarea class="taro-input study-json-area" rows="4" data-q-cc-tmpl>${escapeHtml(qDraftCodeClozeTmpl)}</textarea></label>
                 <div class="study-form-grid" style="margin-top:8px">
                   <label class="study-field"><span>Blank answers (one per line)</span><textarea class="taro-input" rows="3" data-q-cc-blanks>${escapeHtml(qDraftCodeClozeBlanks)}</textarea></label>
                   <label class="study-field"><span>Optional token bank (one per line)</span><textarea class="taro-input" rows="3" data-q-cc-bank>${escapeHtml(qDraftCodeClozeBank)}</textarea></label>
                 </div>`
              : ''
          }
          ${
            qDraftType === 'kata'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Starter code (optional)</span><textarea class="taro-input study-json-area" rows="5" data-q-kata-start>${escapeHtml(qDraftKataStarter)}</textarea></label>
                  <label class="study-field"><span>Reference solution (required)</span><textarea class="taro-input study-json-area" rows="5" data-q-kata-ref>${escapeHtml(qDraftKataRef)}</textarea></label>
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
              ? `${
                  qDraftCode.trim()
                    ? `<div class="study-field" style="margin-top:8px">
                        <span>Click line(s) to mark as buggy (selected: ${qDraftBugLines.join(', ') || 'none'})</span>
                        <div class="study-spot-code">
                          ${qDraftCode
                            .replace(/\r\n/g, '\n')
                            .split('\n')
                            .map((lnText, lnIdx) => {
                              const ln = lnIdx + 1;
                              const sel = qDraftBugLines.includes(ln);
                              return `<button type="button" class="study-code-line-btn${sel ? ' is-selected is-correct' : ''}" data-ed-bugline="${ln}">
                                <span class="study-line-no">${ln}</span>
                                <code class="study-line-code">${escapeHtml(lnText || ' ')}</code>
                              </button>`;
                            })
                            .join('')}
                        </div>
                      </div>`
                    : ''
                }
                <div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Fixed line (optional, shown on reveal)</span><input type="text" class="taro-input" value="${escapeHtml(qDraftFixedLine)}" data-q-fixedline /></label>
                  <label class="study-field"><span>Optional reason choices (one per line)</span><textarea class="taro-input" rows="3" data-q-reasons>${escapeHtml(qDraftReasons)}</textarea></label>
                </div>
                <label class="study-field" style="margin-top:8px"><span>Correct reason number (1-based, if reasons set)</span><input type="number" class="taro-input" min="1" value="${qDraftReasonIdx + 1}" data-q-ridx /></label>`
              : ''
          }
          ${
            qDraftType === 'trace_table'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Tracked columns (comma-separated, e.g. i, sum)</span><input type="text" class="taro-input" value="${escapeHtml(qDraftTraceCols)}" data-q-tcols /></label>
                </div>
                <label class="study-field" style="margin-top:8px"><span>Rows (one per line: <code>Label | val1, val2 | optional given cols</code>)</span><textarea class="taro-input study-json-area" rows="4" data-q-trows>${escapeHtml(qDraftTraceRows)}</textarea></label>`
              : ''
          }
          ${
            qDraftType === 'vulkan_barrier'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Expected srcStage</span><input type="text" class="taro-input" value="${escapeHtml(qDraftVkSrcStage)}" data-q-vks /></label>
                  <label class="study-field"><span>Expected srcAccess</span><input type="text" class="taro-input" value="${escapeHtml(qDraftVkSrcAccess)}" data-q-vksa /></label>
                  <label class="study-field"><span>Expected dstStage</span><input type="text" class="taro-input" value="${escapeHtml(qDraftVkDstStage)}" data-q-vkd /></label>
                  <label class="study-field"><span>Expected dstAccess</span><input type="text" class="taro-input" value="${escapeHtml(qDraftVkDstAccess)}" data-q-vkda /></label>
                  <label class="study-field"><span>Image barrier?</span><select class="taro-input" data-q-vkimg><option value="1" ${qDraftVkIsImage ? 'selected' : ''}>Yes (include layouts)</option><option value="0" ${!qDraftVkIsImage ? 'selected' : ''}>No (buffer/memory barrier)</option></select></label>
                  ${
                    qDraftVkIsImage
                      ? `<label class="study-field"><span>oldLayout</span><input type="text" class="taro-input" value="${escapeHtml(qDraftVkOldLayout)}" data-q-vkol /></label>
                         <label class="study-field"><span>newLayout</span><input type="text" class="taro-input" value="${escapeHtml(qDraftVkNewLayout)}" data-q-vknl /></label>`
                      : ''
                  }
                </div>`
              : ''
          }
          ${
            qDraftType === 'graph_traverse'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Nodes (comma-separated, e.g. A, B, C, D, E)</span><input type="text" class="taro-input" value="${escapeHtml(qDraftGraphNodes)}" data-q-gnodes /></label>
                  <label class="study-field"><span>Edges (e.g. A-B, A-C, B-D)</span><input type="text" class="taro-input" value="${escapeHtml(qDraftGraphEdges)}" data-q-gedges /></label>
                  <label class="study-field"><span>Expected traversal order (e.g. A, B, C, D, E)</span><input type="text" class="taro-input" value="${escapeHtml(qDraftGraphOrder)}" data-q-gorder /></label>
                </div>`
              : ''
          }
          ${
            qDraftType === 'vector_canvas'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Mode</span>
                    <select class="taro-input" data-q-vecmode>
                      <option value="vector" ${qDraftVecMode === 'vector' ? 'selected' : ''}>Vector arrow from origin</option>
                      <option value="point" ${qDraftVecMode === 'point' ? 'selected' : ''}>Coordinate point</option>
                    </select>
                  </label>
                  <label class="study-field"><span>Expected (x, y)</span><input type="text" class="taro-input" value="${escapeHtml(qDraftVecExpected)}" data-q-vecexp /></label>
                  <label class="study-field"><span>Tolerance</span><input type="text" class="taro-input" value="${escapeHtml(qDraftVecTolerance)}" data-q-vectol /></label>
                </div>`
              : ''
          }
          ${
            qDraftType === 'shader_challenge'
              ? `<div class="study-form-grid" style="margin-top:8px">
                  <label class="study-field"><span>Starter GLSL ES 3.00</span><textarea class="taro-input study-json-area" rows="6" data-q-sh-start>${escapeHtml(qDraftShaderStarter)}</textarea></label>
                  <label class="study-field"><span>Reference Target GLSL ES 3.00</span><textarea class="taro-input study-json-area" rows="6" data-q-sh-ref>${escapeHtml(qDraftShaderRef)}</textarea></label>
                </div>`
              : ''
          }
          ${
            qDraftType === 'hotspot'
              ? `<label class="study-field" style="margin-top:8px"><span>Hotspot diagram &amp; regions JSON</span><textarea class="taro-input study-json-area" rows="6" data-q-hotspot>${escapeHtml(qDraftHotspotJson)}</textarea></label>`
              : ''
          }
          <div class="study-form-grid" style="margin-top:8px">
            <label class="study-field"><span>Explanation</span><textarea class="taro-input" rows="2" data-q-expl>${escapeHtml(qDraftExplanation)}</textarea></label>
            <label class="study-field"><span>Hint (optional)</span><input type="text" class="taro-input" value="${escapeHtml(qDraftHint)}" data-q-hint /></label>
          </div>
          <div style="margin-top:8px">
            <button type="button" class="study-ghost-btn" data-toggle-adv-q>${showAdvancedQ ? 'Hide worked steps &amp; 3D/2D visual ▲' : 'Add worked steps or 3D/2D visual ▼'}</button>
            ${
              showAdvancedQ
                ? `<label class="study-field" style="margin-top:6px"><span>Worked solution steps (optional, one per line)</span><textarea class="taro-input" rows="3" data-q-sol-steps>${escapeHtml(qDraftSolutionSteps)}</textarea></label>
                   <label class="study-field" style="margin-top:6px"><span>Interactive Visual JSON (optional: scene3d, diagram2d, shader, or memory)</span><textarea class="taro-input study-json-area" rows="4" placeholder='{"kind":"scene3d","objects":[{"kind":"cube","spin":true},{"kind":"axes"}]}' data-q-visual>${escapeHtml(qDraftVisualJson)}</textarea></label>`
                : ''
            }
          </div>
          <div class="study-row-end" style="margin-top:12px">
            <button type="button" class="taro-btn taro-btn-primary" data-q-save>${editingQIdx === -1 ? 'Add question' : 'Apply changes'}</button>
          </div>
        `;

        detail.querySelector('[data-toggle-adv-q]')?.addEventListener('click', () => {
          showAdvancedQ = !showAdvancedQ;
          render();
        });
        detail.querySelector('[data-q-dup]')?.addEventListener('click', () => {
          if (editingQIdx === null || editingQIdx < 0 || !draft.questions[editingQIdx]) return;
          const copy = JSON.parse(JSON.stringify(draft.questions[editingQIdx])) as StudyQuestion;
          copy.id = makeId('q');
          copy.slug = `${copy.slug}-copy-${draft.questions.length + 1}`;
          draft.questions.splice(editingQIdx + 1, 0, copy);
          editingQIdx += 1;
          loadQuestionIntoForm(copy);
          render();
        });
        detail.querySelector('[data-q-del-cur]')?.addEventListener('click', () => {
          if (editingQIdx === null || editingQIdx < 0) return;
          draft.questions.splice(editingQIdx, 1);
          editingQIdx = draft.questions.length > 0 ? Math.min(editingQIdx, draft.questions.length - 1) : null;
          if (editingQIdx !== null) loadQuestionIntoForm(draft.questions[editingQIdx]);
          render();
        });
        detail.querySelector('[data-q-preview]')?.addEventListener('click', () => {
          previewQuestion = !previewQuestion;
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
        body.querySelectorAll<HTMLButtonElement>('[data-ed-bugline]').forEach((b) => {
          b.addEventListener('click', () => {
            const ln = Number(b.dataset.edBugline);
            const set = new Set(qDraftBugLines);
            if (set.has(ln) && set.size > 1) set.delete(ln);
            else if (set.has(ln)) set.delete(ln);
            else set.add(ln);
            qDraftBugLines = Array.from(set).sort((a, b) => a - b);
            qDraftBugLine = qDraftBugLines[0] || 1;
            render();
          });
        });
        body.querySelector<HTMLInputElement>('[data-q-fixedline]')?.addEventListener('input', (e) => {
          qDraftFixedLine = (e.target as HTMLInputElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-tcols]')?.addEventListener('input', (e) => {
          qDraftTraceCols = (e.target as HTMLInputElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-trows]')?.addEventListener('input', (e) => {
          qDraftTraceRows = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-vks]')?.addEventListener('input', (e) => { qDraftVkSrcStage = (e.target as HTMLInputElement).value; });
        body.querySelector<HTMLInputElement>('[data-q-vksa]')?.addEventListener('input', (e) => { qDraftVkSrcAccess = (e.target as HTMLInputElement).value; });
        body.querySelector<HTMLInputElement>('[data-q-vkd]')?.addEventListener('input', (e) => { qDraftVkDstStage = (e.target as HTMLInputElement).value; });
        body.querySelector<HTMLInputElement>('[data-q-vkda]')?.addEventListener('input', (e) => { qDraftVkDstAccess = (e.target as HTMLInputElement).value; });
        body.querySelector<HTMLSelectElement>('[data-q-vkimg]')?.addEventListener('change', (e) => { qDraftVkIsImage = (e.target as HTMLSelectElement).value === '1'; render(); });
        body.querySelector<HTMLInputElement>('[data-q-vkol]')?.addEventListener('input', (e) => { qDraftVkOldLayout = (e.target as HTMLInputElement).value; });
        body.querySelector<HTMLInputElement>('[data-q-vknl]')?.addEventListener('input', (e) => { qDraftVkNewLayout = (e.target as HTMLInputElement).value; });
        body.querySelector<HTMLInputElement>('[data-q-gnodes]')?.addEventListener('input', (e) => { qDraftGraphNodes = (e.target as HTMLInputElement).value; });
        body.querySelector<HTMLInputElement>('[data-q-gedges]')?.addEventListener('input', (e) => { qDraftGraphEdges = (e.target as HTMLInputElement).value; });
        body.querySelector<HTMLInputElement>('[data-q-gorder]')?.addEventListener('input', (e) => { qDraftGraphOrder = (e.target as HTMLInputElement).value; });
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
        body.querySelector<HTMLTextAreaElement>('[data-q-sol-steps]')?.addEventListener('input', (e) => {
          qDraftSolutionSteps = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-cindices]')?.addEventListener('input', (e) => {
          qDraftCorrectIndices = (e.target as HTMLInputElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-short-ans]')?.addEventListener('input', (e) => {
          qDraftShortAnswers = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-num-exp]')?.addEventListener('input', (e) => {
          qDraftNumericExpected = (e.target as HTMLInputElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-num-tol]')?.addEventListener('input', (e) => {
          qDraftNumericTol = (e.target as HTMLInputElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-num-unit]')?.addEventListener('input', (e) => {
          qDraftNumericUnit = (e.target as HTMLInputElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-parsons]')?.addEventListener('input', (e) => {
          qDraftParsonsLines = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-parsons-dist]')?.addEventListener('input', (e) => {
          qDraftParsonsDistractors = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-buckets]')?.addEventListener('input', (e) => {
          qDraftBuckets = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-citems]')?.addEventListener('input', (e) => {
          qDraftClassifyItems = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-tworst]')?.addEventListener('input', (e) => {
          qDraftTimeWorst = (e.target as HTMLInputElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-space]')?.addEventListener('input', (e) => {
          qDraftSpace = (e.target as HTMLInputElement).value;
        });
        body.querySelector<HTMLSelectElement>('[data-q-bb-width]')?.addEventListener('change', (e) => {
          const v = Number((e.target as HTMLSelectElement).value);
          qDraftBitWidth = v === 32 ? 32 : v === 16 ? 16 : 8;
        });
        body.querySelector<HTMLInputElement>('[data-q-bb-exp]')?.addEventListener('input', (e) => {
          qDraftBitExpected = (e.target as HTMLInputElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-bb-lbls]')?.addEventListener('input', (e) => {
          qDraftBitLabels = (e.target as HTMLInputElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-cc-tmpl]')?.addEventListener('input', (e) => {
          qDraftCodeClozeTmpl = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-cc-blanks]')?.addEventListener('input', (e) => {
          qDraftCodeClozeBlanks = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-cc-bank]')?.addEventListener('input', (e) => {
          qDraftCodeClozeBank = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-kata-start]')?.addEventListener('input', (e) => {
          qDraftKataStarter = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-kata-ref]')?.addEventListener('input', (e) => {
          qDraftKataRef = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-visual]')?.addEventListener('input', (e) => {
          qDraftVisualJson = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLSelectElement>('[data-q-vecmode]')?.addEventListener('change', (e) => {
          qDraftVecMode = (e.target as HTMLSelectElement).value === 'point' ? 'point' : 'vector';
        });
        body.querySelector<HTMLInputElement>('[data-q-vecexp]')?.addEventListener('input', (e) => {
          qDraftVecExpected = (e.target as HTMLInputElement).value;
        });
        body.querySelector<HTMLInputElement>('[data-q-vectol]')?.addEventListener('input', (e) => {
          qDraftVecTolerance = (e.target as HTMLInputElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-sh-start]')?.addEventListener('input', (e) => {
          qDraftShaderStarter = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-sh-ref]')?.addEventListener('input', (e) => {
          qDraftShaderRef = (e.target as HTMLTextAreaElement).value;
        });
        body.querySelector<HTMLTextAreaElement>('[data-q-hotspot]')?.addEventListener('input', (e) => {
          qDraftHotspotJson = (e.target as HTMLTextAreaElement).value;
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
            editingQIdx = draft.questions.length - 1;
            loadQuestionIntoForm(draft.questions[editingQIdx]);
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
          await taro.ui.toast('Question updated', 'success');
          render();
        });
        }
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
    container.querySelectorAll<HTMLButtonElement>('[data-ed-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tab = btn.dataset.edTab as typeof tab;
        if (tab === 'questions' && editingQIdx !== null && editingQIdx >= 0 && draft.questions[editingQIdx]) {
          loadQuestionIntoForm(draft.questions[editingQIdx]);
        }
        render();
      });
    });
  };

  render();
}
