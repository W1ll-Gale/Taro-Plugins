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

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&amp;/gi, '&');
}

function parseHtmlAttrs(rawAttrs: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z][a-zA-Z0-9:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rawAttrs)) !== null) {
    const key = m[1].toLowerCase();
    const val = m[2] ?? m[3] ?? m[4] ?? '';
    attrs[key] = decodeHtmlEntities(val);
  }
  return attrs;
}

function isRelativeRepoImage(src: string): boolean {
  const s = src.trim();
  if (!s || s.startsWith('//') || /^(?:https?:|data:|javascript:|mailto:|#)/i.test(s)) return false;
  return /\.(?:png|jpe?g|gif|webp|svg|ico)(?:[?#].*)?$/i.test(s);
}

function renderImageToken(
  srcRaw: string,
  altRaw: string,
  widthRaw?: string,
  heightRaw?: string,
  insideLink = false
): string {
  const src = srcRaw.trim();
  const alt = altRaw.trim() || 'Image';
  const wNum = widthRaw ? Number(String(widthRaw).replace(/px$/i, '')) : NaN;
  const hNum = heightRaw ? Number(String(heightRaw).replace(/px$/i, '')) : NaN;
  const wAttr = Number.isFinite(wNum) && wNum > 0 && wNum <= 1200 ? ` data-img-width="${Math.round(wNum)}"` : '';
  const hAttr = Number.isFinite(hNum) && hNum > 0 && hNum <= 1200 ? ` data-img-height="${Math.round(hNum)}"` : '';

  if (isRelativeRepoImage(src)) {
    // Strip leading `./` but preserve leading `/` so `/docs/logo.png` resolves from repo root.
    const cleanPath = src.startsWith('./') ? src.slice(2) : src;
    return `<span class="gh-repo-img-slot" data-repo-img="${escapeHtml(cleanPath)}" data-img-alt="${escapeHtml(alt)}"${wAttr}${hAttr}>${escapeHtml(alt)}</span>`;
  }
  if (!insideLink && isSafeHttpsUrl(src)) {
    return `<a href="#" class="gh-ext-link gh-img-badge" data-ext-url="${escapeHtml(src)}">[img: ${escapeHtml(alt)}]</a>`;
  }
  return `<span class="gh-img-badge">[img: ${escapeHtml(alt)}]</span>`;
}

interface HtmlStackEntry {
  sourceTag: string;
  emitTag: string;
}

function renderSanitisedHtmlTag(rawTag: string, stack: HtmlStackEntry[]): string {
  if (rawTag.startsWith('<!--')) return '';

  const m = /^<\s*(\/)?\s*([a-zA-Z0-9]+)([\s\S]*?)(\/)?\s*>$/.exec(rawTag);
  if (!m) return escapeHtml(rawTag);

  const isClose = Boolean(m[1]);
  const tag = m[2].toLowerCase();
  const attrStr = m[3] || '';
  const isSelfClosing = Boolean(m[4]);

  if (tag === 'source') return '';
  if (!ALLOWED_HTML_TAGS.has(tag)) return '';

  if (isClose) {
    if (VOID_TAGS.has(tag)) return '';
    // Only close tags that were opened inside this Markdown document so untrusted
    // closing tags (e.g. </div></div>) can never break out of host DOM wrappers.
    let idx = -1;
    for (let i = stack.length - 1; i >= 0; i--) {
      if (stack[i].sourceTag === tag) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return '';
    let closed = '';
    while (stack.length > idx) {
      const top = stack.pop()!;
      closed += `</${top.emitTag}>`;
    }
    return closed;
  }

  const attrs = parseHtmlAttrs(attrStr);

  if (tag === 'img') {
    const insideLink = stack.some((e) => e.emitTag === 'a');
    return renderImageToken(attrs.src || '', attrs.alt || attrs.title || '', attrs.width, attrs.height, insideLink);
  }

  if (tag === 'a') {
    const href = (attrs.href || '').trim();
    const insideLink = stack.some((e) => e.emitTag === 'a');
    if (isSafeHttpsUrl(href) && !insideLink) {
      if (!isSelfClosing) stack.push({ sourceTag: 'a', emitTag: 'a' });
      return isSelfClosing
        ? `<a href="#" class="gh-ext-link" data-ext-url="${escapeHtml(href)}"></a>`
        : `<a href="#" class="gh-ext-link" data-ext-url="${escapeHtml(href)}">`;
    }
    if (!isSelfClosing) stack.push({ sourceTag: 'a', emitTag: 'span' });
    return isSelfClosing ? '<span class="gh-dead-link"></span>' : '<span class="gh-dead-link">';
  }

  if (tag === 'center') {
    if (!isSelfClosing) stack.push({ sourceTag: 'center', emitTag: 'div' });
    return isSelfClosing ? '<div class="gh-align-center"></div>' : '<div class="gh-align-center">';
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
  if (isSelfClosing) return `<${tag}${attrPart}></${tag}>`;
  stack.push({ sourceTag: tag, emitTag: tag });
  return `<${tag}${attrPart}>`;
}

function stripDangerousHtmlBlocks(raw: string): string {
  // Linear-time scanner to strip comments and dangerous blocks without backtracking regexes.
  let s = raw;
  let commentStart = s.indexOf('<!--');
  while (commentStart !== -1) {
    const commentEnd = s.indexOf('-->', commentStart + 4);
    if (commentEnd === -1) {
      s = s.slice(0, commentStart);
      break;
    }
    s = s.slice(0, commentStart) + s.slice(commentEnd + 3);
    commentStart = s.indexOf('<!--', commentStart);
  }
  const lower = s.toLowerCase();
  let out = '';
  let pos = 0;
  while (pos < s.length) {
    const lt = lower.indexOf('<', pos);
    if (lt === -1) {
      out += s.slice(pos);
      break;
    }
    out += s.slice(pos, lt);
    let cursor = lt + 1;
    while (cursor < lower.length && /\s/.test(lower[cursor])) cursor++;
    const tagStart = cursor;
    while (cursor < lower.length && /[a-z0-9]/.test(lower[cursor])) cursor++;
    const tagName = lower.slice(tagStart, cursor);
    const nextCh = lower[cursor] || '';
    if (STRIP_CONTENT_TAGS.has(tagName) && (!nextCh || /[\s/>]/.test(nextCh))) {
      const openEnd = lower.indexOf('>', cursor);
      if (openEnd === -1) break;
      const isSelfClose = lower[openEnd - 1] === '/';
      if (isSelfClose) {
        pos = openEnd + 1;
        continue;
      }
      // Find matching closing tag </tagName>
      let closeSearch = openEnd + 1;
      let closedAt = -1;
      while (closeSearch < lower.length) {
        const closeLt = lower.indexOf('</', closeSearch);
        if (closeLt === -1) break;
        let c = closeLt + 2;
        while (c < lower.length && /\s/.test(lower[c])) c++;
        if (lower.startsWith(tagName, c)) {
          c += tagName.length;
          while (c < lower.length && /\s/.test(lower[c])) c++;
          if (lower[c] === '>') {
            closedAt = c + 1;
            break;
          }
        }
        closeSearch = closeLt + 2;
      }
      pos = closedAt !== -1 ? closedAt : openEnd + 1;
      continue;
    }
    out += '<';
    pos = lt + 1;
  }
  return out;
}

function isTableSeparatorLine(line: string): boolean {
  if (!line.includes('|')) return false;
  const trimmed = line.trim();
  if (!trimmed) return false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch !== '|' && ch !== '-' && ch !== ':' && ch !== ' ' && ch !== '\t') return false;
  }
  return trimmed.includes('-');
}

function renderScopedInline(raw: string): string {
  const localStack: HtmlStackEntry[] = [];
  let html = renderInline(raw, localStack);
  while (localStack.length > 0) {
    html += `</${localStack.pop()!.emitTag}>`;
  }
  return html;
}

function renderMarkdownInlineText(seg: string, insideLink = false): string {
  // Placeholder tokens protect emitted HTML (badges, links, images) from bare-URL autolinking and double-escaping.
  const tokens: string[] = [];
  const stash = (html: string): string => {
    const idx = tokens.length;
    tokens.push(html);
    return `\u0000T${idx}\u0000`;
  };

  let s = seg;

  // 1. Linked image badges: [![alt](imgUrl)](linkUrl)
  s = s.replace(
    /\[\s*!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)\s*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
    (_m, alt, imgUrl, linkUrl) => {
      const imgHtml = renderImageToken(imgUrl, alt, undefined, undefined, true);
      if (!insideLink && isSafeHttpsUrl(linkUrl)) {
        return stash(`<a href="#" class="gh-ext-link" data-ext-url="${escapeHtml(linkUrl)}">${imgHtml}</a>`);
      }
      return stash(imgHtml);
    }
  );

  // 2. Standalone Markdown images: ![alt](url)
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, alt, url) => {
    return stash(renderImageToken(url, alt, undefined, undefined, insideLink));
  });

  // 3. Markdown links: [text](url)
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, text, url) => {
    const labelHtml = escapeHtml(text);
    if (!insideLink && isSafeHttpsUrl(url)) {
      return stash(`<a href="#" class="gh-ext-link" data-ext-url="${escapeHtml(url)}">${labelHtml}</a>`);
    }
    return stash(labelHtml);
  });

  // 4. Bare HTTPS links in plain text (before escaping so query `&` isn't double-escaped).
  if (!insideLink) {
    s = s.replace(/(^|[\s(])(https:\/\/[^\s<)"']+)/g, (_m, pre, url) => {
      const cleanUrl = url.replace(/[.,!?:;]+$/, '');
      const trail = url.slice(cleanUrl.length);
      if (!isSafeHttpsUrl(cleanUrl)) return `${pre}${url}`;
      return `${pre}${stash(`<a href="#" class="gh-ext-link" data-ext-url="${escapeHtml(cleanUrl)}">${escapeHtml(cleanUrl)}</a>`)}${trail}`;
    });
  }

  // 5. Escape remaining plain text once, then apply inline emphasis formatting.
  let out = escapeHtml(s);
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  out = out.replace(/(^|[\s(])\*([^*]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');

  // 6. Restore stashed HTML tokens.
  return out.replace(/\u0000T(\d+)\u0000/g, (_m, idx) => tokens[Number(idx)] ?? '');
}

function renderInline(raw: string, stack: HtmlStackEntry[]): string {
  // 1. Split inline code spans first so HTML/Markdown inside backticks stays completely literal.
  const codeSegments = raw.split(/(`[^`]+`)/g);
  return codeSegments
    .map((seg) => {
      if (seg.startsWith('`') && seg.endsWith('`') && seg.length >= 2) {
        return `<code class="gh-inline-code">${escapeHtml(seg.slice(1, -1))}</code>`;
      }
      // 2. Strip dangerous tags only outside code spans, then tokenise safe HTML tags.
      const cleaned = stripDangerousHtmlBlocks(seg);
      const htmlRe = /<!--[\s\S]*?-->|<\/?[a-zA-Z][a-zA-Z0-9]*(?:\s[^<>]*)?\/?>/g;
      let out = '';
      let lastIdx = 0;
      let m: RegExpExecArray | null;
      while ((m = htmlRe.exec(cleaned)) !== null) {
        if (m.index > lastIdx) {
          const insideLink = stack.some((e) => e.emitTag === 'a');
          out += renderMarkdownInlineText(cleaned.slice(lastIdx, m.index), insideLink);
        }
        out += renderSanitisedHtmlTag(m[0], stack);
        lastIdx = htmlRe.lastIndex;
      }
      if (lastIdx < cleaned.length) {
        const insideLink = stack.some((e) => e.emitTag === 'a');
        out += renderMarkdownInlineText(cleaned.slice(lastIdx), insideLink);
      }
      return out;
    })
    .join('');
}

function splitTableRow(row: string): string[] {
  const trimmed = row.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells: string[] = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '`') {
      inCode = !inCode;
      cur += ch;
    } else if (ch === '\\' && trimmed[i + 1] === '|') {
      cur += '|';
      i++;
    } else if (ch === '|' && !inCode) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

const BLOCK_HTML_START_RE = /^\s*<(?:p|div|center|h[1-6]|details|summary|table|thead|tbody|tr|ul|ol|blockquote|hr|picture|br)\b/i;

/**
 * Clean, offline, XSS-safe GitHub-Flavoured Markdown + safe HTML renderer
 * tailored for READMEs, issues, pull requests, and release notes inside Taro's
 * CSP sandbox (with relative repository image placeholders hydrated via API).
 */
export function renderMarkdown(markdown: string | null | undefined): string {
  const src = String(markdown ?? '').replace(/\u0000/g, '').replace(/\r\n/g, '\n').trim();
  if (!src) return '<p class="taro-muted">No description provided.</p>';

  const lines = src.split('\n');
  const out: string[] = [];
  const htmlStack: HtmlStackEntry[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block (parsed BEFORE any HTML stripping so code examples keep <script>, <svg>, etc.)
    const fence = /^(`{3,}|~{3,})([A-Za-z0-9_+-]*)/.exec(line.trim());
    if (fence) {
      const fenceChars = fence[1];
      const lang = fence[2] || '';
      const closeRe = new RegExp(`^${fenceChars[0]}{${fenceChars.length},}\\s*$`);
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !closeRe.test(lines[i].trim())) {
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

    // Strip multi-line dangerous HTML blocks (e.g. <script>\n...\n</script>, <style>...</style>, <!-- ... -->) outside code fences
    const dangerousBlockOpen = /^\s*(?:<!--|<\s*(script|style|iframe|object|embed|svg|noscript)\b)/i.exec(line);
    if (dangerousBlockOpen) {
      const isComment = line.trim().startsWith('<!--');
      const endRe = isComment ? /-->/ : new RegExp(`<\\/\\s*${dangerousBlockOpen[1]}\\s*>`, 'i');
      if (endRe.test(line)) {
        const cleanedLine = stripDangerousHtmlBlocks(line).trim();
        if (cleanedLine) out.push(renderInline(cleanedLine, htmlStack));
        i++;
        continue;
      }
      i++;
      while (i < lines.length && !endRe.test(lines[i])) {
        i++;
      }
      if (i < lines.length) i++;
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
      out.push(`<h${level} class="gh-md-h gh-md-h${level}">${renderScopedInline(heading[2].trim())}</h${level}>`);
      i++;
      continue;
    }

    // Block HTML line/group (handles single-line AND multi-line <p align="center">\n...\n</p>, <div ...>, <details>, etc.)
    const openBlockMatch = /^\s*<(p|div|center|h[1-6]|blockquote)\b[^>]*>/i.exec(line);
    if (openBlockMatch) {
      const tagName = openBlockMatch[1].toLowerCase();
      const closeRe = new RegExp(`<\\/\\s*${tagName}\\s*>`, 'i');
      if (closeRe.test(line)) {
        out.push(renderInline(line, htmlStack));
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
      out.push(renderInline(chunk.join(' '), htmlStack));
      continue;
    }

    if (
      BLOCK_HTML_START_RE.test(line) ||
      /^\s*<\/(?:p|div|center|h[1-6]|details|summary|table|thead|tbody|tr|ul|ol|blockquote|picture)\s*>\s*$/i.test(line)
    ) {
      const rendered = renderInline(line, htmlStack);
      if (rendered) out.push(rendered);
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
          `<div class="gh-md-alert gh-md-alert-${kind}"><div class="gh-md-alert-title">${alertMatch[1].toUpperCase()}</div><div>${renderScopedInline(bodyText)}</div></div>`
        );
      } else {
        out.push(`<blockquote class="gh-md-quote">${renderScopedInline(quoteLines.join(' '))}</blockquote>`);
      }
      continue;
    }

    // Markdown table
    if (line.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
      const headers = splitTableRow(line);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        bodyRows.push(splitTableRow(lines[i]));
        i++;
      }
      const ths = headers.map((h) => `<th>${renderScopedInline(h)}</th>`).join('');
      const trs = bodyRows
        .map((row) => `<tr>${headers.map((_h, idx) => `<td>${renderScopedInline(row[idx] || '')}</td>`).join('')}</tr>`)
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
          items.push(`<li class="gh-md-task"><span class="gh-md-check ${checked ? 'is-done' : ''}">${checked ? '✓' : ''}</span><span>${renderScopedInline(task[2])}</span></li>`);
        } else {
          items.push(`<li>${renderScopedInline(body)}</li>`);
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
        items.push(`<li>${renderScopedInline(body)}</li>`);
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
      !/^(?:`{3,}|~{3,})/.test(lines[i].trim()) &&
      !/^#{1,6}\s+/.test(lines[i]) &&
      !BLOCK_HTML_START_RE.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith('>')
    ) {
      para.push(lines[i].trim());
      i++;
    }
    const renderedPara = renderScopedInline(para.join(' '));
    if (renderedPara) {
      out.push(`<p class="gh-md-p">${renderedPara}</p>`);
    }
  }

  // Close any unclosed inline/block HTML tags so the Markdown block stays self-contained.
  let unclosed = '';
  while (htmlStack.length > 0) {
    unclosed += `</${htmlStack.pop()!.emitTag}>`;
  }
  if (unclosed) out.push(unclosed);

  return `<div class="gh-md">${out.join('')}</div>`;
}
