import DOMPurify from 'dompurify';
import { escapeHtml, highlightCode } from './rich';

// ===== 1. Stack, Heap & Smart Pointer Visualiser =====

interface MemSlot {
  name: string;
  val: string;
  danger?: boolean;
}

interface MemFrame {
  line: number;
  note: string;
  stack: MemSlot[];
  heap: MemSlot[];
}

interface MemScenario {
  id: string;
  title: string;
  lang: string;
  code: string;
  frames: MemFrame[];
}

const MEM_SCENARIOS: MemScenario[] = [
  {
    id: 'shared_ptr',
    title: 'C++ std::shared_ptr Control Block & weak_ptr',
    lang: 'cpp',
    code: [
      'auto sp1 = std::make_shared<Mesh>(42);',
      'auto sp2 = sp1;',
      'std::weak_ptr<Mesh> wp = sp1;',
      'sp1.reset();',
      'sp2.reset(); // Mesh destroyed, control block kept for wp',
      'auto locked = wp.lock(); // nullptr (expired)',
    ].join('\n'),
    frames: [
      {
        line: 1,
        note: 'make_shared allocates Mesh(42) and its control block together on the heap (strong=1, weak=0).',
        stack: [{ name: 'sp1', val: 'ptr -> 0x4000' }],
        heap: [{ name: '0x4000 Mesh(42)', val: 'strong: 1, weak: 0' }],
      },
      {
        line: 2,
        note: 'Copying sp1 increments the atomic strong ref-count to 2. No Mesh copy occurs.',
        stack: [
          { name: 'sp1', val: 'ptr -> 0x4000' },
          { name: 'sp2', val: 'ptr -> 0x4000' },
        ],
        heap: [{ name: '0x4000 Mesh(42)', val: 'strong: 2, weak: 0' }],
      },
      {
        line: 3,
        note: 'weak_ptr observes 0x4000 without extending its lifetime (weak=1, strong still 2).',
        stack: [
          { name: 'sp1', val: 'ptr -> 0x4000' },
          { name: 'sp2', val: 'ptr -> 0x4000' },
          { name: 'wp', val: 'weak -> 0x4000' },
        ],
        heap: [{ name: '0x4000 Mesh(42)', val: 'strong: 2, weak: 1' }],
      },
      {
        line: 4,
        note: 'sp1.reset() drops strong count to 1. Mesh stays alive because sp2 still owns it.',
        stack: [
          { name: 'sp1', val: 'nullptr' },
          { name: 'sp2', val: 'ptr -> 0x4000' },
          { name: 'wp', val: 'weak -> 0x4000' },
        ],
        heap: [{ name: '0x4000 Mesh(42)', val: 'strong: 1, weak: 1' }],
      },
      {
        line: 5,
        note: 'sp2.reset() drops strong to 0: ~Mesh() runs immediately! Control block remains until wp dies.',
        stack: [
          { name: 'sp1', val: 'nullptr' },
          { name: 'sp2', val: 'nullptr' },
          { name: 'wp', val: 'weak -> 0x4000 (expired)' },
        ],
        heap: [{ name: '0x4000 [~Mesh destroyed]', val: 'strong: 0, weak: 1 (ctrl block)', danger: true }],
      },
      {
        line: 6,
        note: 'wp.lock() safely sees strong==0 and returns an empty shared_ptr (nullptr) instead of dangling.',
        stack: [
          { name: 'wp', val: 'expired' },
          { name: 'locked', val: 'nullptr (safe)' },
        ],
        heap: [{ name: '0x4000 [ctrl block]', val: 'strong: 0, weak: 1' }],
      },
    ],
  },
  {
    id: 'vec_realloc',
    title: 'C++ std::vector Reallocation & Dangling Pointer',
    lang: 'cpp',
    code: [
      'std::vector<int> v = {10, 20}; // cap=2',
      'int* p = &v[0];',
      'v.push_back(30); // exceeds cap -> reallocates!',
      'int x = *p; // UNDEFINED BEHAVIOUR (use-after-free)',
    ].join('\n'),
    frames: [
      {
        line: 1,
        note: 'v holds size=2, capacity=2 on the stack, pointing to a 2-int heap buffer at 0x2000.',
        stack: [{ name: 'v', val: 'data=0x2000, size=2, cap=2' }],
        heap: [{ name: '0x2000 [10, 20]', val: 'live buffer (8 B)' }],
      },
      {
        line: 2,
        note: 'p stores the raw address 0x2000 of v[0]. Valid as long as v does not reallocate.',
        stack: [
          { name: 'v', val: 'data=0x2000, size=2, cap=2' },
          { name: 'p', val: '0x2000 -> 10' },
        ],
        heap: [{ name: '0x2000 [10, 20]', val: 'live buffer (8 B)' }],
      },
      {
        line: 3,
        note: 'push_back(30) allocates a larger buffer at 0x5000, moves elements, and FREES 0x2000!',
        stack: [
          { name: 'v', val: 'data=0x5000, size=3, cap=4' },
          { name: 'p', val: '0x2000 (DANGLING!)', danger: true },
        ],
        heap: [
          { name: '0x2000 [FREED]', val: 'invalid memory', danger: true },
          { name: '0x5000 [10, 20, 30, _]', val: 'new buffer (16 B)' },
        ],
      },
      {
        line: 4,
        note: 'Dereferencing *p reads freed heap memory: Undefined Behaviour. Store indices instead of raw pointers.',
        stack: [
          { name: 'p', val: '0x2000 (use-after-free!)', danger: true },
          { name: 'x', val: 'UB / garbage', danger: true },
        ],
        heap: [
          { name: '0x2000 [FREED]', val: 'crash or silent corruption', danger: true },
          { name: '0x5000 [10, 20, 30, _]', val: 'live buffer' },
        ],
      },
    ],
  },
  {
    id: 'csharp_boxing',
    title: 'C# Value Struct vs Reference Class & Boxing',
    lang: 'csharp',
    code: [
      'Vec2 a = new Vec2(1, 2); // struct (value type)',
      'Vec2 b = a; b.X = 9;     // independent stack copy',
      'object boxed = a;        // boxes onto managed heap!',
      'Mesh m1 = new Mesh();    // class (reference type)',
      'Mesh m2 = m1; m2.Id = 7; // aliases same heap object',
    ].join('\n'),
    frames: [
      {
        line: 1,
        note: 'Struct Vec2 lives directly inline on the stack (zero GC allocation).',
        stack: [{ name: 'a (Vec2)', val: '{ X: 1, Y: 2 }' }],
        heap: [],
      },
      {
        line: 2,
        note: 'Assigning struct b = a copies the bytes. Mutating b.X leaves a.X untouched.',
        stack: [
          { name: 'a (Vec2)', val: '{ X: 1, Y: 2 }' },
          { name: 'b (Vec2)', val: '{ X: 9, Y: 2 }' },
        ],
        heap: [],
      },
      {
        line: 3,
        note: 'Assigning a struct to object/interface boxes a copy onto the managed GC heap.',
        stack: [
          { name: 'a (Vec2)', val: '{ X: 1, Y: 2 }' },
          { name: 'boxed (object)', val: 'ref -> 0xA100' },
        ],
        heap: [{ name: '0xA100 Boxed<Vec2>', val: 'GC Gen0: { X: 1, Y: 2 }' }],
      },
      {
        line: 4,
        note: 'Class Mesh allocates on the managed heap; m1 holds a reference.',
        stack: [{ name: 'm1 (Mesh)', val: 'ref -> 0xA200' }],
        heap: [{ name: '0xA200 Mesh', val: 'GC Gen0: { Id: 0 }' }],
      },
      {
        line: 5,
        note: 'm2 copies the reference, not the object. Setting m2.Id = 7 mutates m1.Id too.',
        stack: [
          { name: 'm1 (Mesh)', val: 'ref -> 0xA200' },
          { name: 'm2 (Mesh)', val: 'ref -> 0xA200' },
        ],
        heap: [{ name: '0xA200 Mesh', val: 'GC Gen0: { Id: 7 } (shared)' }],
      },
    ],
  },
];

export function renderMemoryOwnershipLab(mount: HTMLElement) {
  let scId = MEM_SCENARIOS[0].id;
  let stepIdx = 0;

  const paint = () => {
    const sc = MEM_SCENARIOS.find((s) => s.id === scId) || MEM_SCENARIOS[0];
    const frame = sc.frames[Math.min(stepIdx, sc.frames.length - 1)];
    const lines = sc.code.split('\n');

    mount.innerHTML = `
      <div class="taro-card study-editor-section">
        <div class="study-editor-head" style="margin-bottom:8px">
          <div class="study-section-label" style="margin:0">Stack, Heap &amp; Ownership Visualiser</div>
          <select class="taro-input study-select" data-mem-sc>
            ${MEM_SCENARIOS.map((s) => `<option value="${s.id}" ${s.id === sc.id ? 'selected' : ''}>${escapeHtml(s.title)}</option>`).join('')}
          </select>
        </div>
        <div class="study-stepper-head">
          <span class="study-badge">Step ${stepIdx + 1} / ${sc.frames.length}</span>
          <div class="study-btn-group">
            <button type="button" class="taro-btn" data-mem-prev ${stepIdx === 0 ? 'disabled' : ''}>← Prev</button>
            <button type="button" class="taro-btn taro-btn-primary" data-mem-next ${stepIdx >= sc.frames.length - 1 ? 'disabled' : ''}>Next →</button>
          </div>
        </div>
        <div class="study-code-block has-lines"><pre><code class="hljs">${lines
          .map((line, i) => {
            const active = frame.line === i + 1;
            return `<div class="study-code-line${active ? ' is-step-active' : ''}"><span class="study-code-ln">${active ? '▶' : i + 1}</span><span class="study-code-src">${highlightCode(line, sc.lang)}</span></div>`;
          })
          .join('')}</code></pre></div>
        <div class="study-stepper-note" style="margin-bottom:10px">${escapeHtml(frame.note)}</div>
        <div class="study-mem-grid">
          <div class="study-mem-col">
            <div class="study-section-label">Stack Frame</div>
            ${frame.stack.length === 0 ? '<div class="taro-muted" style="font-size:12px">Empty</div>' : frame.stack.map((s) => `<div class="study-mem-slot${s.danger ? ' is-danger' : ''}"><strong>${escapeHtml(s.name)}</strong><code>${escapeHtml(s.val)}</code></div>`).join('')}
          </div>
          <div class="study-mem-col">
            <div class="study-section-label">Heap / Managed Heap</div>
            ${frame.heap.length === 0 ? '<div class="taro-muted" style="font-size:12px">No heap allocations</div>' : frame.heap.map((s) => `<div class="study-mem-slot${s.danger ? ' is-danger' : ''}"><strong>${escapeHtml(s.name)}</strong><code>${escapeHtml(s.val)}</code></div>`).join('')}
          </div>
        </div>
      </div>
    `;

    mount.querySelector<HTMLSelectElement>('[data-mem-sc]')?.addEventListener('change', (e) => {
      scId = (e.target as HTMLSelectElement).value;
      stepIdx = 0;
      paint();
    });
    mount.querySelector('[data-mem-prev]')?.addEventListener('click', () => {
      stepIdx = Math.max(0, stepIdx - 1);
      paint();
    });
    mount.querySelector('[data-mem-next]')?.addEventListener('click', () => {
      stepIdx = Math.min(sc.frames.length - 1, stepIdx + 1);
      paint();
    });
  };

  paint();
}

// ===== 2. Concurrency & Thread Interleaving Simulator =====

export function renderConcurrencyLab(mount: HTMLElement) {
  let mode: 'race' | 'deadlock' = 'race';
  let fixed = false;

  // Race state
  let sharedCounter = 0;
  let aPc = 0;
  let bPc = 0;
  let aReg = 0;
  let bReg = 0;
  // Deadlock state
  let lock1Owner: 'A' | 'B' | null = null;
  let lock2Owner: 'A' | 'B' | null = null;
  let aBlocked = false;
  let bBlocked = false;
  let trace: string[] = [];

  const reset = () => {
    sharedCounter = 0;
    aPc = 0;
    bPc = 0;
    aReg = 0;
    bReg = 0;
    lock1Owner = null;
    lock2Owner = null;
    aBlocked = false;
    bBlocked = false;
    trace = [];
  };

  const stepThread = (who: 'A' | 'B') => {
    if (mode === 'race') {
      if (fixed) {
        const pc = who === 'A' ? aPc : bPc;
        if (pc >= 1) return;
        sharedCounter += 1;
        trace.push(`Thread ${who}: atomic.fetch_add(1) -> counter = ${sharedCounter}`);
        if (who === 'A') aPc = 1;
        else bPc = 1;
        return;
      }
      const pc = who === 'A' ? aPc : bPc;
      if (pc === 0) {
        if (who === 'A') { aReg = sharedCounter; aPc = 1; }
        else { bReg = sharedCounter; bPc = 1; }
        trace.push(`Thread ${who}: LOAD reg_${who} = counter (${sharedCounter})`);
      } else if (pc === 1) {
        if (who === 'A') { aReg += 1; aPc = 2; }
        else { bReg += 1; bPc = 2; }
        trace.push(`Thread ${who}: ADD reg_${who} = ${who === 'A' ? aReg : bReg}`);
      } else if (pc === 2) {
        const v = who === 'A' ? aReg : bReg;
        sharedCounter = v;
        if (who === 'A') aPc = 3;
        else bPc = 3;
        trace.push(`Thread ${who}: STORE counter = ${v}`);
      }
    } else {
      // Deadlock mode
      if (fixed) {
        // std::scoped_lock acquires both atomically without deadlock
        const pc = who === 'A' ? aPc : bPc;
        if (pc === 0) {
          if (lock1Owner || lock2Owner) {
            trace.push(`Thread ${who}: waits for scoped_lock(M1, M2)`);
            return;
          }
          lock1Owner = who;
          lock2Owner = who;
          if (who === 'A') aPc = 1; else bPc = 1;
          trace.push(`Thread ${who}: scoped_lock acquired BOTH M1 & M2`);
        } else if (pc === 1) {
          lock1Owner = null;
          lock2Owner = null;
          if (who === 'A') aPc = 2; else bPc = 2;
          trace.push(`Thread ${who}: finished & released M1, M2`);
        }
        return;
      }
      const pc = who === 'A' ? aPc : bPc;
      if (who === 'A') {
        if (pc === 0) {
          if (lock1Owner && lock1Owner !== 'A') { aBlocked = true; trace.push('Thread A: BLOCKED waiting for M1'); return; }
          lock1Owner = 'A'; aBlocked = false; aPc = 1; trace.push('Thread A: locked M1');
        } else if (pc === 1) {
          if (lock2Owner && lock2Owner !== 'A') { aBlocked = true; trace.push('Thread A: BLOCKED waiting for M2'); return; }
          lock2Owner = 'A'; aBlocked = false; aPc = 2; trace.push('Thread A: locked M2 -> work done!');
          lock1Owner = null; lock2Owner = null;
        }
      } else {
        if (pc === 0) {
          if (lock2Owner && lock2Owner !== 'B') { bBlocked = true; trace.push('Thread B: BLOCKED waiting for M2'); return; }
          lock2Owner = 'B'; bBlocked = false; bPc = 1; trace.push('Thread B: locked M2');
        } else if (pc === 1) {
          if (lock1Owner && lock1Owner !== 'B') { bBlocked = true; trace.push('Thread B: BLOCKED waiting for M1'); return; }
          lock1Owner = 'B'; bBlocked = false; bPc = 2; trace.push('Thread B: locked M1 -> work done!');
          lock1Owner = null; lock2Owner = null;
        }
      }
    }
  };

  const paint = () => {
    const raceDone = mode === 'race' && (fixed ? aPc >= 1 && bPc >= 1 : aPc >= 3 && bPc >= 3);
    const lostUpdate = raceDone && sharedCounter < 2;
    const deadlocked = mode === 'deadlock' && !fixed && aBlocked && bBlocked;

    mount.innerHTML = `
      <div class="taro-card study-editor-section">
        <div class="study-editor-head" style="margin-bottom:8px">
          <div class="study-section-label" style="margin:0">Concurrency &amp; Thread Interleaving Simulator</div>
          <div class="study-seg-group">
            <button type="button" class="study-seg-btn${mode === 'race' ? ' is-active' : ''}" data-c-mode="race">Data Race (counter++)</button>
            <button type="button" class="study-seg-btn${mode === 'deadlock' ? ' is-active' : ''}" data-c-mode="deadlock">Deadlock (M1 / M2)</button>
          </div>
        </div>
        <div class="study-btn-group" style="margin-bottom:10px">
          <button type="button" class="taro-btn${!fixed ? ' taro-btn-primary' : ''}" data-c-fix="0">Buggy version</button>
          <button type="button" class="taro-btn${fixed ? ' taro-btn-primary' : ''}" data-c-fix="1">${mode === 'race' ? 'Fixed (std::atomic)' : 'Fixed (std::scoped_lock)'}</button>
          <button type="button" class="taro-btn" data-c-reset>Reset</button>
        </div>
        <div class="study-btn-group" style="margin-bottom:10px">
          <button type="button" class="taro-btn taro-btn-primary" data-step-a>Step Thread A</button>
          <button type="button" class="taro-btn taro-btn-primary" data-step-b>Step Thread B</button>
        </div>
        ${
          mode === 'race'
            ? `<div class="study-stat-row">
                <div class="study-stat-box"><div class="study-stat-num">${sharedCounter}</div><div class="study-stat-label">Shared counter (expected 2)</div></div>
                <div class="study-stat-box"><div class="study-stat-num">${aReg}</div><div class="study-stat-label">Thread A reg (pc ${aPc})</div></div>
                <div class="study-stat-box"><div class="study-stat-num">${bReg}</div><div class="study-stat-label">Thread B reg (pc ${bPc})</div></div>
              </div>`
            : `<div class="study-stat-row">
                <div class="study-stat-box"><div class="study-stat-num">${lock1Owner || 'Free'}</div><div class="study-stat-label">Mutex M1 owner</div></div>
                <div class="study-stat-box"><div class="study-stat-num">${lock2Owner || 'Free'}</div><div class="study-stat-label">Mutex M2 owner</div></div>
              </div>`
        }
        ${lostUpdate ? `<div class="study-error-box" style="margin-top:10px"><strong>DATA RACE REPRODUCED!</strong> Both threads read 0 before either wrote back, so counter ended at 1 instead of 2.</div>` : ''}
        ${raceDone && !lostUpdate ? `<div class="study-valid-box" style="margin-top:10px"><strong>Final counter = 2.</strong> ${fixed ? 'std::atomic guarantees no lost updates under any interleaving!' : 'This interleaving happened to work, try stepping A then B before A stores!'}</div>` : ''}
        ${deadlocked ? `<div class="study-error-box" style="margin-top:10px"><strong>DEADLOCK!</strong> Thread A holds M1 waiting for M2, while Thread B holds M2 waiting for M1. Switch to std::scoped_lock to fix.</div>` : ''}
        ${
          trace.length > 0
            ? `<div class="study-stepper-out" style="margin-top:10px"><strong>Execution trace:</strong><ol style="margin:4px 0 0 18px">${trace.map((t) => `<li><code>${escapeHtml(t)}</code></li>`).join('')}</ol></div>`
            : `<p class="taro-muted" style="margin-top:10px">Click "Step Thread A" and "Step Thread B" in different orders to explore interleavings.</p>`
        }
      </div>
    `;

    mount.querySelectorAll<HTMLButtonElement>('[data-c-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        mode = b.dataset.cMode === 'deadlock' ? 'deadlock' : 'race';
        reset();
        paint();
      });
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-c-fix]').forEach((b) => {
      b.addEventListener('click', () => {
        fixed = b.dataset.cFix === '1';
        reset();
        paint();
      });
    });
    mount.querySelector('[data-c-reset]')?.addEventListener('click', () => {
      reset();
      paint();
    });
    mount.querySelector('[data-step-a]')?.addEventListener('click', () => {
      stepThread('A');
      paint();
    });
    mount.querySelector('[data-step-b]')?.addEventListener('click', () => {
      stepThread('B');
      paint();
    });
  };

  paint();
}

// ===== 3. Live HTML / CSS Sandbox (Shadow DOM + DOMPurify) =====

const HTML_PRESETS = [
  {
    id: 'card',
    title: 'Flexbox Profile Card',
    html: `<div class="card">\n  <div class="avatar">C++</div>\n  <div>\n    <h3>Graphics Engine</h3>\n    <p>Vulkan 1.3 · 60 FPS</p>\n  </div>\n</div>`,
    css: `.card { display: flex; align-items: center; gap: 12px; padding: 14px; border-radius: 12px; border: 1px solid #d4d4d8; font-family: sans-serif; }\n.avatar { width: 44px; height: 44px; border-radius: 10px; background: #8a52f7; color: #fff; display: grid; place-items: center; font-weight: 800; }\nh3 { margin: 0 0 2px; font-size: 15px; }\np { margin: 0; color: #71717a; font-size: 12px; }`,
  },
  {
    id: 'grid',
    title: 'CSS Grid Dashboard',
    html: `<div class="grid">\n  <div class="tile">Draw Calls: 142</div>\n  <div class="tile">Triangles: 1.2M</div>\n  <div class="tile wide">Frame Time: 4.2 ms</div>\n</div>`,
    css: `.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-family: monospace; }\n.tile { padding: 12px; border-radius: 8px; background: #1e293b; color: #f8fafc; font-weight: 700; }\n.wide { grid-column: span 2; background: #1fbb74; color: #052e16; }`,
  },
];

export function renderHtmlCssLab(mount: HTMLElement) {
  let presetId = HTML_PRESETS[0].id;
  let htmlCode = HTML_PRESETS[0].html;
  let cssCode = HTML_PRESETS[0].css;

  const updatePreview = () => {
    const host = mount.querySelector<HTMLElement>('[data-html-preview]');
    if (!host) return;
    const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
    const safeHtml =
      typeof window !== 'undefined' && typeof DOMPurify?.sanitize === 'function'
        ? DOMPurify.sanitize(htmlCode, { FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form'] })
        : escapeHtml(htmlCode);
    const safeCss = cssCode
      .replace(/<\/style/gi, '')
      .replace(/@import\b[^;]*;?/gi, '')
      .replace(/url\(\s*['"]?\s*(?:https?:|javascript:|\/\/)/gi, 'url(blocked:');
    shadow.innerHTML = `<style>:host{display:block;padding:12px;}${safeCss}</style>${safeHtml}`;
  };

  const paint = () => {
    mount.innerHTML = `
      <div class="taro-card study-editor-section">
        <div class="study-editor-head" style="margin-bottom:8px">
          <div class="study-section-label" style="margin:0">Live HTML &amp; CSS Sandbox (Isolated Shadow DOM)</div>
          <select class="taro-input study-select" data-hc-preset>
            ${HTML_PRESETS.map((p) => `<option value="${p.id}" ${p.id === presetId ? 'selected' : ''}>${escapeHtml(p.title)}</option>`).join('')}
          </select>
        </div>
        <div class="study-form-grid">
          <label class="study-field"><span>HTML</span><textarea class="taro-input study-json-area" rows="6" data-hc-html>${escapeHtml(htmlCode)}</textarea></label>
          <label class="study-field"><span>CSS</span><textarea class="taro-input study-json-area" rows="6" data-hc-css>${escapeHtml(cssCode)}</textarea></label>
        </div>
        <div class="study-section-label" style="margin-top:10px">Live Preview</div>
        <div class="study-html-preview-box" data-html-preview></div>
      </div>
    `;
    updatePreview();

    mount.querySelector<HTMLSelectElement>('[data-hc-preset]')?.addEventListener('change', (e) => {
      presetId = (e.target as HTMLSelectElement).value;
      const found = HTML_PRESETS.find((p) => p.id === presetId) || HTML_PRESETS[0];
      htmlCode = found.html;
      cssCode = found.css;
      paint();
    });
    mount.querySelector<HTMLTextAreaElement>('[data-hc-html]')?.addEventListener('input', (e) => {
      htmlCode = (e.target as HTMLTextAreaElement).value;
      updatePreview();
    });
    mount.querySelector<HTMLTextAreaElement>('[data-hc-css]')?.addEventListener('input', (e) => {
      cssCode = (e.target as HTMLTextAreaElement).value;
      updatePreview();
    });
  };

  paint();
}

// ===== 4. Offline Mini SQL Query Engine & Playground =====

const SQL_TABLES: Record<string, Array<Record<string, string | number>>> = {
  students: [
    { id: 1, name: 'Ada', track: 'Graphics', gpa: 3.9 },
    { id: 2, name: 'Linus', track: 'Systems', gpa: 3.8 },
    { id: 3, name: 'Grace', track: 'Compilers', gpa: 4.0 },
    { id: 4, name: 'John', track: 'Graphics', gpa: 3.7 },
    { id: 5, name: 'Barbara', track: 'Systems', gpa: 3.95 },
  ],
  courses: [
    { id: 101, code: 'CS-GFX', title: 'Vulkan & Shaders', credits: 15 },
    { id: 102, code: 'CS-SYS', title: 'C++ Memory & OS', credits: 15 },
    { id: 103, code: 'CS-ALG', title: 'Algorithms & Graphs', credits: 10 },
  ],
  enrollments: [
    { student_id: 1, course_id: 101, score: 94 },
    { student_id: 1, course_id: 103, score: 88 },
    { student_id: 2, course_id: 102, score: 96 },
    { student_id: 3, course_id: 102, score: 92 },
    { student_id: 4, course_id: 101, score: 85 },
    { student_id: 5, course_id: 102, score: 91 },
  ],
};

export interface MiniSqlResult {
  ok: boolean;
  columns: string[];
  rows: Array<Record<string, string | number>>;
  error?: string;
}

function evalCond(row: Record<string, string | number>, expr: string): boolean {
  const m = expr.trim().match(/^([a-zA-Z0-9_.]+)\s*(=|!=|<>|>=|<=|>|<|LIKE)\s*(.+)$/i);
  if (!m) return true;
  const [, colRaw, opRaw, valRaw] = m;
  const col = colRaw.includes('.') ? colRaw.split('.').pop()! : colRaw;
  const left = row[colRaw] !== undefined ? row[colRaw] : row[col];
  const op = opRaw.toUpperCase();
  const cleanedVal = valRaw.trim().replace(/^['"]|['"]$/g, '');
  const numVal = Number(cleanedVal);
  const isNum = !Number.isNaN(numVal) && cleanedVal !== '' && typeof left === 'number';
  if (op === 'LIKE') {
    const rx = new RegExp('^' + cleanedVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$', 'i');
    return rx.test(String(left ?? ''));
  }
  if (op === '=') return isNum ? Number(left) === numVal : String(left ?? '').toLowerCase() === cleanedVal.toLowerCase();
  if (op === '!=' || op === '<>') return isNum ? Number(left) !== numVal : String(left ?? '').toLowerCase() !== cleanedVal.toLowerCase();
  if (op === '>') return Number(left) > numVal;
  if (op === '<') return Number(left) < numVal;
  if (op === '>=') return Number(left) >= numVal;
  if (op === '<=') return Number(left) <= numVal;
  return true;
}

/**
 * Lightweight zero-dependency SQL SELECT engine for offline study drills.
 */
export function runMiniSql(rawQuery: string): MiniSqlResult {
  const q = rawQuery.trim().replace(/;+\s*$/, '').replace(/\s+/g, ' ');
  const m = q.match(
    /^SELECT\s+(.+?)\s+FROM\s+([a-zA-Z_][a-zA-Z0-9_]*)(?:\s+(?:INNER\s+)?JOIN\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+ON\s+([a-zA-Z0-9_.]+)\s*=\s*([a-zA-Z0-9_.]+))?(?:\s+WHERE\s+(.+?))?(?:\s+GROUP\s+BY\s+([a-zA-Z0-9_.]+))?(?:\s+ORDER\s+BY\s+([a-zA-Z0-9_.()]+)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+))?$/i
  );
  if (!m) {
    return { ok: false, columns: [], rows: [], error: 'Supported syntax: SELECT cols FROM table [JOIN t2 ON a=b] [WHERE ...] [GROUP BY col] [ORDER BY col ASC|DESC] [LIMIT n]' };
  }
  const [, selectPart, fromTable, joinTable, joinLeft, joinRight, wherePart, groupByCol, orderCol, orderDir, limitStr] = m;
  const baseRows = SQL_TABLES[fromTable.toLowerCase()];
  if (!baseRows) {
    return { ok: false, columns: [], rows: [], error: `Unknown table "${fromTable}". Available: ${Object.keys(SQL_TABLES).join(', ')}.` };
  }

  let rows: Array<Record<string, string | number>> = baseRows.map((r) => ({ ...r }));

  if (joinTable) {
    const rightRows = SQL_TABLES[joinTable.toLowerCase()];
    if (!rightRows) {
      return { ok: false, columns: [], rows: [], error: `Unknown join table "${joinTable}".` };
    }
    const lKey = joinLeft.includes('.') ? joinLeft.split('.').pop()! : joinLeft;
    const rKey = joinRight.includes('.') ? joinRight.split('.').pop()! : joinRight;
    const joined: Array<Record<string, string | number>> = [];
    for (const lr of rows) {
      for (const rr of rightRows) {
        if (lr[lKey] === rr[rKey]) {
          joined.push({ ...rr, ...lr });
        }
      }
    }
    rows = joined;
  }

  if (wherePart) {
    const orParts = wherePart.split(/\s+OR\s+/i);
    rows = rows.filter((row) =>
      orParts.some((orClause) => orClause.split(/\s+AND\s+/i).every((andClause) => evalCond(row, andClause)))
    );
  }

  const selectCols = selectPart.split(',').map((s) => s.trim()).filter(Boolean);
  const hasAgg = selectCols.some((c) => /^(?:COUNT|SUM|AVG|MIN|MAX)\(/i.test(c));

  let projected: Array<Record<string, string | number>> = [];
  if (groupByCol || hasAgg) {
    const groups = new Map<string, Array<Record<string, string | number>>>();
    for (const r of rows) {
      const k = groupByCol ? String(r[groupByCol] ?? '') : '__all__';
      const bucket = groups.get(k) || [];
      bucket.push(r);
      groups.set(k, bucket);
    }
    for (const [, grp] of groups.entries()) {
      const outRow: Record<string, string | number> = {};
      for (const colExpr of selectCols) {
        const aggMatch = colExpr.match(/^(COUNT|SUM|AVG|MIN|MAX)\(([^)]+)\)(?:\s+AS\s+([a-zA-Z0-9_]+))?$/i);
        if (aggMatch) {
          const fn = aggMatch[1].toUpperCase();
          const arg = aggMatch[2].trim();
          const alias = aggMatch[3] || `${fn.toLowerCase()}_${arg === '*' ? 'all' : arg}`;
          const nums = grp.map((r) => Number(r[arg])).filter((n) => Number.isFinite(n));
          if (fn === 'COUNT') outRow[alias] = grp.length;
          else if (fn === 'SUM') outRow[alias] = Math.round(nums.reduce((a, b) => a + b, 0) * 100) / 100;
          else if (fn === 'AVG') outRow[alias] = nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : 0;
          else if (fn === 'MIN') outRow[alias] = nums.length ? Math.min(...nums) : 0;
          else if (fn === 'MAX') outRow[alias] = nums.length ? Math.max(...nums) : 0;
        } else {
          const clean = colExpr.includes('.') ? colExpr.split('.').pop()! : colExpr;
          outRow[clean] = grp[0]?.[clean] ?? '';
        }
      }
      projected.push(outRow);
    }
  } else if (selectCols.length === 1 && selectCols[0] === '*') {
    projected = rows;
  } else {
    projected = rows.map((r) => {
      const outRow: Record<string, string | number> = {};
      for (const colExpr of selectCols) {
        const aliasM = colExpr.match(/^([a-zA-Z0-9_.]+)(?:\s+AS\s+([a-zA-Z0-9_]+))?$/i);
        const src = aliasM ? aliasM[1] : colExpr;
        const clean = src.includes('.') ? src.split('.').pop()! : src;
        const outKey = aliasM?.[2] || clean;
        outRow[outKey] = r[clean] ?? '';
      }
      return outRow;
    });
  }

  if (orderCol) {
    const cleanOrd = orderCol.includes('.') ? orderCol.split('.').pop()! : orderCol;
    const desc = (orderDir || 'ASC').toUpperCase() === 'DESC';
    projected.sort((a, b) => {
      const av = a[cleanOrd];
      const bv = b[cleanOrd];
      const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av ?? '').localeCompare(String(bv ?? ''));
      return desc ? -cmp : cmp;
    });
  }

  if (limitStr) {
    projected = projected.slice(0, Math.max(0, Number(limitStr)));
  }

  const columns = projected.length > 0 ? Object.keys(projected[0]) : selectCols;
  return { ok: true, columns, rows: projected };
}

const SQL_PRESETS = [
  { label: 'Graphics students by GPA', sql: "SELECT name, track, gpa FROM students WHERE track = 'Graphics' ORDER BY gpa DESC" },
  { label: 'Average GPA per track', sql: 'SELECT track, COUNT(*) AS n, AVG(gpa) AS avg_gpa FROM students GROUP BY track ORDER BY avg_gpa DESC' },
  { label: 'Join students & scores', sql: 'SELECT name, course_id, score FROM students JOIN enrollments ON students.id = enrollments.student_id WHERE score >= 90 ORDER BY score DESC' },
];

export function renderSqlLab(mount: HTMLElement) {
  let sql = SQL_PRESETS[0].sql;
  let result: MiniSqlResult = runMiniSql(sql);

  const paint = () => {
    mount.innerHTML = `
      <div class="taro-card study-editor-section">
        <div class="study-section-label">Offline SQL Query Playground</div>
        <p class="taro-muted" style="font-size:12px">Tables: <code>students(id, name, track, gpa)</code> · <code>courses(id, code, title, credits)</code> · <code>enrollments(student_id, course_id, score)</code></p>
        <div class="study-btn-group" style="margin:8px 0">
          ${SQL_PRESETS.map((p, i) => `<button type="button" class="taro-btn" data-sql-preset="${i}">${escapeHtml(p.label)}</button>`).join('')}
        </div>
        <textarea class="taro-input study-json-area" rows="4" data-sql-inp>${escapeHtml(sql)}</textarea>
        <div class="study-row-end" style="margin-top:8px">
          <button type="button" class="taro-btn taro-btn-primary" data-sql-run>Run query</button>
        </div>
        ${
          result.ok
            ? `<div class="study-glossary-table-wrap" style="margin-top:10px">
                <table class="study-glossary-table">
                  <thead><tr>${result.columns.map((c) => `<th><code>${escapeHtml(c)}</code></th>`).join('')}</tr></thead>
                  <tbody>
                    ${result.rows.map((r) => `<tr>${result.columns.map((c) => `<td>${escapeHtml(String(r[c] ?? ''))}</td>`).join('')}</tr>`).join('')}
                  </tbody>
                </table>
              </div>`
            : `<div class="study-error-box" style="margin-top:10px">${escapeHtml(result.error || 'Query error')}</div>`
        }
      </div>
    `;

    mount.querySelectorAll<HTMLButtonElement>('[data-sql-preset]').forEach((b) => {
      b.addEventListener('click', () => {
        sql = SQL_PRESETS[Number(b.dataset.sqlPreset)]?.sql || sql;
        result = runMiniSql(sql);
        paint();
      });
    });
    mount.querySelector<HTMLTextAreaElement>('[data-sql-inp]')?.addEventListener('input', (e) => {
      sql = (e.target as HTMLTextAreaElement).value;
    });
    mount.querySelector('[data-sql-run]')?.addEventListener('click', () => {
      result = runMiniSql(sql);
      paint();
    });
  };

  paint();
}
