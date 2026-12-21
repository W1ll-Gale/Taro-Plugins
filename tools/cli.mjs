#!/usr/bin/env node
/**
 * CLI for building, validating, packing, previewing, and publishing
 * Taro workspace plugins (API v1).
 *
 * Commands:
 *   build <dir>                      Bundle src/index.{ts,tsx,js} -> plugin.js via esbuild (no-op for plain JS)
 *   build-all                        Bundle every plugin under plugins/ that has a src/ entry
 *   validate <dir>                   Validate manifest.json and entry files
 *   validate-all                     Validate every plugin under plugins/ and registry.json
 *   pack <dir> [--out <file>]        Build a single .taro-plugin.json bundle + print canonical SHA-256
 *   dev <dir> [--port 4173]          Start CORS dev server (for Taro) + local Taro Playground at /
 *   new <plugin-id> [--ts] [--dir]   Scaffold a new JS or TypeScript plugin
 *   build-registry [--out dist]      Build static Cloudflare Pages output with all plugins & registry.json
 */
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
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
const DOMAIN_TEMPLATE_RE = /^\{\{setting:[a-zA-Z0-9_-]+\}\}$/;
const DEFAULT_MAX_BUNDLE_KB = 4096;

const BLOCKED_RELAY_REQ_HEADERS = new Set([
  'host',
  'cookie',
  'origin',
  'referer',
  'connection',
  'content-length',
  'transfer-encoding',
  'upgrade',
  'keep-alive',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
]);

const EXPOSED_RELAY_RESP_HEADERS = new Set([
  'content-type',
  'link',
  'etag',
  'last-modified',
  'retry-after',
  'cache-control',
  'x-rate-limit-remaining',
  'x-rate-limit-limit',
  'x-rate-limit-reset',
  'x-ratelimit-remaining',
  'x-ratelimit-limit',
  'x-ratelimit-reset',
  'x-request-cost',
  'x-total-count',
  'x-next-page',
]);

function cleanStr(val, max) {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

/**
 * Validates and cleans an SVG string before inlining it as a data URL.
 * Mirrors Taro's `sanitizeSvgText` in `src/workspaces/plugins/manifest.ts`.
 */
export function sanitizeSvgText(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/<!--[\s\S]*?-->/g, '').trim();
  if (!cleaned || cleaned.length > 12_000) return null;
  if (!/<svg\b/i.test(cleaned) || !/<\/svg\s*>/i.test(cleaned)) return null;
  if (/<!(?:doctype|entity)\b/i.test(cleaned)) return null;
  if (/<(?:[a-z0-9_-]+:)?(?:script|style|foreignObject|iframe|object|embed|audio|video|animate[a-z]*|set)\b/i.test(cleaned)) return null;
  if (/\bon[a-z]+\s*=/i.test(cleaned)) return null;
  if (/&#(?:x[0-9a-f]+|\d+);?/i.test(cleaned)) return null;
  if (/(?:javascript|vbscript)\s*:|data\s*:\s*text\/html\b/i.test(cleaned)) return null;
  // Block any href / namespaced :href that is not a pure in-document #fragment.
  if (/\b(?:[a-z0-9_-]+:)?href\s*=\s*(?:["']\s*(?!#)[^"']*["']|(?!#)[^\s>]+)/i.test(cleaned)) return null;
  // Block external or data: url(...) references inside style/fill/filter attributes.
  if (/url\(\s*["']?\s*(?!#)/i.test(cleaned)) return null;
  return cleaned;
}

function isStrictBase64(s) {
  return s.length > 0 && s.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(s);
}

/**
 * Resolves `relPath` strictly inside `absDir`, rejecting absolute paths,
 * `..`, directory root itself, sibling-prefix escapes, and symlink escapes.
 */
export function resolveInsideDir(absDir, relPath) {
  const root = path.resolve(absDir);
  if (typeof relPath !== 'string' || !relPath.trim() || relPath.includes('\0')) {
    throw new Error(`Invalid relative path: "${relPath}"`);
  }
  const trimmed = relPath.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('\\') || path.isAbsolute(trimmed)) {
    throw new Error(`Path "${relPath}" must be relative.`);
  }
  const resolved = path.resolve(root, trimmed);
  if (resolved === root || !resolved.startsWith(root + path.sep)) {
    throw new Error(`Path "${relPath}" escapes plugin directory.`);
  }
  let realRoot = root;
  try {
    realRoot = fs.realpathSync(root);
  } catch {
    return resolved;
  }
  // Check nearest existing ancestor (or target itself) via realpath to block symlink escapes.
  let probe = resolved;
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }
  if (fs.existsSync(probe)) {
    const realProbe = fs.realpathSync(probe);
    if (realProbe !== realRoot && !realProbe.startsWith(realRoot + path.sep)) {
      throw new Error(`Path "${relPath}" escapes plugin directory via symlink.`);
    }
  }
  return resolved;
}

function isValidNetDomainEntry(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 256) return false;
  if (DOMAIN_TEMPLATE_RE.test(trimmed)) return true;
  const wild = /^https:\/\/\*\.([a-z0-9.-]+)(?::(\d+))?(\/.*)?$/i.exec(trimmed);
  if (wild) {
    const base = wild[1].toLowerCase().replace(/\.+$/, '');
    const labels = base.split('.');
    return labels.length >= 2 && labels.every((l) => l.length > 0);
  }
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch {
    return false;
  }
}

function isPrivateOrReservedHost(rawHost) {
  const host = String(rawHost || '').replace(/^\[|\]$/g, '').trim().toLowerCase().replace(/\.+$/, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata' ||
    host === 'metadata.google.internal' ||
    host === 'instance-data'
  ) {
    return true;
  }
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  if (host.includes(':')) {
    if (
      host === '::' ||
      host === '::1' ||
      host.startsWith('::') ||
      host.startsWith('0:') ||
      host.startsWith('fe8') ||
      host.startsWith('fe9') ||
      host.startsWith('fea') ||
      host.startsWith('feb') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('ff') ||
      host.startsWith('64:ff9b:') ||
      host.startsWith('2002:') ||
      host.startsWith('2001:0:') ||
      host.startsWith('2001:0000:') ||
      host.startsWith('100::')
    ) {
      return true;
    }
  }
  return false;
}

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
  if (raw.author !== undefined && (typeof raw.author !== 'string' || raw.author.length > 80)) {
    errors.push('author must be a string up to 80 characters.');
  }
  if (raw.homepage !== undefined && (typeof raw.homepage !== 'string' || !/^https:\/\//i.test(raw.homepage.trim()) || raw.homepage.length > 300)) {
    errors.push('homepage must be an https:// URL up to 300 characters.');
  }
  if (raw.icon !== undefined && (typeof raw.icon !== 'string' || raw.icon.length > 16)) {
    errors.push('icon must be a string up to 16 characters.');
  }
  if (raw.iconUrl !== undefined) {
    if (typeof raw.iconUrl !== 'string') {
      errors.push('iconUrl must be a string.');
    } else {
      const t = raw.iconUrl.trim();
      const dataMatch = /^data:image\/(svg\+xml|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(t);
      const isData = Boolean(dataMatch && isStrictBase64(dataMatch[2]) && t.length <= 16_384);
      const isHttps = /^https:\/\//i.test(t) && t.length <= 512;
      const isRel = /^(?!\/)(?!.*\.\.)[a-zA-Z0-9._/-]{1,128}\.(?:svg|png|webp)$/i.test(t);
      if (!isData && !isHttps && !isRel) {
        errors.push('iconUrl must be a relative .svg/.png/.webp path (without ".." or leading "/"), an https:// URL, or a base64 image data URL <= 16 KB.');
      } else if (isData && dataMatch[1] === 'svg+xml') {
        const decoded = Buffer.from(dataMatch[2], 'base64').toString('utf8');
        if (!sanitizeSvgText(decoded)) {
          errors.push('iconUrl contains an unsafe SVG data URL.');
        }
      }
    }
  }
  if (raw.entry !== undefined && (typeof raw.entry !== 'string' || !raw.entry.trim() || raw.entry.trim().startsWith('/') || raw.entry.includes('..') || raw.entry.length > 256)) {
    errors.push('entry must be a safe relative path without ".." or leading "/" up to 256 characters.');
  }
  if (raw.styles !== undefined && (typeof raw.styles !== 'string' || !raw.styles.trim() || raw.styles.trim().startsWith('/') || raw.styles.includes('..') || raw.styles.length > 256)) {
    errors.push('styles must be a safe relative path without ".." or leading "/" up to 256 characters.');
  }
  if (raw.hasCustomSettings !== undefined && typeof raw.hasCustomSettings !== 'boolean') {
    errors.push('hasCustomSettings must be a boolean.');
  }

  const perms = new Set();
  if (!Array.isArray(raw.permissions)) {
    errors.push('permissions must be an array.');
  } else {
    for (const p of raw.permissions) {
      if (!VALID_PERMISSIONS.has(p)) errors.push(`Unknown permission: "${p}".`);
      else perms.add(p);
    }
  }

  if (raw.netDomains !== undefined) {
    if (!Array.isArray(raw.netDomains)) errors.push('netDomains must be an array.');
    else {
      if (raw.netDomains.length > 32) errors.push('netDomains may contain at most 32 entries.');
      for (const d of raw.netDomains) {
        if (!isValidNetDomainEntry(d)) {
          errors.push(`Invalid netDomains entry: "${d}" (use https:// origin, https://*.domain.tld, or {{setting:key}}).`);
        }
      }
    }
  }

  if (raw.settings !== undefined) {
    if (!Array.isArray(raw.settings)) errors.push('settings must be an array.');
    else {
      if (raw.settings.length > 50) errors.push('settings may contain at most 50 entries.');
      const seen = new Set();
      for (const s of raw.settings) {
        if (!s || typeof s !== 'object') { errors.push('Invalid setting entry.'); continue; }
        if (!LOCAL_ID_RE.test(String(s.key || '')) || seen.has(s.key)) errors.push(`Invalid or duplicate setting key: "${s.key}".`);
        seen.add(s.key);
        if (typeof s.label !== 'string' || !s.label.trim() || s.label.length > 80) errors.push(`Setting "${s.key}" requires a label up to 80 characters.`);
        if (!VALID_SETTING_TYPES.has(s.type)) errors.push(`Invalid setting type "${s.type}" for "${s.key}".`);
        if (s.scope !== 'workspace' && s.scope !== 'user') errors.push(`Setting "${s.key}" scope must be "workspace" or "user".`);
        if (s.type === 'secret' && s.scope === 'workspace') {
          errors.push(`Secret setting "${s.key}" must use scope "user" (personal secrets are never workspace-shared).`);
        }
        if (s.options !== undefined && !Array.isArray(s.options)) errors.push(`Setting "${s.key}" options must be an array.`);
        if (s.itemKinds !== undefined && (!Array.isArray(s.itemKinds) || s.itemKinds.length > 12)) errors.push(`Setting "${s.key}" itemKinds must be an array of at most 12 entries.`);
      }
    }
  }

  if (raw.itemKinds !== undefined) {
    if (!Array.isArray(raw.itemKinds)) errors.push('itemKinds must be an array.');
    else {
      if (raw.itemKinds.length > 12) errors.push('itemKinds may contain at most 12 entries.');
      const seen = new Set();
      for (const k of raw.itemKinds) {
        if (!k || typeof k !== 'object') { errors.push('Invalid itemKind entry.'); continue; }
        if (!LOCAL_ID_RE.test(String(k.id || '')) || seen.has(k.id)) errors.push(`Invalid or duplicate itemKind id: "${k.id}".`);
        seen.add(k.id);
        if (typeof k.label !== 'string' || !k.label.trim() || k.label.length > 48) errors.push(`itemKind "${k.id}" requires a label up to 48 characters.`);
        if (typeof k.description !== 'string' || !k.description.trim() || k.description.length > 160) errors.push(`itemKind "${k.id}" requires a description up to 160 characters.`);
      }
    }
  }

  if (raw.commands !== undefined) {
    if (!Array.isArray(raw.commands)) errors.push('commands must be an array.');
    else {
      if (raw.commands.length > 32) errors.push('commands may contain at most 32 entries.');
      const seen = new Set();
      for (const c of raw.commands) {
        if (!c || typeof c !== 'object') { errors.push('Invalid command entry.'); continue; }
        if (!LOCAL_ID_RE.test(String(c.id || '')) || seen.has(c.id)) errors.push(`Invalid or duplicate command id: "${c.id}".`);
        seen.add(c.id);
        if (typeof c.title !== 'string' || !c.title.trim() || c.title.length > 80) errors.push(`command "${c.id}" requires a title up to 80 characters.`);
      }
    }
  }

  if (raw.itemActions !== undefined) {
    if (!Array.isArray(raw.itemActions)) errors.push('itemActions must be an array.');
    else {
      if (raw.itemActions.length > 24) errors.push('itemActions may contain at most 24 entries.');
      const seen = new Set();
      for (const a of raw.itemActions) {
        if (!a || typeof a !== 'object') { errors.push('Invalid itemAction entry.'); continue; }
        if (!LOCAL_ID_RE.test(String(a.id || '')) || seen.has(a.id)) errors.push(`Invalid or duplicate itemAction id: "${a.id}".`);
        seen.add(a.id);
        if (typeof a.label !== 'string' || !a.label.trim() || a.label.length > 64) errors.push(`itemAction "${a.id}" requires a label up to 64 characters.`);
      }
    }
  }

  if (raw.widgets !== undefined) {
    if (!Array.isArray(raw.widgets)) errors.push('widgets must be an array.');
    else {
      if (raw.widgets.length > 8) errors.push('widgets may contain at most 8 entries.');
      const seen = new Set();
      for (const w of raw.widgets) {
        if (!w || typeof w !== 'object') { errors.push('Invalid widget entry.'); continue; }
        if (!LOCAL_ID_RE.test(String(w.id || '')) || seen.has(w.id)) errors.push(`Invalid or duplicate widget id: "${w.id}".`);
        seen.add(w.id);
        if (typeof w.title !== 'string' || !w.title.trim() || w.title.length > 64) errors.push(`widget "${w.id}" requires a title up to 64 characters.`);
        if (w.minHeight !== undefined && (typeof w.minHeight !== 'number' || w.minHeight < 120 || w.minHeight > 640)) {
          errors.push(`widget "${w.id}" minHeight must be between 120 and 640.`);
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
      if (raw.events.length > 0 && !perms.has('events:subscribe')) {
        errors.push('Declaring events requires the "events:subscribe" permission.');
      }
    }
  }

  if (raw.schedules !== undefined) {
    if (!Array.isArray(raw.schedules)) errors.push('schedules must be an array.');
    else {
      if (raw.schedules.length > 8) errors.push('schedules may contain at most 8 entries.');
      const seen = new Set();
      for (const s of raw.schedules) {
        if (!s || typeof s !== 'object') { errors.push('Invalid schedule entry.'); continue; }
        if (!LOCAL_ID_RE.test(String(s.id || '')) || seen.has(s.id)) errors.push(`Invalid or duplicate schedule id: "${s.id}".`);
        seen.add(s.id);
        if (typeof s.label !== 'string' || !s.label.trim() || s.label.length > 80) errors.push(`Schedule "${s.id}" requires a label up to 80 characters.`);
        if (typeof s.intervalMinutes !== 'number' || s.intervalMinutes < 1 || s.intervalMinutes > 1440) {
          errors.push(`Schedule "${s.id}" intervalMinutes must be between 1 and 1440.`);
        }
      }
    }
  }

  if (raw.sproutTools !== undefined) {
    if (!Array.isArray(raw.sproutTools)) errors.push('sproutTools must be an array.');
    else {
      if (raw.sproutTools.length > 16) errors.push('sproutTools may contain at most 16 entries.');
      const seen = new Set();
      for (const t of raw.sproutTools) {
        if (!t || typeof t !== 'object') { errors.push('Invalid sproutTool entry.'); continue; }
        if (!LOCAL_ID_RE.test(String(t.name || '')) || seen.has(t.name)) errors.push(`Invalid or duplicate sproutTool name: "${t.name}".`);
        seen.add(t.name);
        if (typeof t.description !== 'string' || !t.description.trim() || t.description.length > 320) errors.push(`sproutTool "${t.name}" requires a description up to 320 characters.`);
        if (!t.parameters || typeof t.parameters !== 'object' || Array.isArray(t.parameters)) errors.push(`sproutTool "${t.name}" requires a JSON Schema parameters object.`);
      }
      if (raw.sproutTools.length > 0 && !perms.has('sprout:tools')) {
        errors.push('Declaring sproutTools requires the "sprout:tools" permission.');
      }
    }
  }

  return errors.length ? { ok: false, errors } : { ok: true, errors: [] };
}

/**
 * Normalises a manifest identically to Taro host's `validateManifest()` in
 * `src/workspaces/plugins/manifest.ts` so canonical bundle hashes match
 * byte-for-byte between Taro-Plugins CLI/site and Taro's install dialog.
 */
export function normalizeManifest(raw) {
  const r = raw;
  const id = String(r.id).trim().toLowerCase();
  const name = cleanStr(r.name, 64);
  const version = String(r.version).trim();
  const description = cleanStr(r.description, 240);

  const permissions = [];
  if (Array.isArray(r.permissions)) {
    for (const p of r.permissions) {
      if (typeof p === 'string' && VALID_PERMISSIONS.has(p) && !permissions.includes(p)) {
        permissions.push(p);
      }
    }
  }

  const netDomains = [];
  if (Array.isArray(r.netDomains)) {
    for (const d of r.netDomains.slice(0, 32)) {
      if (typeof d !== 'string') continue;
      const trimmed = d.trim();
      if (trimmed && trimmed.length <= 256 && !netDomains.includes(trimmed)) {
        netDomains.push(trimmed);
      }
    }
  }

  const settings = [];
  if (Array.isArray(r.settings)) {
    const seen = new Set();
    for (const s of r.settings.slice(0, 50)) {
      if (!s || typeof s !== 'object') continue;
      const key = typeof s.key === 'string' ? s.key.trim() : '';
      if (!LOCAL_ID_RE.test(key) || seen.has(key)) continue;
      if (!VALID_SETTING_TYPES.has(s.type)) continue;
      seen.add(key);
      const scope = s.type === 'secret' ? 'user' : s.scope === 'workspace' ? 'workspace' : 'user';
      const field = {
        key,
        label: cleanStr(s.label, 80) || key,
        type: s.type,
        scope,
      };
      const desc = cleanStr(s.description, 240);
      if (desc) field.description = desc;
      if (s.required === true) field.required = true;
      if (typeof s.default === 'string' || typeof s.default === 'number' || typeof s.default === 'boolean') {
        field.default = s.default;
      }
      const placeholder = cleanStr(s.placeholder, 120);
      if (placeholder) field.placeholder = placeholder;
      if (s.type === 'select' && Array.isArray(s.options)) {
        field.options = s.options
          .filter((o) => o && typeof o === 'object')
          .slice(0, 50)
          .map((o) => ({ label: cleanStr(o.label, 64), value: cleanStr(o.value, 64) }))
          .filter((o) => o.label && o.value);
      }
      if (s.type === 'item' && Array.isArray(s.itemKinds)) {
        field.itemKinds = s.itemKinds
          .filter((k) => typeof k === 'string')
          .slice(0, 12)
          .map((k) => cleanStr(k, 64))
          .filter(Boolean);
      }
      settings.push(field);
    }
  }

  const itemKinds = [];
  if (Array.isArray(r.itemKinds)) {
    const seen = new Set();
    for (const k of r.itemKinds.slice(0, 12)) {
      if (!k || typeof k !== 'object') continue;
      const kid = typeof k.id === 'string' ? k.id.trim() : '';
      if (!LOCAL_ID_RE.test(kid) || seen.has(kid)) continue;
      seen.add(kid);
      itemKinds.push({
        id: kid,
        label: cleanStr(k.label, 48) || kid,
        description: cleanStr(k.description, 160) || 'Custom plugin item.',
        ...(k.icon ? { icon: cleanStr(k.icon, 16) } : {}),
        embeddable: k.embeddable !== false,
        ...(typeof k.aiGuide === 'string' && k.aiGuide.trim() ? { aiGuide: k.aiGuide.trim().slice(0, 16_000) } : {}),
      });
    }
  }

  const commands = [];
  if (Array.isArray(r.commands)) {
    const seen = new Set();
    for (const c of r.commands.slice(0, 32)) {
      if (!c || typeof c !== 'object') continue;
      const cid = typeof c.id === 'string' ? c.id.trim() : '';
      if (!LOCAL_ID_RE.test(cid) || seen.has(cid)) continue;
      seen.add(cid);
      commands.push({
        id: cid,
        title: cleanStr(c.title, 80) || cid,
        ...(c.description ? { description: cleanStr(c.description, 160) } : {}),
        ...(Array.isArray(c.keywords)
          ? { keywords: c.keywords.filter((x) => typeof x === 'string').slice(0, 12).map((x) => cleanStr(x, 32)).filter(Boolean) }
          : {}),
      });
    }
  }

  const itemActions = [];
  if (Array.isArray(r.itemActions)) {
    const seen = new Set();
    for (const a of r.itemActions.slice(0, 24)) {
      if (!a || typeof a !== 'object') continue;
      const aid = typeof a.id === 'string' ? a.id.trim() : '';
      if (!LOCAL_ID_RE.test(aid) || seen.has(aid)) continue;
      seen.add(aid);
      itemActions.push({
        id: aid,
        label: cleanStr(a.label, 64) || aid,
        ...(Array.isArray(a.kinds)
          ? { kinds: a.kinds.filter((x) => typeof x === 'string').slice(0, 16).map((x) => cleanStr(x, 64)).filter(Boolean) }
          : {}),
      });
    }
  }

  const widgets = [];
  if (Array.isArray(r.widgets)) {
    const seen = new Set();
    for (const w of r.widgets.slice(0, 8)) {
      if (!w || typeof w !== 'object') continue;
      const wid = typeof w.id === 'string' ? w.id.trim() : '';
      if (!LOCAL_ID_RE.test(wid) || seen.has(wid)) continue;
      seen.add(wid);
      const minH = typeof w.minHeight === 'number' && Number.isFinite(w.minHeight)
        ? Math.max(120, Math.min(640, Math.round(w.minHeight)))
        : undefined;
      widgets.push({
        id: wid,
        title: cleanStr(w.title, 64) || wid,
        ...(w.description ? { description: cleanStr(w.description, 160) } : {}),
        ...(minH !== undefined ? { minHeight: minH } : {}),
      });
    }
  }

  const events = [];
  if (Array.isArray(r.events)) {
    for (const e of r.events) {
      if (typeof e === 'string' && VALID_EVENTS.has(e) && !events.includes(e)) {
        events.push(e);
      }
    }
  }

  const schedules = [];
  if (Array.isArray(r.schedules)) {
    const seen = new Set();
    for (const s of r.schedules.slice(0, 8)) {
      if (!s || typeof s !== 'object') continue;
      const sid = typeof s.id === 'string' ? s.id.trim() : '';
      if (!LOCAL_ID_RE.test(sid) || seen.has(sid)) continue;
      seen.add(sid);
      const mins = typeof s.intervalMinutes === 'number' && Number.isFinite(s.intervalMinutes)
        ? Math.max(1, Math.min(1440, Math.round(s.intervalMinutes)))
        : 60;
      schedules.push({
        id: sid,
        label: cleanStr(s.label, 80) || sid,
        intervalMinutes: mins,
        runOnOpen: s.runOnOpen === true,
      });
    }
  }

  const sproutTools = [];
  if (Array.isArray(r.sproutTools)) {
    const seen = new Set();
    for (const t of r.sproutTools.slice(0, 16)) {
      if (!t || typeof t !== 'object') continue;
      const tname = typeof t.name === 'string' ? t.name.trim() : '';
      if (!LOCAL_ID_RE.test(tname) || seen.has(tname)) continue;
      seen.add(tname);
      const params = t.parameters && typeof t.parameters === 'object' && !Array.isArray(t.parameters)
        ? t.parameters
        : { type: 'object', properties: {} };
      sproutTools.push({
        name: tname,
        description: cleanStr(t.description, 320) || tname,
        parameters: params,
        readOnly: t.readOnly === true,
      });
    }
  }

  let iconUrl;
  if (typeof r.iconUrl === 'string') {
    const trimmedIcon = r.iconUrl.trim();
    const dataMatch = /^data:image\/(svg\+xml|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(trimmedIcon);
    if (dataMatch && isStrictBase64(dataMatch[2]) && trimmedIcon.length <= 16_384) {
      if (dataMatch[1] === 'svg+xml') {
        const decoded = Buffer.from(dataMatch[2], 'base64').toString('utf8');
        if (sanitizeSvgText(decoded)) iconUrl = trimmedIcon;
      } else {
        iconUrl = trimmedIcon;
      }
    } else if (/^https:\/\//i.test(trimmedIcon) && trimmedIcon.length <= 512) {
      iconUrl = trimmedIcon;
    } else if (/^(?!\/)(?!.*\.\.)[a-zA-Z0-9._/-]{1,128}\.(?:svg|png|webp)$/i.test(trimmedIcon)) {
      iconUrl = trimmedIcon;
    }
  }

  return {
    apiVersion: 1,
    id,
    name,
    version,
    description,
    ...(r.author ? { author: cleanStr(r.author, 80) } : {}),
    ...(r.homepage && typeof r.homepage === 'string' && /^https:\/\//i.test(r.homepage.trim())
      ? { homepage: r.homepage.trim().slice(0, 300) }
      : {}),
    ...(r.icon ? { icon: cleanStr(r.icon, 16) } : {}),
    ...(iconUrl ? { iconUrl } : {}),
    ...(r.entry && typeof r.entry === 'string' ? { entry: r.entry.trim().slice(0, 256) } : {}),
    ...(r.styles && typeof r.styles === 'string' ? { styles: r.styles.trim().slice(0, 256) } : {}),
    permissions,
    ...(netDomains.length ? { netDomains } : {}),
    ...(settings.length ? { settings } : {}),
    ...(itemKinds.length ? { itemKinds } : {}),
    ...(commands.length ? { commands } : {}),
    ...(itemActions.length ? { itemActions } : {}),
    ...(widgets.length ? { widgets } : {}),
    ...(events.length ? { events } : {}),
    ...(schedules.length ? { schedules } : {}),
    ...(sproutTools.length ? { sproutTools } : {}),
    ...(r.hasCustomSettings === true ? { hasCustomSettings: true } : {}),
    ...(typeof r.aiGuide === 'string' && r.aiGuide.trim() ? { aiGuide: r.aiGuide.trim().slice(0, 16_000) } : {}),
  };
}

export function stripSchemaKey(obj) {
  const copy = { ...obj };
  delete copy.$schema;
  return copy;
}

/**
 * Deterministic canonical JSON serialiser (sorted object keys, omitting undefined).
 * Matches `canonicalJson` in Taro's `src/workspaces/plugins/manifest.ts`.
 */
export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => (v === undefined ? 'null' : canonicalJson(v))).join(',')}]`;
  }
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
}

export function hashBundle(bundle) {
  const normalizedManifest = normalizeManifest(stripSchemaKey(bundle.manifest));
  const payload = canonicalJson({
    manifest: normalizedManifest,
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

export async function buildPluginSource(pluginDir, { quiet = false, dev = false } = {}) {
  const absDir = path.resolve(pluginDir);
  const srcEntry = findSourceEntry(absDir);
  if (!srcEntry) return { built: false };

  const manifestPath = path.join(absDir, 'manifest.json');
  const rawManifest = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    : {};
  const outRel = rawManifest.entry || 'plugin.js';
  const outfile = resolveInsideDir(absDir, outRel);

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
    sourcemap: dev ? 'inline' : false,
    logLevel: quiet ? 'silent' : 'warning',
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
  const entryPath = resolveInsideDir(absDir, entryRel);
  if (!fs.existsSync(entryPath)) {
    throw new Error(`Entry file "${entryRel}" not found in ${absDir}`);
  }
  const code = fs.readFileSync(entryPath, 'utf8');
  if (!code.trim()) throw new Error(`Entry file "${entryRel}" is empty.`);

  let styles;
  if (manifest.styles) {
    const stylesPath = resolveInsideDir(absDir, manifest.styles);
    if (!fs.existsSync(stylesPath)) {
      throw new Error(`Styles file "${manifest.styles}" not found in ${absDir}`);
    }
    const rawStyles = fs.readFileSync(stylesPath, 'utf8');
    if (rawStyles) styles = rawStyles;
  }

  let bundleManifest = normalizeManifest(manifest);
  if (bundleManifest.iconUrl && !bundleManifest.iconUrl.startsWith('data:') && !/^https?:\/\//i.test(bundleManifest.iconUrl)) {
    const iconPath = resolveInsideDir(absDir, bundleManifest.iconUrl);
    if (fs.existsSync(iconPath) && /\.svg$/i.test(iconPath)) {
      const svgText = fs.readFileSync(iconPath, 'utf8');
      const safeSvg = sanitizeSvgText(svgText);
      if (!safeSvg) {
        throw new Error(`SVG icon "${bundleManifest.iconUrl}" in ${absDir} failed safety checks (no scripts, foreignObject, event handlers, or external hrefs; max 12 KB).`);
      }
      const dataUrl = `data:image/svg+xml;base64,${Buffer.from(safeSvg, 'utf8').toString('base64')}`;
      if (dataUrl.length <= 16_384) {
        bundleManifest = { ...bundleManifest, iconUrl: dataUrl };
      } else {
        const { iconUrl: _drop, ...rest } = bundleManifest;
        bundleManifest = rest;
      }
    } else {
      const { iconUrl: _drop, ...rest } = bundleManifest;
      bundleManifest = rest;
    }
  }

  const bundle = {
    format: 'taro-plugin-bundle-v1',
    manifest: bundleManifest,
    code,
    ...(styles ? { styles } : {}),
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

async function cmdValidate(dir, { skipBuild = false } = {}) {
  if (!skipBuild) await buildPluginSource(dir, { quiet: true });
  const { manifest, byteSize, sha256 } = readPluginDir(dir);
  console.log(`OK  ${manifest.id}@${manifest.version} (${(byteSize / 1024).toFixed(1)} KB, sha256: ${sha256.slice(0, 12)}...)`);
  return { manifest, byteSize, sha256 };
}

async function cmdValidateAll() {
  const pluginsRoot = path.join(REPO_ROOT, 'plugins');
  const dirs = fs.existsSync(pluginsRoot)
    ? fs.readdirSync(pluginsRoot, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(pluginsRoot, d.name))
    : [];
  const seenIds = new Set();
  const byDir = new Map();
  for (const dir of dirs) {
    const { manifest } = await cmdValidate(dir);
    if (seenIds.has(manifest.id)) throw new Error(`Duplicate plugin id "${manifest.id}".`);
    seenIds.add(manifest.id);
    byDir.set(path.resolve(dir), manifest);
  }
  const registryPath = path.join(REPO_ROOT, 'registry.json');
  if (fs.existsSync(registryPath)) {
    const reg = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    if (reg.version !== 1 || !Array.isArray(reg.plugins)) {
      throw new Error('registry.json must have version: 1 and a plugins array.');
    }
    if (reg.mirrors !== undefined) {
      if (!Array.isArray(reg.mirrors) || reg.mirrors.length > 8) {
        throw new Error('registry.json mirrors must be an array of at most 8 HTTPS origins.');
      }
      for (const m of reg.mirrors) {
        if (typeof m !== 'string' || !/^https:\/\//i.test(m)) {
          throw new Error(`Invalid mirror URL in registry.json: ${m}`);
        }
      }
    }
    if (reg.plugins.length > 200) {
      throw new Error('registry.json may list at most 200 plugins.');
    }
    const regIds = new Set();
    for (const entry of reg.plugins) {
      if (!PLUGIN_ID_RE.test(String(entry.id || ''))) throw new Error(`Invalid plugin id in registry.json: ${entry.id}`);
      if (regIds.has(entry.id)) throw new Error(`Duplicate plugin id in registry.json: ${entry.id}`);
      regIds.add(entry.id);
      if (typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 64) {
        throw new Error(`Invalid name in registry.json for ${entry.id}`);
      }
      if (typeof entry.version !== 'string' || !VERSION_RE.test(entry.version)) {
        throw new Error(`Invalid version in registry.json for ${entry.id}`);
      }
      if (typeof entry.description !== 'string' || !entry.description.trim() || entry.description.length > 240) {
        throw new Error(`Invalid description in registry.json for ${entry.id}`);
      }
      if (entry.author !== undefined && (typeof entry.author !== 'string' || entry.author.length > 80)) {
        throw new Error(`Invalid author in registry.json for ${entry.id}`);
      }
      if (entry.icon !== undefined && (typeof entry.icon !== 'string' || entry.icon.length > 16)) {
        throw new Error(`Invalid icon in registry.json for ${entry.id}`);
      }
      if (entry.official !== undefined && typeof entry.official !== 'boolean') {
        throw new Error(`Invalid official flag in registry.json for ${entry.id}`);
      }
      if (entry.tags !== undefined) {
        if (!Array.isArray(entry.tags) || entry.tags.length > 8 || entry.tags.some((t) => typeof t !== 'string' || !t.trim() || t.length > 32)) {
          throw new Error(`Invalid tags in registry.json for ${entry.id}`);
        }
      }
      if (!/^https:\/\//i.test(String(entry.manifestUrl || ''))) throw new Error(`manifestUrl must use HTTPS: ${entry.manifestUrl}`);
      if (entry.bundleUrl !== undefined && (!/^https:\/\//i.test(String(entry.bundleUrl)) || String(entry.bundleUrl).length > 512)) {
        throw new Error(`bundleUrl must use HTTPS (<= 512 chars): ${entry.bundleUrl}`);
      }
      if (entry.sha256 !== undefined && (typeof entry.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(entry.sha256))) {
        throw new Error(`sha256 must be a 64-char lowercase hex digest in registry.json for ${entry.id}`);
      }
      if (entry.homepage !== undefined && !/^https:\/\//i.test(String(entry.homepage))) throw new Error(`homepage must use HTTPS: ${entry.homepage}`);
      if (entry.iconUrl !== undefined && !/^https:\/\//i.test(String(entry.iconUrl))) throw new Error(`iconUrl must use HTTPS: ${entry.iconUrl}`);
      if (entry.localDir) {
        const resolvedLocal = resolveInsideDir(REPO_ROOT, entry.localDir);
        const localManifest = byDir.get(resolvedLocal);
        if (!localManifest) throw new Error(`registry.json localDir "${entry.localDir}" was not found under plugins/.`);
        if (localManifest.id !== entry.id) {
          throw new Error(`registry.json id "${entry.id}" does not match ${entry.localDir}/manifest.json id "${localManifest.id}".`);
        }
        if (localManifest.version !== entry.version) {
          throw new Error(`registry.json version "${entry.version}" for ${entry.id} does not match manifest.json "${localManifest.version}".`);
        }
      }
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
        .replace(/__PLUGIN_NAME__/g, vars.pluginName)
        .replace(/__SDK_DTS_PATH__/g, vars.sdkDtsPath);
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
  const srcDir = path.join(targetDir, 'src');
  const sdkDtsPath = path.relative(srcDir, path.join(REPO_ROOT, 'sdk', 'index.d.ts')).split(path.sep).join('/');
  copyTemplateRecursive(templateDir, targetDir, { pluginId, pluginName, sdkDtsPath });
  console.log(`Scaffolded new ${useTs ? 'TypeScript ' : ''}plugin "${pluginId}" at ${targetDir}`);
  console.log(`Next:\n  npm run dev -- ${path.relative(REPO_ROOT, targetDir)}`);
}

async function cmdBuildRegistry(outDirArg, baseUrlArg) {
  const outDir = path.resolve(outDirArg || path.join(REPO_ROOT, 'dist'));
  const baseUrl = (baseUrlArg || process.env.PLUGINS_BASE_URL || 'https://plugins.taro.day').replace(/\/+$/, '');
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  // Copy SDK schemas so $schema links resolve on Cloudflare Pages.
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
      const localPath = resolveInsideDir(REPO_ROOT, entry.localDir);
      await buildPluginSource(localPath, { quiet: true });
      const { manifest, bundle, byteSize, sha256 } = readPluginDir(localPath);
      const pluginOutDir = resolveInsideDir(outDir, entry.localDir);
      const relUrlBase = `/${entry.localDir.replace(/^\/+|\/+$/g, '')}`;
      const bundleFileName = `${manifest.id}-${manifest.version}.taro-plugin.json`;
      fs.mkdirSync(pluginOutDir, { recursive: true });
      fs.writeFileSync(path.join(pluginOutDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
      const entryOut = resolveInsideDir(pluginOutDir, manifest.entry || 'plugin.js');
      fs.mkdirSync(path.dirname(entryOut), { recursive: true });
      fs.writeFileSync(entryOut, bundle.code);
      if (manifest.styles && bundle.styles !== undefined) {
        const stylesOut = resolveInsideDir(pluginOutDir, manifest.styles);
        fs.mkdirSync(path.dirname(stylesOut), { recursive: true });
        fs.writeFileSync(stylesOut, bundle.styles);
      }
      let iconHref = null;
      const iconCandidates = [];
      if (
        typeof manifest.iconUrl === 'string' &&
        manifest.iconUrl.trim() &&
        !manifest.iconUrl.trim().startsWith('data:') &&
        !/^https:\/\//i.test(manifest.iconUrl.trim())
      ) {
        iconCandidates.push(manifest.iconUrl.trim());
      }
      for (const fallbackIcon of ['icon.svg', 'icon.png', 'icon.webp']) {
        if (!iconCandidates.includes(fallbackIcon)) iconCandidates.push(fallbackIcon);
      }
      for (const iconFile of iconCandidates) {
        let iconSrc;
        let iconDest;
        try {
          iconSrc = resolveInsideDir(localPath, iconFile);
          iconDest = resolveInsideDir(pluginOutDir, iconFile);
        } catch {
          continue;
        }
        if (fs.existsSync(iconSrc)) {
          fs.mkdirSync(path.dirname(iconDest), { recursive: true });
          if (/\.svg$/i.test(iconFile)) {
            const safeSvg = sanitizeSvgText(fs.readFileSync(iconSrc, 'utf8'));
            if (!safeSvg) throw new Error(`Refusing to publish unsafe SVG icon: ${iconSrc}`);
            fs.writeFileSync(iconDest, safeSvg, 'utf8');
          } else {
            fs.copyFileSync(iconSrc, iconDest);
          }
          const cleanIconRel = iconFile.replace(/^\/+/, '').split(path.sep).join('/');
          iconHref = `${relUrlBase}/${cleanIconRel}`;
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
      outEntry.bundleUrl = `${baseUrl}${relUrlBase}/${bundleFileName}`;
      outEntry.sha256 = sha256;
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
    [
      '/*',
      '  Access-Control-Allow-Origin: *',
      '  Access-Control-Allow-Methods: GET, HEAD, OPTIONS',
      '  X-Content-Type-Options: nosniff',
      '  Referrer-Policy: no-referrer',
      '  Cache-Control: public, max-age=300',
      '/registry.json',
      '  Cache-Control: public, max-age=60, must-revalidate',
      '/plugins/*/manifest.json',
      '  Cache-Control: public, max-age=60, must-revalidate',
      '/plugins/*/*.taro-plugin.json',
      '  Cache-Control: public, max-age=3600',
      '/sdk/*.d.ts',
      '  Content-Type: text/plain; charset=utf-8',
      '/plugins/*.svg',
      "  Content-Security-Policy: default-src 'none'; script-src 'none'; sandbox",
      '/plugins/*/*.svg',
      "  Content-Security-Policy: default-src 'none'; script-src 'none'; sandbox",
      '',
    ].join('\n')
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

const DEV_RELAY_SAFE_REDIRECT_HEADERS = new Set(['accept', 'accept-language', 'user-agent']);
const DEV_RELAY_MAX_REQ_BYTES = 1024 * 1024;
const DEV_RELAY_MAX_RESP_BYTES = 5 * 1024 * 1024;
const DEV_RELAY_TIMEOUT_MS = 20_000;
const DEV_RELAY_MAX_REDIRECTS = 3;
const DEV_RELAY_MAX_HEADERS = 24;

function constantTimeEquals(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function normaliseDevOrigin(raw) {
  try {
    const u = new URL(raw);
    const proto = u.protocol.toLowerCase();
    const host = u.hostname.toLowerCase().replace(/\.+$/, '');
    if (!host) return '';
    const port = u.port || (proto === 'https:' ? '443' : proto === 'http:' ? '80' : '');
    const isDefault = (proto === 'https:' && port === '443') || (proto === 'http:' && port === '80');
    return `${proto}//${host}${port && !isDefault ? `:${port}` : ''}`;
  } catch {
    return '';
  }
}

function matchesDevNetDomains(urlStr, netDomains) {
  if (!Array.isArray(netDomains) || netDomains.length === 0) return false;
  let target;
  try {
    target = new URL(urlStr);
  } catch {
    return false;
  }
  if (target.protocol !== 'https:' || target.username || target.password) return false;
  const targetHost = target.hostname.toLowerCase().replace(/\.+$/, '');
  const targetPort = target.port || '443';
  for (const raw of netDomains) {
    const pat = String(raw || '').trim();
    if (!pat) continue;
    // Dynamic {{setting:...}} templates are configured in the browser playground; allow any public HTTPS host.
    if (DOMAIN_TEMPLATE_RE.test(pat)) return true;
    const wild = /^https:\/\/\*\.([a-z0-9.-]+)(?::(\d+))?(\/.*)?$/i.exec(pat);
    if (wild) {
      const base = wild[1].toLowerCase().replace(/\.+$/, '');
      const port = wild[2] || '443';
      const prefix = wild[3] || '';
      if (port !== targetPort) continue;
      if (!targetHost.endsWith(`.${base}`) || targetHost.length <= base.length + 1) continue;
      if (prefix && prefix !== '/') {
        if (/%2e|%2f|%5c/i.test(target.pathname)) continue;
        const clean = prefix.endsWith('/') ? prefix : `${prefix}/`;
        const bare = prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
        if (target.pathname !== bare && !target.pathname.startsWith(clean)) continue;
      }
      return true;
    }
    try {
      const p = new URL(pat);
      if (p.protocol !== 'https:') continue;
      if (p.hostname.toLowerCase().replace(/\.+$/, '') !== targetHost) continue;
      if ((p.port || '443') !== targetPort) continue;
      if (p.pathname && p.pathname !== '/') {
        if (/%2e|%2f|%5c/i.test(target.pathname)) continue;
        const clean = p.pathname.endsWith('/') ? p.pathname : `${p.pathname}/`;
        const bare = p.pathname.endsWith('/') ? p.pathname.slice(0, -1) : p.pathname;
        if (target.pathname !== bare && !target.pathname.startsWith(clean)) continue;
      }
      return true;
    } catch {
      continue;
    }
  }
  return false;
}

async function assertPublicRelayHost(hostname) {
  if (isPrivateOrReservedHost(hostname)) {
    throw Object.assign(new Error('Dev relay blocks localhost, private network, and metadata hosts.'), { statusCode: 400 });
  }
  const cleanHost = String(hostname || '').replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  try {
    const records = await dns.lookup(cleanHost, { all: true });
    for (const rec of records) {
      if (isPrivateOrReservedHost(rec.address)) {
        throw Object.assign(new Error('Dev relay blocked target resolving to a private or reserved IP address.'), { statusCode: 400 });
      }
    }
  } catch (err) {
    if (err && err.statusCode === 400) throw err;
    throw Object.assign(new Error('Dev relay could not resolve target hostname.'), { statusCode: 502 });
  }
}

async function readFetchBodyCapped(res, maxBytes) {
  const len = Number(res.headers.get('content-length') || 0);
  if (len > maxBytes) {
    await res.body?.cancel().catch(() => {});
    return null;
  }
  if (!res.body) {
    const text = await res.text();
    return Buffer.byteLength(text, 'utf8') > maxBytes ? null : text;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength))).toString('utf8');
}

async function cmdDev(dir, port) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid port "${port}". Provide an integer between 1 and 65535.`);
  }
  const absDir = path.resolve(dir);
  const rawPlaygroundHtml = fs.readFileSync(path.join(__dirname, 'sandbox-playground.html'), 'utf8');
  const devRelayToken = crypto.randomBytes(16).toString('hex');
  const playgroundHtml = rawPlaygroundHtml.replace(
    '__TARO_DEV_RELAY_TOKEN__',
    devRelayToken
  );
  await buildPluginSource(absDir, { dev: true });
  const initialLoaded = readPluginDir(absDir);
  const allowedRelayOrigins = new Set([`http://localhost:${port}`, `http://127.0.0.1:${port}`]);

  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    // 1. Playground-only routes MUST NOT send Access-Control-Allow-Origin: *
    //    so arbitrary websites cannot read the dev relay token from `/` or bundle data.
    if (urlPath === '/' || urlPath === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(playgroundHtml);
      return;
    }

    if (urlPath === '/__bundle.json') {
      const origin = String(req.headers.origin || '');
      if (origin && !allowedRelayOrigins.has(origin)) {
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Cross-origin access to /__bundle.json is forbidden.' }));
        return;
      }
      try {
        await buildPluginSource(absDir, { quiet: true, dev: true });
        const loaded = readPluginDir(absDir);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ bundle: loaded.bundle, sha256: loaded.sha256, byteSize: loaded.byteSize }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err.message }));
      }
      return;
    }

    if (urlPath === '/__relay') {
      const origin = String(req.headers.origin || '');
      if (!origin || !allowedRelayOrigins.has(origin)) {
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Cross-origin or missing-Origin access to /__relay is forbidden.' }));
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Taro-Dev-Token');
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method !== 'POST') {
        res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Method not allowed.' }));
        return;
      }
      const tokenHeader = String(req.headers['x-taro-dev-token'] || '');
      if (!constantTimeEquals(tokenHeader, devRelayToken)) {
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Missing or invalid dev relay token.' }));
        return;
      }
      try {
        const chunks = [];
        let total = 0;
        for await (const chunk of req) {
          total += chunk.length;
          if (total > DEV_RELAY_MAX_REQ_BYTES) {
            res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ error: 'Relay request body exceeds 1 MB limit.' }));
            return;
          }
          chunks.push(chunk);
        }
        let payload;
        try {
          payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Invalid JSON request body.' }));
          return;
        }
        if (payload.body !== undefined && payload.body !== null && typeof payload.body !== 'string') {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Request body must be a string.' }));
          return;
        }
        const targetUrl = String(payload.url || '').trim();
        let parsed;
        try {
          parsed = new URL(targetUrl);
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Invalid target URL.' }));
          return;
        }
        if (parsed.protocol !== 'https:') {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Dev relay only supports HTTPS URLs.' }));
          return;
        }
        if (parsed.username || parsed.password) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Dev relay rejects embedded URL credentials.' }));
          return;
        }
        let liveNetDomains = [];
        try {
          const liveManifest = JSON.parse(fs.readFileSync(path.join(absDir, 'manifest.json'), 'utf8'));
          liveNetDomains = Array.isArray(liveManifest.netDomains) ? liveManifest.netDomains : [];
        } catch {
          liveNetDomains = [];
        }
        const method = String(payload.method || 'GET').toUpperCase();
        if (!['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: `Unsupported HTTP method: ${method}` }));
          return;
        }
        let currentHeaders = {};
        if (payload.headers && typeof payload.headers === 'object' && !Array.isArray(payload.headers)) {
          let count = 0;
          for (const [k, v] of Object.entries(payload.headers)) {
            if (count >= DEV_RELAY_MAX_HEADERS) break;
            const lower = k.trim().toLowerCase();
            if (!lower || !/^[a-z0-9-]+$/.test(lower)) continue;
            if (BLOCKED_RELAY_REQ_HEADERS.has(lower) || lower.startsWith('cf-') || lower.startsWith('x-forwarded-') || lower.startsWith('sec-')) {
              continue;
            }
            if (typeof v === 'string') {
              currentHeaders[lower] = v.replace(/[\r\n\u0000]/g, '').slice(0, 4096);
              count++;
            }
          }
        }
        const reqBody = method === 'GET' || method === 'HEAD' ? undefined : (payload.body ?? undefined);
        const startOrigin = normaliseDevOrigin(targetUrl);
        let curUrl = targetUrl;

        for (let hop = 0; hop <= DEV_RELAY_MAX_REDIRECTS; hop++) {
          let hopParsed;
          try {
            hopParsed = new URL(curUrl);
          } catch {
            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ error: 'Invalid target URL.' }));
            return;
          }
          if (hopParsed.protocol !== 'https:' || hopParsed.username || hopParsed.password) {
            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ error: 'Dev relay only supports HTTPS URLs without embedded credentials.' }));
            return;
          }
          if (hop === 0 && !matchesDevNetDomains(curUrl, liveNetDomains)) {
            res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ error: 'Target URL is not allowed by manifest.netDomains.' }));
            return;
          }
          await assertPublicRelayHost(hopParsed.hostname);

          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), DEV_RELAY_TIMEOUT_MS);
          let upstream;
          try {
            upstream = await fetch(curUrl, {
              method,
              headers: currentHeaders,
              body: reqBody,
              redirect: 'manual',
              signal: controller.signal,
            });
          } finally {
            clearTimeout(timer);
          }

          if (upstream.status >= 300 && upstream.status < 400) {
            await upstream.body?.cancel().catch(() => {});
            const loc = upstream.headers.get('location');
            if (!loc || (method !== 'GET' && method !== 'HEAD')) {
              const respHeaders = {};
              upstream.headers.forEach((v, k) => {
                const lower = k.toLowerCase();
                if (EXPOSED_RELAY_RESP_HEADERS.has(lower)) respHeaders[lower] = v;
              });
              res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({
                status: upstream.status,
                statusText: upstream.statusText,
                ok: false,
                url: curUrl,
                contentType: upstream.headers.get('content-type') || '',
                headers: respHeaders,
                body: '',
              }));
              return;
            }
            let nextUrl;
            try {
              nextUrl = new URL(loc, curUrl);
            } catch {
              res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ error: 'Upstream returned an invalid redirect URL.' }));
              return;
            }
            if (normaliseDevOrigin(nextUrl.toString()) !== startOrigin) {
              const stripped = {};
              for (const [k, v] of Object.entries(currentHeaders)) {
                if (DEV_RELAY_SAFE_REDIRECT_HEADERS.has(k)) stripped[k] = v;
              }
              currentHeaders = stripped;
            }
            curUrl = nextUrl.toString();
            continue;
          }

          const respHeaders = {};
          upstream.headers.forEach((v, k) => {
            const lower = k.toLowerCase();
            if (EXPOSED_RELAY_RESP_HEADERS.has(lower)) respHeaders[lower] = v;
          });
          const bodyText = method === 'HEAD' ? '' : await readFetchBodyCapped(upstream, DEV_RELAY_MAX_RESP_BYTES);
          if (bodyText === null) {
            res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ error: 'Upstream response exceeds 5 MB limit.' }));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({
            status: upstream.status,
            statusText: upstream.statusText,
            ok: upstream.ok,
            url: curUrl,
            contentType: upstream.headers.get('content-type') || '',
            headers: respHeaders,
            body: bodyText,
          }));
          return;
        }
        res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Too many redirects.' }));
      } catch (err) {
        const status = err && typeof err.statusCode === 'number' ? err.statusCode : 502;
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err.message }));
      }
      return;
    }

    // 2. Static plugin files need CORS * so Taro (e.g. https://taro.day) can connect in Dev URL mode.
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    let currentEntry = 'plugin.js';
    try {
      const liveManifest = JSON.parse(fs.readFileSync(path.join(absDir, 'manifest.json'), 'utf8'));
      if (typeof liveManifest.entry === 'string' && liveManifest.entry.trim()) {
        currentEntry = liveManifest.entry.trim();
      }
    } catch {
      // Fall back to default plugin.js.
    }

    const relReq = urlPath.replace(/^\/+/, '');
    if (!relReq || /(?:^|\/)\./.test(relReq)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    if (relReq === currentEntry) {
      try {
        await buildPluginSource(absDir, { quiet: true, dev: true });
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(`Build error: ${err.message}`);
        return;
      }
    }

    let filePath;
    try {
      filePath = resolveInsideDir(absDir, relReq);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const mime =
      ext === '.json' ? 'application/json; charset=utf-8'
        : ext === '.js' || ext === '.mjs' ? 'application/javascript; charset=utf-8'
          : ext === '.css' ? 'text/css; charset=utf-8'
            : ext === '.svg' ? 'image/svg+xml'
              : ext === '.png' ? 'image/png'
                : ext === '.webp' ? 'image/webp'
                  : 'text/plain; charset=utf-8';
    const headers = { 'Content-Type': mime };
    if (ext === '.svg') {
      headers['Content-Security-Policy'] = "default-src 'none'; script-src 'none'; sandbox";
    }
    res.writeHead(200, headers);
    res.end(fs.readFileSync(filePath));
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Taro Plugin Dev Server running for ${initialLoaded.manifest.name} (${initialLoaded.manifest.id}@${initialLoaded.manifest.version})`);
    console.log(`  Local Playground UI:   http://localhost:${port}/`);
    console.log(`  Taro Dev Manifest URL: http://localhost:${port}/manifest.json`);
    console.log('Press Ctrl+C to stop.');
  });
}

const BOOLEAN_FLAGS = new Set(['ts']);

export function parseFlags(args) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      const key = args[i].slice(2);
      if (BOOLEAN_FLAGS.has(key)) {
        flags[key] = true;
        continue;
      }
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
      await cmdDev(positional[0], flags.port !== undefined ? Number(flags.port) : 4173);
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
