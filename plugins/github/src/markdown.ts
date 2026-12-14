import { highlightCodeLine } from './diffHighlight';
import { escapeHtml, isSafeHttpsUrl } from './utils';

function renderInline(raw: string): string {
  // Split inline code spans first so markdown syntax inside backticks is untouched.
  const segments = raw.split(/(`[^`]+`)/g);
  return segments
    .map((seg) => {
      if (seg.startsWith('`') && seg.endsWith('`') && seg.length >= 2) {
        return `<code class="gh-inline-code">${escapeHtml(seg.slice(1, -1))}</code>`;
      }
      let s = escapeHtml(seg);
      // Images: CSP blocks remote img-src, so render as a clean clickable link badge.
      s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (_m, alt, url) => {
        const label = alt || 'Image';
        if (isSafeHttpsUrl(url)) {
          return `<a href="#" class="gh-ext-link gh-img-badge" data-ext-url="${escapeHtml(url)}">[img: ${label}]</a>`;
        }
        return `<span class="gh-img-badge">[img: ${label}]</span>`;
      });
      // Links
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
    })
    .join('');
}

/**
 * Clean, offline, XSS-safe Markdown renderer tailored for GitHub READMEs,
 * issues, pull requests, and release notes inside Taro's CSP sandbox.
 */
export function renderMarkdown(markdown: string | null | undefined): string {
  const src = String(markdown ?? '').replace(/\r\n/g, '\n').trim();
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

    // Blockquote
    if (line.trim().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      out.push(`<blockquote class="gh-md-quote">${renderInline(quoteLines.join(' '))}</blockquote>`);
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
