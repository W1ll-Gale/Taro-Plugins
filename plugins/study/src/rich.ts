import { marked } from 'marked';
import DOMPurify from 'dompurify';
import katex from 'katex';
import hljs from 'highlight.js/lib/core';
import langC from 'highlight.js/lib/languages/c';
import langCpp from 'highlight.js/lib/languages/cpp';
import langCsharp from 'highlight.js/lib/languages/csharp';
import langRust from 'highlight.js/lib/languages/rust';
import langJava from 'highlight.js/lib/languages/java';
import langX86Asm from 'highlight.js/lib/languages/x86asm';
import langPython from 'highlight.js/lib/languages/python';
import langJs from 'highlight.js/lib/languages/javascript';
import langTs from 'highlight.js/lib/languages/typescript';
import langGlsl from 'highlight.js/lib/languages/glsl';
import langBash from 'highlight.js/lib/languages/bash';
import langJson from 'highlight.js/lib/languages/json';
import langSql from 'highlight.js/lib/languages/sql';
import langXml from 'highlight.js/lib/languages/xml';
import langCss from 'highlight.js/lib/languages/css';
import langMarkdown from 'highlight.js/lib/languages/markdown';
import langPlaintext from 'highlight.js/lib/languages/plaintext';
import type { StudyGlossaryTerm } from './types';
import { renderMermaidSvg } from './mermaid';

hljs.registerLanguage('c', langC);
hljs.registerLanguage('cpp', langCpp);
hljs.registerLanguage('c++', langCpp);
hljs.registerLanguage('csharp', langCsharp);
hljs.registerLanguage('cs', langCsharp);
hljs.registerLanguage('c#', langCsharp);
hljs.registerLanguage('rust', langRust);
hljs.registerLanguage('rs', langRust);
hljs.registerLanguage('java', langJava);
hljs.registerLanguage('hlsl', langGlsl);
hljs.registerLanguage('wgsl', langRust);
hljs.registerLanguage('x86asm', langX86Asm);
hljs.registerLanguage('asm', langX86Asm);
hljs.registerLanguage('python', langPython);
hljs.registerLanguage('py', langPython);
hljs.registerLanguage('javascript', langJs);
hljs.registerLanguage('js', langJs);
hljs.registerLanguage('typescript', langTs);
hljs.registerLanguage('ts', langTs);
hljs.registerLanguage('glsl', langGlsl);
hljs.registerLanguage('bash', langBash);
hljs.registerLanguage('sh', langBash);
hljs.registerLanguage('json', langJson);
hljs.registerLanguage('sql', langSql);
hljs.registerLanguage('xml', langXml);
hljs.registerLanguage('html', langXml);
hljs.registerLanguage('css', langCss);
hljs.registerLanguage('markdown', langMarkdown);
hljs.registerLanguage('md', langMarkdown);
hljs.registerLanguage('plaintext', langPlaintext);
hljs.registerLanguage('text', langPlaintext);

export function escapeHtml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function highlightCode(code: string, lang?: string): string {
  const cleanLang = (lang || '').trim().toLowerCase();
  if (cleanLang && cleanLang !== 'mermaid' && hljs.getLanguage(cleanLang)) {
    try {
      return hljs.highlight(code, { language: cleanLang, ignoreIllegals: true }).value;
    } catch {
      return escapeHtml(code);
    }
  }
  return escapeHtml(code);
}

interface TooltipRule {
  term: string;
  info: string;
  syntax?: string;
  codeOnly?: boolean;
}

const BUILTIN_CPP_TOOLTIPS: TooltipRule[] = [
  {
    term: 'RAII',
    info: 'Resource Acquisition Is Initialization: acquire a resource in a constructor and release it in the destructor so cleanup always runs when leaving scope.',
    syntax: 'class Guard { ~Guard() { release(); } };',
  },
  {
    term: 'std::unique_ptr',
    info: 'Smart pointer with sole ownership of a heap object. Cannot be copied (only moved with std::move) and frees memory when leaving scope.',
    syntax: 'auto p = std::make_unique<T>(args...);',
  },
  {
    term: 'std::shared_ptr',
    info: 'Reference-counted smart pointer allowing multiple owners. Frees the object when the last owner is destroyed.',
    syntax: 'auto p = std::make_shared<T>(args...);',
  },
  {
    term: 'std::weak_ptr',
    info: 'Non-owning observer of a std::shared_ptr used to break reference cycles; call .lock() to access safely.',
    syntax: 'if (auto sp = wp.lock()) { ... }',
  },
  {
    term: 'std::move',
    info: 'Casts an object to an rvalue reference (T&&) to enable moving its resources instead of copying.',
    syntax: 'T b = std::move(a);',
  },
  {
    term: 'std::vector',
    info: 'Contiguous dynamic array on the heap with O(1) random access and amortised O(1) push_back.',
    syntax: 'std::vector<int> v = {1, 2, 3};',
  },
  {
    term: 'constexpr',
    info: 'Declares that a variable or function can be evaluated at compile time when given constant inputs.',
    syntax: 'constexpr int sq(int x) { return x * x; }',
  },
  {
    term: 'nullptr',
    info: 'Type-safe null pointer literal of type std::nullptr_t (C++11), replacing NULL and 0.',
    syntax: 'int* p = nullptr;',
  },
  {
    term: 'noexcept',
    info: 'Promises a function will not throw exceptions. Important on move constructors so std::vector moves rather than copies.',
    syntax: 'Foo(Foo&& other) noexcept;',
  },
  {
    term: 'vtable',
    info: 'Per-class table of function pointers used at runtime to resolve virtual calls via an object\'s hidden vptr.',
  },
  {
    term: 'lvalue',
    info: 'An expression referring to an identifiable memory location whose address you can take with &.',
  },
  {
    term: 'rvalue',
    info: 'A temporary value or literal with no persistent address that can be moved from.',
  },
  {
    term: 'const int*',
    info: 'Pointer to a const int: you can reseat the pointer, but cannot modify the int through it.',
  },
  {
    term: 'int* const',
    info: 'Const pointer to a mutable int: you cannot reseat the pointer, but can modify *p.',
  },
  {
    term: 'const',
    info: 'Prevents modification of a variable, pointed-to data, or object members in a const method.',
    codeOnly: true,
  },
  {
    term: 'virtual',
    info: 'Enables runtime polymorphism via dynamic dispatch (vtable).',
    codeOnly: true,
  },
  {
    term: 'override',
    info: 'Ensures a member function overrides a base virtual function, catching signature mismatches at compile time.',
    codeOnly: true,
  },
];

function glossaryLooksLikeCpp(glossary: StudyGlossaryTerm[]): boolean {
  if (glossary.length === 0) return false;
  const hay = glossary.map((g) => `${g.term} ${g.info} ${g.syntax || ''}`).join(' ');
  return /\b(?:std::|nullptr|constexpr|raii|vtable|c\+\+|unique_ptr|shared_ptr|lvalue|rvalue|malloc|delete\[\])\b/i.test(
    hay
  );
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isWordChar(ch: string | undefined): boolean {
  return Boolean(ch && /[A-Za-z0-9_]/.test(ch));
}

function renderLatex(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      output: 'mathml',
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return `<code>${escapeHtml(expr)}</code>`;
  }
}

function parseHighlightLines(spec: string): Set<number> {
  const out = new Set<number>();
  if (!spec) return out;
  for (const part of spec.split(',')) {
    const t = part.trim();
    const range = t.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const a = Number(range[1]);
      const b = Number(range[2]);
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) out.add(i);
    } else if (/^\d+$/.test(t)) {
      out.add(Number(t));
    }
  }
  return out;
}

function renderCodeBlockHtml(code: string, lang: string, highlightSet?: Set<number>): string {
  const lines = code.split('\n');
  const showLines = lines.length >= 2 || (highlightSet && highlightSet.size > 0);
  const label = lang ? `<span class="study-code-lang-pill">${escapeHtml(lang)}</span>` : '<span></span>';
  const copyBtn = `<button type="button" class="study-code-copy-btn" data-copy-code="1" title="Copy code">Copy</button>`;

  if (!showLines) {
    const highlighted = highlightCode(code, lang);
    return `<div class="study-code-block"><div class="study-code-head">${label}${copyBtn}</div><pre><code class="hljs">${highlighted}</code></pre></div>`;
  }

  const rowsHtml = lines
    .map((line, i) => {
      const ln = i + 1;
      const isHi = highlightSet?.has(ln);
      const hiHtml = highlightCode(line, lang) || ' ';
      return `<div class="study-code-line${isHi ? ' is-highlighted' : ''}"><span class="study-code-ln">${ln}</span><span class="study-code-src">${hiHtml}</span></div>`;
    })
    .join('');

  return `<div class="study-code-block has-lines"><div class="study-code-head">${label}${copyBtn}</div><pre><code class="hljs">${rowsHtml}</code></pre></div>`;
}

function renderTabbedCodeBlock(body: string): string {
  const sections: Array<{ label: string; lang: string; code: string }> = [];
  const rawParts = body.split(/^---\s+(.+)$/m);
  for (let i = 1; i < rawParts.length; i += 2) {
    const header = rawParts[i].trim();
    const content = (rawParts[i + 1] || '').replace(/^\n+|\n+$/g, '');
    const langMatch = header.match(/\[([a-zA-Z0-9_+#-]+)\]$/);
    const label = langMatch ? header.slice(0, langMatch.index).trim() : header;
    const guessedLang = langMatch
      ? langMatch[1].toLowerCase()
      : /vulkan|opengl|glsl|hlsl/i.test(label)
        ? 'cpp'
        : /c#|csharp/i.test(label)
          ? 'csharp'
          : /rust/i.test(label)
            ? 'rust'
            : /python/i.test(label)
              ? 'python'
              : /js|ts/i.test(label)
                ? 'ts'
                : 'cpp';
    sections.push({ label, lang: guessedLang, code: content });
  }
  if (sections.length === 0) return renderCodeBlockHtml(body, '');

  const tabsHtml = sections
    .map(
      (sec, idx) =>
        `<button type="button" class="study-code-tab-btn${idx === 0 ? ' is-active' : ''}" data-code-tab="${idx}">${escapeHtml(sec.label)}</button>`
    )
    .join('');
  const panelsHtml = sections
    .map(
      (sec, idx) =>
        `<div class="study-code-tab-panel${idx === 0 ? ' is-active' : ''}" data-code-panel="${idx}">${renderCodeBlockHtml(sec.code, sec.lang)}</div>`
    )
    .join('');
  return `<div class="study-code-tabs"><div class="study-code-tab-bar">${tabsHtml}</div>${panelsHtml}</div>`;
}

interface StepperFrame {
  line: number;
  note: string;
  vars?: Record<string, string>;
  stdout?: string;
}

interface StepperSpec {
  lang?: string;
  code: string;
  steps: StepperFrame[];
}

function renderStepperFrameHtml(spec: StepperSpec, stepIdx: number): string {
  const idx = Math.max(0, Math.min(spec.steps.length - 1, stepIdx));
  const frame = spec.steps[idx];
  const lines = spec.code.split('\n');
  const codeHtml = lines
    .map((line, i) => {
      const ln = i + 1;
      const active = frame.line === ln;
      return `<div class="study-code-line${active ? ' is-step-active' : ''}"><span class="study-code-ln">${active ? '▶' : ln}</span><span class="study-code-src">${highlightCode(line, spec.lang) || ' '}</span></div>`;
    })
    .join('');
  const varsEntries = Object.entries(frame.vars || {});
  const varsHtml =
    varsEntries.length > 0
      ? `<div class="study-stepper-vars">${varsEntries
          .map(([k, v]) => `<span class="study-stepper-var"><code>${escapeHtml(k)}</code> = <strong>${escapeHtml(v)}</strong></span>`)
          .join('')}</div>`
      : '';
  const outHtml = frame.stdout
    ? `<div class="study-stepper-out"><strong>stdout:</strong> <code>${escapeHtml(frame.stdout)}</code></div>`
    : '';
  return `
    <div class="study-stepper-head">
      <span class="study-badge">Step ${idx + 1} / ${spec.steps.length}</span>
      <div class="study-btn-group">
        <button type="button" class="taro-btn" data-stepper-dir="-1" ${idx === 0 ? 'disabled' : ''}>← Prev</button>
        <button type="button" class="taro-btn taro-btn-primary" data-stepper-dir="1" ${idx >= spec.steps.length - 1 ? 'disabled' : ''}>Next →</button>
      </div>
    </div>
    <div class="study-code-block has-lines"><pre><code class="hljs">${codeHtml}</code></pre></div>
    <div class="study-stepper-note">${escapeHtml(frame.note)}</div>
    ${varsHtml}
    ${outHtml}
  `;
}

function renderStepperBlock(body: string): string {
  try {
    const parsed = JSON.parse(body) as StepperSpec;
    if (!parsed || typeof parsed.code !== 'string' || !Array.isArray(parsed.steps) || parsed.steps.length === 0) {
      return renderCodeBlockHtml(body, 'json');
    }
    const encoded = escapeHtml(JSON.stringify(parsed));
    return `<div class="study-stepper-box" data-stepper-idx="0" data-stepper-data="${encoded}">${renderStepperFrameHtml(parsed, 0)}</div>`;
  } catch {
    return renderCodeBlockHtml(body, 'json');
  }
}

/**
 * Extracts fenced code blocks, inline code, LaTeX math, and inline `[[term|info|syntax]]`
 * tooltips into safe placeholders before running `marked`, then restores them.
 */
function preprocessContent(raw: string): { text: string; tokens: Map<string, string> } {
  const tokens = new Map<string, string>();
  let idx = 0;
  const hold = (html: string): string => {
    const key = `@@TAROSTUDYTOK${idx++}@@`;
    tokens.set(key, html);
    return key;
  };

  let s = String(raw || '').replace(/\r\n/g, '\n');

  // 1. Protect fenced code blocks (supports `cpp {2,4-6}`, `mermaid`, `tabs`, `stepper`)
  s = s.replace(/```([a-zA-Z0-9_+#-]*)(?:[ \t]*\{([0-9,\s-]+)\})?[ \t]*\n([\s\S]*?)```/g, (_, langRaw: string, hiSpec: string, body: string) => {
    const lang = (langRaw || '').trim().toLowerCase();
    const trimmedBody = body.replace(/\n$/, '');
    if (lang === 'mermaid') {
      const svg = renderMermaidSvg(trimmedBody);
      if (svg) {
        return hold(
          `<div class="study-mermaid" role="button" tabindex="0" title="Click to zoom diagram">${svg}</div>`
        );
      }
      return hold(renderCodeBlockHtml(trimmedBody, 'mermaid'));
    }
    if (lang === 'tabs') {
      return hold(renderTabbedCodeBlock(trimmedBody));
    }
    if (lang === 'stepper') {
      return hold(renderStepperBlock(trimmedBody));
    }
    const hiSet = hiSpec ? parseHighlightLines(hiSpec) : undefined;
    return hold(renderCodeBlockHtml(trimmedBody, lang, hiSet));
  });

  // 2. Protect inline `code` spans before math & [[tooltip]] substitution
  const inlineCodeProtected: Array<{ key: string; orig: string }> = [];
  s = s.replace(/`([^`\n]+)`/g, (full) => {
    const key = `@@TAROCODE${inlineCodeProtected.length}@@`;
    inlineCodeProtected.push({ key, orig: full });
    return key;
  });

  // 3. Block LaTeX $$...$$
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => {
    return hold(`<div class="study-math-block">${renderLatex(expr, true)}</div>`);
  });

  // 4. Inline LaTeX $...$ (avoid matching currency like "$5 and $10")
  s = s.replace(/(?<!\\)\$([^\s$][^$\n]*?[^\s$]|[^\s$])\$/g, (full, expr: string) => {
    if (/^\d+(?:[.,]\d+)?$/.test(expr.trim())) return full;
    return hold(`<span class="study-math-inline">${renderLatex(expr, false)}</span>`);
  });

  // 5. Inline [[term|info]] or [[term|info|syntax]] tooltips
  s = s.replace(/\[\[([^|\]]+)\|([^|\]]+)(?:\|([^\]]+))?\]\]/g, (_, term, info, syntax) => {
    const t = String(term).trim();
    const inf = String(info).trim();
    const syn = syntax ? String(syntax).trim() : '';
    const synAttr = syn ? ` data-tip-syntax="${escapeHtml(syn)}"` : '';
    return hold(
      `<span class="study-tip-term" tabindex="0" role="button" data-tip-term="${escapeHtml(t)}" data-tip-info="${escapeHtml(inf)}"${synAttr}>${escapeHtml(t)}</span>`
    );
  });

  // Restore inline code backticks for marked to render cleanly
  for (const item of inlineCodeProtected) {
    s = s.replace(item.key, item.orig);
  }

  return { text: s, tokens };
}

function annotateGlossaryTerms(sanitizedHtml: string, glossary: StudyGlossaryTerm[]): string {
  if (!sanitizedHtml || glossary.length === 0 || typeof document === 'undefined') {
    return sanitizedHtml;
  }

  const byKey = new Map<string, TooltipRule>();
  for (const g of glossary) {
    const key = g.term.trim().toLowerCase();
    if (!key || !g.info?.trim()) continue;
    byKey.set(key, {
      term: g.term.trim(),
      info: g.info.trim(),
      syntax: g.syntax?.trim() || undefined,
      codeOnly: false,
    });
  }
  if (glossaryLooksLikeCpp(glossary)) {
    for (const b of BUILTIN_CPP_TOOLTIPS) {
      const k = b.term.toLowerCase();
      if (!byKey.has(k)) byKey.set(k, b);
    }
  }

  const allRules = Array.from(byKey.values()).sort((a, b) => b.term.length - a.term.length);
  if (allRules.length === 0) return sanitizedHtml;
  const proseRules = allRules.filter((r) => !r.codeOnly);
  const allPattern = new RegExp(allRules.map((r) => escapeRegex(r.term)).join('|'), 'gi');
  const prosePattern =
    proseRules.length > 0 ? new RegExp(proseRules.map((r) => escapeRegex(r.term)).join('|'), 'gi') : null;

  const container = document.createElement('div');
  container.innerHTML = sanitizedHtml;

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let cur: Node | null;
  while ((cur = walker.nextNode())) {
    const parent = cur.parentElement;
    if (!parent) continue;
    if (parent.closest('.study-tip-term, .study-mermaid, .study-code-ln, .study-code-head, svg, math, .study-math-inline, .study-math-block, a, script, style, button')) {
      continue;
    }
    if (!cur.nodeValue || !cur.nodeValue.trim()) continue;
    textNodes.push(cur as Text);
  }

  for (const textNode of textNodes) {
    const text = textNode.nodeValue || '';
    const inCode = Boolean(textNode.parentElement?.closest('code'));
    const regex = inCode ? allPattern : prosePattern;
    if (!regex) continue;

    regex.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let lastIdx = 0;
    let matchedAny = false;
    let m: RegExpExecArray | null;

    while ((m = regex.exec(text)) !== null) {
      const matchText = m[0];
      const start = m.index;
      const end = start + matchText.length;

      if (isWordChar(matchText[0]) && isWordChar(text[start - 1])) continue;
      if (isWordChar(matchText[matchText.length - 1]) && isWordChar(text[end])) continue;

      const rule = byKey.get(matchText.toLowerCase());
      if (!rule) continue;

      if (start > lastIdx) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx, start)));
      }
      const span = document.createElement('span');
      span.className = 'study-tip-term';
      span.setAttribute('tabindex', '0');
      span.setAttribute('role', 'button');
      span.setAttribute('data-tip-term', rule.term);
      span.setAttribute('data-tip-info', rule.info);
      if (rule.syntax) span.setAttribute('data-tip-syntax', rule.syntax);
      span.textContent = matchText;
      frag.appendChild(span);

      lastIdx = end;
      matchedAny = true;
    }

    if (matchedAny) {
      if (lastIdx < text.length) frag.appendChild(document.createTextNode(text.slice(lastIdx)));
      textNode.parentNode?.replaceChild(frag, textNode);
    }
  }

  return container.innerHTML;
}

const PURIFY_CONFIG = {
  USE_PROFILES: { html: true, mathMl: true, svg: true },
  ADD_ATTR: [
    'data-tip-term',
    'data-tip-info',
    'data-tip-syntax',
    'data-code-tab',
    'data-code-panel',
    'data-copy-code',
    'data-stepper-dir',
    'data-stepper-idx',
    'data-stepper-data',
    'tabindex',
    'role',
    'marker-end',
    'marker-start',
  ],
  FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'select'],
  FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick'],
};

function sanitizeHtml(dirty: string): string {
  // In Node unit tests where window/document may not exist, fall back cleanly to regex stripping
  if (typeof window === 'undefined' || typeof DOMPurify?.sanitize !== 'function') {
    return dirty
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript\s*:/gi, '');
  }
  return DOMPurify.sanitize(dirty, PURIFY_CONFIG);
}

export function renderRichHtml(
  markdown: string,
  opts?: { inline?: boolean; glossary?: StudyGlossaryTerm[] }
): string {
  if (!markdown || !markdown.trim()) return '';
  const { text, tokens } = preprocessContent(markdown);
  const rawHtml = opts?.inline
    ? String(marked.parseInline(text, { gfm: true, breaks: true }))
    : String(marked.parse(text, { gfm: true, breaks: true }));

  let restored = rawHtml;
  for (const [key, html] of tokens.entries()) {
    restored = restored.replace(`<p>${key}</p>`, html).replace(key, html);
  }

  // GitHub-style callouts: > [!WARNING], > [!TIP], > [!NOTE], > [!IMPORTANT]
  restored = restored.replace(
    /<blockquote>\s*<p>\[!(WARNING|TIP|NOTE|IMPORTANT)\](?:<br\s*\/?>|\s+)([\s\S]*?)<\/blockquote>/gi,
    (_m, rawKind: string, body: string) => {
      const k = rawKind.toLowerCase();
      const label =
        k === 'warning'
          ? 'Exam Trap'
          : k === 'tip'
            ? 'Tip'
            : k === 'important'
              ? 'Key Point'
              : 'Note';
      return `<div class="study-callout is-${k}"><div class="study-callout-title">${label}</div><div class="study-callout-body"><p>${body}</div></div>`;
    }
  );

  const clean = sanitizeHtml(restored);
  if (opts?.glossary && opts.glossary.length > 0) {
    return annotateGlossaryTerms(clean, opts.glossary);
  }
  return clean;
}

let activePopover: HTMLDivElement | null = null;
let activeZoomModal: HTMLDivElement | null = null;
let popoverBound = false;

function hideZoomModal() {
  if (activeZoomModal) {
    activeZoomModal.remove();
    activeZoomModal = null;
  }
}

function showMermaidZoom(mermaidEl: HTMLElement) {
  const svg = mermaidEl.querySelector('svg');
  if (!svg) return;
  hideTooltipPopover();
  hideZoomModal();

  let zoom = 1;
  const overlay = document.createElement('div');
  overlay.className = 'study-zoom-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = `
    <div class="study-zoom-bar">
      <button type="button" class="taro-btn" data-zoom-out>−</button>
      <span class="study-pill" data-zoom-pct>100%</span>
      <button type="button" class="taro-btn" data-zoom-in>+</button>
      <button type="button" class="taro-btn" data-zoom-reset>Reset</button>
      <button type="button" class="taro-btn taro-btn-primary" data-zoom-close>Close</button>
    </div>
    <div class="study-zoom-canvas">
      <div class="study-zoom-stage"></div>
    </div>
  `;
  const stage = overlay.querySelector<HTMLElement>('.study-zoom-stage')!;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  stage.appendChild(clone);
  document.body.appendChild(overlay);
  activeZoomModal = overlay;

  const applyZoom = () => {
    stage.style.transform = `scale(${zoom})`;
    const lbl = overlay.querySelector('[data-zoom-pct]');
    if (lbl) lbl.textContent = `${Math.round(zoom * 100)}%`;
  };
  overlay.querySelector('[data-zoom-out]')?.addEventListener('click', () => {
    zoom = Math.max(0.5, Number((zoom - 0.2).toFixed(2)));
    applyZoom();
  });
  overlay.querySelector('[data-zoom-in]')?.addEventListener('click', () => {
    zoom = Math.min(3, Number((zoom + 0.25).toFixed(2)));
    applyZoom();
  });
  overlay.querySelector('[data-zoom-reset]')?.addEventListener('click', () => {
    zoom = 1;
    applyZoom();
  });
  overlay.querySelector('[data-zoom-close]')?.addEventListener('click', hideZoomModal);
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay || (ev.target as HTMLElement)?.classList?.contains('study-zoom-canvas')) {
      hideZoomModal();
    }
  });
}

function hideTooltipPopover() {
  if (activePopover) {
    activePopover.remove();
    activePopover = null;
  }
}

function showTooltipFor(target: HTMLElement) {
  const term = target.getAttribute('data-tip-term') || target.textContent || '';
  const info = target.getAttribute('data-tip-info') || '';
  const syntax = target.getAttribute('data-tip-syntax') || '';
  if (!info) return;

  hideTooltipPopover();
  const pop = document.createElement('div');
  pop.className = 'study-tip-popover';
  pop.setAttribute('role', 'tooltip');
  pop.innerHTML = `
    <div class="study-tip-popover-term">${escapeHtml(term)}</div>
    <div class="study-tip-popover-info">${escapeHtml(info)}</div>
    ${syntax ? `<pre class="study-tip-popover-syntax"><code>${escapeHtml(syntax)}</code></pre>` : ''}
  `;
  document.body.appendChild(pop);
  activePopover = pop;

  const rect = target.getBoundingClientRect();
  const popRect = pop.getBoundingClientRect();
  const margin = 10;
  let left = rect.left + rect.width / 2 - popRect.width / 2;
  left = Math.max(margin, Math.min(window.innerWidth - popRect.width - margin, left));
  let top = rect.bottom + 8;
  if (top + popRect.height > window.innerHeight - margin && rect.top - popRect.height - 8 >= margin) {
    top = rect.top - popRect.height - 8;
  }
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

export function ensureTooltipListeners() {
  if (popoverBound || typeof document === 'undefined') return;
  popoverBound = true;

  document.addEventListener('click', (e) => {
    const el = e.target as HTMLElement | null;

    // 1. Tabbed code comparisons
    const codeTabBtn = el?.closest?.('[data-code-tab]') as HTMLElement | null;
    if (codeTabBtn) {
      const wrap = codeTabBtn.closest('.study-code-tabs');
      const idx = codeTabBtn.getAttribute('data-code-tab');
      if (wrap && idx !== null) {
        wrap.querySelectorAll('[data-code-tab]').forEach((b) => {
          b.classList.toggle('is-active', b.getAttribute('data-code-tab') === idx);
        });
        wrap.querySelectorAll('[data-code-panel]').forEach((p) => {
          p.classList.toggle('is-active', p.getAttribute('data-code-panel') === idx);
        });
      }
      return;
    }

    // 2. Interactive code stepper
    const stepBtn = el?.closest?.('[data-stepper-dir]') as HTMLButtonElement | null;
    if (stepBtn && !stepBtn.disabled) {
      const box = stepBtn.closest('.study-stepper-box') as HTMLElement | null;
      if (box) {
        const raw = box.getAttribute('data-stepper-data');
        const curIdx = Number(box.getAttribute('data-stepper-idx') || '0');
        const delta = Number(stepBtn.getAttribute('data-stepper-dir') || '0');
        if (raw) {
          try {
            const spec = JSON.parse(raw) as StepperSpec;
            const nextIdx = Math.max(0, Math.min(spec.steps.length - 1, curIdx + delta));
            box.setAttribute('data-stepper-idx', String(nextIdx));
            box.innerHTML = renderStepperFrameHtml(spec, nextIdx);
          } catch {}
        }
      }
      return;
    }

    // 3. Copy code button
    const copyBtn = el?.closest?.('[data-copy-code]') as HTMLButtonElement | null;
    if (copyBtn) {
      const block = copyBtn.closest('.study-code-block');
      const srcLines = block?.querySelectorAll('.study-code-src');
      const text =
        srcLines && srcLines.length > 0
          ? Array.from(srcLines).map((n) => n.textContent || '').join('\n')
          : block?.querySelector('code')?.textContent || '';
      if (text && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(text).catch(() => {});
      }
      copyBtn.textContent = 'Copied';
      window.setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1200);
      return;
    }

    const mermaidEl = el?.closest?.('.study-mermaid') as HTMLElement | null;
    if (mermaidEl && !mermaidEl.closest('.study-zoom-overlay')) {
      e.stopPropagation();
      showMermaidZoom(mermaidEl);
      return;
    }
    const target = (e.target as HTMLElement | null)?.closest?.('.study-tip-term') as HTMLElement | null;
    if (target) {
      e.stopPropagation();
      showTooltipFor(target);
      return;
    }
    if (activePopover && !(e.target as HTMLElement | null)?.closest?.('.study-tip-popover')) {
      hideTooltipPopover();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideZoomModal();
      hideTooltipPopover();
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      const mermaidEl = (e.target as HTMLElement | null)?.closest?.('.study-mermaid') as HTMLElement | null;
      if (mermaidEl) {
        e.preventDefault();
        showMermaidZoom(mermaidEl);
        return;
      }
      const target = (e.target as HTMLElement | null)?.closest?.('.study-tip-term') as HTMLElement | null;
      if (target) {
        e.preventDefault();
        showTooltipFor(target);
      }
    }
  });

  window.addEventListener('scroll', hideTooltipPopover, true);
}
