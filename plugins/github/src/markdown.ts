import { highlightCodeLine } from './diffHighlight';
import { escapeHtml, isSafeHttpsUrl } from './utils';

const ALLOWED_HTML_TAGS = new Set([
  'a', 'b', 'blockquote', 'br', 'center', 'code', 'dd', 'del', 'details', 'div', 'dl', 'dt',
  'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'kbd', 'li', 'ol', 'p', 'picture',
  'pre', 's', 'small', 'span', 'strong', 'sub', 'summary', 'sup', 'table', 'tbody', 'td', 'th',
  'thead', 'tr', 'u', 'ul',
]);

const VOID_TAGS = new Set(['br', 'hr', 'img']);
const STRIP_CONTENT_TAGS = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'noscript']);

function parseHtmlAttrs(rawAttrs: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z][a-zA-Z0-9:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rawAttrs)) !== null) {
    const key = m[1].toLowerCase();
    const val = m[2] ?? m[3] ?? m[4] ?? '';
    attrs[key] = val;
  }
  return attrs;
}

function isRelativeRepoImage(src: string): boolean {
  const s = src.trim();
  if (!s || /^(?:https?:|data:|javascript:|mailto:|#)/i.test(s)) return false;
  return /\.(?:png|jpe?g|gif|webp|svg)(?:[?#].*)?$/i.test(s);
}

function renderImageToken(srcRaw: string, altRaw: string, widthRaw?: string, heightRaw?: string): string {
  const src = srcRaw.trim();
  const alt = altRaw.trim() || 'Image';
  const wNum = widthRaw ? Number(String(widthRaw).replace(/px$/i, '')) : NaN;
  const hNum = heightRaw ? Number(String(heightRaw).replace(/px$/i, '')) : NaN;
  const wAttr = Number.isFinite(wNum) && wNum > 0 && wNum <= 1200 ? ` data-img-width="${Math.round(wNum)}"` : '';
  const hAttr = Number.isFinite(hNum) && hNum > 0 && hNum <= 1200 ? ` data-img-height="${Math.round(hNum)}"` : '';

  if (isRelativeRepoImage(src)) {
    const cleanPath = src.replace(/^\.?\//, '');
    return `<span class="gh-repo-img-slot" data-repo-img="${escapeHtml(cleanPath)}" data-img-alt="${escapeHtml(alt)}"${wAttr}${hAttr}>${escapeHtml(alt)}</span>`;
  }
  if (isSafeHttpsUrl(src)) {
    return `<a href="#" class="gh-ext-link gh-img-badge" data-ext-url="${escapeHtml(src)}">[img: ${escapeHtml(alt)}]</a>`;
  }
  return `<span class="gh-img-badge">[img: ${escapeHtml(alt)}]</span>`;
}

function renderSanitisedHtmlTag(rawTag: string): string {
  // Strip HTML comments
  if (rawTag.startsWith('<!--')) return '';

  const m = /^<\s*(\/)?\s*([a-zA-Z0-9]+)([\s\S]*?)(\/)?\s*>$/.exec(rawTag);
  if (!m) return escapeHtml(rawTag);

  const isClose = Boolean(m[1]);
  const tag = m[2].toLowerCase();
  const attrStr = m[3] || '';

  // Drop <source> inside <picture> cleanly
  if (tag === 'source') return '';

  if (!ALLOWED_HTML_TAGS.has(tag)) {
    return '';
  }

  if (isClose) {
    if (VOID_TAGS.has(tag)) return '';
    return `</${tag === 'center' ? 'div' : tag}>`;
  }

  const attrs = parseHtmlAttrs(attrStr);

  if (tag === 'img') {
    return renderImageToken(attrs.src || '', attrs.alt || attrs.title || '', attrs.width, attrs.height);
  }

  if (tag === 'a') {
    const href = (attrs.href || '').trim();
    if (isSafeHttpsUrl(href)) {
      return `<a href="#" class="gh-ext-link" data-ext-url="${escapeHtml(href)}">`;
    }
    return '<span class="gh-dead-link">';
  }

  if (tag === 'center') {
    return '<div class="gh-align-center">';
  }

  const outAttrs: string[] = [];
  const align = (attrs.align || '').toLowerCase();
  if (align === 'center' || align === 'left' || align === 'right') {
    outAttrs.push(`class="gh-align-${align}"`);
  } else if (tag === 'hr') {
    outAttrs.push('class="gh-md-hr"');
  } else if (tag === 'table') {
    outAttrs.push('class="gh-md-table"');
  } else if (tag === 'blockquote') {
    outAttrs.push('class="gh-md-quote"');
  } else if (tag === 'details') {
    outAttrs.push('class="gh-md-details"');
    if ('open' in attrs) outAttrs.push('open');
  } else if (tag === 'kbd') {
    outAttrs.push('class="gh-md-kbd"');
  }

  if (tag === 'td' || tag === 'th') {
    const cs = Number(attrs.colspan);
    const rs = Number(attrs.rowspan);
    if (Number.isFinite(cs) && cs > 1 && cs <= 12) outAttrs.push(`colspan="${Math.round(cs)}"`);
    if (Number.isFinite(rs) && rs > 1 && rs <= 12) outAttrs.push(`rowspan="${Math.round(rs)}"`);
  }

  const attrPart = outAttrs.length ? ` ${outAttrs.join(' ')}` : '';
  if (VOID_TAGS.has(tag)) return `<${tag}${attrPart} />`;
  return `<${tag}${attrPart}>`;
}

function stripDangerousHtmlBlocks(raw: string): string {
  let s = raw.replace(/<!--[\s\S]*?-->/g, '');
  for (const bad of STRIP_CONTENT_TAGS) {
    const re = new RegExp(`<\\s*${bad}\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*${bad}\\s*>`, 'gi');
    s = s.replace(re, '');
    const selfRe = new RegExp(`<\\s*${bad}\\b[^>]*\\/?>`, 'gi');
    s = s.replace(selfRe, '');
  }
  return s;
}

function renderMarkdownInlineText(seg: string): string {
  let s = escapeHtml(seg);
  // Markdown images (supports relative repo images and external badges)
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (_m, alt, url) => {
    return renderImageToken(url, alt);
  });
  // Markdown links
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, text, url) => {
    if (isSafeHttpsUrl(url)) {
      return `<a href="#" class="gh-ext-link" data-ext-url="${escapeHtml(url)}">${text}</a>`;
    }
    return text;
  });
  // Bold, italic, strikethrough
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  s = s.replace(/(^|[\s(])\*([^*]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
  // Bare HTTPS links
  s = s.replace(/(^|[\s(>])(https:\/\/[^\s<)]+)/g, (_m, pre, url) => {
    return `${pre}<a href="#" class="gh-ext-link" data-ext-url="${url}">${url}</a>`;
  });
  return s;
}

function renderInline(raw: string): string {
  // 1. Split inline code spans first so HTML/Markdown inside backticks stays literal.
  const codeSegments = raw.split(/(`[^`]+`)/g);
  return codeSegments
    .map((seg) => {
      if (seg.startsWith('`') && seg.endsWith('`') && seg.length >= 2) {
        return `<code class="gh-inline-code">${escapeHtml(seg.slice(1, -1))}</code>`;
      }
      // 2. Tokenise safe HTML tags within non-code text.
      const cleaned = stripDangerousHtmlBlocks(seg);
      const htmlRe = /<!--[\s\S]*?-->|<\/?[a-zA-Z][a-zA-Z0-9]*(?:\s[^<>]*)?\/?>/g;
      let out = '';
      let lastIdx = 0;
      let m: RegExpExecArray | null;
      while ((m = htmlRe.exec(cleaned)) !== null) {
        if (m.index > lastIdx) {
          out += renderMarkdownInlineText(cleaned.slice(lastIdx, m.index));
        }
        out += renderSanitisedHtmlTag(m[0]);
        lastIdx = htmlRe.lastIndex;
      }
      if (lastIdx < cleaned.length) {
        out += renderMarkdownInlineText(cleaned.slice(lastIdx));
      }
      return out;
    })
    .join('');
}

const BLOCK_HTML_START_RE = /^\s*<(?:p|div|center|h[1-6]|details|summary|table|thead|tbody|tr|ul|ol|blockquote|hr|picture|br)\b/i;

/**
 * Clean, offline, XSS-safe GitHub-Flavoured Markdown + safe HTML renderer
 * tailored for READMEs, issues, pull requests, and release notes inside Taro's
 * CSP sandbox (with relative repository image placeholders hydrated via API).
 */
export function renderMarkdown(markdown: string | null | undefined): string {
  const src = stripDangerousHtmlBlocks(String(markdown ?? '').replace(/\r\n/g, '\n')).trim();
  if (!src) return '<p class="taro-muted">No description provided.</p>';

  const lines = src.split('\n');
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fence = /^```([A-Za-z0-9_+-]*)/.exec(line.trim());
    if (fence) {
      const lang = fence[1] || '';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const highlighted = codeLines.map((l) => highlightCodeLine(l, lang)).join('\n');
      out.push(`<pre class="gh-md-pre"><code>${highlighted}</code></pre>`);
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      out.push('<hr class="gh-md-hr" />');
      i++;
      continue;
    }

    // Headings
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      const level = Math.min(6, Math.max(1, heading[1].length));
      out.push(`<h${level} class="gh-md-h gh-md-h${level}">${renderInline(heading[2].trim())}</h${level}>`);
      i++;
      continue;
    }

    // Block HTML line/group (handles single-line AND multi-line <p align="center">\n...\n</p>, <div ...>, <details>, etc.)
    const openBlockMatch = /^\s*<(p|div|center|h[1-6]|blockquote)\b[^>]*>/i.exec(line);
    if (openBlockMatch) {
      const tagName = openBlockMatch[1].toLowerCase();
      const closeRe = new RegExp(`<\\/\\s*${tagName}\\s*>`, 'i');
      if (closeRe.test(line)) {
        out.push(renderInline(line));
        i++;
        continue;
      }
      const chunk: string[] = [line];
      i++;
      while (i < lines.length && lines[i].trim()) {
        chunk.push(lines[i]);
        if (closeRe.test(lines[i])) {
          i++;
          break;
        }
        i++;
      }
      out.push(renderInline(chunk.join(' ')));
      continue;
    }

    if (BLOCK_HTML_START_RE.test(line) || /^\s*<\/(?:p|div|center|h[1-6]|details|summary|table|thead|tbody|tr|ul|ol|blockquote|picture)\s*>\s*$/i.test(line)) {
      out.push(renderInline(line));
      i++;
      continue;
    }

    // Blockquote & GitHub Alerts (> [!NOTE], > [!TIP], > [!IMPORTANT], > [!WARNING], > [!CAUTION])
    if (line.trim().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const alertMatch = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i.exec(quoteLines[0] || '');
      if (alertMatch) {
        const kind = alertMatch[1].toLowerCase();
        const bodyText = quoteLines.slice(1).join(' ');
        out.push(
          `<div class="gh-md-alert gh-md-alert-${kind}"><div class="gh-md-alert-title">${alertMatch[1].toUpperCase()}</div><div>${renderInline(bodyText)}</div></div>`
        );
      } else {
        out.push(`<blockquote class="gh-md-quote">${renderInline(quoteLines.join(' '))}</blockquote>`);
      }
      continue;
    }

    // Markdown table
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const splitRow = (r: string) =>
        r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const headers = splitRow(line);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        bodyRows.push(splitRow(lines[i]));
        i++;
      }
      const ths = headers.map((h) => `<th>${renderInline(h)}</th>`).join('');
      const trs = bodyRows
        .map((row) => `<tr>${headers.map((_h, idx) => `<td>${renderInline(row[idx] || '')}</td>`).join('')}</tr>`)
        .join('');
      out.push(`<div class="gh-table-scroll"><table class="gh-md-table"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`);
      continue;
    }

    // Unordered / task list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const body = lines[i].replace(/^\s*[-*+]\s+/, '');
        const task = /^\[([ xX])\]\s+(.*)$/.exec(body);
        if (task) {
          const checked = task[1].toLowerCase() === 'x';
          items.push(`<li class="gh-md-task"><span class="gh-md-check ${checked ? 'is-done' : ''}">${checked ? '✓' : ''}</span><span>${renderInline(task[2])}</span></li>`);
        } else {
          items.push(`<li>${renderInline(body)}</li>`);
        }
        i++;
      }
      out.push(`<ul class="gh-md-list">${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const body = lines[i].replace(/^\s*\d+\.\s+/, '');
        items.push(`<li>${renderInline(body)}</li>`);
        i++;
      }
      out.push(`<ol class="gh-md-list">${items.join('')}</ol>`);
      continue;
    }

    // Paragraph
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^```/.test(lines[i].trim()) &&
      !/^#{1,6}\s+/.test(lines[i]) &&
      !BLOCK_HTML_START_RE.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith('>')
    ) {
      para.push(lines[i].trim());
      i++;
    }
    out.push(`<p class="gh-md-p">${renderInline(para.join(' '))}</p>`);
  }

  return `<div class="gh-md">${out.join('')}</div>`;
}
