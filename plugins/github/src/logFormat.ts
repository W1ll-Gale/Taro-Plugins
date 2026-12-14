import { escapeHtml } from './utils';

export interface ParsedLogLine {
  lineNo: number;
  ts: string;
  text: string;
  level: 'error' | 'warn' | 'group' | 'normal';
}

export interface ParsedJobLog {
  lines: ParsedLogLine[];
  totalLines: number;
  truncated: boolean;
  errorCount: number;
  firstErrorLineNo: number | null;
}

const MAX_SCAN_CHARS = 750_000;

/** Strip ANSI CSI/OSC terminal escape codes and carriage returns. */
export function stripAnsi(raw: string): string {
  return String(raw || '')
    .replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g, '')
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\r/g, '');
}

const ISO_PREFIX_RE = /^(\d{4}-\d{2}-\d{2}T(\d{2}:\d{2}:\d{2})(?:\.\d+)?Z)\s?(.*)$/;
const ERROR_LINE_RE =
  /(^##\[error\]|\bFAIL\b|\bAssertionError\b|\berror TS\d+:|\bTypeError:|\bReferenceError:|\bSyntaxError:|Process completed with exit code [1-9]|npm ERR!|\bERR_ASSERTION\b|\bException:|^\s*ERROR[:\s])/i;
const WARN_LINE_RE = /(^##\[warning\]|^\s*WARN(?:ING)?[:\s])/;

/**
 * Parse raw GitHub Actions job logs into structured lines with error highlighting.
 * Keeps up to `maxLines` lines, preserving context around the first error plus the tail.
 */
export function parseWorkflowJobLogs(raw: string, maxLines = 360): ParsedJobLog {
  const input = String(raw || '');
  let sliced = input;
  let preTruncated = false;
  if (input.length > MAX_SCAN_CHARS) {
    preTruncated = true;
    // Keep the last MAX_SCAN_CHARS starting cleanly at a newline boundary.
    const tail = input.slice(-MAX_SCAN_CHARS);
    const nl = tail.indexOf('\n');
    sliced = nl >= 0 ? tail.slice(nl + 1) : tail;
  }

  const cleaned = stripAnsi(sliced);
  const rawLines = cleaned.split('\n');
  if (rawLines.length > 1 && rawLines[rawLines.length - 1] === '') rawLines.pop();

  const totalLines = rawLines.length;
  const parsedAll: ParsedLogLine[] = [];
  let errorCount = 0;
  let firstErrorIdx = -1;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const m = ISO_PREFIX_RE.exec(line);
    const ts = m ? m[2] : '';
    const rawText = m ? m[3] : line;
    if (rawText === '##[endgroup]') continue;

    let level: ParsedLogLine['level'] = 'normal';
    let text = rawText;
    if (rawText.startsWith('##[group]')) {
      level = 'group';
      text = rawText.slice('##[group]'.length);
    } else if (rawText.startsWith('##[command]')) {
      level = 'group';
      text = `$ ${rawText.slice('##[command]'.length)}`;
    } else if (ERROR_LINE_RE.test(rawText) && !/\b0\s+errors?\b/i.test(rawText)) {
      level = 'error';
      text = rawText.replace(/^##\[error\]/, '');
    } else if (WARN_LINE_RE.test(rawText)) {
      level = 'warn';
      text = rawText.replace(/^##\[warning\]/, '');
    }

    const idx = parsedAll.length;
    parsedAll.push({ lineNo: i + 1, ts, text, level });
    if (level === 'error') {
      errorCount++;
      if (firstErrorIdx === -1) firstErrorIdx = idx;
    }
  }

  let lines = parsedAll;
  let truncated = preTruncated;
  if (parsedAll.length > maxLines) {
    truncated = true;
    const tailCount = Math.floor(maxLines * 0.65);
    const tailStart = parsedAll.length - tailCount;
    if (firstErrorIdx >= 0 && firstErrorIdx < tailStart) {
      const errWinStart = Math.max(0, firstErrorIdx - 12);
      const errWinEnd = Math.min(tailStart, errWinStart + (maxLines - tailCount));
      const out: ParsedLogLine[] = [];
      if (errWinStart > 0) {
        out.push({
          lineNo: -1,
          ts: '',
          text: `... ${errWinStart} earlier line(s) omitted ...`,
          level: 'group',
        });
      }
      out.push(...parsedAll.slice(errWinStart, errWinEnd));
      const middleGap = tailStart - errWinEnd;
      if (middleGap > 0) {
        out.push({
          lineNo: -1,
          ts: '',
          text: `... ${middleGap} intermediate line(s) omitted ...`,
          level: 'group',
        });
      }
      out.push(...parsedAll.slice(tailStart));
      lines = out;
    } else {
      const omitted = parsedAll.length - maxLines;
      lines = [
        {
          lineNo: -1,
          ts: '',
          text: `... ${omitted} earlier line(s) omitted ...`,
          level: 'group',
        },
        ...parsedAll.slice(parsedAll.length - maxLines),
      ];
    }
  } else if (preTruncated && parsedAll.length > 0) {
    lines = [
      {
        lineNo: -1,
        ts: '',
        text: '... earlier log output truncated for performance ...',
        level: 'group',
      },
      ...parsedAll,
    ];
  }

  return {
    lines,
    totalLines,
    truncated,
    errorCount,
    firstErrorLineNo: firstErrorIdx >= 0 ? parsedAll[firstErrorIdx].lineNo : null,
  };
}

export function renderJobLogsHtml(raw: string, jobId: number): string {
  const parsed = parseWorkflowJobLogs(raw);
  if (!parsed.lines.length) {
    return `<div class="gh-log-box"><div class="taro-muted gh-small">No log output available for this job.</div></div>`;
  }
  const rows = parsed.lines
    .map((l) => {
      if (l.lineNo === -1) {
        return `<div class="gh-log-gap">${escapeHtml(l.text)}</div>`;
      }
      const cls =
        l.level === 'error'
          ? 'gh-log-line is-error'
          : l.level === 'warn'
            ? 'gh-log-line is-warn'
            : l.level === 'group'
              ? 'gh-log-line is-group'
              : 'gh-log-line';
      return `<div class="${cls}" data-log-line="${l.lineNo}"><span class="gh-log-ln">${l.lineNo}</span><span class="gh-log-ts">${escapeHtml(l.ts)}</span><span class="gh-log-txt">${escapeHtml(l.text)}</span></div>`;
    })
    .join('');

  return `
    <div class="gh-log-box" data-log-job="${jobId}">
      <div class="gh-log-head">
        <span class="gh-small taro-muted">
          ${parsed.totalLines.toLocaleString()} lines${parsed.truncated ? ' (showing error context + tail)' : ''}${parsed.errorCount ? ` · <strong class="gh-del">${parsed.errorCount} error line(s)</strong>` : ''}
        </span>
        <div class="gh-row-inline">
          ${parsed.firstErrorLineNo ? `<button type="button" class="taro-btn gh-btn-xs" data-log-jump-err="${jobId}" data-err-line="${parsed.firstErrorLineNo}">Jump to error</button>` : ''}
          <button type="button" class="taro-btn gh-btn-xs" data-log-copy="${jobId}">Copy log</button>
          <button type="button" class="taro-btn gh-btn-xs" data-log-close="${jobId}">Hide</button>
        </div>
      </div>
      <div class="gh-log-scroll">${rows}</div>
    </div>
  `;
}

/** Find the 1-based line number of the first match for `query` in file text. */
export function findFirstMatchingLine(content: string, query: string): number | null {
  const q = query.trim().toLowerCase();
  if (!q || !content) return null;
  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].toLowerCase().includes(q)) return i + 1;
  }
  const firstWord = q.split(/\s+/).find((w) => w.length >= 2);
  if (firstWord) {
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].toLowerCase().includes(firstWord)) return i + 1;
    }
  }
  return null;
}
