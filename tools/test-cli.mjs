#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  canonicalJson,
  hashBundle,
  parseFlags,
  readPluginDir,
  resolveInsideDir,
  sanitizeSvgText,
  validateManifest,
} from './cli.mjs';
import { renderInline, rewriteDocLink } from './build-site.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function runCli(args) {
  return execFileSync(process.execPath, [path.join(__dirname, 'cli.mjs'), ...args], {
    cwd: root,
    encoding: 'utf8',
  });
}

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

// 1. Validate official plugins and registry
const valOut = runCli(['validate-all']);
assert.ok(valOut.includes('org.taro.hello@1.1.0'));
assert.ok(valOut.includes('org.taro.github@'));
assert.ok(valOut.includes('registry.json'));
console.log('  ok  validate-all passes on official plugins and registry.json');

// 2. Reject invalid manifests (IDs, workspace secrets, missing events:subscribe, bad netDomains, unsafe SVG)
assert.equal(validateManifest({ apiVersion: 1, id: 'BAD', name: 'x', version: '1.0.0', description: 'x', permissions: [] }).ok, false);
assert.equal(
  validateManifest({
    apiVersion: 1,
    id: 'org.test.secret',
    name: 'Test',
    version: '1.0.0',
    description: 'Test',
    permissions: [],
    settings: [{ key: 'tok', label: 'Token', type: 'secret', scope: 'workspace' }],
  }).ok,
  false,
  'workspace-scoped secret should be rejected'
);
assert.equal(
  validateManifest({
    apiVersion: 1,
    id: 'org.test.events',
    name: 'Test',
    version: '1.0.0',
    description: 'Test',
    permissions: [],
    events: ['task.completed'],
  }).ok,
  false,
  'events without events:subscribe must be rejected'
);
assert.equal(
  validateManifest({
    apiVersion: 1,
    id: 'org.test.net',
    name: 'Test',
    version: '1.0.0',
    description: 'Test',
    permissions: ['net'],
    netDomains: ['http://insecure.example.com'],
  }).ok,
  false,
  'non-HTTPS netDomains entry must be rejected'
);
assert.equal(
  validateManifest({
    apiVersion: 1,
    id: 'org.test.svg',
    name: 'Test',
    version: '1.0.0',
    description: 'Test',
    permissions: [],
    iconUrl: 'data:image/svg+xml;base64,' + Buffer.from('<svg><script>alert(1)</script></svg>', 'utf8').toString('base64'),
  }).ok,
  false,
  'unsafe SVG data URL must be rejected'
);
console.log('  ok  manifest validator rejects malformed ids, secrets, missing event perms, bad netDomains, and unsafe SVG');

// 3. Canonical SHA-256 determinism regardless of manifest key order
const mA = {
  apiVersion: 1,
  id: 'org.test.canon',
  name: 'Canon',
  version: '1.0.0',
  description: 'Key order test',
  permissions: ['tasks:read'],
  commands: [{ id: 'go', title: 'Go', keywords: ['a', 'b'] }],
};
const mB = {
  commands: [{ keywords: ['a', 'b'], title: 'Go', id: 'go' }],
  permissions: ['tasks:read'],
  description: 'Key order test',
  version: '1.0.0',
  name: 'Canon',
  id: 'org.test.canon',
  apiVersion: 1,
};
assert.equal(canonicalJson(mA), canonicalJson(mB));
assert.equal(
  hashBundle({ manifest: mA, code: 'console.log(1);', styles: '' }),
  hashBundle({ manifest: mB, code: 'console.log(1);', styles: '' })
);
console.log('  ok  canonicalJson and hashBundle are deterministic regardless of key order');

// 4. Path traversal guard (resolveInsideDir) and CLI flag parsing
const safeBase = path.join(root, 'plugins/hello-taro');
assert.throws(() => resolveInsideDir(safeBase, '../github/manifest.json'));
assert.throws(() => resolveInsideDir(safeBase, '../../package.json'));
assert.throws(() => resolveInsideDir(safeBase, '../hello-taro-evil/plugin.js'));
assert.throws(() => resolveInsideDir(safeBase, '.'), 'resolveInsideDir must reject directory root itself');
assert.throws(() => resolveInsideDir(safeBase, '/etc/passwd'), 'resolveInsideDir must reject leading slash');
assert.equal(resolveInsideDir(safeBase, 'plugin.js'), path.join(safeBase, 'plugin.js'));

// Symlink escape check
const symTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'taro-sym-test-'));
try {
  const innerDir = path.join(symTmp, 'plugin');
  fs.mkdirSync(innerDir);
  const outsideFile = path.join(symTmp, 'secret.txt');
  fs.writeFileSync(outsideFile, 'secret');
  fs.symlinkSync(outsideFile, path.join(innerDir, 'evil.js'));
  assert.throws(() => resolveInsideDir(innerDir, 'evil.js'), /symlink/i);
} finally {
  fs.rmSync(symTmp, { recursive: true, force: true });
}

// SVG sanitisation & build-site link safety
assert.equal(sanitizeSvgText('<svg><style>a{background:url(https://evil.example)}</style></svg>'), null);
assert.equal(sanitizeSvgText('<!DOCTYPE svg><svg/>'), null);
assert.equal(sanitizeSvgText('<svg><animateTransform/></svg>'), null);
assert.equal(sanitizeSvgText('<svg><a href="&#106;avascript:alert(1)"/></svg>'), null);
assert.equal(sanitizeSvgText('<svg><image x:href="https://evil.example/a.png"/></svg>'), null);
assert.equal(rewriteDocLink('javascript:alert(1)'), '#');
assert.equal(rewriteDocLink('//evil.example/x'), '#');
assert.equal(rewriteDocLink('data:text/html,hi'), '#');
assert.ok(!renderInline('[click](javascript:alert(1))').includes('javascript:'));
assert.ok(!renderInline('hello \u00000\u0000 `code`').includes('\u0000'));

const parsedTs = parseFlags(['--ts', 'com.example.foo', '--dir', '/tmp/foo']);
assert.equal(parsedTs.flags.ts, true);
assert.deepEqual(parsedTs.positional, ['com.example.foo']);
assert.equal(parsedTs.flags.dir, '/tmp/foo');
console.log('  ok  resolveInsideDir blocks escapes and parseFlags handles boolean --ts before positional args');

// 5. Pack, scaffold, build-registry, headers, sha256/bundleUrl, and internal link audit
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'taro-plugins-test-'));
try {
  const packedFile = path.join(tmp, 'hello.taro-plugin.json');
  runCli(['pack', 'plugins/hello-taro', '--out', packedFile]);
  const packed = JSON.parse(fs.readFileSync(packedFile, 'utf8'));
  assert.equal(packed.format, 'taro-plugin-bundle-v1');
  assert.equal(packed.manifest.id, 'org.taro.hello');
  assert.equal(packed.manifest.$schema, undefined, '$schema should be stripped from packed manifest');
  const loaded = readPluginDir(path.join(root, 'plugins/hello-taro'));
  assert.equal(hashBundle(packed), loaded.sha256);
  console.log('  ok  pack produces deterministic taro-plugin-bundle-v1 with matching SHA-256');

  // Scaffold new JS and TypeScript plugins and validate/build them
  const scaffoldDir = path.join(tmp, 'my-plugin');
  runCli(['new', 'com.example.demo-widget', '--dir', scaffoldDir]);
  const newCheck = runCli(['validate', scaffoldDir]);
  assert.ok(newCheck.includes('com.example.demo-widget@0.1.0'));
  console.log('  ok  new scaffolds a valid plain JS plugin from templates/starter');

  const tsDir = path.join(tmp, 'my-ts-plugin');
  runCli(['new', '--ts', 'com.example.ts-widget', '--dir', tsDir]);
  const tsIndex = fs.readFileSync(path.join(tsDir, 'src/index.ts'), 'utf8');
  assert.ok(!tsIndex.includes('__SDK_DTS_PATH__'), 'starter-ts must substitute __SDK_DTS_PATH__');
  runCli(['build', tsDir]);
  assert.ok(fs.existsSync(path.join(tsDir, 'plugin.js')), 'esbuild should emit plugin.js from src/index.ts');
  const tsCheck = runCli(['validate', tsDir]);
  assert.ok(tsCheck.includes('com.example.ts-widget@0.1.0'));
  console.log('  ok  new --ts scaffolds and bundles a multi-file TypeScript plugin via esbuild');

  // Build Cloudflare Pages registry output
  const distDir = path.join(tmp, 'dist');
  runCli(['build-registry', '--out', distDir]);
  const builtReg = JSON.parse(fs.readFileSync(path.join(distDir, 'registry.json'), 'utf8'));
  assert.equal(builtReg.version, 1);

  const helloEntry = builtReg.plugins.find((p) => p.id === 'org.taro.hello');
  const ghEntry = builtReg.plugins.find((p) => p.id === 'org.taro.github');
  assert.ok(helloEntry, 'org.taro.hello must be in built registry');
  assert.ok(ghEntry, 'org.taro.github must be in built registry');
  assert.equal(helloEntry.manifestUrl, 'https://plugins.taro.gay/plugins/hello-taro/manifest.json');
  assert.equal(helloEntry.bundleUrl, 'https://plugins.taro.gay/plugins/hello-taro/org.taro.hello-1.1.0.taro-plugin.json');
  assert.match(helloEntry.sha256, /^[0-9a-f]{64}$/);
  assert.equal(helloEntry.sha256, loaded.sha256);
  assert.equal(helloEntry.localDir, undefined, 'localDir stripped from published registry');

  const ghLoaded = readPluginDir(path.join(root, 'plugins/github'));
  assert.match(ghEntry.sha256, /^[0-9a-f]{64}$/);
  assert.equal(ghEntry.sha256, ghLoaded.sha256);
  assert.ok(ghEntry.bundleUrl.endsWith('.taro-plugin.json'));

  assert.ok(fs.existsSync(path.join(distDir, 'plugins/hello-taro/manifest.json')));
  assert.ok(fs.existsSync(path.join(distDir, 'plugins/hello-taro/plugin.js')));
  assert.ok(fs.existsSync(path.join(distDir, 'plugins/hello-taro/org.taro.hello-1.1.0.taro-plugin.json')));
  assert.ok(fs.existsSync(path.join(distDir, 'plugins/hello-taro/index.html')));
  assert.ok(fs.existsSync(path.join(distDir, 'sdk/schema/manifest.schema.json')));
  assert.ok(fs.existsSync(path.join(distDir, 'sdk/index.d.ts')));
  assert.ok(fs.existsSync(path.join(distDir, 'favicon.svg')));
  assert.ok(fs.existsSync(path.join(distDir, 'assets/site.css')));
  assert.ok(fs.existsSync(path.join(distDir, 'assets/site.js')));
  assert.ok(fs.existsSync(path.join(distDir, 'docs/index.html')));
  assert.ok(fs.existsSync(path.join(distDir, 'docs/getting-started/index.html')));
  assert.ok(fs.existsSync(path.join(distDir, '404.html')));

  const indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('Plugins for Taro'));
  assert.ok(indexHtml.includes('Hello Taro'));
  const gettingStartedHtml = fs.readFileSync(path.join(distDir, 'docs/getting-started/index.html'), 'utf8');
  assert.ok(!gettingStartedHtml.includes('\u0000'), 'rendered docs must not contain unexpanded placeholders');
  assert.ok(gettingStartedHtml.includes('<code>window.taro</code>'), 'inline code inside links should render');

  const headersFile = fs.readFileSync(path.join(distDir, '_headers'), 'utf8');
  assert.ok(headersFile.includes('Access-Control-Allow-Origin: *'), 'Cloudflare Pages _headers must include CORS');
  assert.ok(headersFile.includes('Content-Type: text/plain; charset=utf-8'), '_headers must serve .d.ts as text/plain');
  assert.ok(headersFile.includes("default-src 'none'; script-src 'none'; sandbox"), '_headers must apply SVG sandbox CSP');

  // Verify every internal root-relative link in built HTML resolves to an emitted file
  const htmlFiles = walkFiles(distDir).filter((f) => f.endsWith('.html'));
  const brokenLinks = [];
  for (const htmlFile of htmlFiles) {
    const content = fs.readFileSync(htmlFile, 'utf8');
    for (const m of content.matchAll(/\bhref="(\/[^"#?]*)"/g)) {
      const target = m[1];
      const rel = target.replace(/^\/+/, '');
      const asFile = path.join(distDir, rel);
      const asDirIndex = path.join(distDir, rel, 'index.html');
      if (!fs.existsSync(asFile) && !fs.existsSync(asDirIndex)) {
        brokenLinks.push(`${path.relative(distDir, htmlFile)} -> ${target}`);
      }
    }
  }
  assert.deepEqual(brokenLinks, [], `Broken internal links in built site: ${brokenLinks.join(', ')}`);
  console.log('  ok  build-registry emits sha256, bundleUrl, hardened _headers, and zero broken internal links');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

// 6. Verify dev server /__relay rejects missing token and cross-origin requests
const devPort = 4190 + Math.floor(Math.random() * 500);
const devProc = spawn(process.execPath, [path.join(__dirname, 'cli.mjs'), 'dev', 'plugins/hello-taro', '--port', String(devPort)], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
});
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Dev server did not start within 5s')), 5000);
    devProc.stdout.on('data', (chunk) => {
      if (String(chunk).includes('Local Playground UI')) {
        clearTimeout(timer);
        resolve();
      }
    });
    devProc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Dev server exited prematurely with code ${code}`));
    });
  });

  const noTokenRes = await fetch(`http://127.0.0.1:${devPort}/__relay`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.com' }),
  });
  assert.equal(noTokenRes.status, 403, 'relay without X-Taro-Dev-Token must be rejected with 403');

  const htmlRes = await fetch(`http://127.0.0.1:${devPort}/`);
  assert.equal(htmlRes.headers.get('access-control-allow-origin'), null, 'playground / must not expose ACAO: *');
  const html = await htmlRes.text();
  const tokMatch = /DEV_RELAY_TOKEN\s*=\s*'([0-9a-f]{32})'/.exec(html);
  assert.ok(tokMatch, 'playground HTML must receive injected 32-hex dev relay token');

  const missingOriginRes = await fetch(`http://127.0.0.1:${devPort}/__relay`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-taro-dev-token': tokMatch[1],
    },
    body: JSON.stringify({ url: 'https://example.com' }),
  });
  assert.equal(missingOriginRes.status, 403, 'relay without Origin header must be rejected with 403');

  const crossOriginRes = await fetch(`http://127.0.0.1:${devPort}/__relay`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://evil.example',
      'x-taro-dev-token': tokMatch[1],
    },
    body: JSON.stringify({ url: 'https://example.com' }),
  });
  assert.equal(crossOriginRes.status, 403, 'cross-origin relay request must be rejected with 403');

  const ssrfRes = await fetch(`http://127.0.0.1:${devPort}/__relay`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: `http://127.0.0.1:${devPort}`,
      'x-taro-dev-token': tokMatch[1],
    },
    body: JSON.stringify({ url: 'http://127.0.0.1:8080/admin' }),
  });
  assert.equal(ssrfRes.status, 400, 'private/loopback relay target must be rejected with 400');

  const disallowedDomainRes = await fetch(`http://127.0.0.1:${devPort}/__relay`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: `http://127.0.0.1:${devPort}`,
      'x-taro-dev-token': tokMatch[1],
    },
    body: JSON.stringify({ url: 'https://example.com/api' }),
  });
  assert.equal(disallowedDomainRes.status, 403, 'relay target outside manifest.netDomains must be rejected with 403');
  console.log('  ok  dev server /__relay enforces CSRF token, Origin check, netDomains allowlist, and SSRF blocklist');
} finally {
  devProc.kill('SIGTERM');
}

console.log('All Taro-Plugins tests passed.');
