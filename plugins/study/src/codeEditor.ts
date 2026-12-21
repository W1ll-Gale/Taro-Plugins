import { escapeHtml, highlightCode } from './rich';

export interface CodeEditorOptions {
  value: string;
  lang?: string;
  placeholder?: string;
  minHeightPx?: number;
  disabled?: boolean;
  errorLine?: number | null;
  onChange: (next: string) => void;
}

const PAIR_MAP: Record<string, string> = {
  '(': ')',
  '{': '}',
  '[': ']',
  '"': '"',
  "'": "'",
};

function commentPrefixFor(lang?: string): string {
  const l = (lang || '').toLowerCase();
  if (l === 'python' || l === 'py' || l === 'bash' || l === 'sh') return '# ';
  if (l === 'sql') return '-- ';
  return '// ';
}

/**
 * Lightweight zero-dependency syntax-highlighted code editor with line numbers,
 * Tab/Shift+Tab indenting, auto-indent on Enter, auto-closing brackets, Ctrl+/ comments,
 * and optional error-line highlighting.
 */
export function mountCodeEditor(host: HTMLElement, opts: CodeEditorOptions): { setErrorLine: (ln: number | null) => void } {
  let currentVal = opts.value || '';
  let errorLine = opts.errorLine ?? null;
  const minH = opts.minHeightPx || 168;

  host.innerHTML = `
    <div class="study-ce-wrap" style="min-height:${minH}px">
      <div class="study-ce-gutter" aria-hidden="true"></div>
      <div class="study-ce-stage">
        <pre class="study-ce-pre" aria-hidden="true"><code class="hljs"></code></pre>
        <textarea class="study-ce-ta" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="${escapeHtml(opts.placeholder || '')}" ${opts.disabled ? 'disabled' : ''}></textarea>
      </div>
    </div>
  `;

  const gutter = host.querySelector<HTMLElement>('.study-ce-gutter')!;
  const pre = host.querySelector<HTMLElement>('.study-ce-pre')!;
  const codeEl = pre.querySelector<HTMLElement>('code')!;
  const ta = host.querySelector<HTMLTextAreaElement>('.study-ce-ta')!;
  ta.value = currentVal;

  const syncVisual = () => {
    const lines = currentVal.split('\n');
    gutter.innerHTML = lines
      .map((_, i) => `<div class="study-ce-ln${errorLine === i + 1 ? ' is-err' : ''}">${i + 1}</div>`)
      .join('');
    codeEl.innerHTML = lines
      .map((line, i) => {
        const hi = highlightCode(line, opts.lang) || ' ';
        return `<div class="study-ce-line${errorLine === i + 1 ? ' is-err' : ''}">${hi}</div>`;
      })
      .join('');
    const h = Math.max(minH, lines.length * 20 + 24);
    ta.style.height = `${h}px`;
    pre.style.height = `${h}px`;
    gutter.style.height = `${h}px`;
  };

  const emit = (next: string, selStart?: number, selEnd?: number) => {
    currentVal = next;
    ta.value = next;
    if (selStart !== undefined) {
      ta.selectionStart = selStart;
      ta.selectionEnd = selEnd ?? selStart;
    }
    syncVisual();
    opts.onChange(next);
  };

  ta.addEventListener('scroll', () => {
    pre.scrollTop = ta.scrollTop;
    pre.scrollLeft = ta.scrollLeft;
    gutter.scrollTop = ta.scrollTop;
  });

  ta.addEventListener('input', () => {
    currentVal = ta.value;
    syncVisual();
    opts.onChange(currentVal);
  });

  ta.addEventListener('keydown', (e) => {
    if (opts.disabled) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const val = ta.value;

    // Tab / Shift+Tab indenting
    if (e.key === 'Tab') {
      e.preventDefault();
      if (start === end && !e.shiftKey) {
        emit(val.slice(0, start) + '  ' + val.slice(end), start + 2);
        return;
      }
      const lineStart = val.lastIndexOf('\n', start - 1) + 1;
      const block = val.slice(lineStart, end);
      const lines = block.split('\n');
      const nextLines = lines.map((l) =>
        e.shiftKey ? l.replace(/^ {1,2}/, '') : '  ' + l
      );
      const replaced = nextLines.join('\n');
      emit(val.slice(0, lineStart) + replaced + val.slice(end), lineStart, lineStart + replaced.length);
      return;
    }

    // Auto-indent on Enter
    if (e.key === 'Enter') {
      e.preventDefault();
      const lineStart = val.lastIndexOf('\n', start - 1) + 1;
      const curLine = val.slice(lineStart, start);
      const baseIndent = curLine.match(/^(\s*)/)?.[1] || '';
      const trimmedEnd = curLine.trimEnd();
      const extra = trimmedEnd.endsWith('{') || trimmedEnd.endsWith(':') ? '  ' : '';
      const insert = '\n' + baseIndent + extra;
      emit(val.slice(0, start) + insert + val.slice(end), start + insert.length);
      return;
    }

    // Ctrl+/ or Cmd+/ toggle line comment
    if ((e.ctrlKey || e.metaKey) && e.key === '/') {
      e.preventDefault();
      const prefix = commentPrefixFor(opts.lang);
      const lineStart = val.lastIndexOf('\n', start - 1) + 1;
      const lineEndIdx = val.indexOf('\n', end);
      const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
      const line = val.slice(lineStart, lineEnd);
      const lead = line.match(/^(\s*)/)?.[1] || '';
      const rest = line.slice(lead.length);
      const nextLine = rest.startsWith(prefix)
        ? lead + rest.slice(prefix.length)
        : lead + prefix + rest;
      emit(val.slice(0, lineStart) + nextLine + val.slice(lineEnd), lineStart + lead.length);
      return;
    }

    // Auto-closing brackets / quotes when no selection
    if (start === end && PAIR_MAP[e.key]) {
      const nextChar = val[start] || '';
      if (!nextChar || /[\s)\]}.,;]/.test(nextChar)) {
        e.preventDefault();
        const close = PAIR_MAP[e.key];
        emit(val.slice(0, start) + e.key + close + val.slice(end), start + 1);
      }
    }
  });

  syncVisual();
  return {
    setErrorLine(ln: number | null) {
      errorLine = ln;
      syncVisual();
    },
  };
}

/**
 * Simple LCS line-by-line diff comparing a learner's Kata code against the reference solution.
 */
export function computeLineDiff(
  userCode: string,
  refCode: string
): Array<{ kind: 'same' | 'del' | 'add'; text: string }> {
  const a = userCode.replace(/\r\n/g, '\n').split('\n');
  const b = refCode.replace(/\r\n/g, '\n').split('\n');
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i].trim() === b[j].trim() ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: Array<{ kind: 'same' | 'del' | 'add'; text: string }> = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i].trim() === b[j].trim()) {
      out.push({ kind: 'same', text: b[j] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ kind: 'del', text: a[i++] });
    } else {
      out.push({ kind: 'add', text: b[j++] });
    }
  }
  while (i < m) out.push({ kind: 'del', text: a[i++] });
  while (j < n) out.push({ kind: 'add', text: b[j++] });
  return out;
}

export function renderLineDiffHtml(userCode: string, refCode: string): string {
  const rows = computeLineDiff(userCode, refCode);
  return `<div class="study-diff-block">${rows
    .map((r) => {
      const sign = r.kind === 'add' ? '+' : r.kind === 'del' ? '-' : ' ';
      const cls = r.kind === 'add' ? 'is-add' : r.kind === 'del' ? 'is-del' : 'is-ctx';
      return `<div class="study-diff-line ${cls}"><code>${sign} ${escapeHtml(r.text || ' ')}</code></div>`;
    })
    .join('')}</div>`;
}
