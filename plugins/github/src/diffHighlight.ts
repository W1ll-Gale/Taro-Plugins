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

const CODE_TOKEN_RE_HASH = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
const CODE_TOKEN_RE_NO_HASH = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

export function highlightCodeLine(line: string, langHint = ''): string {
  const lower = langHint.toLowerCase();
  const hashComments = lower === 'py' || lower === 'python' || lower === 'sh' || lower === 'bash' || lower === 'yaml' || lower === 'yml' || lower === 'toml' || lower === 'rb' || lower === 'ruby';
  const tokenRe = hashComments ? CODE_TOKEN_RE_HASH : CODE_TOKEN_RE_NO_HASH;
  let result = '';
  let lastIdx = 0;

  tokenRe.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(line)) !== null) {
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
    lastIdx = tokenRe.lastIndex;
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

export function renderUnifiedDiffHtml(
  patch: string | undefined,
  filename: string,
  maxLines = 250,
  opts: { allowLineComment?: boolean } = {}
): string {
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
      const commentBtn =
        opts.allowLineComment && r.newLine
          ? `<button type="button" class="gh-diff-add-comment" data-diff-comment-file="${escapeHtml(filename)}" data-diff-comment-line="${r.newLine}" title="Comment on line ${r.newLine}">+</button>`
          : '';
      return `<tr class="${cls}"><td class="gh-ln">${r.oldLine ?? ''}</td><td class="gh-ln">${r.newLine ?? ''}</td><td class="gh-code">${commentBtn}<span class="gh-diff-sign">${sign}</span>${highlightCodeLine(r.text, lang)}</td></tr>`;
    })
    .join('');
  const truncated = rows.length > maxLines
    ? `<div class="gh-diff-empty">Showing first ${maxLines} of ${rows.length} diff lines.</div>`
    : '';
  return `<div class="gh-diff-wrap"><table class="gh-diff-table"><tbody>${htmlRows}</tbody></table>${truncated}</div>`;
}

/**
 * Compute a lightweight unified diff patch between two local text versions (used for
 * instant client-side "Preview diff" before committing edits in the Code tab).
 */
export function buildLocalUnifiedPatch(original: string, edited: string): string {
  const normA = original.replace(/\r\n/g, '\n');
  const normB = edited.replace(/\r\n/g, '\n');
  if (normA === normB) return '';
  const a = normA.split('\n');
  const b = normB.split('\n');

  // Trim shared prefix and suffix so LCS stays small and instantaneous even on large files.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA--;
    endB--;
  }

  const midA = a.slice(start, endA + 1);
  const midB = b.slice(start, endB + 1);

  const ops: Array<{ kind: 'ctx' | 'del' | 'add'; text: string }> = [];
  if (midA.length * midB.length <= 250_000) {
    // Classic LCS DP on the changed window.
    const m = midA.length;
    const n = midB.length;
    const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i][j] = midA[i] === midB[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        ops.push({ kind: 'ctx', text: midA[i] });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ kind: 'del', text: midA[i] });
        i++;
      } else {
        ops.push({ kind: 'add', text: midB[j] });
        j++;
      }
    }
    while (i < m) ops.push({ kind: 'del', text: midA[i++] });
    while (j < n) ops.push({ kind: 'add', text: midB[j++] });
  } else {
    for (const line of midA) ops.push({ kind: 'del', text: line });
    for (const line of midB) ops.push({ kind: 'add', text: line });
  }

  const ctxBefore = a.slice(Math.max(0, start - 3), start);
  const ctxAfter = a.slice(endA + 1, Math.min(a.length, endA + 4));
  const oldStart = Math.max(1, start - ctxBefore.length + 1);
  const newStart = oldStart;
  const oldCount = ctxBefore.length + midA.length + ctxAfter.length;
  const newCount = ctxBefore.length + midB.length + ctxAfter.length;

  const out: string[] = [`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`];
  for (const l of ctxBefore) out.push(` ${l}`);
  for (const op of ops) out.push(`${op.kind === 'del' ? '-' : op.kind === 'add' ? '+' : ' '}${op.text}`);
  for (const l of ctxAfter) out.push(` ${l}`);
  return out.join('\n');
}

export function renderSplitDiffHtml(
  patch: string | undefined,
  filename: string,
  maxLines = 250,
  opts: { allowLineComment?: boolean } = {}
): string {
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
      const commentBtn =
        opts.allowLineComment && p.rightLine
          ? `<button type="button" class="gh-diff-add-comment" data-diff-comment-file="${escapeHtml(filename)}" data-diff-comment-line="${p.rightLine}" title="Comment on line ${p.rightLine}">+</button>`
          : '';
      return `<tr><td class="gh-ln ${lCls}">${p.leftLine ?? ''}</td><td class="gh-code gh-split-cell ${lCls}">${p.leftKind === 'empty' ? '' : highlightCodeLine(p.leftText, lang)}</td><td class="gh-ln ${rCls}">${p.rightLine ?? ''}</td><td class="gh-code gh-split-cell ${rCls}">${commentBtn}${p.rightKind === 'empty' ? '' : highlightCodeLine(p.rightText, lang)}</td></tr>`;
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
