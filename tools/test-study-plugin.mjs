#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const studyDir = path.join(root, 'plugins', 'study');
const studySrc = path.join(studyDir, 'src');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'taro-study-test-'));

async function loadTsBundle() {
  const entry = path.join(tmp, 'harness.ts');
  const outfile = path.join(tmp, 'harness.mjs');
  fs.writeFileSync(
    entry,
    `
    export * from ${JSON.stringify(path.join(studySrc, 'srs.ts'))};
    export * from ${JSON.stringify(path.join(studySrc, 'profile.ts'))};
    export * from ${JSON.stringify(path.join(studySrc, 'grading.ts'))};
    export * from ${JSON.stringify(path.join(studySrc, 'importer.ts'))};
    export * from ${JSON.stringify(path.join(studySrc, 'rich.ts'))};
    export * from ${JSON.stringify(path.join(studySrc, 'store.ts'))};
    export * from ${JSON.stringify(path.join(studySrc, 'codingTools.ts'))};
    export * from ${JSON.stringify(path.join(studySrc, 'engineeringLabs.ts'))};
    export * from ${JSON.stringify(path.join(studySrc, 'systemsLabs.ts'))};
    export * from ${JSON.stringify(path.join(studySrc, 'devLabs.ts'))};
    export * from ${JSON.stringify(path.join(studySrc, 'codeEditor.ts'))};
    export * from ${JSON.stringify(path.join(studySrc, 'visualLearning.ts'))};
    export { initStudyPlugin } from ${JSON.stringify(path.join(studySrc, 'index.ts'))};
    `,
    'utf8'
  );
  await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'es2020',
    outfile,
  });
  return import(pathToFileURL(outfile).href);
}

function createMockTaro() {
  const userStorage = new Map();
  const itemDocs = new Map();
  const items = [];
  const commands = new Map();
  const renders = [];
  const toasts = [];
  const opened = [];
  const downloads = [];
  const copied = [];

  const taro = {
    apiVersion: 1,
    context: {
      pluginId: 'org.taro.study',
      pluginVersion: '1.0.0',
      workspaceId: 'ws-1',
      mode: 'item',
      canEdit: true,
      itemId: 'mod-1',
    },
    ui: {
      async toast(message, tone) {
        toasts.push({ message, tone });
        return { ok: true };
      },
      async confirm() {
        return true;
      },
      async openItem(id) {
        opened.push(id);
        return { ok: true };
      },
      async copyText(text) {
        copied.push(text);
        return { ok: true };
      },
      async downloadFile(input) {
        downloads.push(input);
        return { ok: true, filename: input.filename };
      },
      setHeight() {},
    },
    config: {
      async getWorkspace() {
        return {};
      },
      async getUser() {
        return { daily_xp_goal: 50, sound_enabled: false };
      },
      onChange() {
        return () => {};
      },
    },
    storage: {
      user: {
        async get(k) {
          return userStorage.has(k) ? userStorage.get(k) : null;
        },
        async set(k, v) {
          userStorage.set(k, v);
          return { ok: true };
        },
        async delete(k) {
          userStorage.delete(k);
          return { ok: true };
        },
        async list() {
          return Array.from(userStorage.keys());
        },
      },
      onChange() {
        return () => {};
      },
    },
    workspace: {
      async listItems(filter) {
        return items.filter((i) => !filter?.kind || i.kind === filter.kind);
      },
      async getItem(id) {
        return items.find((i) => i.id === id) || null;
      },
      async createItem(input) {
        const id = `item-${items.length + 1}`;
        const row = { id, kind: input.kind, title: input.title, icon: null, parentId: null, pinned: false, createdAt: new Date().toISOString() };
        items.push(row);
        itemDocs.set(id, {});
        return { id, kind: input.kind, title: input.title };
      },
      pluginItems: {
        async getData(id) {
          return { ...(itemDocs.get(id) || {}) };
        },
        async setData(id, patch) {
          const cur = itemDocs.get(id) || {};
          for (const [k, v] of Object.entries(patch)) {
            if (v === undefined) delete cur[k];
            else cur[k] = v;
          }
          itemDocs.set(id, cur);
          return { ok: true };
        },
        async setMeta() {
          return { ok: true };
        },
      },
    },
    item: {
      async getData() {
        return { ...(itemDocs.get('mod-1') || {}) };
      },
      async setData(patch) {
        const cur = itemDocs.get('mod-1') || {};
        for (const [k, v] of Object.entries(patch)) {
          if (v === undefined) delete cur[k];
          else cur[k] = v;
        }
        itemDocs.set('mod-1', cur);
        return { ok: true };
      },
      async setSearchText() {
        return { ok: true };
      },
      async setSummary() {
        return { ok: true };
      },
      onDataChange() {
        return () => {};
      },
    },
    register: {
      onCommand(id, fn) {
        commands.set(id, fn);
      },
      onRender(fn) {
        renders.push(fn);
      },
    },
  };

  return { taro, userStorage, itemDocs, items, commands, renders, toasts, opened, downloads, copied };
}

try {
  console.log('Running Study plugin tests...');
  const mod = await loadTsBundle();

  // 1. Manifest zero-network, passive SVG icon, sandbox-safe source, bundle size
  const manifest = JSON.parse(fs.readFileSync(path.join(studyDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.id, 'org.taro.study');
  assert.deepEqual(manifest.permissions, ['workspace:tree', 'storage:user']);
  assert.equal(manifest.netDomains, undefined, 'study plugin must request zero net domains');
  assert.equal(manifest.itemKinds[0].id, 'module');
  assert.equal(manifest.itemKinds[0].embeddable, true);
  assert.equal(manifest.widgets[0].id, 'study_hub');

  const iconSvg = fs.readFileSync(path.join(studyDir, 'icon.svg'), 'utf8');
  assert.ok(iconSvg.includes('<svg') && iconSvg.includes('</svg>'));
  assert.ok(!/<script|<style|\bon[a-z]+\s*=/i.test(iconSvg));

  for (const fname of fs.readdirSync(studySrc)) {
    const src = fs.readFileSync(path.join(studySrc, fname), 'utf8');
    assert.ok(!/<form\b/i.test(src), `${fname} must not render <form> elements`);
    assert.ok(!/type\s*=\s*["']submit["']/i.test(src), `${fname} must not render type="submit"`);
    assert.ok(!src.includes('\u2014'), `${fname} must not contain em-dashes`);
  }

  const builtSize = fs.statSync(path.join(studyDir, 'plugin.js')).size + fs.statSync(path.join(studyDir, 'styles.css')).size;
  assert.ok(builtSize < 3_800_000, `built bundle should stay well under 4 MB (got ${builtSize} bytes)`);
  console.log('  ok  manifest permissions (zero-network), passive SVG icon, sandbox-safe markup, bundle size');

  // 2. SM-2 spaced repetition, authorable mastery pacing, difficulty scaling, & "That was a guess"
  const now = new Date('2026-06-01T12:00:00Z');
  const pGood1 = mod.computeSm2Next(undefined, 'q1', 'question', 3, now);
  assert.equal(pGood1.interval_days, 1);
  assert.equal(pGood1.repetitions, 1);
  assert.equal(pGood1.mastery_score, 48);

  const pGood2 = mod.computeSm2Next(pGood1, 'q1', 'question', 3, now);
  assert.equal(pGood2.interval_days, 4);
  assert.equal(pGood2.repetitions, 2);
  assert.equal(pGood2.mastery_score, 96, 'two clean balanced answers should reach crowned mastery (>=90%)');

  // Difficulty & pace scaling
  const pEasy = mod.computeSm2Next(undefined, 'q-easy', 'question', 3, now, { difficulty: 'easy', pace: 'balanced' });
  const pHard = mod.computeSm2Next(undefined, 'q-hard', 'question', 3, now, { difficulty: 'hard', pace: 'balanced' });
  assert.ok(pEasy.mastery_score > pGood1.mastery_score, 'easy questions should master faster than medium');
  assert.ok(pHard.mastery_score < pGood1.mastery_score, 'hard questions should master slower than medium');
  assert.ok(mod.getDifficultyXpMultiplier('hard') > mod.getDifficultyXpMultiplier('medium'), 'hard questions award bonus XP');

  const pFast = mod.computeSm2Next(undefined, 'q-fast', 'question', 3, now, { difficulty: 'easy', pace: 'fast' });
  assert.equal(pFast.mastery_score, 100, 'fast easy question should master in 1 clean answer');

  const pExplicit = mod.computeSm2Next(undefined, 'q-exp', 'question', 3, now, { repsToMaster: 5, explicitReps: true });
  assert.equal(pExplicit.mastery_score, 20, 'explicit repsToMaster=5 should grant +20 per clean answer');

  const pAgain = mod.computeSm2Next(pGood2, 'q1', 'question', 1, now);
  assert.equal(pAgain.repetitions, 0);
  assert.equal(pAgain.lapses, 1);
  assert.equal(pAgain.interval_days, 0);
  assert.ok(pAgain.mastery_score < pGood2.mastery_score);

  const pGuess = mod.computeGuessNext(pGood2, 'q1', 'question', now);
  assert.equal(pGuess.repetitions, 0);
  assert.equal(pGuess.interval_days, 0.25);
  assert.ok(pGuess.mastery_score <= 40);

  assert.equal(mod.formatIntervalPreview(undefined, 1), '10m');
  assert.equal(mod.formatIntervalPreview(undefined, 2), '12h');
  assert.equal(mod.formatIntervalPreview(undefined, 3), '1d');
  assert.equal(mod.formatIntervalPreview(undefined, 4), '3d');
  console.log('  ok  SM-2 scheduling, mastery pacing, difficulty scaling, lapses, interval previews, and guess handling');

  // 3. Profile streaks, freezes, daily quests, and heatmap
  let prof = mod.defaultStudyProfile(50);
  prof = mod.applyStudyReviewToProfile(prof, {
    xpEarned: 30,
    answeredCount: 3,
    correctCount: 3,
    sessionCompleted: true,
    localDate: '2026-06-01',
  });
  assert.equal(prof.streak_count, 1);
  assert.equal(prof.xp_today, 30);

  // Skip 1 day (gap=2) -> consumes 1 streak freeze and increments streak!
  prof = mod.applyStudyReviewToProfile(prof, {
    xpEarned: 25,
    answeredCount: 2,
    correctCount: 2,
    sessionCompleted: false,
    localDate: '2026-06-03',
  });
  assert.equal(prof.streak_count, 2);
  assert.equal(prof.streak_freezes, 0);

  let actMap = mod.recordActivityDelta({}, {
    localDate: '2026-06-03',
    xpDelta: 25,
    reviewedDelta: 10,
    sessionDelta: 1,
    maxCombo: 4,
  });
  const qRes = mod.claimDailyQuestState(prof, actMap, 'review_10', '2026-06-03');
  assert.equal(qRes.claimed, true);
  assert.equal(qRes.rewardXp, 25);
  assert.equal(qRes.profile.xp_total, prof.xp_total + 25);
  // Cannot double-claim same quest
  const qRes2 = mod.claimDailyQuestState(qRes.profile, qRes.activityMap, 'review_10', '2026-06-03');
  assert.equal(qRes2.claimed, false);

  const heatmap = mod.buildHeatmapDays(qRes.activityMap, 12, new Date('2026-06-03T12:00:00Z'));
  assert.equal(heatmap.length, 84);
  console.log('  ok  profile streaks, freeze consumption, daily quests, and 12-week heatmap');

  // 4. All 7 question types grading & mock exam breakdown
  const baseMeta = { lesson_id: 'l1', lessonTitle: 'L1', unitTitle: 'Unit A', unitId: 'u1', difficulty: 'medium', tags: [], position: 0 };
  const qs = [
    { ...baseMeta, id: 'q1', slug: 'q1', type: 'mcq', payload: { prompt: '2+2?', options: ['3', '4'], correct_index: 1, explanation: '4' } },
    { ...baseMeta, id: 'q2', slug: 'q2', type: 'true_false', payload: { prompt: 'Sky is blue?', correct: true, explanation: 'Yes' } },
    { ...baseMeta, id: 'q3', slug: 'q3', type: 'cloze', payload: { prompt: 'Fill', template: '{{0}} and {{1}}', blanks: ['A', 'B'], word_bank: ['B', 'A', 'C'], explanation: 'AB' } },
    { ...baseMeta, id: 'q4', slug: 'q4', type: 'match_pairs', payload: { prompt: 'Match', pairs: [{ left: '1', right: 'one' }, { left: '2', right: 'two' }], explanation: 'ok' } },
    { ...baseMeta, id: 'q5', slug: 'q5', type: 'order_steps', payload: { prompt: 'Order', steps: ['first', 'second'], explanation: 'ok' } },
    { ...baseMeta, id: 'q6', slug: 'q6', type: 'predict_output', payload: { prompt: 'Out?', code: 'print(1)', options: ['1', '2'], correct_index: 0, explanation: '1' } },
    { ...baseMeta, id: 'q7', slug: 'q7', type: 'spot_bug', unitTitle: 'Unit B', payload: { prompt: 'Bug?', code: 'int a = 1;\nint* p = nullptr;\n*p = 5;', buggy_line: 3, reasons: ['Null deref', 'Leak'], correct_reason_index: 0, explanation: 'Null deref' } },
  ];

  const answers = {
    q1: { kind: 'option', index: 1 },
    q2: { kind: 'bool', value: true },
    q3: { kind: 'cloze', slots: [1, 0], bank: ['B', 'A', 'C'] },
    q4: { kind: 'match', mapping: { 0: 0, 1: 1 }, rightOrder: [{ origIdx: 0, text: 'one' }, { origIdx: 1, text: 'two' }] },
    q5: { kind: 'order', selected: [1, 0], pool: [{ origIdx: 1, text: 'second' }, { origIdx: 0, text: 'first' }] },
    q6: { kind: 'option', index: 0 },
    q7: { kind: 'spot_bug', line: 3, reason: 1 }, // right line, wrong reason -> false
  };

  for (let i = 0; i < 6; i++) {
    assert.equal(mod.isAnswerComplete(qs[i], answers[qs[i].id]), true);
    assert.equal(mod.gradeQuestion(qs[i], answers[qs[i].id]), true, `question type ${qs[i].type} should grade true`);
  }
  assert.equal(mod.gradeQuestion(qs[6], answers.q7), false, 'spot_bug with wrong reason must fail');
  assert.equal(mod.gradeQuestion(qs[6], { kind: 'spot_bug', line: 3, reason: 0 }), true);

  const examResult = mod.gradeMockExam(qs, answers);
  assert.equal(examResult.correct, 6);
  assert.equal(examResult.total, 7);
  assert.equal(examResult.passed, true);
  assert.equal(examResult.byUnit[0].unitTitle, 'Unit B');
  assert.equal(examResult.byUnit[0].pct, 0);
  console.log('  ok  all 7 question types grading and mock exam unit breakdown');

  // 5. AI-chat JSON extraction, validation, round-trip export, and Markdown Study Guide export
  const sample = mod.createSampleBundle();
  const fenced = `Here is your JSON!\n\`\`\`json\n${JSON.stringify({ schema_version: 1, module: { ...sample.module, units: sample.units } }, null, 2)}\n\`\`\`\nGood luck!`;
  const val = mod.parseAndValidateStudyImport(fenced);
  assert.equal(val.ok, true, `sample import should validate: ${val.errors.join('; ')}`);
  assert.equal(val.stats.units, 1);
  assert.equal(val.stats.lessons, 1);
  assert.equal(val.stats.flashcards, 4);
  assert.equal(val.stats.questions, 5);

  const emptyMod = mod.createEmptyModule('mod-1', 'Empty');
  const merged1 = mod.mergeImportBundleIntoModule(emptyMod, val.bundle, 'replace');
  const originalCardId = merged1.units[0].lessons[0].flashcards[0].id;
  // Re-importing with matching slugs must preserve card & question IDs so SRS progress is retained!
  const merged2 = mod.mergeImportBundleIntoModule(merged1, val.bundle, 'merge');
  assert.equal(merged2.units[0].lessons[0].flashcards[0].id, originalCardId);

  const exportedJson = mod.exportModuleToJson(merged2);
  const revalidated = mod.parseAndValidateStudyImport(exportedJson);
  assert.equal(revalidated.ok, true);

  const mdGuide = mod.exportStudyGuideToMarkdown({ mod: merged2, includeFlashcards: true });
  assert.ok(mdGuide.includes('# DEMO-101: How Memory & Active Recall Work'));
  assert.ok(!mdGuide.includes('[['), 'Markdown export must strip [[term|info]] tooltip markup');
  assert.ok(mdGuide.includes('Quick Q&A Recap'));
  console.log('  ok  AI-chat JSON import, slug-preserving merge, JSON round-trip, and Markdown export');

  // 6. Rich rendering (Markdown, LaTeX MathML, code highlighting, tooltips, XSS sanitisation)
  const html = mod.renderRichHtml(
    '## Test\nInline $E=mc^2$ and [[RAII|Cleanup in destructor|class Guard {};]]\n```cpp\nint x = 42;\n```\n<script>alert(1)</script><img src=x onerror="alert(2)">'
  );
  assert.ok(html.includes('<math'), 'KaTeX should output native MathML');
  assert.ok(html.includes('study-tip-term') && html.includes('data-tip-term="RAII"'));
  assert.ok(html.includes('hljs-keyword') || html.includes('hljs-type'));
  assert.ok(!/<script/i.test(html), 'must strip <script> tags');
  assert.ok(!/onerror\s*=/i.test(html), 'must strip inline event handlers');
  console.log('  ok  rich Markdown, KaTeX MathML, syntax highlighting, tooltips, and XSS sanitisation');

  // 7. Chunked module storage, tombstones, personal progress persistence, downloadFile, and commands
  const env = createMockTaro();
  const patch1 = mod.buildModuleDocPatch(merged2, []);
  assert.ok(patch1.meta && Array.isArray(patch1.units));
  const lessonKey = mod.lessonDocKey(merged2.units[0].lessons[0].id);
  assert.ok(patch1[lessonKey], 'each lesson must be stored in its own l_<id> key');
  const parsedBack = mod.parseModuleFromDocData('mod-1', patch1, 'Fallback');
  assert.equal(parsedBack.units[0].lessons[0].flashcards.length, 4);

  // Removing a lesson emits an undefined tombstone for its stale l_<id> key
  const prunedMod = { ...merged2, units: [] };
  const patch2 = mod.buildModuleDocPatch(prunedMod, Object.keys(patch1));
  assert.equal(patch2[lessonKey], undefined);
  assert.ok(lessonKey in patch2, 'removed lesson key must be tombstoned with undefined');

  await mod.saveCurrentModuleDoc(env.taro, merged2, []);
  const batchRes = await mod.persistReviewBatch(env.taro, 'mod-1', {
    progressUpdates: { [originalCardId]: pGood1 },
    xpEarned: 15,
    answeredCount: 1,
    correctCount: 1,
    sessionCompleted: true,
    maxCombo: 1,
    dailyGoal: 50,
  });
  assert.equal(batchRes.profile.xp_total, 15);
  assert.ok(env.userStorage.has('p_mod-1'));
  assert.equal(env.userStorage.get('p_mod-1')[originalCardId].interval_days, 1);

  await mod.downloadOrCopyFile(env.taro, 'guide.md', mdGuide, 'text/markdown');
  assert.equal(env.downloads.length, 1);
  assert.equal(env.downloads[0].filename, 'guide.md');

  // Commands registration
  mod.initStudyPlugin(env.taro);
  assert.ok(env.commands.has('new_study_module'));
  assert.ok(env.commands.has('open_study_module'));
  const openRes = await env.commands.get('open_study_module')();
  assert.equal(openRes.created, true);
  assert.equal(env.opened.length, 1);

  // 8. Cross-module due review pool & per-module progress routing
  const modAItem = await env.taro.workspace.createItem({ kind: mod.STUDY_ITEM_KIND, title: 'Module A' });
  const modBItem = await env.taro.workspace.createItem({ kind: mod.STUDY_ITEM_KIND, title: 'Module B' });
  const modADoc = mod.mergeImportBundleIntoModule(mod.createEmptyModule(modAItem.id, 'Module A'), val.bundle, 'replace');
  const modBDoc = mod.mergeImportBundleIntoModule(mod.createEmptyModule(modBItem.id, 'Module B'), val.bundle, 'replace');
  await env.taro.workspace.pluginItems.setData(modAItem.id, mod.buildModuleDocPatch(modADoc));
  await env.taro.workspace.pluginItems.setData(modBItem.id, mod.buildModuleDocPatch(modBDoc));

  const duePool = await mod.loadWorkspaceDuePool(env.taro);
  assert.equal(duePool.dueQuestions.length, 10, '5 due questions from each of the 2 modules');
  assert.equal(duePool.dueFlashcards.length, 8, '4 due flashcards from each of the 2 modules');
  assert.ok(Object.keys(duePool.lessonNotesById).length >= 2, 'cross-module due pool should include lesson notes map');

  // 9. Multi-unit & tag filtering + lesson notes map
  const tags = mod.collectModuleTags(modADoc);
  assert.ok(tags.includes('memory') && tags.includes('spacing'));
  const filteredByTag = mod.collectModuleItems(modADoc, { tag: 'memory' });
  assert.equal(filteredByTag.flashcards.length, 1);
  assert.equal(filteredByTag.questions.length, 2);
  const notesMap = mod.collectLessonNotesMap(modADoc);
  assert.ok(notesMap[modADoc.units[0].lessons[0].id]?.summary_md?.includes('Active recall'));

  const qFromA = modADoc.units[0].lessons[0].questions[0];
  const qFromB = modBDoc.units[0].lessons[0].questions[0];
  await mod.persistCrossModuleReviewBatch(env.taro, {
    progressUpdates: {
      [qFromA.id]: mod.computeSm2Next(undefined, qFromA.id, 'question', 3, now),
      [qFromB.id]: mod.computeSm2Next(undefined, qFromB.id, 'question', 4, now),
    },
    moduleIdByItemId: duePool.moduleIdByItemId,
    fallbackModuleId: modAItem.id,
    xpEarned: 25,
    answeredCount: 2,
    correctCount: 2,
    sessionCompleted: true,
    maxCombo: 2,
    dailyGoal: 50,
  });
  assert.equal(env.userStorage.get(mod.progressStorageKey(modAItem.id))[qFromA.id].interval_days, 1);
  assert.equal(env.userStorage.get(mod.progressStorageKey(modBItem.id))[qFromB.id].interval_days, 3);
  console.log('  ok  chunked lesson storage, tombstones, per-user progress, downloadFile, commands, and cross-module due review');

  // 10. Independent track lesson mastery, Mastery Challenge promotion, and authored mastery config round-trip
  const testLesson = merged2.units[0].lessons[0];
  const quizOnlyProg = {};
  for (const q of testLesson.questions) {
    quizOnlyProg[q.id] = mod.computeMasteredProgress(undefined, q.id, 'question', now);
  }
  const quizOnlyStats = mod.getLessonMastery(testLesson, quizOnlyProg, now.getTime());
  assert.equal(quizOnlyStats.masteryPct, 100, 'mastering all questions should reach 100% even with untouched flashcards');
  assert.equal(quizOnlyStats.tier, 'crowned');

  const promotedBatch = mod.buildMasteryPromotionBatch([testLesson], {}, now);
  const promotedStats = mod.getLessonMastery(testLesson, promotedBatch, now.getTime());
  assert.equal(promotedStats.masteryPct, 100);
  assert.equal(promotedStats.tier, 'crowned');
  assert.equal(promotedBatch[testLesson.flashcards[0].id].mastery_score, 100);
  assert.equal(promotedBatch[testLesson.questions[0].id].mastery_score, 100);

  const authoredJson = JSON.stringify({
    schema_version: 1,
    module: {
      slug: 'authored-mastery',
      title: 'Authored Mastery',
      mastery: { pace: 'fast', reps_to_master: 2, allow_mastery_challenge: true, challenge_pass_pct: 80 },
      units: [
        {
          slug: 'u1',
          title: 'Unit 1',
          lessons: [
            {
              slug: 'l1',
              title: 'Lesson 1',
              mastery_reps: 3,
              flashcards: [],
              questions: [
                {
                  slug: 'q1',
                  type: 'true_false',
                  difficulty: 'hard',
                  mastery_reps: 4,
                  prompt: 'Hard question?',
                  correct: true,
                  explanation: 'Yes.',
                },
              ],
            },
          ],
        },
      ],
    },
  });
  const authoredVal = mod.parseAndValidateStudyImport(authoredJson);
  assert.equal(authoredVal.ok, true);
  assert.equal(authoredVal.bundle.module.mastery.pace, 'fast');
  assert.equal(authoredVal.bundle.module.mastery.challenge_pass_pct, 80);
  assert.equal(authoredVal.bundle.units[0].lessons[0].mastery_reps, 3);
  assert.equal(authoredVal.bundle.units[0].lessons[0].questions[0].mastery_reps, 4);

  const authoredMod = mod.mergeImportBundleIntoModule(mod.createEmptyModule('m-auth', 'Auth'), authoredVal.bundle, 'replace');
  const reExported = mod.parseAndValidateStudyImport(mod.exportModuleToJson(authoredMod));
  assert.equal(reExported.ok, true);
  assert.equal(reExported.bundle.module.mastery.pace, 'fast');
  assert.equal(reExported.bundle.units[0].lessons[0].mastery_reps, 3);
  assert.equal(reExported.bundle.units[0].lessons[0].questions[0].mastery_reps, 4);
  console.log('  ok  independent track mastery, Mastery Challenge promotion, and authored mastery config round-trip');

  // 11. All 8 new v2.0 question types + multi-line spot_bug grading
  const v2Qs = [
    { ...baseMeta, id: 'v1', slug: 'v1', type: 'multi_mcq', payload: { prompt: 'Pick UB', options: ['Null deref', 'Unsigned wrap', 'Dangling ref'], correct_indices: [0, 2], explanation: 'ok' } },
    { ...baseMeta, id: 'v2', slug: 'v2', type: 'short_answer', payload: { prompt: 'Move cast?', answers: ['std::move'], ignore_whitespace: true, explanation: 'ok' } },
    { ...baseMeta, id: 'v3', slug: 'v3', type: 'numeric', payload: { prompt: 'Offset?', expected: 16, tolerance: 0, unit: 'bytes', explanation: 'ok' } },
    { ...baseMeta, id: 'v4', slug: 'v4', type: 'parsons', payload: { prompt: 'Code', lines: [{ text: 'if (x) {', indent: 0 }, { text: 'return 1;', indent: 1 }, { text: '}', indent: 0 }], distractors: ['goto end;'], explanation: 'ok' } },
    { ...baseMeta, id: 'v5', slug: 'v5', type: 'trace_table', payload: { prompt: 'Trace', code: 'x=2;', columns: ['x'], rows: [{ label: 'S1', cells: { x: '2' } }], explanation: 'ok' } },
    { ...baseMeta, id: 'v6', slug: 'v6', type: 'classify', payload: { prompt: 'Sort', buckets: ['OK', 'UB'], items: [{ text: 'uint wrap', bucket: 0 }, { text: 'null deref', bucket: 1 }], explanation: 'ok' } },
    { ...baseMeta, id: 'v7', slug: 'v7', type: 'code_review', payload: { prompt: 'PR?', diff: '- int a;\n+ int a = 0;', options: ['Fixes uninit read', 'Breaks build'], correct_index: 0, explanation: 'ok' } },
    { ...baseMeta, id: 'v8', slug: 'v8', type: 'complexity', payload: { prompt: 'Big-O?', time_worst: 'O(log n)', space: 'O(1)', explanation: 'ok' } },
    { ...baseMeta, id: 'v9', slug: 'v9', type: 'spot_bug', payload: { prompt: 'Two leaks', code: 'a\nb\nc\nd', buggy_line: 1, buggy_lines: [1, 3], explanation: 'ok' } },
  ];
  const v2Ans = [
    { kind: 'multi_option', indices: [2, 0] },
    { kind: 'short_answer', text: 'STD::MOVE' },
    { kind: 'numeric', raw: '16' },
    { kind: 'parsons', selected: [{ poolIdx: 0, indent: 0 }, { poolIdx: 1, indent: 1 }, { poolIdx: 2, indent: 0 }], pool: [{ text: 'if (x) {' }, { text: 'return 1;' }, { text: '}' }] },
    { kind: 'trace_table', cells: { '0|x': '2' } },
    { kind: 'classify', placements: { 0: 0, 1: 1 } },
    { kind: 'option', index: 0 },
    { kind: 'complexity', time_worst: 'O(log n)', space: 'O(1)' },
    { kind: 'spot_bug', line: 1, lines: [1, 3], reason: null },
  ];
  v2Qs.forEach((q, i) => {
    assert.equal(mod.isAnswerComplete(q, v2Ans[i]), true, `${q.type} should be complete`);
    assert.equal(mod.gradeQuestion(q, v2Ans[i]), true, `${q.type} should grade true`);
  });
  assert.equal(mod.gradeQuestion(v2Qs[3], { ...v2Ans[3], selected: [{ poolIdx: 0, indent: 0 }, { poolIdx: 1, indent: 0 }, { poolIdx: 2, indent: 0 }] }), false, 'parsons with wrong indent must fail');

  // 12. FSRS-lite retention, decay, suspend/bury, leech, exam plan, interleave, cloze flashcards
  const oldCrowned = mod.computeMasteredProgress(undefined, testLesson.questions[0].id, 'question', new Date('2026-01-01T00:00:00Z'));
  const decayedRetention = mod.predictItemRetention(oldCrowned, new Date('2026-06-01T00:00:00Z').getTime());
  assert.ok(decayedRetention < 75, 'old mastered item should show decayed retention');
  assert.equal(mod.isItemDue({ ...pGood1, suspended: true }, now.getTime()), false, 'suspended item must not be due');
  assert.equal(mod.isItemLeech({ ...pAgain, lapses: 4, mastery_score: 40 }), true);

  const examMod = { ...merged2, exam_date: '2026-06-11', target_mastery_pct: 90 };
  const examPlan = mod.computeExamPlan(examMod, {}, now);
  assert.equal(examPlan.daysLeft, 10);
  assert.ok(examPlan.recommendedDailyItems >= 5);

  const clozeParsed = mod.parseFlashcardCloze('In std140, vec3 aligns to {{c1::16 bytes}}.');
  assert.equal(clozeParsed.hasCloze, true);
  assert.deepEqual(clozeParsed.blanks, ['16 bytes']);

  const interleaved = mod.interleaveByUnit([{ unitId: 'a' }, { unitId: 'a' }, { unitId: 'b' }, { unitId: 'b' }]);
  assert.deepEqual(interleaved.map((x) => x.unitId), ['a', 'b', 'a', 'b']);

  // 13. Coding & Graphics lab engines (IEEE 754, std140/std430 layout), rich code tabs/steppers, Markdown->Cards, Coding Sample
  const uboLayout = mod.computeStructLayout([{ name: 'intensity', type: 'int32 / float' }, { name: 'color', type: 'vec3' }], 'std140');
  assert.equal(uboLayout.fields[1].offset, 16, 'vec3 in std140 must align to byte offset 16');
  assert.equal(uboLayout.totalSize, 32, 'std140 struct size rounds up to 16-byte multiple');

  const nanInfo = mod.float32BitsToInfo(0x7fc00001);
  assert.equal(nanInfo.floatStr, 'NaN');
  const negZero = mod.float32BitsToInfo(0x80000000);
  assert.equal(negZero.floatStr, '-0.0');

  const codingSample = mod.createCodingSampleBundle();
  const codingJson = JSON.stringify({ schema_version: 1, module: { ...codingSample.module, units: codingSample.units } });
  const codingVal = mod.parseAndValidateStudyImport(codingJson);
  assert.equal(codingVal.ok, true, `coding sample should validate: ${codingVal.errors.join('; ')}`);

  const richCodeHtml = mod.renderRichHtml(codingSample.units[0].lessons[0].summary_md);
  assert.ok(richCodeHtml.includes('study-code-tabs'), 'tabs fenced block should render switchable tabs');
  assert.ok(richCodeHtml.includes('study-stepper-box'), 'stepper fenced block should render interactive stepper');

  const mdGen = mod.generateCardsFromMarkdown('- **RAII**: Tie cleanup to scope.\nIn std140, vec3 is {{c1::16 bytes}}.');
  assert.equal(mdGen.flashcards.length, 1);
  assert.equal(mdGen.clozeQuestions.length, 1);

  const diffPreview = mod.computeImportDiff(merged2, val.bundle);
  assert.equal(diffPreview.updatedUnits, 1);
  assert.equal(diffPreview.newUnits, 0);

  const analyticsAfter = await mod.recordStudyAnalyticsBatch(env.taro, {
    questionOutcomes: [{ type: 'trace_table', tags: ['cpp'], correct: true }],
    examRecord: { id: 'ex1', moduleId: 'mod-1', moduleTitle: 'Mod', date: now.toISOString(), correct: 8, total: 10, pct: 80, passed: true },
  });
  assert.equal(analyticsAfter.byType.trace_table.correct, 1);
  assert.equal(analyticsAfter.examHistory.length, 1);
  console.log('  ok  v2.0 question types, FSRS-lite retention, exam plan, std140/IEEE 754 labs, rich steppers/tabs, Markdown->Cards, and analytics');

  // 14. v2.1: bit_builder, code_cloze, kata, Anki 14-day forecast & maturity, Vulkan barrier validator, L1 cache AoS/SoA
  const qBit = { ...baseMeta, id: 'b1', slug: 'b1', type: 'bit_builder', payload: { prompt: 'Set bits', bits: 8, expected: 0b00001101, explanation: '13' } };
  assert.equal(mod.gradeQuestion(qBit, { kind: 'bit_builder', value: 13 }), true);
  assert.equal(mod.gradeQuestion(qBit, { kind: 'bit_builder', value: 12 }), false);

  const qCCloze = { ...baseMeta, id: 'cc1', slug: 'cc1', type: 'code_cloze', payload: { prompt: 'Fill', template: 'auto p = {{0}}<int>(5);', blanks: ['std::make_unique'], explanation: 'ok' } };
  assert.equal(mod.gradeQuestion(qCCloze, { kind: 'code_cloze', values: ['std::make_unique'] }), true);

  const qKata = { ...baseMeta, id: 'k1', slug: 'k1', type: 'kata', payload: { prompt: 'Write', reference: 'return a + b;', explanation: 'ok' } };
  assert.equal(mod.gradeQuestion(qKata, { kind: 'kata', code: 'return a+b;' }), true);

  const forecast = mod.computeReviewForecast(merged2, { [testLesson.questions[0].id]: pGood1 }, 14, now);
  assert.equal(forecast.length, 14);
  assert.equal(forecast[1].due, 1, '1-day interval item should appear in tomorrow bucket');
  const maturity = mod.computeMaturityBreakdown(merged2, { [testLesson.questions[0].id]: oldCrowned });
  assert.equal(maturity.mature, 1);

  const vkOk = mod.validateVulkanBarrier('upload_to_sample', {
    srcStage: 'TRANSFER',
    srcAccess: 'TRANSFER_WRITE',
    dstStage: 'FRAGMENT_SHADER',
    dstAccess: 'SHADER_SAMPLED_READ',
    oldLayout: 'TRANSFER_DST_OPTIMAL',
    newLayout: 'SHADER_READ_ONLY_OPTIMAL',
  });
  assert.equal(vkOk.ok, true);
  assert.equal(vkOk.optimal, true);

  const vkBad = mod.validateVulkanBarrier('upload_to_sample', {
    srcStage: 'NONE',
    srcAccess: 'NONE',
    dstStage: 'FRAGMENT_SHADER',
    dstAccess: 'NONE',
    oldLayout: 'UNDEFINED',
    newLayout: 'GENERAL',
  });
  assert.equal(vkBad.ok, false);

  const cacheSim = mod.simulateCacheAccess(64, 64, 12, 64);
  assert.equal(cacheSim.aosCacheLines, 64);
  assert.equal(cacheSim.soaCacheLines, 12);
  assert.ok(cacheSim.bandwidthRatio > 5);
  console.log('  ok  v2.1 bit_builder, code_cloze, kata, 14-day forecast, maturity breakdown, Vulkan barrier simulator, and L1 cache AoS/SoA');

  // 15. v2.2: vulkan_barrier & graph_traverse grading + offline mini SQL engine
  const qVk = {
    ...baseMeta,
    id: 'vk1',
    slug: 'vk1',
    type: 'vulkan_barrier',
    payload: {
      prompt: 'Upload -> Sample',
      is_image: true,
      expected_src_stage: ['TRANSFER'],
      expected_src_access: ['TRANSFER_WRITE'],
      expected_dst_stage: ['FRAGMENT_SHADER'],
      expected_dst_access: ['SHADER_SAMPLED_READ'],
      expected_old_layout: 'TRANSFER_DST_OPTIMAL',
      expected_new_layout: 'SHADER_READ_ONLY_OPTIMAL',
      explanation: 'ok',
    },
  };
  assert.equal(
    mod.gradeQuestion(qVk, {
      kind: 'vulkan_barrier',
      srcStage: 'TRANSFER',
      srcAccess: 'TRANSFER_WRITE',
      dstStage: 'FRAGMENT_SHADER',
      dstAccess: 'SHADER_SAMPLED_READ',
      oldLayout: 'TRANSFER_DST_OPTIMAL',
      newLayout: 'SHADER_READ_ONLY_OPTIMAL',
    }),
    true
  );
  assert.equal(
    mod.gradeQuestion(qVk, {
      kind: 'vulkan_barrier',
      srcStage: 'NONE',
      srcAccess: 'NONE',
      dstStage: 'FRAGMENT_SHADER',
      dstAccess: 'NONE',
      oldLayout: 'UNDEFINED',
      newLayout: 'GENERAL',
    }),
    false
  );

  const qGraph = {
    ...baseMeta,
    id: 'g1',
    slug: 'g1',
    type: 'graph_traverse',
    payload: {
      prompt: 'BFS from A',
      nodes: [{ id: 'A', x: 50, y: 50 }, { id: 'B', x: 100, y: 50 }, { id: 'C', x: 150, y: 50 }],
      edges: [['A', 'B'], ['B', 'C']],
      expected_order: ['A', 'B', 'C'],
      explanation: 'ok',
    },
  };
  assert.equal(mod.gradeQuestion(qGraph, { kind: 'graph_traverse', order: ['A', 'B', 'C'] }), true);
  assert.equal(mod.gradeQuestion(qGraph, { kind: 'graph_traverse', order: ['A', 'C', 'B'] }), false);

  const sqlRes = mod.runMiniSql("SELECT track, COUNT(*) AS n, AVG(gpa) AS avg_gpa FROM students GROUP BY track ORDER BY avg_gpa DESC");
  assert.equal(sqlRes.ok, true);
  assert.equal(sqlRes.rows[0].track, 'Compilers');
  const sqlJoin = mod.runMiniSql("SELECT name, score FROM students JOIN enrollments ON students.id = enrollments.student_id WHERE score >= 94 ORDER BY score DESC");
  assert.equal(sqlJoin.ok, true);
  assert.equal(sqlJoin.rows.length, 2);
  assert.equal(sqlJoin.rows[0].name, 'Linus');
  console.log('  ok  v2.2 vulkan_barrier & graph_traverse grading and offline mini SQL engine');

  // 16. v2.3: Kata line diff, TypeScript stripper, Assembly CPU simulator, and Git branching DAG
  const diffRows = mod.computeLineDiff('int a = 1;\nint b = 2;', 'int a = 1;\nint b = 3;');
  assert.ok(diffRows.some((r) => r.kind === 'del' && r.text.includes('2')));
  assert.ok(diffRows.some((r) => r.kind === 'add' && r.text.includes('3')));

  const strippedTs = mod.stripSimpleTypeScript('function solve(x: number, y: number): number { const s: number = x + y; return s; }');
  assert.ok(!strippedTs.includes(': number'));

  const cpu = mod.createCpuState('MOV RAX, 0\nMOV RCX, 5\nLOOP:\nADD RAX, RCX\nSUB RCX, 1\nCMP RCX, 0\nJG LOOP\nHLT');
  while (!cpu.halted) mod.stepCpu(cpu);
  assert.equal(cpu.regs.RAX, 15, 'sum 1..5 in assembly CPU simulator must equal 15');

  const git = mod.createGitState();
  assert.equal(mod.runGitCommand(git, 'git checkout -b feat').ok, true);
  assert.equal(mod.runGitCommand(git, 'git commit').ok, true);
  assert.equal(mod.runGitCommand(git, 'git checkout main').ok, true);
  assert.equal(mod.runGitCommand(git, 'git merge feat').ok, true);
  assert.equal(git.commits.length, 4);
  console.log('  ok  v2.3 Kata line diff, TS stripper, Assembly CPU simulator, and Git branching DAG');

  // 17. v2.4: Interactive 3D/2D visuals, vector_canvas, shader_challenge, and hotspot grading + import round-trip
  const qVec = {
    ...baseMeta,
    id: 'v1',
    slug: 'v1',
    type: 'vector_canvas',
    payload: { prompt: 'Reflect vector', mode: 'vector', expected: [2, 2], tolerance: 0.4, explanation: 'ok' },
  };
  assert.equal(mod.gradeQuestion(qVec, { kind: 'vector_canvas', point: [2.1, 1.9] }), true);
  assert.equal(mod.gradeQuestion(qVec, { kind: 'vector_canvas', point: [0, 2] }), false);

  const qHot = {
    ...baseMeta,
    id: 'h1',
    slug: 'h1',
    type: 'hotspot',
    payload: {
      prompt: 'Pick stage B',
      diagram: { kind: 'diagram2d', x_range: [0, 10], y_range: [0, 6] },
      regions: [{ id: 'a', x: 2, y: 3 }, { id: 'b', x: 7, y: 3 }],
      correct_ids: ['b'],
      explanation: 'ok',
    },
  };
  assert.equal(mod.gradeQuestion(qHot, { kind: 'hotspot', selectedIds: ['b'] }), true);
  assert.equal(mod.gradeQuestion(qHot, { kind: 'hotspot', selectedIds: ['a'] }), false);

  const cmpOk = mod.compareShaderSamples(
    [[0.5, 0.2, 0.8, 1], [1.0, 0.0, 0.0, 1]],
    [[0.52, 0.19, 0.78, 1], [0.98, 0.02, 0.0, 1]],
    0.08
  );
  assert.equal(cmpOk.ok, true);
  const cmpBad = mod.compareShaderSamples([[0.0, 0.0, 0.0, 1]], [[1.0, 1.0, 1.0, 1]], 0.08);
  assert.equal(cmpBad.ok, false);

  const diag = mod.buildDiagram2dSvgContent({
    kind: 'diagram2d',
    x_range: [-4, 4],
    y_range: [-4, 4],
    vectors: [{ to: [2, 3], label: 'v' }],
  });
  assert.ok(diag.svg.includes('<svg') && diag.svg.includes('polygon'));

  const v24CodingSample = mod.createCodingSampleBundle();
  const sampleJson = JSON.stringify({ schema_version: 1, module: { ...v24CodingSample.module, units: v24CodingSample.units } });
  const parsedSample = mod.parseAndValidateStudyImport(sampleJson);
  assert.equal(parsedSample.ok, true, `coding sample with 3D/vector visuals must validate: ${parsedSample.errors.join('; ')}`);
  assert.ok(
    parsedSample.bundle.units[0].lessons[0].questions.some((q) => q.payload.visual?.kind === 'scene3d'),
    'scene3d visual must round-trip through importer'
  );
  console.log('  ok  v2.4 interactive 3D/2D visuals, vector_canvas, shader_challenge, and hotspot');

  console.log('All Study plugin tests passed!');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
