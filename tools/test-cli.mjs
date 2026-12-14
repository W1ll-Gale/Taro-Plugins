#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hashBundle, readPluginDir, validateManifest } from './cli.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function runCli(args) {
  return execFileSync(process.execPath, [path.join(__dirname, 'cli.mjs'), ...args], {
    cwd: root,
    encoding: 'utf8',
  });
}

// 1. Validate reference plugin and registry
const valOut = runCli(['validate-all']);
assert.ok(valOut.includes('org.taro.hello@1.1.0'));
assert.ok(valOut.includes('registry.json'));
console.log('  ok  validate-all passes on hello-taro and registry.json');

// 2. Reject invalid manifests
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
console.log('  ok  manifest validator rejects malformed ids and workspace-scoped secrets');

// 3. Pack and verify SHA-256 hash determinism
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

  // 4. Scaffold new JS and TypeScript plugins and validate/build them
  const scaffoldDir = path.join(tmp, 'my-plugin');
  runCli(['new', 'com.example.demo-widget', '--dir', scaffoldDir]);
  const newCheck = runCli(['validate', scaffoldDir]);
  assert.ok(newCheck.includes('com.example.demo-widget@0.1.0'));
  console.log('  ok  new scaffolds a valid plain JS plugin from templates/starter');

  const tsDir = path.join(tmp, 'my-ts-plugin');
  runCli(['new', 'com.example.ts-widget', '--ts', '--dir', tsDir]);
  runCli(['build', tsDir]);
  assert.ok(fs.existsSync(path.join(tsDir, 'plugin.js')), 'esbuild should emit plugin.js from src/index.ts');
  const tsCheck = runCli(['validate', tsDir]);
  assert.ok(tsCheck.includes('com.example.ts-widget@0.1.0'));
  console.log('  ok  new --ts scaffolds and bundles a multi-file TypeScript plugin via esbuild');

  // 5. Build Cloudflare Pages registry output (defaults to https://plugins.taro.gay + CORS _headers)
  const distDir = path.join(tmp, 'dist');
  runCli(['build-registry', '--out', distDir]);
  const builtReg = JSON.parse(fs.readFileSync(path.join(distDir, 'registry.json'), 'utf8'));
  assert.equal(builtReg.version, 1);
  assert.equal(builtReg.plugins[0].manifestUrl, 'https://plugins.taro.gay/plugins/hello-taro/manifest.json');
  assert.equal(builtReg.plugins[0].localDir, undefined, 'localDir stripped from published registry');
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
  console.log('  ok  build-registry emits Cloudflare Pages dist/ with Taro-styled site, docs, plugin pages, and CORS _headers');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('All Taro-Plugins tests passed.');
