import { escapeHtml } from './utils';

export interface DiffLine {
  kind: 'hunk' | 'add' | 'del' | 'ctx';
  oldLine: number | null;
  newLine: number | null;
  text: string;
}

export function parseUnifiedPatch(patch?: string): DiffLine[] {
  if (!patch) return [];
  const lines = patch.split(/\r?\n/);
  const out: DiffLine[] = [];
  let oldNum = 0;
  let newNum = 0;

  for (const raw of lines) {
    if (raw.startsWith('@@')) {
      const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
      if (m) {
        oldNum = Number(m[1]);
        newNum = Number(m[2]);
      }
      out.push({ kind: 'hunk', oldLine: null, newLine: null, text: raw });
    } else if (raw.startsWith('+')) {
      out.push({ kind: 'add', oldLine: null, newLine: newNum++, text: raw.slice(1) });
    } else if (raw.startsWith('-')) {
      out.push({ kind: 'del', oldLine: oldNum++, newLine: null, text: raw.slice(1) });
    } else if (raw.startsWith('\\')) {
      out.push({ kind: 'ctx', oldLine: null, newLine: null, text: raw });
    } else {
      const content = raw.startsWith(' ') ? raw.slice(1) : raw;
      out.push({ kind: 'ctx', oldLine: oldNum > 0 ? oldNum++ : null, newLine: newNum > 0 ? newNum++ : null, text: content });
    }
  }
  return out;
}

const KEYWORDS = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'def', 'default',
  'delete', 'do', 'elif', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'fn', 'for',
  'from', 'func', 'function', 'if', 'impl', 'import', 'in', 'interface', 'let', 'match', 'mut',
  'new', 'nil', 'None', 'null', 'package', 'private', 'protected', 'pub', 'public', 'raise',
  'readonly', 'return', 'self', 'static', 'struct', 'super', 'switch', 'this', 'throw', 'trait',
  'true', 'True', 'False', 'try', 'type', 'typeof', 'undefined', 'use', 'var', 'void', 'while', 'yield',
]);

const CODE_TOKEN_RE = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

export function highlightCodeLine(line: string, langHint = ''): string {
  const lower = langHint.toLowerCase();
  const hashComments = lower === 'py' || lower === 'python' || lower === 'sh' || lower === 'bash' || lower === 'yaml' || lower === 'yml' || lower === 'toml' || lower === 'rb' || lower === 'ruby';
  let result = '';
  let lastIdx = 0;

  CODE_TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CODE_TOKEN_RE.exec(line)) !== null) {
    if (m.index > lastIdx) {
      result += escapeHtml(line.slice(lastIdx, m.index));
    }
    const tok = m[0];
    let cls = '';
    if (tok.startsWith('//') || tok.startsWith('/*') || (hashComments && tok.startsWith('#'))) {
      cls = 'gh-tok-comment';
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      cls = 'gh-tok-string';
    } else if (/^\d/.test(tok)) {
      cls = 'gh-tok-num';
    } else if (KEYWORDS.has(tok)) {
      cls = 'gh-tok-kw';
    }
    result += cls ? `<span class="${cls}">${escapeHtml(tok)}</span>` : escapeHtml(tok);
    lastIdx = CODE_TOKEN_RE.lastIndex;
  }
  if (lastIdx < line.length) {
    result += escapeHtml(line.slice(lastIdx));
  }
  return result || ' ';
}

export function extFromPath(filePath: string): string {
  const name = filePath.split('/').pop() || '';
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

export function renderUnifiedDiffHtml(patch: string | undefined, filename: string, maxLines = 250): string {
  const rows = parseUnifiedPatch(patch);
  if (!rows.length) {
    return `<div class="gh-diff-empty">No text diff available (binary file or large change).</div>`;
  }
  const lang = extFromPath(filename);
  const shown = rows.slice(0, maxLines);
  const htmlRows = shown
    .map((r) => {
      if (r.kind === 'hunk') {
        return `<tr class="gh-diff-hunk"><td class="gh-ln"></td><td class="gh-ln"></td><td class="gh-code">${escapeHtml(r.text)}</td></tr>`;
      }
      const sign = r.kind === 'add' ? '+' : r.kind === 'del' ? '-' : ' ';
      const cls = r.kind === 'add' ? 'gh-diff-add' : r.kind === 'del' ? 'gh-diff-del' : 'gh-diff-ctx';
      return `<tr class="${cls}"><td class="gh-ln">${r.oldLine ?? ''}</td><td class="gh-ln">${r.newLine ?? ''}</td><td class="gh-code"><span class="gh-diff-sign">${sign}</span>${highlightCodeLine(r.text, lang)}</td></tr>`;
    })
    .join('');
  const truncated = rows.length > maxLines
    ? `<div class="gh-diff-empty">Showing first ${maxLines} of ${rows.length} diff lines.</div>`
    : '';
  return `<div class="gh-diff-wrap"><table class="gh-diff-table"><tbody>${htmlRows}</tbody></table>${truncated}</div>`;
}

export function renderSplitDiffHtml(patch: string | undefined, filename: string, maxLines = 250): string {
  const rows = parseUnifiedPatch(patch);
  if (!rows.length) {
    return `<div class="gh-diff-empty">No text diff available (binary file or large change).</div>`;
  }
  const lang = extFromPath(filename);
  const shown = rows.slice(0, maxLines);

  type SplitRow =
    | { kind: 'hunk'; text: string }
    | {
        kind: 'pair';
        leftLine: number | null;
        leftText: string;
        leftKind: 'ctx' | 'del' | 'empty';
        rightLine: number | null;
        rightText: string;
        rightKind: 'ctx' | 'add' | 'empty';
      };

  const pairs: SplitRow[] = [];
  let i = 0;
  while (i < shown.length) {
    const cur = shown[i];
    if (cur.kind === 'hunk') {
      pairs.push({ kind: 'hunk', text: cur.text });
      i++;
    } else if (cur.kind === 'ctx') {
      pairs.push({
        kind: 'pair',
        leftLine: cur.oldLine,
        leftText: cur.text,
        leftKind: 'ctx',
        rightLine: cur.newLine,
        rightText: cur.text,
        rightKind: 'ctx',
      });
      i++;
    } else {
      // Group consecutive deletions + additions and pair them side-by-side.
      const dels: DiffLine[] = [];
      const adds: DiffLine[] = [];
      while (i < shown.length && shown[i].kind === 'del') {
        dels.push(shown[i]);
        i++;
      }
      while (i < shown.length && shown[i].kind === 'add') {
        adds.push(shown[i]);
        i++;
      }
      const len = Math.max(dels.length, adds.length);
      for (let k = 0; k < len; k++) {
        const d = dels[k];
        const a = adds[k];
        pairs.push({
          kind: 'pair',
          leftLine: d ? d.oldLine : null,
          leftText: d ? d.text : '',
          leftKind: d ? 'del' : 'empty',
          rightLine: a ? a.newLine : null,
          rightText: a ? a.text : '',
          rightKind: a ? 'add' : 'empty',
        });
      }
    }
  }

  const htmlRows = pairs
    .map((p) => {
      if (p.kind === 'hunk') {
        return `<tr class="gh-diff-hunk"><td colspan="4" class="gh-code">${escapeHtml(p.text)}</td></tr>`;
      }
      const lCls = p.leftKind === 'del' ? 'gh-diff-del' : p.leftKind === 'empty' ? 'gh-diff-pad' : '';
      const rCls = p.rightKind === 'add' ? 'gh-diff-add' : p.rightKind === 'empty' ? 'gh-diff-pad' : '';
      return `<tr><td class="gh-ln ${lCls}">${p.leftLine ?? ''}</td><td class="gh-code gh-split-cell ${lCls}">${p.leftKind === 'empty' ? '' : highlightCodeLine(p.leftText, lang)}</td><td class="gh-ln ${rCls}">${p.rightLine ?? ''}</td><td class="gh-code gh-split-cell ${rCls}">${p.rightKind === 'empty' ? '' : highlightCodeLine(p.rightText, lang)}</td></tr>`;
    })
    .join('');

  const truncated = rows.length > maxLines
    ? `<div class="gh-diff-empty">Showing first ${maxLines} of ${rows.length} diff lines.</div>`
    : '';
  return `<div class="gh-diff-wrap"><table class="gh-diff-table gh-diff-split"><tbody>${htmlRows}</tbody></table>${truncated}</div>`;
}

export function renderCodeViewerHtml(
  content: string,
  filename: string,
  maxLines = 1200,
  highlightLine: number | null = null
): string {
  const lang = extFromPath(filename);
  const allLines = content.split(/\r?\n/);
  const shown = allLines.slice(0, maxLines);
  const rows = shown
    .map((line, i) => {
      const ln = i + 1;
      const cls = highlightLine === ln ? ' class="gh-code-hl"' : '';
      return `<tr${cls} data-code-line="${ln}"><td class="gh-ln">${ln}</td><td class="gh-code">${highlightCodeLine(line, lang)}</td></tr>`;
    })
    .join('');
  const note = allLines.length > maxLines
    ? `<div class="gh-diff-empty">Showing first ${maxLines} of ${allLines.length} lines.</div>`
    : '';
  return `<div class="gh-diff-wrap"><table class="gh-diff-table gh-code-table"><tbody>${rows}</tbody></table>${note}</div>`;
}
