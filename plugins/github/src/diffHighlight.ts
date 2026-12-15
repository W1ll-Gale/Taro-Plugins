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
  'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger',
  'def', 'default', 'defer', 'delete', 'do', 'elif', 'else', 'enum', 'export', 'extends',
  'extern', 'false', 'finally', 'fn', 'for', 'from', 'func', 'function', 'go', 'goto', 'if',
  'impl', 'implements', 'import', 'in', 'instanceof', 'interface', 'is', 'keyof', 'lambda',
  'let', 'loop', 'match', 'mod', 'mut', 'namespace', 'new', 'nil', 'None', 'not', 'null',
  'of', 'or', 'and', 'override', 'package', 'pass', 'private', 'protected', 'pub', 'public',
  'raise', 'readonly', 'ref', 'return', 'select', 'self', 'Self', 'static', 'struct', 'super',
  'switch', 'this', 'throw', 'trait', 'true', 'True', 'False', 'try', 'type', 'typeof',
  'undefined', 'unsafe', 'use', 'using', 'var', 'void', 'where', 'while', 'with', 'yield',
]);

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE',
  'TABLE', 'INDEX', 'ALTER', 'DROP', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'ON', 'AS',
  'AND', 'OR', 'NOT', 'NULL', 'IS', 'IN', 'LIKE', 'ORDER', 'BY', 'GROUP', 'HAVING', 'LIMIT',
  'OFFSET', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'UNIQUE', 'DEFAULT', 'CHECK', 'EXISTS',
  'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'UNION', 'ALL', 'DISTINCT', 'ASC', 'DESC', 'BEGIN',
  'COMMIT', 'ROLLBACK', 'TRANSACTION', 'PRAGMA', 'IF',
]);

const BUILTIN_TYPES = new Set([
  'any', 'boolean', 'bigint', 'char', 'double', 'float', 'i8', 'i16', 'i32', 'i64', 'i128',
  'int', 'isize', 'never', 'number', 'object', 'short', 'str', 'string', 'symbol', 'u8',
  'u16', 'u32', 'u64', 'u128', 'unknown', 'usize', 'Array', 'Date', 'Error', 'Map', 'Option',
  'Promise', 'Record', 'RegExp', 'Result', 'Set', 'String', 'Vec',
]);

const HASH_COMMENT_LANGS = new Set([
  'py', 'python', 'sh', 'bash', 'zsh', 'fish', 'yaml', 'yml', 'toml', 'rb', 'ruby',
  'pl', 'perl', 'r', 'dockerfile', 'makefile', 'mk', 'conf', 'ini', 'env', 'gitignore',
]);
const MARKUP_LANGS = new Set(['html', 'htm', 'xml', 'svg', 'vue', 'svelte', 'xhtml', 'astro']);
const CSS_LANGS = new Set(['css', 'scss', 'sass', 'less']);
const JSON_LANGS = new Set(['json', 'jsonc', 'json5']);
const MD_LANGS = new Set(['md', 'markdown', 'mdx']);
const SQL_LANGS = new Set(['sql', 'sqlite']);

export function lineCommentPrefixForPath(filePath: string): string {
  const ext = extFromPath(filePath);
  if (HASH_COMMENT_LANGS.has(ext)) return '# ';
  if (SQL_LANGS.has(ext)) return '-- ';
  return '// ';
}

export function languageLabelFromPath(filePath: string): string {
  const name = (filePath.split('/').pop() || '').toLowerCase();
  if (name === 'dockerfile') return 'Dockerfile';
  if (name === 'makefile') return 'Makefile';
  const ext = extFromPath(filePath);
  const map: Record<string, string> = {
    ts: 'TypeScript', tsx: 'TSX', js: 'JavaScript', jsx: 'JSX', mjs: 'JavaScript', cjs: 'JavaScript',
    py: 'Python', rs: 'Rust', go: 'Go', java: 'Java', kt: 'Kotlin', swift: 'Swift',
    c: 'C', h: 'C', cpp: 'C++', cc: 'C++', hpp: 'C++', cs: 'C#', rb: 'Ruby', php: 'PHP',
    html: 'HTML', htm: 'HTML', xml: 'XML', svg: 'SVG', vue: 'Vue', svelte: 'Svelte',
    css: 'CSS', scss: 'SCSS', less: 'Less', json: 'JSON', jsonc: 'JSONC',
    md: 'Markdown', mdx: 'MDX', yml: 'YAML', yaml: 'YAML', toml: 'TOML',
    sh: 'Shell', bash: 'Bash', zsh: 'Zsh', sql: 'SQL', txt: 'Plain text',
  };
  return map[ext] || (ext ? ext.toUpperCase() : 'Plain text');
}

const CODE_TOKEN_RE_HASH = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|@[A-Za-z_][A-Za-z0-9_]*|\b0[xX][0-9a-fA-F_]+\b|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
const CODE_TOKEN_RE_NO_HASH = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|@[A-Za-z_][A-Za-z0-9_]*|\b0[xX][0-9a-fA-F_]+\b|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
const SQL_TOKEN_RE = /(--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
const JSON_TOKEN_RE = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"|\b(?:true|false|null)\b|-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)/g;
const CSS_TOKEN_RE = /(\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|@[a-zA-Z-]+|#[0-9a-fA-F]{3,8}\b|[a-zA-Z-]+(?=\s*:)|-?\b\d+(?:\.\d+)?(?:px|rem|em|vh|vw|dvh|%|deg|ms|s|fr)?\b|\b[a-zA-Z_][a-zA-Z0-9_-]*(?=\())/g;
const MARKUP_TOKEN_RE = /(<!--[\s\S]*?-->|<\/?[A-Za-z][A-Za-z0-9:._-]*(?:\/?>)?|\/>|>|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b[A-Za-z_:][A-Za-z0-9:._-]*(?=\s*=))/g;

function highlightMarkdownLine(line: string): string {
  if (/^\s*#{1,6}\s/.test(line)) {
    return `<span class="gh-tok-kw">${escapeHtml(line)}</span>`;
  }
  if (/^\s*```/.test(line)) {
    return `<span class="gh-tok-meta">${escapeHtml(line)}</span>`;
  }
  if (/^\s*>\s?/.test(line)) {
    return `<span class="gh-tok-comment">${escapeHtml(line)}</span>`;
  }
  const mdRe = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\[[^\]]+\]\([^)]+\)|^\s*(?:[-*+]|\d+\.)\s)/g;
  let out = '';
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = mdRe.exec(line)) !== null) {
    if (m.index > last) out += escapeHtml(line.slice(last, m.index));
    const tok = m[0];
    let cls = 'gh-tok-kw';
    if (tok.startsWith('`')) cls = 'gh-tok-string';
    else if (tok.startsWith('[')) cls = 'gh-tok-fn';
    else if (/^\s*(?:[-*+]|\d+\.)\s$/.test(tok)) cls = 'gh-tok-num';
    out += `<span class="${cls}">${escapeHtml(tok)}</span>`;
    last = mdRe.lastIndex;
  }
  if (last < line.length) out += escapeHtml(line.slice(last));
  return out;
}

function highlightLineTokens(line: string, langHint = ''): string {
  if (!line) return '';
  const lower = langHint.toLowerCase();

  if (MD_LANGS.has(lower)) {
    return highlightMarkdownLine(line);
  }

  if (MARKUP_LANGS.has(lower)) {
    let out = '';
    let last = 0;
    MARKUP_TOKEN_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = MARKUP_TOKEN_RE.exec(line)) !== null) {
      if (m.index > last) out += escapeHtml(line.slice(last, m.index));
      const tok = m[0];
      let cls = '';
      if (tok.startsWith('<!--')) cls = 'gh-tok-comment';
      else if (tok.startsWith('<') || tok === '>' || tok === '/>') cls = 'gh-tok-tag';
      else if (tok.startsWith('"') || tok.startsWith("'")) cls = 'gh-tok-string';
      else cls = 'gh-tok-attr';
      out += `<span class="${cls}">${escapeHtml(tok)}</span>`;
      last = MARKUP_TOKEN_RE.lastIndex;
    }
    if (last < line.length) out += escapeHtml(line.slice(last));
    return out;
  }

  if (JSON_LANGS.has(lower)) {
    let out = '';
    let last = 0;
    JSON_TOKEN_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = JSON_TOKEN_RE.exec(line)) !== null) {
      if (m.index > last) out += escapeHtml(line.slice(last, m.index));
      const tok = m[0];
      let cls = '';
      if (tok.startsWith('//') || tok.startsWith('/*')) cls = 'gh-tok-comment';
      else if (tok.startsWith('"')) {
        const after = line.slice(JSON_TOKEN_RE.lastIndex);
        cls = /^\s*:/.test(after) ? 'gh-tok-prop' : 'gh-tok-string';
      } else if (tok === 'true' || tok === 'false' || tok === 'null') {
        cls = 'gh-tok-kw';
      } else {
        cls = 'gh-tok-num';
      }
      out += `<span class="${cls}">${escapeHtml(tok)}</span>`;
      last = JSON_TOKEN_RE.lastIndex;
    }
    if (last < line.length) out += escapeHtml(line.slice(last));
    return out;
  }

  if (CSS_LANGS.has(lower)) {
    let out = '';
    let last = 0;
    CSS_TOKEN_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = CSS_TOKEN_RE.exec(line)) !== null) {
      if (m.index > last) out += escapeHtml(line.slice(last, m.index));
      const tok = m[0];
      let cls = '';
      if (tok.startsWith('/*')) cls = 'gh-tok-comment';
      else if (tok.startsWith('"') || tok.startsWith("'")) cls = 'gh-tok-string';
      else if (tok.startsWith('@')) cls = 'gh-tok-kw';
      else if (tok.startsWith('#') || /^-?\d/.test(tok)) cls = 'gh-tok-num';
      else {
        const nextCh = line[CSS_TOKEN_RE.lastIndex] || '';
        cls = nextCh === '(' ? 'gh-tok-fn' : 'gh-tok-prop';
      }
      out += `<span class="${cls}">${escapeHtml(tok)}</span>`;
      last = CSS_TOKEN_RE.lastIndex;
    }
    if (last < line.length) out += escapeHtml(line.slice(last));
    return out;
  }

  if (SQL_LANGS.has(lower)) {
    let out = '';
    let last = 0;
    SQL_TOKEN_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = SQL_TOKEN_RE.exec(line)) !== null) {
      if (m.index > last) out += escapeHtml(line.slice(last, m.index));
      const tok = m[0];
      let cls = '';
      if (tok.startsWith('--') || tok.startsWith('/*')) cls = 'gh-tok-comment';
      else if (tok.startsWith("'") || tok.startsWith('"')) cls = 'gh-tok-string';
      else if (/^\d/.test(tok)) cls = 'gh-tok-num';
      else if (SQL_KEYWORDS.has(tok.toUpperCase())) cls = 'gh-tok-kw';
      out += cls ? `<span class="${cls}">${escapeHtml(tok)}</span>` : escapeHtml(tok);
      last = SQL_TOKEN_RE.lastIndex;
    }
    if (last < line.length) out += escapeHtml(line.slice(last));
    return out;
  }

  const hashComments = HASH_COMMENT_LANGS.has(lower);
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
    } else if (tok.startsWith('@')) {
      cls = 'gh-tok-meta';
    } else if (/^\d/.test(tok)) {
      cls = 'gh-tok-num';
    } else if (KEYWORDS.has(tok)) {
      cls = 'gh-tok-kw';
    } else if (BUILTIN_TYPES.has(tok) || (/^[A-Z][A-Za-z0-9_]*$/.test(tok) && /[a-z]/.test(tok))) {
      cls = 'gh-tok-type';
    } else {
      const nextCh = line[tokenRe.lastIndex];
      if (nextCh === '(') cls = 'gh-tok-fn';
    }
    result += cls ? `<span class="${cls}">${escapeHtml(tok)}</span>` : escapeHtml(tok);
    lastIdx = tokenRe.lastIndex;
  }
  if (lastIdx < line.length) {
    result += escapeHtml(line.slice(lastIdx));
  }
  return result;
}

export function highlightCodeLine(line: string, langHint = ''): string {
  return highlightLineTokens(line, langHint) || ' ';
}

/**
 * Highlights a full multi-line code block with accurate tracking of multi-line
 * block comments (`/* ... * /` and `<!-- ... -->`), returning HTML suitable for
 * a syntax-highlighted editor overlay `<pre><code>` layer.
 */
export function highlightCodeBlock(content: string, filename: string): string {
  const lang = extFromPath(filename);
  const lines = content.split('\n');
  const isMarkup = MARKUP_LANGS.has(lang);
  const isMd = MD_LANGS.has(lang);
  const blockOpen = isMarkup ? '<!--' : '/*';
  const blockClose = isMarkup ? '-->' : '*/';
  const supportsBlockComments = !isMd && !HASH_COMMENT_LANGS.has(lang);

  let inBlockComment = false;
  const out = new Array<string>(lines.length);

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!supportsBlockComments) {
      out[i] = highlightLineTokens(raw, lang);
      continue;
    }

    if (inBlockComment) {
      const closeIdx = raw.indexOf(blockClose);
      if (closeIdx === -1) {
        out[i] = `<span class="gh-tok-comment">${escapeHtml(raw)}</span>`;
        continue;
      }
      const endPos = closeIdx + blockClose.length;
      const commentPart = `<span class="gh-tok-comment">${escapeHtml(raw.slice(0, endPos))}</span>`;
      const rest = raw.slice(endPos);
      inBlockComment = false;
      // Check if another unclosed block comment starts on the rest of the line.
      const nextOpen = findUnquotedSequence(rest, blockOpen);
      if (nextOpen >= 0 && rest.indexOf(blockClose, nextOpen + blockOpen.length) === -1) {
        inBlockComment = true;
        out[i] = commentPart + highlightLineTokens(rest.slice(0, nextOpen), lang)
          + `<span class="gh-tok-comment">${escapeHtml(rest.slice(nextOpen))}</span>`;
      } else {
        out[i] = commentPart + highlightLineTokens(rest, lang);
      }
      continue;
    }

    const openIdx = findUnquotedSequence(raw, blockOpen);
    if (openIdx >= 0 && raw.indexOf(blockClose, openIdx + blockOpen.length) === -1) {
      inBlockComment = true;
      out[i] = highlightLineTokens(raw.slice(0, openIdx), lang)
        + `<span class="gh-tok-comment">${escapeHtml(raw.slice(openIdx))}</span>`;
    } else {
      out[i] = highlightLineTokens(raw, lang);
    }
  }

  // Trailing newline ensures an empty final line has full height in the `<pre>` overlay.
  return out.join('\n') + (content.endsWith('\n') ? ' ' : '');
}

function findUnquotedSequence(line: string, seq: string): number {
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === '\\') { i++; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '/' && line[i + 1] === '/') return -1;
    if (line.startsWith(seq, i)) return i;
  }
  return -1;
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
