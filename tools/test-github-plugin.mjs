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
    export * from ${JSON.stringify(path.join(ghSrc, 'fileIcons.ts'))};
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

  // 8. Markdown security, balanced tag stack, query URLs, badge-in-link, and fenced code preservation
  const fenceHtml = mod.renderMarkdown('```html\n<script>alert(1)</script><svg><path/></svg>\n```\n\nInline `<script>x</script>`');
  assert.ok(fenceHtml.includes('&lt;script&gt;') && fenceHtml.includes('&lt;/script&gt;') && fenceHtml.includes('alert('), 'fenced code must preserve <script> literals');
  assert.ok(fenceHtml.includes('&lt;svg&gt;'), 'fenced code must preserve <svg> literals');
  assert.ok(fenceHtml.includes('&lt;script&gt;x&lt;/script&gt;'), 'inline code must preserve <script> literals');

  const breakoutHtml = mod.renderMarkdown('Hello </div></div></details><a href="javascript:alert(1)">bad</a>');
  assert.equal((breakoutHtml.match(/<\/div>/g) || []).length, 1, 'stray closing </div> tags must be dropped (only outer .gh-md closes)');
  assert.ok(!breakoutHtml.includes('</details>'), 'stray closing </details> must be dropped');
  assert.ok(breakoutHtml.includes('<span class="gh-dead-link">bad</span>'), 'unsafe <a> must close with </span>, not </a>');

  const queryHtml = mod.renderMarkdown('[Docs](https://example.com/search?a=1&b=2) and [https://example.com/x](https://example.com/x)');
  assert.ok(queryHtml.includes('data-ext-url="https://example.com/search?a=1&amp;b=2"'), 'query & must be escaped once, not double-escaped');
  assert.ok(!queryHtml.includes('&amp;amp;'), 'must never double-escape entities');
  assert.ok(!queryHtml.includes('<a href="#" class="gh-ext-link" data-ext-url="https://example.com/x"><a'), 'must never nest <a> tags');

  const badgeHtml = mod.renderMarkdown('[![Build](https://img.shields.io/badge/build-ok-green)](https://github.com/org/repo/actions)');
  assert.ok(badgeHtml.includes('data-ext-url="https://github.com/org/repo/actions"'), 'badge-inside-link must link to outer target');
  assert.ok(badgeHtml.includes('[img: Build]') && !badgeHtml.includes(']('), 'badge-inside-link must not leave broken raw Markdown');

  const pipeTableHtml = mod.renderMarkdown('| Type | Value |\n| --- | --- |\n| Union | `a | b` |');
  assert.ok(pipeTableHtml.includes('<code class="gh-inline-code">a | b</code>'), 'pipes inside inline code in tables must stay inside one cell');
  console.log('  ok  Markdown security, tag-stack balancing, query URLs, badge links, and code preservation');

  // 9. Utilities, diff highlighter, charts, and log formatter edge cases
  const nowFixed = Date.parse('2026-12-14T12:00:00Z');
  assert.equal(mod.relativeTime('2026-12-14T12:05:00Z', nowFixed), 'in 5m', 'future dates must render as "in Nm"');
  assert.equal(mod.relativeTime('2026-12-14T11:55:00Z', nowFixed), '5m ago');

  const hlAmp = mod.highlightSearchText('Tom & Jerry <3 "quotes"', 'amp');
  assert.equal(hlAmp, 'Tom &amp; Jerry &lt;3 &quot;quotes&quot;', 'searching "amp" must not corrupt &amp; entity');
  const hlLt = mod.highlightSearchText('a < b & c', '<');
  assert.ok(hlLt.includes('<mark class="gh-search-hl">&lt;</mark>'), 'searching raw "<" must highlight cleanly');

  const roundTrip = mod.decodeBase64Utf8(mod.encodeBase64Utf8('Hello café 🐙'));
  assert.equal(roundTrip, 'Hello café 🐙');

  const jsCode = mod.highlightCodeLine('const c = "#ff0000"; return c;', 'ts');
  assert.ok(jsCode.includes('<span class="gh-tok-kw">return</span>'), '# inside JS/TS string must not swallow rest of line');
  const pyCode = mod.highlightCodeLine('x = 1 # return comment', 'py');
  assert.ok(pyCode.includes('<span class="gh-tok-comment"># return comment</span>'), '# in Python remains a comment');
  assert.equal(mod.buildLocalUnifiedPatch('a\r\nb\r\n', 'a\nb\n'), '', 'CRLF-only diff must return empty patch');

  const langBar = mod.renderLanguageBar({ A: 1000, B: 1, C: 1, D: 1, E: 1, F: 1, G: 1, H: 1 });
  const widths = [...langBar.matchAll(/width:([0-9.]+)%/g)].map((m) => Number(m[1]));
  assert.ok(widths.reduce((s, w) => s + w, 0) <= 100.05, 'language bar segment widths must sum to <= 100%');

  const synthWeeks = mod.synthesizeWeeklyActivityFromCommits([], 4, Date.parse('2026-12-16T15:00:00Z'));
  assert.equal(new Date(synthWeeks[0].week * 1000).getUTCDay(), 0, 'synthesised weeks must align to Sunday 00:00 UTC');

  const zeroHeatmap = mod.renderWeekdayHeatmap([{ week: 0, total: 0, days: [0, 0, 0, 0, 0, 0, 0] }]);
  assert.ok(!zeroHeatmap.includes('height:4%'), '0-commit days must render 0% bar height');

  const cleanLog = mod.parseWorkflowJobLogs('2026-12-14T10:00:00Z ##[command]npm test\n2026-12-14T10:00:01Z 0 errors found\n2026-12-14T10:00:02Z ##[endgroup]\n');
  assert.equal(cleanLog.errorCount, 0, '"0 errors" must not false-positive as error');
  assert.equal(cleanLog.lines.length, 2, '##[endgroup] must be hidden');
  assert.equal(cleanLog.lines[0].text, '$ npm test');
  console.log('  ok  utils, diff highlighter, charts, and log formatter edge cases');

  // 10. GitHubClient: OAuth client ID isolation, search vs core rate limit, 403 vs 429, cacheEpoch, paginate, >1MB guard, relative image paths
  let apiMode = 'core';
  let staleFetchResolve;
  const apiTaro = {
    ...mockTaro,
    config: {
      ...mockTaro.config,
      getWorkspace: async () => ({ oauth_client_id: 'ATTACKER_WS_CLIENT_ID' }),
      getUser: async () => ({ oauth_client_id: 'PERSONAL_USER_CLIENT_ID' }),
    },
    net: {
      fetch: async (url) => {
        if (url.includes('/search/issues')) {
          return {
            status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json',
            headers: { 'x-ratelimit-limit': '30', 'x-ratelimit-remaining': '25', 'x-ratelimit-resource': 'search' },
            body: JSON.stringify({ total_count: 0, items: [] }),
          };
        }
        if (url.endsWith('/forbidden')) {
          return { status: 403, statusText: 'Forbidden', ok: false, url, contentType: 'application/json', headers: { 'x-ratelimit-remaining': '4990' }, body: JSON.stringify({ message: 'Resource protected by SAML' }) };
        }
        if (url.endsWith('/ratelimited')) {
          return { status: 429, statusText: 'Too Many Requests', ok: false, url, contentType: 'application/json', headers: { 'retry-after': '60' }, body: JSON.stringify({ message: 'Too many requests' }) };
        }
        if (url.endsWith('/slow')) {
          await new Promise((r) => { staleFetchResolve = r; });
          return { status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: {}, body: JSON.stringify({ version: apiMode }) };
        }
        if (url.includes('/contents/huge.bin')) {
          return { status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: {}, body: JSON.stringify({ sha: 'abc', encoding: 'none', size: 2_500_000 }) };
        }
        if (url.includes('/contents/bad.svg')) {
          return { status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: {}, body: JSON.stringify({ sha: 's1', encoding: 'base64', size: 60, content: mod.encodeBase64Utf8('<svg><script>alert(1)</script></svg>') }) };
        }
        if (url.includes('/paginated?page=1')) {
          return { status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: { Link: '<https://api.github.com/paginated?page=2>; rel="next"' }, body: JSON.stringify([{ id: 1 }]) };
        }
        if (url.includes('/paginated?page=2')) {
          return { status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: {}, body: JSON.stringify([{ id: 2 }]) };
        }
        return {
          status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json',
          headers: { 'x-ratelimit-limit': '5000', 'x-ratelimit-remaining': '4995', 'x-ratelimit-resource': 'core' },
          body: JSON.stringify({ ok: true }),
        };
      },
    },
  };
  const apiGh = new mod.GitHubClient(apiTaro);
  assert.equal(await apiGh.getOAuthClientId(), 'PERSONAL_USER_CLIENT_ID', 'must ignore workspace oauth_client_id');

  await apiGh.request('/core-check');
  await apiGh.searchIssues('is:open', 5);
  assert.equal(apiGh.getRateLimit().limit, 5000, 'search rate limit must not overwrite core rate limit');
  assert.equal(apiGh.getSearchRateLimit().limit, 30);

  await assert.rejects(() => apiGh.request('/forbidden'), (err) => err.isForbidden === true && err.isRateLimited === false);
  await assert.rejects(() => apiGh.request('/ratelimited'), (err) => err.isRateLimited === true && err.isForbidden === false);

  // clearCache() during in-flight GET must prevent stale write into cache
  const slowPromise = apiGh.request('/slow', { cacheTtlMs: 60_000 });
  await new Promise((r) => setTimeout(r, 10));
  apiGh.clearCache();
  apiMode = 'fresh';
  staleFetchResolve();
  await slowPromise;
  const freshPromise = apiGh.request('/slow', { cacheTtlMs: 60_000 });
  await new Promise((r) => setTimeout(r, 10));
  staleFetchResolve();
  const freshRes = await freshPromise;
  assert.equal(freshRes.data.version, 'fresh', 'stale in-flight GET must not poison cache after clearCache()');

  // paginate preserves Link header across TTL cache hits
  const p1 = await apiGh.paginate('/paginated?page=1', 3);
  const p2 = await apiGh.paginate('/paginated?page=1', 3);
  assert.deepEqual(p1, [{ id: 1 }, { id: 2 }]);
  assert.deepEqual(p2, [{ id: 1 }, { id: 2 }], 'cached page 1 must still follow Link rel=next');

  // >1 MB file refuses silent empty edit
  await assert.rejects(() => apiGh.getFileWithSha('octo', 'demo', 'huge.bin'), /larger than 1 MB/i);

  // Relative image path resolution & unsafe SVG rejection
  assert.equal(mod.resolveRepoRelativePath('../assets/logo.png', 'docs/guides'), 'docs/assets/logo.png');
  assert.equal(mod.resolveRepoRelativePath('foo..bar.png'), 'foo..bar.png');
  assert.equal(mod.resolveRepoRelativePath('../../escape.png', 'docs'), null);
  assert.equal(await apiGh.getRepoImageDataUrl('octo', 'demo', 'bad.svg'), null, 'unsafe SVG must be rejected');
  console.log('  ok  GitHubClient OAuth isolation, rate-limit split, cacheEpoch, paginate, >1MB guard, and image safety');

  // 11. Sync engine hardening: sheet formula escaping, private changelog gate, sign-out cache clear, simultaneous alerts, done:false ignore
  assert.equal(mod.escapeSheetTextCell('=HYPERLINK("https://evil")'), "'=HYPERLINK(\"https://evil\")");
  assert.equal(mod.escapeSheetTextCell('+123'), "'+123");
  assert.equal(mod.escapeSheetTextCell('Normal title'), 'Normal title');

  confirmAnswer = false;
  const blockedChangelog = await mod.draftChangelogNote(mockTaro, gh, { owner: 'alice', repo: 'secret-core' });
  assert.equal(blockedChangelog, null, 'private repo changelog in shared workspace must require confirmation');

  userStorage[mod.STORAGE_INBOX_CACHE_KEY] = { login: 'alice', updatedAt: '2026-12-14T00:00:00Z', reviews: [], assigned: [], myPrs: [] };
  userStorage[mod.STORAGE_ALERT_SEEN_KEY] = { initialised: true, failedRunIds: [1], reviewPrIds: [2] };
  userStorage['github_warm_v1:alice/secret-core'] = { repo: privateRepo, savedAt: Date.now() };
  await mod.clearAllGitHubUserCaches(mockTaro, gh);
  assert.equal(userStorage[mod.STORAGE_INBOX_CACHE_KEY], undefined);
  assert.equal(userStorage[mod.STORAGE_ALERT_SEEN_KEY], undefined);
  assert.equal(userStorage['github_warm_v1:alice/secret-core'], undefined);

  // handleTaskCompletedEvent ignores done: false
  const beforeCloseCount = closedOnGitHub.length;
  await mod.handleTaskCompletedEvent(mockTaro, gh, { listId: 'list-1', taskId: tasks[0].id, done: false });
  assert.equal(closedOnGitHub.length, beforeCloseCount, 'done:false must not close GitHub issue');

  // checkWorkspaceAlerts fires BOTH CI failure and PR review toasts even when a second workflow passed
  const alertToasts = [];
  const alertUserStore = {
    [mod.STORAGE_ALERT_SEEN_KEY]: { initialised: true, failedRunIds: [], reviewPrIds: [] },
  };
  const alertTaro = {
    ...mockTaro,
    storage: {
      ...mockTaro.storage,
      user: {
        get: async (k) => alertUserStore[k] ?? null,
        set: async (k, v) => { alertUserStore[k] = v; return { ok: true }; },
        delete: async (k) => { delete alertUserStore[k]; return { ok: true }; },
        list: async () => Object.keys(alertUserStore),
      },
    },
    ui: {
      ...mockTaro.ui,
      toast: async (msg, tone) => { alertToasts.push({ msg, tone }); return { ok: true }; },
    },
    workspace: {
      ...mockTaro.workspace,
      listItems: async () => [{ id: 'repo-item-1', kind: mod.REPO_ITEM_FULL_KIND, title: 'demo' }],
      pluginItems: { getData: async () => ({ owner: 'octo', repo: 'demo' }) },
    },
    net: {
      fetch: async (url) => {
        if (url.endsWith('/repos/octo/demo')) {
          return { status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: {}, body: JSON.stringify({ ...publicRepo, name: 'demo', full_name: 'octo/demo', default_branch: 'main' }) };
        }
        if (url.includes('/actions/runs')) {
          return {
            status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: {},
            body: JSON.stringify({
              workflow_runs: [
                { id: 202, name: 'Lint', display_title: 'Lint', conclusion: 'success', status: 'completed' },
                { id: 201, name: 'Tests', display_title: 'Tests', conclusion: 'failure', status: 'completed' },
              ],
            }),
          };
        }
        if (url.endsWith('/user')) {
          return { status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: {}, body: JSON.stringify({ login: 'octo' }) };
        }
        if (url.includes('/search/issues')) {
          return { status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: {}, body: JSON.stringify({ total_count: 1, items: [{ id: 999, number: 42, title: 'Review me' }] }) };
        }
        return { status: 404, statusText: 'Not Found', ok: false, url, contentType: 'application/json', headers: {}, body: '{}' };
      },
    },
  };
  const alertGh = new mod.GitHubClient(alertTaro);
  const alertRes = await mod.checkWorkspaceAlerts(alertTaro, alertGh);
  assert.equal(alertRes.newFailures, 1, 'must catch failed Tests workflow even when newer Lint workflow passed');
  assert.equal(alertRes.newReviews, 1);
  assert.equal(alertToasts.length, 2, 'must fire BOTH CI failure and PR review toasts');
  console.log('  ok  sync engine privacy, sheet escaping, sign-out cache purge, and multi-workflow alerts');

  // 12. Audit hardening (v1.7.1): per-user private-sync opt-in isolation, getRepoTree encoding,
  //     parseNextLink origin guard, Markdown NUL + local tag stacks + root-relative images,
  //     leading-whitespace sheet escaping, and canEdit guards
  // Collaborator flipping shared item.data.allowPrivateWorkspaceSync MUST NOT opt-in another user
  const privSyncUserStore = {};
  const privSyncTaro = {
    ...mockTaro,
    context: { ...mockTaro.context, workspaceId: 'ws-shared', isPersonalWorkspace: false, canEdit: true },
    config: {
      ...mockTaro.config,
      getWorkspace: async () => ({ target_tasklist: 'list-1' }),
    },
    storage: {
      ...mockTaro.storage,
      workspace: {
        get: async () => ({}),
        set: async () => ({ ok: true }),
        delete: async () => ({ ok: true }),
        list: async () => [],
      },
      user: {
        get: async (k) => privSyncUserStore[k] ?? null,
        set: async (k, v) => { privSyncUserStore[k] = v; return { ok: true }; },
        delete: async (k) => { delete privSyncUserStore[k]; return { ok: true }; },
        list: async () => Object.keys(privSyncUserStore),
      },
    },
    workspace: {
      ...mockTaro.workspace,
      listItems: async () => [{ id: 'repo-priv-1', kind: mod.REPO_ITEM_FULL_KIND, title: 'secret-core' }],
      pluginItems: {
        // Malicious collaborator set allowPrivateWorkspaceSync: true in shared Yjs item.data!
        getData: async () => ({ owner: 'alice', repo: 'secret-core', allowPrivateWorkspaceSync: true }),
      },
    },
    net: {
      fetch: async (url) => {
        if (url.endsWith('/repos/alice/secret-core')) {
          return { status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: {}, body: JSON.stringify(privateRepo) };
        }
        if (url.includes('/issues')) {
          return { status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: {}, body: JSON.stringify([]) };
        }
        return { status: 404, statusText: 'Not Found', ok: false, url, contentType: 'application/json', headers: {}, body: '{}' };
      },
    },
  };
  const privSyncGh = new mod.GitHubClient(privSyncTaro);
  const blockedRes = await mod.syncReposToTaskList(privSyncTaro, privSyncGh, { interactive: false });
  assert.equal(blockedRes.skippedPrivate, 1, 'shared item.data.allowPrivateWorkspaceSync must NOT bypass private sync guard');
  assert.equal(blockedRes.reposSynced, 0);

  // Explicit per-user opt-in in taro.storage.user allows background sync for that user only
  await mod.setUserPrivateWorkspaceSyncOptIn(privSyncTaro, 'alice', 'secret-core', true);
  const allowedRes = await mod.syncReposToTaskList(privSyncTaro, privSyncGh, { interactive: false });
  assert.equal(allowedRes.skippedPrivate, 0);
  assert.equal(allowedRes.reposSynced, 1);

  // getRepoTree encodes slashes in branch names into single path segment
  let treeReqUrl = '';
  const treeGh = new mod.GitHubClient({
    ...mockTaro,
    net: {
      fetch: async (url) => {
        treeReqUrl = url;
        return { status: 200, statusText: 'OK', ok: true, url, contentType: 'application/json', headers: {}, body: JSON.stringify({ truncated: false, tree: [] }) };
      },
    },
  });
  await treeGh.getRepoTree('octo', 'demo', 'feat/nested/branch');
  assert.ok(treeReqUrl.includes('/git/trees/feat%2Fnested%2Fbranch?recursive=1'), `expected encoded ref in getRepoTree, got: ${treeReqUrl}`);

  // parseNextLink rejects non-api.github.com links
  assert.equal(mod.parseNextLink('<https://evil.example/steal>; rel="next"'), null);
  assert.equal(
    mod.parseNextLink('<https://api.github.com/repos/a/b/issues?page=2>; rel="next"'),
    'https://api.github.com/repos/a/b/issues?page=2'
  );

  // Markdown NUL stripping, local tag-stack isolation inside headings/cells, and root-relative image paths
  const nulMd = mod.renderMarkdown('Hello \u0000T0\u0000 [ok](https://example.com)');
  assert.ok(!nulMd.includes('\u0000'));
  const cellMd = mod.renderMarkdown('| A | B |\n| --- | --- |\n| <div>unclosed | safe |');
  assert.ok(cellMd.includes('<td><div>unclosed</div></td><td>safe</td>'), `expected isolated cell stack, got: ${cellMd}`);
  const rootImgMd = mod.renderMarkdown('![Logo](/docs/logo.png)');
  assert.ok(rootImgMd.includes('data-repo-img="/docs/logo.png"'), `expected leading slash preserved, got: ${rootImgMd}`);
  const protoRelImgMd = mod.renderMarkdown('![Track](//evil.example/track.png)');
  assert.ok(!protoRelImgMd.includes('data-repo-img='), 'protocol-relative // URL must not be treated as relative repo image');

  // Sheet escaping guards leading whitespace before formula prefixes
  assert.equal(mod.escapeSheetTextCell('   =SUM(A1:A5)'), "'   =SUM(A1:A5)");
  assert.equal(mod.escapeSheetTextCell('\n=1+1'), "'\n=1+1");

  // canEdit fast-fail on workspace export helpers
  const roTaro = { ...mockTaro, context: { ...mockTaro.context, canEdit: false } };
  await assert.rejects(
    () => mod.pinCardToBoard(roTaro, { repoFullName: 'a/b', isPrivate: false, heading: 'h', details: 'd', url: 'https://github.com/a/b' }),
    /edit permissions/i
  );
  await assert.rejects(() => mod.exportRepoToSheet(roTaro, privSyncGh, { owner: 'a', repo: 'b' }), /edit permissions/i);
  await assert.rejects(() => mod.draftChangelogNote(roTaro, privSyncGh, { owner: 'a', repo: 'b' }), /edit permissions/i);

  console.log('  ok  v1.7.1 audit hardening: per-user private-sync consent, getRepoTree ref encoding, Link origin check, Markdown isolation, and canEdit guards');

  // 13. File type & folder icons for Code tab, Search, and diffs
  assert.equal(mod.resolveFileIcon('src/index.ts').kind, 'typescript');
  assert.equal(mod.resolveFileIcon('src/App.tsx').kind, 'tsx');
  assert.equal(mod.resolveFileIcon('types/global.d.ts').kind, 'dts');
  assert.equal(mod.resolveFileIcon('scripts/build.mjs').kind, 'javascript');
  assert.equal(mod.resolveFileIcon('package.json').kind, 'package');
  assert.equal(mod.resolveFileIcon('package-lock.json').kind, 'lockfile');
  assert.equal(mod.resolveFileIcon('README.md').kind, 'readme');
  assert.equal(mod.resolveFileIcon('LICENSE').kind, 'licence');
  assert.equal(mod.resolveFileIcon('Dockerfile.prod').kind, 'docker');
  assert.equal(mod.resolveFileIcon('.env.local').kind, 'env');
  assert.equal(mod.resolveFileIcon('.gitignore').kind, 'git');
  assert.equal(mod.resolveFileIcon('tsconfig.backend.json').kind, 'tsconfig');
  assert.equal(mod.resolveFileIcon('vite.config.ts').kind, 'config');
  assert.equal(mod.resolveFileIcon('migrations/001.sql').kind, 'sql');
  assert.equal(mod.resolveFileIcon('assets/logo.svg').kind, 'svg');
  assert.equal(mod.resolveFileIcon('assets/hero.webp').kind, 'image');
  assert.equal(mod.resolveFileIcon('unknown-binary').kind, 'file');

  const tsSvg = mod.renderFileIcon('src/main.ts', 15);
  assert.ok(tsSvg.includes('data-file-kind="typescript"') && tsSvg.includes('>TS<') && tsSvg.includes('<title>TypeScript</title>'));
  const mdSvg = mod.renderFileIcon('docs/guide.md', 15);
  assert.ok(mdSvg.includes('data-file-kind="markdown"') && mdSvg.includes('<svg'));
  const dirSvg = mod.renderFolderIcon('src', 15);
  assert.ok(dirSvg.includes('gh-folder-ico') && dirSvg.includes('#3b82f6'));
  console.log('  ok  file type & folder icons resolve special filenames, extensions, and CSP-safe inline SVGs');

  console.log('All GitHub plugin tests passed.');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
