/**
 * Static site generator for plugins.taro.day.
 * Builds the plugin directory, per-plugin detail pages, developer docs,
 * and 404 page in Taro's visual style with zero external dependencies.
 */
import fs from 'node:fs';
import path from 'node:path';

const REPO_URL = 'https://github.com/W1ll-Gale/Taro-Plugins';
const TARO_APP_URL = 'https://taro.day';

const DOC_ORDER = [
  {
    slug: 'getting-started',
    title: 'Getting started',
    summary: 'Scaffold a plugin, run the local simulator, and pack a bundle in five minutes.',
  },
  {
    slug: 'architecture-and-security',
    title: 'Architecture & security',
    summary: 'Null-origin sandboxing, SHA-256 bundle pinning, and zero-knowledge key isolation.',
  },
  {
    slug: 'manifest-reference',
    title: 'Manifest reference',
    summary: 'Every field in manifest.json: permissions, domains, settings, items, widgets, and tools.',
  },
  {
    slug: 'sdk-reference',
    title: 'SDK reference',
    summary: 'Full reference for window.taro across tasks, calendars, notes, boards, sheets, storage, and net.',
  },
  {
    slug: 'styling-and-themes',
    title: 'Styling & themes',
    summary: 'Using --taro-* CSS variables so your plugin matches light, dark, and Workspace Theme Studio.',
  },
  {
    slug: 'building-api-integrations',
    title: 'API integrations',
    summary: 'Host-side secret injection, CORS relay, pagination, and idempotent task syncing.',
  },
  {
    slug: 'publishing-and-registry',
    title: 'Publishing & registry',
    summary: 'Hosting bundles, adding plugins to registry.json, and shipping safe updates.',
  },
];

const PERMISSION_INFO = {
  'workspace:tree': {
    label: 'Workspace structure',
    detail: 'List item titles, kinds and hierarchy in this workspace.',
  },
  'tasks:read': {
    label: 'Read tasks',
    detail: 'Read tasks, due dates, labels and completion status.',
  },
  'tasks:write': {
    label: 'Write tasks',
    detail: 'Create, update, complete and archive tasks in task lists.',
  },
  'calendar:read': {
    label: 'Read calendars',
    detail: 'Read calendar events and schedules.',
  },
  'calendar:write': {
    label: 'Write calendars',
    detail: 'Create, update and delete calendar events.',
  },
  'notes:read': {
    label: 'Read notes',
    detail: 'Read note text and blocks.',
  },
  'notes:write': {
    label: 'Write notes',
    detail: 'Create and edit notes.',
  },
  'boards:read': {
    label: 'Read boards',
    detail: 'Read board elements and notes.',
  },
  'boards:write': {
    label: 'Write boards',
    detail: 'Add or update elements on boards.',
  },
  'sheets:read': {
    label: 'Read spreadsheets',
    detail: 'Read sheet cells and formulas.',
  },
  'sheets:write': {
    label: 'Write spreadsheets',
    detail: 'Update cells and values in spreadsheets.',
  },
  'events:subscribe': {
    label: 'Workspace events',
    detail: 'React when items or tasks are created, updated or completed.',
  },
  'sprout:tools': {
    label: 'Sprout assistant tools',
    detail: 'Register tools that Sprout can call when you chat with it.',
  },
  'storage:workspace': {
    label: 'Shared plugin storage',
    detail: 'Store encrypted plugin data shared with workspace members.',
  },
  'storage:user': {
    label: 'Personal plugin storage',
    detail: 'Store private encrypted plugin data synced across your devices.',
  },
  'secrets:read': {
    label: 'Read raw secrets',
    detail: 'Read your personal secret values directly in plugin code.',
    sensitive: true,
  },
  net: {
    label: 'External network access',
    detail: 'Make HTTP requests to the approved external domains listed below.',
  },
  'net:relay': {
    label: 'Taro HTTP relay',
    detail: 'Route CORS-blocked API requests through Taro\'s stateless relay (sees request and response in transit without storing them).',
    sensitive: true,
  },
};

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/`[^`]*`/g, (m) => m.slice(1, -1))
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'section';
}

function mascotSvg(mood = 'happy', size = 26) {
  const face =
    mood === 'sleepy'
      ? `<path d="M78,112 L94,112" stroke="#2A1D16" stroke-width="6" stroke-linecap="round"/>
         <path d="M148,112 L164,112" stroke="#2A1D16" stroke-width="6" stroke-linecap="round"/>
         <circle cx="120" cy="152" r="5" fill="#2A1D16"/>
         <g fill="#B78FFF" font-family="Fredoka, sans-serif" font-weight="600">
           <text x="152" y="52" font-size="22" opacity="0.9">z</text>
           <text x="169" y="38" font-size="16" opacity="0.7">z</text>
         </g>`
      : `<path d="M77,110 Q85,98 93,110" stroke="#2A1D16" stroke-width="6" stroke-linecap="round" fill="none"/>
         <path d="M147,110 Q155,98 163,110" stroke="#2A1D16" stroke-width="6" stroke-linecap="round" fill="none"/>
         <path d="M92,146 Q120,170 148,146" stroke="#2A1D16" stroke-width="7" stroke-linecap="round" fill="none"/>`;

  return `<svg viewBox="0 0 240 240" width="${size}" height="${size}" fill="none" aria-hidden="true">
    <path d="M55,150 Q33,172 40,192" stroke="#FF4785" stroke-width="12" stroke-linecap="round"/>
    <path d="M185,150 Q207,172 200,192" stroke="#FF4785" stroke-width="12" stroke-linecap="round"/>
    <path d="M119,34 Q116,16 123,5" stroke="#1FBB74" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="129" cy="9" rx="11" ry="6.5" fill="#1FBB74" transform="rotate(-28 129 9)"/>
    <path d="M120,34 C158,30 196,52 206,92 C216,132 208,176 172,200 C136,224 88,222 58,194 C28,166 22,118 42,82 C62,46 82,38 120,34 Z" fill="#F3DDC9" stroke="#FF4785" stroke-width="7"/>
    <path d="M122,31 C160,27 199,50 209,90 C219,135 205,179 169,203 C133,227 85,219 55,191 C25,163 19,115 45,79 C65,43 79,35 122,31 Z" stroke="#2A1D16" stroke-width="2.5" opacity="0.4" fill="none"/>
    <ellipse cx="78" cy="140" rx="13" ry="8" fill="#FF4785" opacity="0.35"/>
    <ellipse cx="162" cy="140" rx="13" ry="8" fill="#FF4785" opacity="0.35"/>
    ${face}
  </svg>`;
}

const ICONS = {
  copy: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
  download: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>`,
  external: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>`,
  search: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`,
  sun: `<svg class="theme-icon-sun" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
  moon: `<svg class="theme-icon-moon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
  github: `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.69-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.08 0 4.41-2.69 5.38-5.26 5.67.41.36.78 1.06.78 2.14 0 1.54-.01 2.79-.01 3.17 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg>`,
  arrowRight: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`,
  shield: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>`,
  globe: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>`,
  key: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/></svg>`,
};

function renderPage({ title, description, activeNav, body }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="referrer" content="no-referrer" />
  <meta name="color-scheme" content="light dark" />
  <meta name="theme-color" content="#ffffff" data-light="#ffffff" data-dark="#1c1917" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <script src="/assets/theme-init.js"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/assets/site.css" />
</head>
<body>
  <div class="site-wrap">
    <header class="site-header">
      <div class="site-header-inner">
        <a class="brand-link" href="/">
          <span class="brand-mark">${mascotSvg('happy', 26)}</span>
          <span class="brand-name">Taro <span class="brand-sub">Plugins</span></span>
        </a>

        <nav class="nav-tabs" aria-label="Primary">
          <a class="nav-tab" href="/"${activeNav === 'directory' ? ' aria-current="page"' : ''}>Directory</a>
          <a class="nav-tab" href="/docs/"${activeNav === 'docs' ? ' aria-current="page"' : ''}>Docs</a>
          <a class="nav-tab" href="/sdk/index.d.ts">SDK</a>
        </nav>

        <div class="header-actions">
          <a class="icon-btn hide-xs" href="${TARO_APP_URL}" rel="noopener noreferrer">
            <span>Open Taro</span>
            ${ICONS.external}
          </a>
          <a class="icon-btn icon-btn--square" href="${REPO_URL}" target="_blank" rel="noopener noreferrer" aria-label="GitHub repository" title="GitHub">
            ${ICONS.github}
          </a>
          <button type="button" class="icon-btn icon-btn--square" data-theme-toggle aria-label="Toggle colour theme" title="Toggle theme">
            ${ICONS.sun}${ICONS.moon}
          </button>
        </div>
      </div>
    </header>

    <main class="page-main">
      ${body}
    </main>

    <footer class="site-footer">
      <div class="site-footer-inner">
        <span>Open-source plugin directory &amp; SDK for <a href="${TARO_APP_URL}" rel="noopener noreferrer">Taro</a>.</span>
        <div class="footer-links">
          <a href="/registry.json">registry.json</a>
          <a href="/sdk/schema/manifest.schema.json">Manifest schema</a>
          <a href="/docs/getting-started/">Docs</a>
          <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">GitHub</a>
        </div>
      </div>
    </footer>
  </div>
  <script src="/assets/site.js" defer></script>
</body>
</html>
`;
}

// ===================================================
// Lightweight syntax highlighting & Markdown renderer
// ===================================================

function highlightCode(raw, lang) {
  const safe = esc(raw);
  const l = (lang || '').toLowerCase();

  if (l === 'json') {
    return safe.replace(
      /(&quot;(?:\\.|[^&]|&(?!quot;))*?&quot;)(\s*:)?|&(?:#\d+|#x[0-9a-f]+|[a-z]+);|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/gi,
      (m, str, colon, lit, num) => {
        if (str) {
          return colon
            ? `<span class="tok-key">${str}</span>${colon}`
            : `<span class="tok-str">${str}</span>`;
        }
        if (lit) return `<span class="tok-kw">${lit}</span>`;
        if (num) return `<span class="tok-num">${num}</span>`;
        return m;
      }
    );
  }

  if (l === 'bash' || l === 'sh' || l === 'shell') {
    return safe
      .split('\n')
      .map((line) => {
        if (/^\s*#/.test(line)) return `<span class="tok-com">${line}</span>`;
        return line.replace(/^(\s*)(npm|npx|git|node|wrangler|curl)\b/, '$1<span class="tok-kw">$2</span>');
      })
      .join('\n');
  }

  if (l === 'js' || l === 'javascript' || l === 'ts' || l === 'typescript') {
    return safe.replace(
      /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(&#39;(?:\\.|[^&]|&(?!#39;))*?&#39;|&quot;(?:\\.|[^&]|&(?!quot;))*?&quot;|`[^`]*`)|&(?:#\d+|#x[0-9a-f]+|[a-z]+);|\b(const|let|var|function|async|await|return|if|else|for|of|in|try|catch|throw|new|import|export|from|type|interface|true|false|null|undefined)\b|\b(\d+(?:\.\d+)?)\b/g,
      (m, com, str, kw, num) => {
        if (com) return `<span class="tok-com">${com}</span>`;
        if (str) return `<span class="tok-str">${str}</span>`;
        if (kw) return `<span class="tok-kw">${kw}</span>`;
        if (num) return `<span class="tok-num">${num}</span>`;
        return m;
      }
    );
  }

  if (l === 'css') {
    return safe.replace(
      /(\/\*[\s\S]*?\*\/)|(--[a-z0-9-]+)|([a-z-]+)(\s*:)/gi,
      (m, com, cssVar, prop, colon) => {
        if (com) return `<span class="tok-com">${com}</span>`;
        if (cssVar) return `<span class="tok-str">${cssVar}</span>`;
        if (prop) return `<span class="tok-key">${prop}</span>${colon}`;
        return m;
      }
    );
  }

  return safe;
}

function renderCodeBlock(code, lang) {
  const trimmed = code.replace(/\n$/, '');
  const label = lang ? esc(lang) : 'text';
  return `<div class="code-block">
    <div class="code-header">
      <span>${label}</span>
      <button type="button" class="code-copy-btn" data-copy="${esc(trimmed)}">Copy</button>
    </div>
    <pre><code>${highlightCode(trimmed, lang)}</code></pre>
  </div>`;
}

export function rewriteDocLink(href) {
  const raw = String(href || '').trim();
  if (!raw || raw.includes('\u0000')) return '#';
  if (/^(?:https?:\/\/|mailto:)/i.test(raw) || raw.startsWith('#')) return raw;
  if (raw.startsWith('/')) {
    return raw.startsWith('//') ? '#' : raw;
  }
  const [rawPath, hash] = raw.split('#');
  const suffix = hash ? `#${hash}` : '';
  const docMatch = /^(?:\.\/)?([a-z0-9-]+)\.md$/i.exec(rawPath);
  if (docMatch) {
    return `/docs/${docMatch[1]}/${suffix}`;
  }
  if (rawPath.startsWith('../sdk/')) {
    return `/sdk/${rawPath.slice('../sdk/'.length)}${suffix}`;
  }
  if (rawPath.startsWith('../plugins/')) {
    const clean = rawPath.slice('../plugins/'.length).replace(/\/?$/, '');
    return `/plugins/${clean}/${suffix}`;
  }
  if (rawPath === '../registry.json') {
    return `/registry.json${suffix}`;
  }
  if (rawPath === '../CONTRIBUTING.md' || rawPath === '../README.md') {
    return `${REPO_URL}/blob/main/${rawPath.slice(3)}${suffix}`;
  }
  // Reject unknown schemes (e.g. javascript:, data:, vbscript:) on relative fallback links.
  if (/^[a-z][a-z0-9+.-]*:/i.test(rawPath)) return '#';
  return raw;
}

export function renderInline(text) {
  const placeholders = [];
  const stash = (html) => {
    const idx = placeholders.length;
    placeholders.push(html);
    return `\u0000${idx}\u0000`;
  };

  // Strip NUL bytes up front so user input cannot spoof placeholder tokens.
  let out = String(text ?? '').replace(/\u0000/g, '');

  // Protect inline code spans first
  out = out.replace(/`([^`]+)`/g, (_, inner) => stash(`<code>${esc(inner)}</code>`));

  // Escape remaining raw HTML
  out = esc(out);

  // Links: [label](href)
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, rawHref) => {
    if (rawHref.includes('\u0000')) return label;
    const unescapedHref = rawHref
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
    const href = rewriteDocLink(unescapedHref);
    const external = /^https?:\/\//i.test(href);
    const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
    return stash(`<a href="${esc(href)}"${attrs}>${renderInlineNoLinks(label)}</a>`);
  });

  out = renderInlineEmphasis(out);

  // Unwrap nested placeholders (e.g. inline code inside a link label)
  let guard = 0;
  while (out.includes('\u0000') && guard++ < 8) {
    out = out.replace(/\u0000(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)]);
  }
  return out;
}

function renderInlineNoLinks(escapedLabel) {
  return renderInlineEmphasis(escapedLabel);
}

function renderInlineEmphasis(s) {
  return s
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    .replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
}

function renderMarkdown(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  const usedSlugs = new Map();
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Fenced code block
    const fence = /^```([a-zA-Z0-9_-]*)\s*$/.exec(line);
    if (fence) {
      const lang = fence[1] || '';
      const buf = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      html.push(renderCodeBlock(buf.join('\n'), lang));
      continue;
    }

    // Horizontal rule
    if (/^\s*(?:---|\*\*\*|___)\s*$/.test(line)) {
      html.push('<hr />');
      i++;
      continue;
    }

    // Heading (H1-H6, deduplicated IDs)
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2].trim();
      const baseSlug = slugify(text) || 'section';
      const count = usedSlugs.get(baseSlug) || 0;
      usedSlugs.set(baseSlug, count + 1);
      const id = count === 0 ? baseSlug : `${baseSlug}-${count + 1}`;
      html.push(`<h${level} id="${esc(id)}">${renderInline(text)}</h${level}>`);
      i++;
      continue;
    }

    // Blockquote
    if (/^\s*>\s?/.test(line)) {
      const qLines = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        qLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      html.push(`<blockquote>${renderMarkdown(qLines.join('\n'))}</blockquote>`);
      continue;
    }

    // GFM Table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const splitRow = (row) => {
        const trimmed = row.trim().replace(/^\|/, '').replace(/\|$/, '');
        const cells = [];
        let cur = '';
        let inCode = false;
        for (let k = 0; k < trimmed.length; k++) {
          const ch = trimmed[k];
          if (ch === '`') {
            inCode = !inCode;
            cur += ch;
          } else if (ch === '|' && !inCode && trimmed[k - 1] !== '\\') {
            cells.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
        cells.push(cur.trim());
        return cells;
      };

      const headers = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      html.push(
        `<div class="table-wrap"><table><thead><tr>${headers
          .map((h) => `<th>${renderInline(h)}</th>`)
          .join('')}</tr></thead><tbody>${rows
          .map((r) => `<tr>${r.map((c) => `<td>${renderInline(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`
      );
      continue;
    }

    // Unordered or ordered list
    const listMatch = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(line);
    if (listMatch) {
      const ordered = /\d+\./.test(listMatch[2]);
      const tag = ordered ? 'ol' : 'ul';
      const items = [];
      while (i < lines.length) {
        const m = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(lines[i]);
        if (!m) break;
        const itemLines = [m[3]];
        const baseIndent = m[1].length;
        i++;
        while (
          i < lines.length &&
          lines[i].trim() &&
          !/^(\s*)([-*]|\d+\.)\s+/.test(lines[i]) &&
          !/^```/.test(lines[i]) &&
          !/^#{1,6}\s+/.test(lines[i])
        ) {
          itemLines.push(lines[i].trim());
          i++;
        }
        // Handle simple nested bullet sub-items
        const subItems = [];
        while (i < lines.length) {
          const sub = /^(\s+)([-*])\s+(.*)$/.exec(lines[i]);
          if (!sub || sub[1].length <= baseIndent) break;
          subItems.push(sub[3]);
          i++;
        }
        const subHtml = subItems.length
          ? `<ul>${subItems.map((s) => `<li>${renderInline(s)}</li>`).join('')}</ul>`
          : '';
        items.push(`<li>${renderInline(itemLines.join(' '))}${subHtml}</li>`);
      }
      html.push(`<${tag}>${items.join('')}</${tag}>`);
      continue;
    }

    // Paragraph
    const para = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^```/.test(lines[i]) &&
      !/^#{1,6}\s+/.test(lines[i]) &&
      !/^\s*>\s?/.test(lines[i]) &&
      !/^\s*(?:---|\*\*\*|___)\s*$/.test(lines[i]) &&
      !/^\s*([-*]|\d+\.)\s+/.test(lines[i])
    ) {
      para.push(lines[i].trim());
      i++;
    }
    html.push(`<p>${renderInline(para.join(' '))}</p>`);
  }

  return html.join('\n');
}

// ===================================================
// Capability summary helper
// ===================================================

function summarizeCapabilities(manifest) {
  if (!manifest) return [];
  const caps = [];
  if (manifest.itemKinds?.length) {
    caps.push(manifest.itemKinds.length === 1 ? 'Custom item' : `${manifest.itemKinds.length} custom items`);
  }
  if (manifest.widgets?.length) {
    caps.push(manifest.widgets.length === 1 ? 'Home widget' : `${manifest.widgets.length} Home widgets`);
  }
  if (manifest.commands?.length) {
    caps.push(manifest.commands.length === 1 ? 'Command' : `${manifest.commands.length} commands`);
  }
  if (manifest.itemActions?.length) {
    caps.push(manifest.itemActions.length === 1 ? 'Item action' : `${manifest.itemActions.length} item actions`);
  }
  if (manifest.sproutTools?.length) {
    caps.push(manifest.sproutTools.length === 1 ? 'Sprout tool' : `${manifest.sproutTools.length} Sprout tools`);
  }
  if (manifest.schedules?.length) {
    caps.push('Scheduled sync');
  }
  if (manifest.events?.length) {
    caps.push('Workspace events');
  }
  return caps;
}

// ===================================================
// Page builders
// ===================================================

function renderHomePage({ registryName, baseUrl, plugins }) {
  const registryUrl = `${baseUrl}/registry.json`;
  const allTags = Array.from(
    new Set(plugins.flatMap((p) => (Array.isArray(p.entry.tags) ? p.entry.tags : [])))
  ).sort();

  const cardsHtml = plugins
    .map(({ entry, manifest, sha256, byteSize, detailHref, bundleHref, iconHref }) => {
      const caps = summarizeCapabilities(manifest);
      const tags = Array.isArray(entry.tags) ? entry.tags : [];
      const searchBlob = [entry.name, entry.id, entry.description, entry.author || '', ...tags, ...caps].join(' ');
      const sizeKb = byteSize ? `${(byteSize / 1024).toFixed(1)} KB` : null;
      const iconSrc = iconHref || (typeof entry.iconUrl === 'string' && /^https:\/\//i.test(entry.iconUrl) ? entry.iconUrl : null);
      const iconHtml = iconSrc
        ? `<img src="${esc(iconSrc)}" alt="" referrerpolicy="no-referrer" style="width:100%;height:100%;object-fit:contain;border-radius:inherit;display:block" />`
        : esc(entry.icon || '🧩');

      return `<article class="plugin-card" data-plugin-card data-search="${esc(searchBlob)}" data-tags="${esc(tags.join(','))}" data-official="${entry.official ? 'true' : 'false'}">
        <div class="plugin-head">
          <div class="plugin-icon" aria-hidden="true">${iconHtml}</div>
          <div class="plugin-title-col">
            <div class="plugin-title-row">
              <h3 class="plugin-name">${
                detailHref
                  ? `<a href="${esc(detailHref)}">${esc(entry.name)}</a>`
                  : esc(entry.name)
              }</h3>
              <span class="badge badge-version">v${esc(entry.version)}</span>
              ${entry.official ? `<span class="badge badge-official">${ICONS.shield} Official</span>` : ''}
            </div>
            <div class="plugin-meta">
              <span class="plugin-id">${esc(entry.id)}</span>
              ${entry.author ? `<span>&middot;</span><span>${esc(entry.author)}</span>` : ''}
            </div>
          </div>
        </div>

        <p class="plugin-desc">${esc(entry.description)}</p>

        ${
          caps.length
            ? `<div class="chip-row">${caps.map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>`
            : ''
        }

        <div class="plugin-foot">
          <div class="plugin-actions">
            <button type="button" class="btn btn-sm btn-primary btn-pop" data-copy="${esc(entry.manifestUrl)}">
              ${ICONS.copy}
              <span data-copy-label>Copy URL</span>
            </button>
            ${
              bundleHref
                ? `<a class="btn btn-sm btn-secondary" href="${esc(bundleHref)}" download>${ICONS.download} Bundle</a>`
                : ''
            }
            ${
              detailHref
                ? `<a class="btn btn-sm btn-ghost" href="${esc(detailHref)}">Details ${ICONS.arrowRight}</a>`
                : ''
            }
          </div>
          ${
            sha256
              ? `<span class="plugin-checksum" title="SHA-256: ${esc(sha256)}">${sizeKb ? `${sizeKb} &middot; ` : ''}${esc(sha256.slice(0, 10))}</span>`
              : ''
          }
        </div>
      </article>`;
    })
    .join('\n');

  const quickStartCode = `git clone ${REPO_URL}.git
cd Taro-Plugins
npm run new -- com.yourname.my-plugin
npm run dev -- plugins/my-plugin`;

  const body = `
    <section class="hero">
      <div class="hero-top">
        <div class="hero-copy">
          <div class="hero-title-wrap">
            <h1 class="hero-title">Plugins for Taro</h1>
            <svg class="hero-underline" viewBox="0 0 160 20" fill="none" aria-hidden="true">
              <path d="M3 12.5C24 7 47 16 71 10.5C95 5 118 15 157 8" stroke="#FF4785" stroke-width="4" stroke-linecap="round"/>
            </svg>
          </div>
          <p class="hero-lede">
            Workspace extensions that run inside a null-origin sandbox, pin their SHA-256 hash encrypted in your workspace, and never see your vault keys.
          </p>
        </div>
        <div class="hero-actions">
          <a class="btn btn-primary btn-pop" href="/docs/getting-started/">Build a plugin ${ICONS.arrowRight}</a>
          <a class="btn btn-secondary" href="${REPO_URL}" target="_blank" rel="noopener noreferrer">${ICONS.github} Source on GitHub</a>
        </div>
      </div>

      <div>
        <div class="registry-strip">
          <div class="registry-strip-left">
            <span class="registry-label">Directory URL</span>
            <code class="registry-url">${esc(registryUrl)}</code>
          </div>
          <div class="registry-strip-actions">
            <button type="button" class="btn btn-sm btn-secondary" data-copy="${esc(registryUrl)}">
              ${ICONS.copy}
              <span data-copy-label>Copy</span>
            </button>
            <a class="btn btn-sm btn-ghost" href="/registry.json">JSON ${ICONS.external}</a>
          </div>
        </div>
        <p class="registry-hint" style="margin-top:8px">
          Preconfigured in Taro by default. Open any workspace, go to <strong>Plugins &gt; Browse</strong>, or paste a plugin's manifest URL under <strong>Install</strong>.
        </p>
      </div>
    </section>

    <section class="section-block" aria-labelledby="directory-heading">
      <div class="section-head">
        <h2 class="section-title" id="directory-heading">
          Directory
          <span class="count-pill" data-plugin-count>${plugins.length}</span>
        </h2>
      </div>

      <div class="toolbar">
        <div class="search-wrap">
          <span class="search-icon">${ICONS.search}</span>
          <input type="search" class="search-input" data-plugin-search placeholder="Filter plugins by name, id or tag..." aria-label="Filter plugins" />
        </div>
        <div class="filter-pills" role="group" aria-label="Filter by tag">
          <button type="button" class="filter-pill" data-plugin-filter="all" aria-pressed="true">All</button>
          <button type="button" class="filter-pill" data-plugin-filter="official" aria-pressed="false">Official</button>
          ${allTags
            .map(
              (tag) =>
                `<button type="button" class="filter-pill" data-plugin-filter="${esc(tag)}" aria-pressed="false">${esc(tag)}</button>`
            )
            .join('')}
        </div>
      </div>

      <div class="plugin-grid">
        ${cardsHtml}
      </div>

      <div class="empty-state" data-plugin-empty hidden>
        <p style="margin:0;font-weight:700;color:var(--ink)">No plugins match that filter.</p>
        <p style="margin:4px 0 0;font-size:13px">Try clearing the search box or switching back to All.</p>
      </div>
    </section>

    <section class="dev-band" aria-labelledby="develop-heading">
      <div>
        <h2 id="develop-heading">Write your own plugin</h2>
        <p>
          A Taro plugin is a <code>manifest.json</code>, a single <code>plugin.js</code> bundle, and an optional <code>styles.css</code>. The open-source repo includes the typed SDK, JSON Schemas, and a local browser simulator with zero dependencies.
        </p>
        <div class="link-list">
          <a href="/docs/getting-started/">Getting started</a>
          <a href="/docs/sdk-reference/">SDK reference</a>
          <a href="/docs/manifest-reference/">Manifest reference</a>
          <a href="/docs/building-api-integrations/">API integrations</a>
          <a href="/sdk/index.d.ts">sdk/index.d.ts</a>
        </div>
      </div>
      <div>
        ${renderCodeBlock(quickStartCode, 'bash')}
      </div>
    </section>
  `;

  return renderPage({
    title: registryName || 'Taro Plugins',
    description: 'Official third-party plugin directory, documentation, and SDK for Taro.',
    activeNav: 'directory',
    body,
  });
}

function renderPluginDetailPage({ entry, manifest, sha256, byteSize, bundleFileName, iconHref }) {
  const perms = manifest.permissions || [];
  const domains = manifest.netDomains || [];

  const permHtml =
    perms.length === 0
      ? `<p style="margin:0;font-size:13.5px;color:var(--ink-muted)">No workspace or network permissions requested.</p>`
      : `<ul class="perm-list">${perms
          .map((p) => {
            const info = PERMISSION_INFO[p] || { label: p, detail: '' };
            return `<li class="perm-item${info.sensitive ? ' perm-item--sensitive' : ''}">
              <div class="perm-row">
                <span class="perm-label">${esc(info.label)}</span>
                <span class="perm-code">${esc(p)}</span>
              </div>
              ${info.detail ? `<p class="perm-detail">${esc(info.detail)}</p>` : ''}
            </li>`;
          })
          .join('')}</ul>`;

  const domainsHtml = domains.length
    ? `<div style="margin-top:14px">
        <p style="margin:0 0 8px;font-size:12.5px;font-weight:800;color:var(--ink-muted);text-transform:uppercase;letter-spacing:0.04em">Approved external domains</p>
        <div class="chip-row">${domains
          .map((d) => `<span class="chip" style="font-family:var(--font-mono);display:inline-flex;align-items:center;gap:5px">${ICONS.globe} ${esc(d)}</span>`)
          .join('')}</div>
      </div>`
    : '';

  const contribBlocks = [];
  if (manifest.itemKinds?.length) {
    contribBlocks.push(`<div class="contrib-group">
      <h3>Custom item kinds</h3>
      <ul class="contrib-list">${manifest.itemKinds
        .map(
          (k) => `<li class="contrib-item">
            <strong>${esc(k.icon ? `${k.icon} ` : '')}${esc(k.label)}</strong>
            <span class="perm-code" style="margin-left:6px">plugin:${esc(manifest.id)}:${esc(k.id)}</span>
            ${k.embeddable !== false ? `<span class="badge badge-purple" style="margin-left:6px">Board embeddable</span>` : ''}
            <p>${esc(k.description)}</p>
          </li>`
        )
        .join('')}</ul>
    </div>`);
  }
  if (manifest.widgets?.length) {
    contribBlocks.push(`<div class="contrib-group">
      <h3>Home widgets</h3>
      <ul class="contrib-list">${manifest.widgets
        .map(
          (w) => `<li class="contrib-item">
            <strong>${esc(w.title)}</strong>
            ${w.description ? `<p>${esc(w.description)}</p>` : ''}
          </li>`
        )
        .join('')}</ul>
    </div>`);
  }
  if (manifest.commands?.length) {
    contribBlocks.push(`<div class="contrib-group">
      <h3>Command palette actions</h3>
      <ul class="contrib-list">${manifest.commands
        .map(
          (c) => `<li class="contrib-item">
            <strong>${esc(c.title)}</strong>
            ${c.description ? `<p>${esc(c.description)}</p>` : ''}
          </li>`
        )
        .join('')}</ul>
    </div>`);
  }
  if (manifest.itemActions?.length) {
    contribBlocks.push(`<div class="contrib-group">
      <h3>Item context actions</h3>
      <ul class="contrib-list">${manifest.itemActions
        .map(
          (a) => `<li class="contrib-item">
            <strong>${esc(a.label)}</strong>
            ${a.kinds?.length ? `<p>Applies to: ${esc(a.kinds.join(', '))}</p>` : '<p>Applies to all item kinds</p>'}
          </li>`
        )
        .join('')}</ul>
    </div>`);
  }
  if (manifest.sproutTools?.length) {
    contribBlocks.push(`<div class="contrib-group">
      <h3>Sprout AI tools</h3>
      <ul class="contrib-list">${manifest.sproutTools
        .map(
          (t) => `<li class="contrib-item">
            <strong><code>${esc(t.name)}</code></strong>
            ${t.readOnly ? `<span class="badge badge-official" style="margin-left:6px">Read-only</span>` : ''}
            <p>${esc(t.description)}</p>
          </li>`
        )
        .join('')}</ul>
    </div>`);
  }
  if (manifest.schedules?.length) {
    contribBlocks.push(`<div class="contrib-group">
      <h3>Open-workspace schedules</h3>
      <ul class="contrib-list">${manifest.schedules
        .map(
          (s) => `<li class="contrib-item">
            <strong>${esc(s.label)}</strong>
            <p>Every ${esc(s.intervalMinutes)} min${s.runOnOpen ? ', plus on workspace open' : ''}</p>
          </li>`
        )
        .join('')}</ul>
    </div>`);
  }
  if (manifest.events?.length) {
    contribBlocks.push(`<div class="contrib-group">
      <h3>Subscribed events</h3>
      <div class="chip-row">${manifest.events
        .map((ev) => `<span class="chip" style="font-family:var(--font-mono)">${esc(ev)}</span>`)
        .join('')}</div>
    </div>`);
  }
  if (manifest.settings?.length) {
    contribBlocks.push(`<div class="contrib-group">
      <h3>Settings &amp; secrets</h3>
      <ul class="contrib-list">${manifest.settings
        .map(
          (s) => `<li class="contrib-item">
            <strong>${esc(s.label)}</strong>
            <span class="perm-code" style="margin-left:6px">${esc(s.key)}</span>
            ${
              s.type === 'secret'
                ? `<span class="badge badge-amber" style="margin-left:6px">${ICONS.key} Personal secret</span>`
                : `<span class="badge badge-version" style="margin-left:6px">${esc(s.scope)} &middot; ${esc(s.type)}</span>`
            }
            ${s.description ? `<p>${esc(s.description)}</p>` : ''}
          </li>`
        )
        .join('')}</ul>
    </div>`);
  }

  const detailIconSrc =
    iconHref || (typeof entry.iconUrl === 'string' && /^https:\/\//i.test(entry.iconUrl) ? entry.iconUrl : null);

  const body = `
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="/">Directory</a>
      <span>/</span>
      <span style="color:var(--ink)">${esc(manifest.name)}</span>
    </nav>

    <div class="plugin-head" style="margin-bottom:22px">
      <div class="plugin-icon" style="width:54px;height:54px;font-size:26px;overflow:hidden" aria-hidden="true">${
        detailIconSrc
          ? `<img src="${esc(detailIconSrc)}" alt="" referrerpolicy="no-referrer" style="width:100%;height:100%;object-fit:contain;border-radius:inherit;display:block" />`
          : esc(manifest.icon || '🧩')
      }</div>
      <div class="plugin-title-col">
        <div class="plugin-title-row">
          <h1 class="hero-title" style="font-size:clamp(24px,3.2vw,32px)">${esc(manifest.name)}</h1>
          <span class="badge badge-version">v${esc(manifest.version)}</span>
          ${entry.official ? `<span class="badge badge-official">${ICONS.shield} Official</span>` : ''}
        </div>
        <div class="plugin-meta" style="margin-top:4px">
          <span class="plugin-id">${esc(manifest.id)}</span>
          ${manifest.author ? `<span>&middot;</span><span>By ${esc(manifest.author)}</span>` : ''}
          ${
            manifest.homepage
              ? `<span>&middot;</span><a href="${esc(manifest.homepage)}" target="_blank" rel="noopener noreferrer">Source ${ICONS.external}</a>`
              : ''
          }
        </div>
        <p class="hero-lede" style="margin-top:10px;font-size:15px">${esc(manifest.description)}</p>
      </div>
    </div>

    <div class="detail-grid">
      <div>
        <section class="panel">
          <h2 class="panel-title">Permissions</h2>
          ${permHtml}
          ${domainsHtml}
        </section>

        ${
          contribBlocks.length
            ? `<section class="panel">
                <h2 class="panel-title">Capabilities</h2>
                ${contribBlocks.join('\n')}
              </section>`
            : ''
        }
      </div>

      <aside>
        <section class="panel">
          <h2 class="panel-title">Install in Taro</h2>
          <p style="margin:0 0 12px;font-size:13.5px;color:var(--ink-body)">
            Open a workspace in Taro, select <strong>Plugins &gt; Install</strong>, and paste the manifest URL or upload the packed bundle.
          </p>
          <div style="display:flex;flex-direction:column;gap:8px">
            <button type="button" class="btn btn-primary btn-pop" style="width:100%" data-copy="${esc(entry.manifestUrl)}">
              ${ICONS.copy}
              <span data-copy-label>Copy manifest URL</span>
            </button>
            <a class="btn btn-secondary" style="width:100%" href="./${esc(bundleFileName)}" download>
              ${ICONS.download}
              <span>Download .taro-plugin.json</span>
            </a>
          </div>
          <div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border-subtle)">
            <dl class="kv-list">
              <dt>Manifest</dt>
              <dd><a href="./manifest.json">manifest.json</a></dd>
              <dt>Entry</dt>
              <dd><a href="./${esc(manifest.entry || 'plugin.js')}">${esc(manifest.entry || 'plugin.js')}</a></dd>
              ${
                manifest.styles
                  ? `<dt>Styles</dt><dd><a href="./${esc(manifest.styles)}">${esc(manifest.styles)}</a></dd>`
                  : ''
              }
              <dt>Bundle size</dt>
              <dd>${(byteSize / 1024).toFixed(1)} KB</dd>
              <dt>SHA-256</dt>
              <dd style="font-family:var(--font-mono);font-size:11.5px;color:var(--ink-muted)">${esc(sha256)}</dd>
            </dl>
          </div>
        </section>
      </aside>
    </div>
  `;

  return renderPage({
    title: `${manifest.name} - Taro Plugins`,
    description: manifest.description,
    activeNav: 'directory',
    body,
  });
}

function renderDocsSidebar(activeSlug) {
  return `<aside class="docs-sidebar" aria-label="Documentation">
    <p class="docs-nav-heading">Guides</p>
    <ul class="docs-nav-list">
      <li><a class="docs-nav-link" href="/docs/"${activeSlug === null ? ' aria-current="page"' : ''}>Overview</a></li>
      ${DOC_ORDER.map(
        (d) =>
          `<li><a class="docs-nav-link" href="/docs/${esc(d.slug)}/"${activeSlug === d.slug ? ' aria-current="page"' : ''}>${esc(d.title)}</a></li>`
      ).join('')}
    </ul>
    <hr class="docs-nav-divider" />
    <p class="docs-nav-heading">Schemas &amp; SDK</p>
    <ul class="docs-nav-list">
      <li><a class="docs-nav-link" href="/sdk/index.d.ts">index.d.ts</a></li>
      <li><a class="docs-nav-link" href="/sdk/schema/manifest.schema.json">manifest.schema.json</a></li>
      <li><a class="docs-nav-link" href="/sdk/schema/registry.schema.json">registry.schema.json</a></li>
    </ul>
  </aside>`;
}

function renderDocsOverviewPage() {
  const body = `
    <div class="docs-layout">
      ${renderDocsSidebar(null)}
      <article class="docs-article prose">
        <h1>Plugin Developer Docs</h1>
        <p>
          Everything you need to build, test, and publish workspace plugins for Taro without needing access to Taro's main repository.
        </p>
        <div class="guide-list">
          ${DOC_ORDER.map(
            (d) => `<a class="guide-card" href="/docs/${esc(d.slug)}/">
              <h3>${esc(d.title)}</h3>
              <p>${esc(d.summary)}</p>
            </a>`
          ).join('')}
        </div>
      </article>
    </div>
  `;

  return renderPage({
    title: 'Docs - Taro Plugins',
    description: 'Documentation, manifest reference, SDK reference, and security model for Taro plugins.',
    activeNav: 'docs',
    body,
  });
}

function renderDocPage(docMeta, index, markdown) {
  const prev = index > 0 ? DOC_ORDER[index - 1] : null;
  const next = index < DOC_ORDER.length - 1 ? DOC_ORDER[index + 1] : null;

  const pagerHtml = `<nav class="docs-pager" aria-label="Guide navigation">
    ${
      prev
        ? `<a class="docs-pager-link" href="/docs/${esc(prev.slug)}/"><small>Previous</small><span>${esc(prev.title)}</span></a>`
        : ''
    }
    ${
      next
        ? `<a class="docs-pager-link docs-pager-link--next" href="/docs/${esc(next.slug)}/"><small>Next</small><span>${esc(next.title)}</span></a>`
        : ''
    }
  </nav>`;

  const body = `
    <div class="docs-layout">
      ${renderDocsSidebar(docMeta.slug)}
      <article class="docs-article">
        <div class="prose">
          ${renderMarkdown(markdown)}
        </div>
        ${pagerHtml}
        <p style="margin:18px 0 0;font-size:12.5px;color:var(--ink-faint)">
          <a href="${REPO_URL}/blob/main/docs/${esc(docMeta.slug)}.md" target="_blank" rel="noopener noreferrer">Edit this page on GitHub ${ICONS.external}</a>
        </p>
      </article>
    </div>
  `;

  return renderPage({
    title: `${docMeta.title} - Taro Plugins Docs`,
    description: docMeta.summary,
    activeNav: 'docs',
    body,
  });
}

function renderNotFoundPage() {
  const body = `
    <div class="not-found">
      <div>${mascotSvg('sleepy', 92)}</div>
      <h1>Page not found</h1>
      <p>That plugin or guide doesn't exist here. Head back to the directory to browse available plugins.</p>
      <a class="btn btn-primary btn-pop" href="/">Back to Directory</a>
    </div>
  `;
  return renderPage({
    title: 'Not found - Taro Plugins',
    description: 'Page not found on Taro Plugins.',
    activeNav: null,
    body,
  });
}

// ===================================================
// Public entry point called from tools/cli.mjs
// ===================================================

export function buildSite({ repoRoot, outDir, baseUrl, registryName, builtPlugins }) {
  // 1. Copy static site assets
  const siteDir = path.join(repoRoot, 'site');
  const assetsOut = path.join(outDir, 'assets');
  fs.mkdirSync(assetsOut, { recursive: true });
  fs.copyFileSync(path.join(siteDir, 'favicon.svg'), path.join(outDir, 'favicon.svg'));
  fs.copyFileSync(path.join(siteDir, 'theme-init.js'), path.join(assetsOut, 'theme-init.js'));
  fs.copyFileSync(path.join(siteDir, 'site.css'), path.join(assetsOut, 'site.css'));
  fs.copyFileSync(path.join(siteDir, 'site.js'), path.join(assetsOut, 'site.js'));

  // 2. Copy SDK TypeScript definitions and helper script
  const sdkOut = path.join(outDir, 'sdk');
  fs.mkdirSync(sdkOut, { recursive: true });
  for (const file of ['index.d.ts', 'index.js']) {
    const src = path.join(repoRoot, 'sdk', file);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(sdkOut, file));
  }

  // 3. Home / Directory page
  fs.writeFileSync(
    path.join(outDir, 'index.html'),
    renderHomePage({ registryName, baseUrl, plugins: builtPlugins }),
    'utf8'
  );

  // 4. Per-plugin detail pages
  for (const item of builtPlugins) {
    if (!item.localOutDir || !item.manifest) continue;
    fs.writeFileSync(
      path.join(item.localOutDir, 'index.html'),
      renderPluginDetailPage(item),
      'utf8'
    );
  }

  // 5. Developer docs
  const docsOut = path.join(outDir, 'docs');
  fs.mkdirSync(docsOut, { recursive: true });
  fs.writeFileSync(path.join(docsOut, 'index.html'), renderDocsOverviewPage(), 'utf8');

  for (let idx = 0; idx < DOC_ORDER.length; idx++) {
    const docMeta = DOC_ORDER[idx];
    const mdPath = path.join(repoRoot, 'docs', `${docMeta.slug}.md`);
    if (!fs.existsSync(mdPath)) continue;
    const md = fs.readFileSync(mdPath, 'utf8');
    const pageDir = path.join(docsOut, docMeta.slug);
    fs.mkdirSync(pageDir, { recursive: true });
    fs.writeFileSync(path.join(pageDir, 'index.html'), renderDocPage(docMeta, idx, md), 'utf8');
  }

  // 6. 404 page
  fs.writeFileSync(path.join(outDir, '404.html'), renderNotFoundPage(), 'utf8');
}
