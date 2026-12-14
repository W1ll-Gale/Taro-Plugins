#!/usr/bin/env node
/**
 * Zero-dependency CLI for building, validating, packing, previewing, and
 * publishing Taro workspace plugins (API v1).
 *
 * Commands:
 *   build <dir>                      Bundle src/index.{ts,tsx,js} -> plugin.js via esbuild (no-op for plain JS)
 *   build-all                        Bundle every plugin under plugins/ that has a src/ entry
 *   validate <dir>                   Validate manifest.json and entry files
 *   validate-all                     Validate every plugin under plugins/ and registry.json
 *   pack <dir> [--out <file>]        Build a single .taro-plugin.json bundle + print SHA-256
 *   dev <dir> [--port 4173]          Start CORS dev server (for Taro) + local Taro Playground at /
 *   new <plugin-id> [--ts] [--dir]   Scaffold a new JS or TypeScript plugin
 *   build-registry [--out dist]      Build static Cloudflare Pages output with all plugins & registry.json
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite } from './build-site.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const VALID_PERMISSIONS = new Set([
  'workspace:tree',
  'tasks:read',
  'tasks:write',
  'calendar:read',
  'calendar:write',
  'notes:read',
  'notes:write',
  'boards:read',
  'boards:write',
  'sheets:read',
  'sheets:write',
  'events:subscribe',
  'sprout:tools',
  'storage:workspace',
  'storage:user',
  'secrets:read',
  'net',
  'net:relay',
]);

const VALID_EVENTS = new Set([
  'item.created',
  'item.updated',
  'item.deleted',
  'task.created',
  'task.updated',
  'task.completed',
  'task.deleted',
]);

const VALID_SETTING_TYPES = new Set(['text', 'url', 'number', 'boolean', 'select', 'item', 'secret']);
const PLUGIN_ID_RE = /^[a-z0-9][a-z0-9.-]{1,62}[a-z0-9]$/;
const LOCAL_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/;
const VERSION_RE = /^[0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9.-]+)?(?:\+[a-zA-Z0-9.-]+)?$/;
const DEFAULT_MAX_BUNDLE_KB = 2048;

export function validateManifest(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['Manifest must be a JSON object.'] };
  }
  if (raw.apiVersion !== 1) errors.push('apiVersion must be 1.');
  if (typeof raw.id !== 'string' || !PLUGIN_ID_RE.test(raw.id)) {
    errors.push('id must be 3-64 lowercase letters, digits, dots or hyphens (e.g. com.example.my-plugin).');
  }
  if (typeof raw.name !== 'string' || !raw.name.trim() || raw.name.length > 64) {
    errors.push('name must be a non-empty string up to 64 characters.');
  }
  if (typeof raw.version !== 'string' || !VERSION_RE.test(raw.version)) {
    errors.push('version must be semantic (e.g. 1.0.0).');
  }
  if (typeof raw.description !== 'string' || !raw.description.trim() || raw.description.length > 240) {
    errors.push('description must be a non-empty string up to 240 characters.');
  }
  if (!Array.isArray(raw.permissions)) {
    errors.push('permissions must be an array.');
  } else {
    for (const p of raw.permissions) {
      if (!VALID_PERMISSIONS.has(p)) errors.push(`Unknown permission: "${p}".`);
    }
  }
  if (raw.netDomains !== undefined) {
    if (!Array.isArray(raw.netDomains)) errors.push('netDomains must be an array.');
    else if (raw.netDomains.length > 32) errors.push('netDomains may contain at most 32 entries.');
  }
  if (raw.settings !== undefined) {
    if (!Array.isArray(raw.settings)) errors.push('settings must be an array.');
    else {
      const seen = new Set();
      for (const s of raw.settings) {
        if (!s || typeof s !== 'object') { errors.push('Invalid setting entry.'); continue; }
        if (!LOCAL_ID_RE.test(String(s.key || '')) || seen.has(s.key)) errors.push(`Invalid or duplicate setting key: "${s.key}".`);
        seen.add(s.key);
        if (!VALID_SETTING_TYPES.has(s.type)) errors.push(`Invalid setting type "${s.type}" for "${s.key}".`);
        if (s.type === 'secret' && s.scope === 'workspace') {
          errors.push(`Secret setting "${s.key}" must use scope "user" (personal secrets are never workspace-shared).`);
        }
      }
    }
  }
  if (raw.events !== undefined) {
    if (!Array.isArray(raw.events)) errors.push('events must be an array.');
    else {
      for (const e of raw.events) {
        if (!VALID_EVENTS.has(e)) errors.push(`Unknown workspace event: "${e}".`);
      }
    }
  }
  if (raw.schedules !== undefined) {
    if (!Array.isArray(raw.schedules)) errors.push('schedules must be an array.');
    else {
      for (const s of raw.schedules) {
        if (!s || typeof s.intervalMinutes !== 'number' || s.intervalMinutes < 1 || s.intervalMinutes > 1440) {
          errors.push(`Schedule "${s?.id}" intervalMinutes must be between 1 and 1440.`);
        }
      }
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, errors: [] };
}

export function stripSchemaKey(obj) {
  const copy = { ...obj };
  delete copy.$schema;
  return copy;
}

export function hashBundle(bundle) {
  const payload = JSON.stringify({
    manifest: bundle.manifest,
    code: bundle.code,
    styles: bundle.styles ?? '',
  });
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}

export function findSourceEntry(pluginDir) {
  const absDir = path.resolve(pluginDir);
  for (const rel of ['src/index.ts', 'src/index.tsx', 'src/index.js']) {
    const candidate = path.join(absDir, rel);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export async function buildPluginSource(pluginDir, { quiet = false } = {}) {
  const absDir = path.resolve(pluginDir);
  const srcEntry = findSourceEntry(absDir);
  if (!srcEntry) return { built: false };

  const manifestPath = path.join(absDir, 'manifest.json');
  const rawManifest = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    : {};
  const outRel = rawManifest.entry || 'plugin.js';
  const outfile = path.join(absDir, outRel);

  let esbuild;
  try {
    esbuild = await import('esbuild');
  } catch {
    throw new Error(
      `Plugin "${path.basename(absDir)}" has ${path.relative(absDir, srcEntry)} and requires esbuild. Run "npm install" first.`
    );
  }

  await esbuild.build({
    entryPoints: [srcEntry],
    outfile,
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2020'],
    charset: 'utf8',
    logLevel: 'silent',
  });
  if (!quiet) {
    const kb = (fs.statSync(outfile).size / 1024).toFixed(1);
    console.log(`Built ${path.relative(REPO_ROOT, srcEntry)} -> ${path.relative(REPO_ROOT, outfile)} (${kb} KB)`);
  }
  return { built: true, outfile };
}

export function readPluginDir(pluginDir) {
  const absDir = path.resolve(pluginDir);
  const manifestPath = path.join(absDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`manifest.json not found in ${absDir}`);
  }
  const rawManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const check = validateManifest(rawManifest);
  if (!check.ok) {
    throw new Error(`Invalid manifest in ${manifestPath}:\n  - ${check.errors.join('\n  - ')}`);
  }
  const manifest = stripSchemaKey(rawManifest);
  const entryRel = manifest.entry || 'plugin.js';
  const entryPath = path.join(absDir, entryRel);
  if (!fs.existsSync(entryPath)) {
    throw new Error(`Entry file "${entryRel}" not found in ${absDir}`);
  }
  const code = fs.readFileSync(entryPath, 'utf8');
  if (!code.trim()) throw new Error(`Entry file "${entryRel}" is empty.`);

  let styles;
  if (manifest.styles) {
    const stylesPath = path.join(absDir, manifest.styles);
    if (!fs.existsSync(stylesPath)) {
      throw new Error(`Styles file "${manifest.styles}" not found in ${absDir}`);
    }
    styles = fs.readFileSync(stylesPath, 'utf8');
  }

  let bundleManifest = manifest;
  if (manifest.iconUrl && !manifest.iconUrl.startsWith('data:') && !/^https?:\/\//i.test(manifest.iconUrl)) {
    const iconPath = path.join(absDir, manifest.iconUrl);
    if (fs.existsSync(iconPath) && /\.svg$/i.test(iconPath)) {
      const svgText = fs.readFileSync(iconPath, 'utf8');
      if (svgText.length <= 12_000 && svgText.includes('<svg')) {
        const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svgText, 'utf8').toString('base64')}`;
        if (dataUrl.length <= 16_384) {
          bundleManifest = { ...manifest, iconUrl: dataUrl };
        }
      }
    }
  }

  const bundle = {
    format: 'taro-plugin-bundle-v1',
    manifest: bundleManifest,
    code,
    ...(styles !== undefined ? { styles } : {}),
  };
  const byteSize = Buffer.byteLength(JSON.stringify(bundle), 'utf8');
  if (byteSize > DEFAULT_MAX_BUNDLE_KB * 1024) {
    throw new Error(`Bundle is ${Math.ceil(byteSize / 1024)} KB, exceeding Taro's default ${DEFAULT_MAX_BUNDLE_KB} KB cap.`);
  }
  const sha256 = hashBundle(bundle);
  return { absDir, manifest, bundle, byteSize, sha256 };
}

async function cmdBuild(dir) {
  const res = await buildPluginSource(dir);
  if (!res.built) {
    console.log(`No src/index.{ts,tsx,js} found in ${path.resolve(dir)} (plain JS plugin, nothing to bundle).`);
  }
}

async function cmdBuildAll() {
  const pluginsRoot = path.join(REPO_ROOT, 'plugins');
  const dirs = fs.existsSync(pluginsRoot)
    ? fs.readdirSync(pluginsRoot, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(pluginsRoot, d.name))
    : [];
  for (const dir of dirs) {
    await buildPluginSource(dir);
  }
}

async function cmdValidate(dir) {
  await buildPluginSource(dir, { quiet: true });
  const { manifest, byteSize, sha256 } = readPluginDir(dir);
  console.log(`OK  ${manifest.id}@${manifest.version} (${(byteSize / 1024).toFixed(1)} KB, sha256: ${sha256.slice(0, 12)}...)`);
}

async function cmdValidateAll() {
  const pluginsRoot = path.join(REPO_ROOT, 'plugins');
  const dirs = fs.existsSync(pluginsRoot)
    ? fs.readdirSync(pluginsRoot, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(pluginsRoot, d.name))
    : [];
  const seenIds = new Set();
  for (const dir of dirs) {
    await buildPluginSource(dir, { quiet: true });
    const { manifest } = readPluginDir(dir);
    if (seenIds.has(manifest.id)) throw new Error(`Duplicate plugin id "${manifest.id}".`);
    seenIds.add(manifest.id);
    await cmdValidate(dir);
  }
  const registryPath = path.join(REPO_ROOT, 'registry.json');
  if (fs.existsSync(registryPath)) {
    const reg = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    if (reg.version !== 1 || !Array.isArray(reg.plugins)) {
      throw new Error('registry.json must have version: 1 and a plugins array.');
    }
    for (const entry of reg.plugins) {
      if (!PLUGIN_ID_RE.test(String(entry.id || ''))) throw new Error(`Invalid plugin id in registry.json: ${entry.id}`);
      if (!/^https:\/\//i.test(String(entry.manifestUrl || ''))) throw new Error(`manifestUrl must use HTTPS: ${entry.manifestUrl}`);
    }
    console.log(`OK  registry.json (${reg.plugins.length} plugin(s))`);
  }
}

async function cmdPack(dir, outPath) {
  await buildPluginSource(dir);
  const { absDir, manifest, bundle, byteSize, sha256 } = readPluginDir(dir);
  const target = outPath
    ? path.resolve(outPath)
    : path.join(absDir, `${manifest.id}-${manifest.version}.taro-plugin.json`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
  console.log(`Packed ${target}`);
  console.log(`  Size:   ${(byteSize / 1024).toFixed(1)} KB`);
  console.log(`  SHA256: ${sha256}`);
  return { target, sha256 };
}

function copyTemplateRecursive(srcDir, destDir, vars) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyTemplateRecursive(srcPath, destPath, vars);
    } else {
      const src = fs.readFileSync(srcPath, 'utf8');
      const rendered = src
        .replace(/__PLUGIN_ID__/g, vars.pluginId)
        .replace(/__PLUGIN_NAME__/g, vars.pluginName);
      fs.writeFileSync(destPath, rendered, 'utf8');
    }
  }
}

function cmdNew(pluginId, customDir, useTs) {
  if (!pluginId || !PLUGIN_ID_RE.test(pluginId)) {
    throw new Error('Provide a valid plugin ID (e.g. com.yourname.my-plugin).');
  }
  const slug = pluginId.split('.').pop() || pluginId;
  const targetDir = customDir ? path.resolve(customDir) : path.join(REPO_ROOT, 'plugins', slug);
  if (fs.existsSync(targetDir)) {
    throw new Error(`Target directory already exists: ${targetDir}`);
  }
  const templateDir = path.join(REPO_ROOT, 'templates', useTs ? 'starter-ts' : 'starter');
  const pluginName = slug.replace(/(^|[-_])([a-z])/g, (_, sep, ch) => `${sep ? ' ' : ''}${ch.toUpperCase()}`);
  copyTemplateRecursive(templateDir, targetDir, { pluginId, pluginName });
  console.log(`Scaffolded new ${useTs ? 'TypeScript ' : ''}plugin "${pluginId}" at ${targetDir}`);
  console.log(`Next:\n  npm run dev -- ${path.relative(REPO_ROOT, targetDir)}`);
}

async function cmdBuildRegistry(outDirArg, baseUrlArg) {
  const outDir = path.resolve(outDirArg || path.join(REPO_ROOT, 'dist'));
  const baseUrl = (baseUrlArg || process.env.PLUGINS_BASE_URL || 'https://plugins.taro.gay').replace(/\/+$/, '');
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  // Copy SDK schemas so $schema links resolve on GitHub Pages.
  const schemaOut = path.join(outDir, 'sdk', 'schema');
  fs.mkdirSync(schemaOut, { recursive: true });
  for (const f of fs.readdirSync(path.join(REPO_ROOT, 'sdk', 'schema'))) {
    fs.copyFileSync(path.join(REPO_ROOT, 'sdk', 'schema', f), path.join(schemaOut, f));
  }

  const rawRegistry = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'registry.json'), 'utf8'));
  const publishedPlugins = [];
  const builtPlugins = [];

  for (const entry of rawRegistry.plugins) {
    const outEntry = { ...entry };
    delete outEntry.localDir;
    let builtMeta = {
      entry: outEntry,
      manifest: null,
      sha256: null,
      byteSize: null,
      detailHref: null,
      bundleHref: null,
      bundleFileName: null,
      iconHref: null,
      localOutDir: null,
    };

    if (entry.localDir) {
      const localPath = path.join(REPO_ROOT, entry.localDir);
      await buildPluginSource(localPath, { quiet: true });
      const { manifest, bundle, byteSize, sha256 } = readPluginDir(localPath);
      const pluginOutDir = path.join(outDir, entry.localDir);
      const relUrlBase = `/${entry.localDir.replace(/^\/+|\/+$/g, '')}`;
      const bundleFileName = `${manifest.id}-${manifest.version}.taro-plugin.json`;
      fs.mkdirSync(pluginOutDir, { recursive: true });
      fs.writeFileSync(path.join(pluginOutDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
      fs.writeFileSync(path.join(pluginOutDir, manifest.entry || 'plugin.js'), bundle.code);
      if (manifest.styles && bundle.styles !== undefined) {
        fs.writeFileSync(path.join(pluginOutDir, manifest.styles), bundle.styles);
      }
      let iconHref = null;
      for (const iconFile of ['icon.svg', 'icon.png']) {
        const iconSrc = path.join(localPath, iconFile);
        if (fs.existsSync(iconSrc)) {
          fs.copyFileSync(iconSrc, path.join(pluginOutDir, iconFile));
          iconHref = `${relUrlBase}/${iconFile}`;
          outEntry.iconUrl = `${baseUrl}${iconHref}`;
          break;
        }
      }
      fs.writeFileSync(
        path.join(pluginOutDir, bundleFileName),
        `${JSON.stringify(bundle, null, 2)}\n`
      );
      outEntry.id = manifest.id;
      outEntry.name = manifest.name;
      outEntry.version = manifest.version;
      outEntry.description = manifest.description;
      if (manifest.author) outEntry.author = manifest.author;
      if (manifest.icon) outEntry.icon = manifest.icon;
      outEntry.manifestUrl = `${baseUrl}${relUrlBase}/manifest.json`;
      builtMeta = {
        entry: outEntry,
        manifest,
        sha256,
        byteSize,
        detailHref: `${relUrlBase}/`,
        bundleHref: `${relUrlBase}/${bundleFileName}`,
        bundleFileName,
        iconHref,
        localOutDir: pluginOutDir,
      };
      console.log(`Built ${manifest.id}@${manifest.version} -> ${pluginOutDir} (sha256: ${sha256.slice(0, 12)}...)`);
    }
    publishedPlugins.push(outEntry);
    builtPlugins.push(builtMeta);
  }

  const finalRegistry = {
    version: 1,
    name: rawRegistry.name || 'Taro Plugins',
    ...(Array.isArray(rawRegistry.mirrors) && rawRegistry.mirrors.length ? { mirrors: rawRegistry.mirrors } : {}),
    plugins: publishedPlugins,
  };
  fs.writeFileSync(path.join(outDir, 'registry.json'), `${JSON.stringify(finalRegistry, null, 2)}\n`);
  fs.writeFileSync(
    path.join(outDir, '_headers'),
    `/*\n  Access-Control-Allow-Origin: *\n  Access-Control-Allow-Methods: GET, HEAD, OPTIONS\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Cache-Control: public, max-age=300\n`
  );
  buildSite({
    repoRoot: REPO_ROOT,
    outDir,
    baseUrl,
    registryName: finalRegistry.name,
    builtPlugins,
  });
  console.log(`Wrote ${path.join(outDir, 'registry.json')} and static site (${publishedPlugins.length} plugin(s))`);
}

async function cmdDev(dir, port) {
  const absDir = path.resolve(dir);
  const playgroundHtml = fs.readFileSync(path.join(__dirname, 'sandbox-playground.html'), 'utf8');
  await buildPluginSource(absDir);
  const { manifest } = readPluginDir(absDir);

  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (urlPath === '/' || urlPath === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(playgroundHtml);
      return;
    }

    if (urlPath === '/__relay' && req.method === 'POST') {
      try {
        const chunks = [];
        let total = 0;
        for await (const chunk of req) {
          total += chunk.length;
          if (total > 1024 * 1024) throw new Error('Relay request body too large.');
          chunks.push(chunk);
        }
        const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        const targetUrl = String(payload.url || '').trim();
        const parsed = new URL(targetUrl);
        if (parsed.protocol !== 'https:') throw new Error('Dev relay only supports HTTPS URLs.');
        const method = String(payload.method || 'GET').toUpperCase();
        const upstream = await fetch(targetUrl, {
          method,
          headers: payload.headers || {},
          body: method === 'GET' || method === 'HEAD' ? undefined : payload.body,
        });
        const respHeaders = {};
        upstream.headers.forEach((v, k) => { respHeaders[k.toLowerCase()] = v; });
        const bodyText = method === 'HEAD' ? '' : await upstream.text();
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          status: upstream.status,
          statusText: upstream.statusText,
          ok: upstream.ok,
          url: upstream.url || targetUrl,
          contentType: upstream.headers.get('content-type') || '',
          headers: respHeaders,
          body: bodyText,
        }));
      } catch (err) {
        res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err.message }));
      }
      return;
    }

    if (urlPath === '/__bundle.json') {
      try {
        await buildPluginSource(absDir, { quiet: true });
        const loaded = readPluginDir(absDir);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ bundle: loaded.bundle, sha256: loaded.sha256, byteSize: loaded.byteSize }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err.message }));
      }
      return;
    }

    const safeRel = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
    if (safeRel === `/${manifest.entry || 'plugin.js'}` || safeRel === (manifest.entry || 'plugin.js')) {
      try {
        await buildPluginSource(absDir, { quiet: true });
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(`Build error: ${err.message}`);
        return;
      }
    }
    const filePath = path.join(absDir, safeRel);
    if (!filePath.startsWith(absDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const mime =
      ext === '.json' ? 'application/json; charset=utf-8'
        : ext === '.js' || ext === '.mjs' ? 'application/javascript; charset=utf-8'
          : ext === '.css' ? 'text/css; charset=utf-8'
            : 'text/plain; charset=utf-8';
    res.writeHead(200, { 'Content-Type': mime });
    res.end(fs.readFileSync(filePath));
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Taro Plugin Dev Server running for ${manifest.name} (${manifest.id}@${manifest.version})`);
    console.log(`  Local Playground UI:   http://localhost:${port}/`);
    console.log(`  Taro Dev Manifest URL: http://localhost:${port}/manifest.json`);
    console.log('Press Ctrl+C to stop.');
  });
}

function parseFlags(args) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      const key = args[i].slice(2);
      const next = args[i + 1];
      if (next && !next.startsWith('--')) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(args[i]);
    }
  }
  return { positional, flags };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , cmd, ...rest] = process.argv;
  const { positional, flags } = parseFlags(rest);
  (async () => {
    if (cmd === 'build') {
      if (!positional[0]) throw new Error('Usage: build <plugin-dir>');
      await cmdBuild(positional[0]);
    } else if (cmd === 'build-all') {
      await cmdBuildAll();
    } else if (cmd === 'validate') {
      if (!positional[0]) throw new Error('Usage: validate <plugin-dir>');
      await cmdValidate(positional[0]);
    } else if (cmd === 'validate-all') {
      await cmdValidateAll();
    } else if (cmd === 'pack') {
      if (!positional[0]) throw new Error('Usage: pack <plugin-dir> [--out <file>]');
      await cmdPack(positional[0], flags.out);
    } else if (cmd === 'new') {
      cmdNew(positional[0], flags.dir, Boolean(flags.ts));
    } else if (cmd === 'build-registry') {
      await cmdBuildRegistry(flags.out, flags['base-url']);
    } else if (cmd === 'dev') {
      if (!positional[0]) throw new Error('Usage: dev <plugin-dir> [--port 4173]');
      await cmdDev(positional[0], Number(flags.port || 4173));
    } else {
      console.log(`Taro Plugin CLI (API v1)

Usage:
  node tools/cli.mjs build <plugin-dir>
  node tools/cli.mjs build-all
  node tools/cli.mjs validate <plugin-dir>
  node tools/cli.mjs validate-all
  node tools/cli.mjs pack <plugin-dir> [--out <file>]
  node tools/cli.mjs dev <plugin-dir> [--port 4173]
  node tools/cli.mjs new <plugin-id> [--ts] [--dir <path>]
  node tools/cli.mjs build-registry [--out dist] [--base-url https://...]`);
      process.exit(cmd ? 1 : 0);
    }
  })().catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
}
