#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const ghSrc = path.join(root, 'plugins', 'github', 'src');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'taro-github-test-'));

async function loadTsBundle() {
  const entry = path.join(tmp, 'harness.ts');
  const outfile = path.join(tmp, 'harness.mjs');
  fs.writeFileSync(
    entry,
    `
    export * from ${JSON.stringify(path.join(ghSrc, 'utils.ts'))};
    export * from ${JSON.stringify(path.join(ghSrc, 'privacy.ts'))};
    export * from ${JSON.stringify(path.join(ghSrc, 'gitGraph.ts'))};
    export * from ${JSON.stringify(path.join(ghSrc, 'diffHighlight.ts'))};
    export * from ${JSON.stringify(path.join(ghSrc, 'markdown.ts'))};
    export * from ${JSON.stringify(path.join(ghSrc, 'charts.ts'))};
    export * from ${JSON.stringify(path.join(ghSrc, 'logFormat.ts'))};
    export * from ${JSON.stringify(path.join(ghSrc, 'githubApi.ts'))};
    export * from ${JSON.stringify(path.join(ghSrc, 'sync.ts'))};
    `,
    'utf8'
  );
  await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    target: 'es2020',
    outfile,
  });
  return import(pathToFileURL(outfile).href);
}

try {
  const mod = await loadTsBundle();

  // 1. Repo spec parsing & priority mapping
  assert.deepEqual(mod.parseRepoSpec('W1ll-Gale/Taro'), { owner: 'W1ll-Gale', repo: 'Taro' });
  assert.deepEqual(mod.parseRepoSpec('https://github.com/W1ll-Gale/Taro-Plugins.git'), {
    owner: 'W1ll-Gale',
    repo: 'Taro-Plugins',
  });
  assert.equal(mod.parseRepoSpec('not-valid'), null);
  const rules = mod.parsePriorityRules('p0:urgent,bug:medium,low:low');
  assert.equal(mod.resolveIssuePriority([{ name: 'bug' }, { name: 'P0' }], rules), 'urgent');
  assert.equal(mod.resolveIssuePriority([{ name: 'docs' }], rules), 'none');
  console.log('  ok  parseRepoSpec and priority label mapping');

  // 2. Shared workspace privacy boundary for private repos
  const privateRepo = {
    id: 1,
    name: 'secret-core',
    full_name: 'alice/secret-core',
    private: true,
    archived: false,
    fork: false,
    description: 'TOP SECRET LAUNCH PLAN',
    html_url: 'https://github.com/alice/secret-core',
    clone_url: 'https://github.com/alice/secret-core.git',
    default_branch: 'main',
    language: 'TypeScript',
    stargazers_count: 99,
    forks_count: 1,
    watchers_count: 1,
    open_issues_count: 42,
    size: 500,
    pushed_at: '2026-12-14T00:00:00Z',
    updated_at: '2026-12-14T00:00:00Z',
    created_at: '2026-01-01T00:00:00Z',
    owner: { login: 'alice' },
  };
  const secretIssues = [{ id: 10, number: 7, title: 'Fix secret billing bug', labels: [], state: 'open' }];
  const secretCommits = [{ sha: 'abcdef1234567', commit: { message: 'Add secret payroll formula', author: { name: 'Alice', date: '2026-12-14T00:00:00Z' } }, parents: [] }];

  const sharedPatch = mod.buildSafeItemConfigPatch(privateRepo, false);
  assert.equal(sharedPatch.isPrivateHint, true);
  assert.equal(sharedPatch.publicSnapshot, null, 'private repo must not cache snapshot in shared workspace');

  const sharedSummary = mod.buildSafeItemSummary(privateRepo, false, 5);
  assert.ok(!sharedSummary.includes('TOP SECRET'), 'shared summary must not leak private description');
  assert.ok(!sharedSummary.includes('42'), 'shared summary must not leak private issue counts');
  assert.ok(sharedSummary.includes('Private GitHub repository'));

  const sharedSearch = mod.buildSafeItemSearchText(privateRepo, false, secretIssues, secretCommits);
  assert.ok(!sharedSearch.includes('secret billing'), 'shared search text must never include private issue titles');
  assert.ok(!sharedSearch.includes('payroll'), 'shared search text must never include private commit subjects');
  assert.ok(sharedSearch.includes('alice/secret-core'));

  // Personal workspace MAY index the user's own private repo
  const personalSearch = mod.buildSafeItemSearchText(privateRepo, true, secretIssues, secretCommits);
  assert.ok(personalSearch.includes('Fix secret billing bug'));
  assert.ok(personalSearch.includes('Add secret payroll formula'));

  // Public repo in shared workspace MAY store public snapshot & search text
  const publicRepo = { ...privateRepo, private: false, full_name: 'alice/open-lib', name: 'open-lib' };
  assert.ok(mod.buildSafeItemConfigPatch(publicRepo, false).publicSnapshot !== null);
  assert.ok(mod.buildSafeItemSearchText(publicRepo, false, secretIssues, secretCommits).includes('Fix secret billing bug'));
  console.log('  ok  private-repo shared-workspace privacy isolation verified');

  // 3. Multi-branch DAG commit merger and SVG metro-rail graph layout
  const c1 = { sha: '1111111', html_url: '', commit: { message: 'Initial commit', author: { name: 'A', date: '2026-12-01T10:00:00Z' } }, parents: [] };
  const c2 = { sha: '2222222', html_url: '', commit: { message: 'Main work', author: { name: 'A', date: '2026-12-02T10:00:00Z' } }, parents: [{ sha: '1111111' }] };
  const c3 = { sha: '3333333', html_url: '', commit: { message: 'Feature commit', author: { name: 'B', date: '2026-12-02T12:00:00Z' } }, parents: [{ sha: '1111111' }] };
  const c4 = { sha: '4444444', html_url: '', commit: { message: 'Merge feature into main', author: { name: 'A', date: '2026-12-03T10:00:00Z' } }, parents: [{ sha: '2222222' }, { sha: '3333333' }] };

  const merged = mod.mergeBranchCommits([[c4, c2, c1], [c3, c1]]);
  assert.equal(merged.length, 4);
  assert.equal(merged[0].sha, '4444444');
  assert.equal(merged[3].sha, '1111111');

  const rows = mod.buildGitGraph(
    merged,
    [
      { name: 'main', protected: true, commit: { sha: '4444444' } },
      { name: 'feat/x', protected: false, commit: { sha: '3333333' } },
    ],
    [{ name: 'v1.0.0', commit: { sha: '4444444' } }],
    'main'
  );
  assert.equal(rows.length, 4);
  assert.equal(rows[0].isMerge, true);
  assert.ok(rows[0].refs.some((r) => r.kind === 'head' && r.name === 'main'));
  assert.ok(rows[0].refs.some((r) => r.kind === 'tag' && r.name === 'v1.0.0'));
  assert.ok(rows.some((r) => r.commit.sha === '3333333' && r.refs.some((x) => x.name === 'feat/x')));
  const svg = mod.renderGraphRowSvg(rows[0]);
  assert.ok(svg.includes('<svg') && svg.includes('<circle') && svg.includes('<path'));
  console.log('  ok  multi-branch commit DAG merger and SVG graph renderer');

  // 4. Unified diff parser & XSS/CSP-safe Markdown renderer
  const samplePatch = '@@ -10,3 +10,4 @@\n const a = 1;\n-const b = 2;\n+const b = 3;\n+const c = 4;';
  const parsedPatch = mod.parseUnifiedPatch(samplePatch);
  assert.equal(parsedPatch[0].kind, 'hunk');
  assert.equal(parsedPatch[1].oldLine, 10);
  assert.equal(parsedPatch[2].kind, 'del');
  assert.equal(parsedPatch[3].kind, 'add');
  assert.equal(parsedPatch[4].newLine, 12);

  const splitHtml = mod.renderSplitDiffHtml(samplePatch, 'app.ts');
  assert.ok(splitHtml.includes('gh-diff-split'), 'split diff renderer must output side-by-side table');
  assert.ok(splitHtml.includes('gh-diff-del') && splitHtml.includes('gh-diff-add'), 'split diff must pair deletions and additions');

  const localPatch = mod.buildLocalUnifiedPatch('a\nb\nc\nd', 'a\nb2\nc\nd\ne');
  assert.ok(localPatch.includes('-b') && localPatch.includes('+b2') && localPatch.includes('+e'), 'buildLocalUnifiedPatch must emit valid unified diff');

  const mdHtml = mod.renderMarkdown('<p align="center">\n  <img src="public/pwa-192x192.png" width="96" alt="Taro">\n</p>\n<h1 align="center">Taro</h1>\n\n<script>alert(1)</script>\n\n- [x] Done\n- [ ] Todo\n\n![Logo](https://example.com/logo.png)\n\n[Bad](javascript:alert(2))');
  assert.ok(!mdHtml.includes('<script>'), 'raw script tags must be escaped/stripped');
  assert.ok(!mdHtml.includes('<img'), 'remote/raw img tags must not be emitted directly under CSP');
  assert.ok(!mdHtml.includes('javascript:alert'), 'javascript: URLs must be stripped');
  assert.ok(mdHtml.includes('<p class="gh-align-center">'), 'multi-line <p align="center"> must stay wrapped in one centered <p>');
  assert.ok(!mdHtml.includes('<p class="gh-align-center"><p'), 'must not nest <p> inside <p align="center">');
  assert.ok(mdHtml.includes('data-repo-img="public/pwa-192x192.png"'), 'relative repo images should emit hydration placeholder');
  assert.ok(mdHtml.includes('data-img-width="96"'), 'HTML img width attribute should be preserved');
  assert.ok(mdHtml.includes('[img: Logo]') && mdHtml.includes('is-done'));
  console.log('  ok  unified diff parser and CSP/XSS-safe Markdown + HTML renderer');

  // 5. ETag caching, idempotent task sync, private-repo confirmation guard, and close-on-complete
  const wsStorage = {};
  const userStorage = {};
  const tasks = [];
  const sections = [];
  const closedOnGitHub = [];
  let confirmCalls = 0;
  let confirmAnswer = false;
  let etagHits = 0;

  const mockTaro = {
    context: { isPersonalWorkspace: false, canEdit: true },
    config: {
      getWorkspace: async () => ({
        target_tasklist: 'list-1',
        sync_section_mode: 'repo',
        sync_include_prs: false,
        close_on_complete: true,
        priority_labels: 'p0:urgent,bug:medium',
      }),
      getUser: async () => ({}),
      hasSecret: async () => true,
    },
    storage: {
      workspace: {
        get: async (k) => wsStorage[k] ?? null,
        set: async (k, v) => { wsStorage[k] = v; return { ok: true }; },
        delete: async (k) => { delete wsStorage[k]; return { ok: true }; },
        list: async () => Object.keys(wsStorage),
      },
      user: {
        get: async (k) => userStorage[k] ?? null,
        set: async (k, v) => { userStorage[k] = v; return { ok: true }; },
        delete: async (k) => { delete userStorage[k]; return { ok: true }; },
        list: async () => Object.keys(userStorage),
      },
    },
    ui: {
      toast: async () => ({ ok: true }),
      confirm: async () => { confirmCalls++; return confirmAnswer; },
      openItem: async () => ({ ok: true }),
      openExternal: async () => ({ ok: true, url: '' }),
    },
    workspace: {
      listItems: async () => [],
      tasks: {
        listSections: async () => sections,
        addSection: async (_l, name) => { const s = { id: `sec-${sections.length + 1}`, name }; sections.push(s); return s; },
        add: async (_l, inp) => { const t = { id: `t-${tasks.length + 1}`, ...inp, done: false }; tasks.push(t); return { id: t.id }; },
        update: async (_l, id, patch) => { const t = tasks.find((x) => x.id === id); if (t) Object.assign(t, patch); return { ok: true }; },
        complete: async (_l, id, done) => { const t = tasks.find((x) => x.id === id); if (t) t.done = Boolean(done); return { ok: true, done: Boolean(done) }; },
      },
    },
    net: {
      fetch: async (url, opts) => {
        if (url.endsWith('/repos/alice/secret-core')) {
          if (opts?.headers?.['If-None-Match'] === '"etag-secret"') {
            etagHits++;
            return { status: 304, statusText: 'Not Modified', ok: false, url, contentType: '', headers: { 'x-ratelimit-remaining': '4999', 'x-ratelimit-limit': '5000' }, body: '' };
          }
          return { status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: { etag: '"etag-secret"', 'x-ratelimit-remaining': '4999', 'x-ratelimit-limit': '5000' }, body: JSON.stringify(privateRepo) };
        }
        if (url.includes('/repos/alice/secret-core/issues?')) {
          return {
            status: 200,
            statusText: 'OK',
            ok: true,
            url,
            contentType: 'application/json',
            headers: {},
            body: JSON.stringify([
              {
                id: 101,
                number: 12,
                title: 'Fix sync bug',
                body: 'Details here',
                state: 'open',
                html_url: 'https://github.com/alice/secret-core/issues/12',
                labels: [{ name: 'bug', color: 'd73a4a' }],
                milestone: { number: 1, title: 'v1', due_on: '2026-12-30T00:00:00Z' },
                updated_at: '2026-12-14T00:00:00Z',
                created_at: '2026-12-13T00:00:00Z',
                comments: 0,
              },
            ]),
          };
        }
        if (opts?.method === 'PATCH' && url.endsWith('/repos/alice/secret-core/issues/12')) {
          closedOnGitHub.push(JSON.parse(opts.body));
          return { status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: {}, body: JSON.stringify({ number: 12, state: 'closed' }) };
        }
        return { status: 404, statusText: 'Not Found', ok: false, url, contentType: 'application/json', headers: {}, body: '{}' };
      },
    },
  };

  const gh = new mod.GitHubClient(mockTaro);

  // Verify ETag 304 caching + expireTtl revalidation + rate-limit tracking
  await gh.getRepo('alice', 'secret-core');
  assert.equal(gh.getRateLimit().remaining, 4999);
  gh.expireTtl();
  await gh.getRepo('alice', 'secret-core');
  assert.equal(etagHits, 1, 'expireTtl should revalidate with If-None-Match and reuse 304 cache');

  // Shared workspace private repo guard: declined confirmation skips sync cleanly
  confirmAnswer = false;
  const skippedRes = await mod.syncReposToTaskList(mockTaro, gh, {
    onlyRepo: { owner: 'alice', repo: 'secret-core' },
    interactive: true,
  });
  assert.equal(confirmCalls, 1);
  assert.equal(skippedRes.skippedPrivate, 1);
  assert.equal(tasks.length, 0);

  // Confirmed sync creates task with section, priority, due date, and label colour
  confirmAnswer = true;
  const firstSync = await mod.syncReposToTaskList(mockTaro, gh, {
    onlyRepo: { owner: 'alice', repo: 'secret-core' },
    interactive: true,
  });
  assert.equal(firstSync.created, 1);
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].priority, 'medium');
  assert.equal(tasks[0].dueDate, '2026-12-30');
  assert.equal(tasks[0].labels[0].color, '#d73a4a');

  // Second sync updates idempotently without creating duplicates
  const secondSync = await mod.syncReposToTaskList(mockTaro, gh, {
    onlyRepo: { owner: 'alice', repo: 'secret-core' },
    interactive: true,
  });
  assert.equal(secondSync.created, 0);
  assert.equal(secondSync.updated, 1);
  assert.equal(tasks.length, 1);

  // Completing the synced task closes the linked GitHub issue when close_on_complete is true
  await mod.handleTaskCompletedEvent(mockTaro, gh, { listId: 'list-1', taskId: tasks[0].id });
  assert.deepEqual(closedOnGitHub, [{ state: 'closed' }]);
  console.log('  ok  ETag 304 caching, private-repo sync guard, idempotent task sync, and close-on-complete');

  // 6. Actions log ANSI stripping, error classification, and code search line lookup
  const rawLog = [
    '2026-12-14T14:38:26.450Z ##[group]Run npm test',
    '2026-12-14T14:38:26.900Z \u001b[32mPASS\u001b[0m scripts/test-a.ts',
    '2026-12-14T14:38:27.174Z \u001b[31mFAIL\u001b[0m scripts/test-b.ts',
    '2026-12-14T14:38:27.209Z AssertionError [ERR_ASSERTION]: mismatch',
  ].join('\n');
  const parsedLog = mod.parseWorkflowJobLogs(rawLog);
  assert.equal(parsedLog.totalLines, 4);
  assert.equal(parsedLog.lines[0].level, 'group');
  assert.equal(parsedLog.lines[1].text, 'PASS scripts/test-a.ts');
  assert.equal(parsedLog.errorCount, 2);
  assert.equal(parsedLog.firstErrorLineNo, 3);
  assert.equal(mod.findFirstMatchingLine('line1\nconst target = 42;\nline3', 'target'), 2);
  console.log('  ok  Actions job log ANSI stripping, error highlighting, and search line finder');

  // 7. In-flight GET request deduplication
  let dedupCalls = 0;
  const dedupTaro = {
    ...mockTaro,
    net: {
      fetch: async (url) => {
        dedupCalls++;
        await new Promise((r) => setTimeout(r, 15));
        return { status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: {}, body: JSON.stringify({ ok: true }) };
      },
    },
  };
  const dedupGh = new mod.GitHubClient(dedupTaro);
  await Promise.all([
    dedupGh.request('/repos/octo/demo', { cacheTtlMs: 30_000 }),
    dedupGh.request('/repos/octo/demo', { cacheTtlMs: 30_000 }),
    dedupGh.request('/repos/octo/demo', { cacheTtlMs: 30_000 }),
  ]);
  assert.equal(dedupCalls, 1, 'concurrent identical GET calls must coalesce into one fetch');
  console.log('  ok  in-flight GET request deduplication');

  console.log('All GitHub plugin tests passed.');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
