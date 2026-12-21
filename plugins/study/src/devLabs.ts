import { escapeHtml } from './rich';
import { mountCodeEditor } from './codeEditor';

// ===== 1. Lightweight TypeScript -> JS Stripper for Offline Sandbox =====

export function stripSimpleTypeScript(src: string): string {
  return src
    .replace(/\binterface\s+\w+\s*\{[^}]*\}/g, '')
    .replace(/\btype\s+\w+\s*=\s*[^;]+;/g, '')
    .replace(/(\b(?:const|let|var)\s+\w+)\s*:\s*[A-Za-z0-9_<>\[\]|&\s]+(?==)/g, '$1 ')
    .replace(/(\bfunction\s+\w+\s*\([^)]*\))\s*:\s*[A-Za-z0-9_<>\[\]|&\s]+(?=\{)/g, '$1 ')
    .replace(/(\(|,\s*)(\w+)\s*\??\s*:\s*[A-Za-z0-9_<>\[\]|&\s]+(?=[,)])/g, '$1$2')
    .replace(/\s+as\s+[A-Za-z0-9_<>\[\]|]+/g, '');
}

// ===== 2. Mini Assembly / CPU Register & Stack Simulator =====

export interface CpuInstruction {
  lineNo: number;
  op: string;
  args: string[];
}

export interface CpuState {
  regs: Record<'RAX' | 'RBX' | 'RCX' | 'RDX', number>;
  zf: boolean;
  sf: boolean;
  rip: number;
  stack: number[];
  instructions: CpuInstruction[];
  labels: Record<string, number>;
  halted: boolean;
  steps: number;
  error?: string;
}

export function createCpuState(program: string): CpuState {
  const instructions: CpuInstruction[] = [];
  const labels: Record<string, number> = {};
  const rawLines = program.replace(/\r\n/g, '\n').split('\n');

  rawLines.forEach((raw, idx) => {
    const noComment = raw.replace(/;.*$|\/\/.*$/, '').trim();
    if (!noComment) return;
    const labelMatch = noComment.match(/^([A-Za-z_][A-Za-z0-9_]*):(.*)$/);
    let rest = noComment;
    if (labelMatch) {
      labels[labelMatch[1].toUpperCase()] = instructions.length;
      rest = labelMatch[2].trim();
      if (!rest) return;
    }
    const firstSpace = rest.search(/\s/);
    const op = (firstSpace === -1 ? rest : rest.slice(0, firstSpace)).toUpperCase();
    const argStr = firstSpace === -1 ? '' : rest.slice(firstSpace).trim();
    const args = argStr ? argStr.split(',').map((a) => a.trim()).filter(Boolean) : [];
    instructions.push({ lineNo: idx + 1, op, args });
  });

  return {
    regs: { RAX: 0, RBX: 0, RCX: 0, RDX: 0 },
    zf: false,
    sf: false,
    rip: 0,
    stack: [],
    instructions,
    labels,
    halted: instructions.length === 0,
    steps: 0,
  };
}

function readCpuVal(state: CpuState, token: string): number {
  const u = token.toUpperCase() as keyof CpuState['regs'];
  if (u in state.regs) return state.regs[u];
  const n = Number(token);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function isReg(token: string): token is keyof CpuState['regs'] {
  const u = token.toUpperCase();
  return u === 'RAX' || u === 'RBX' || u === 'RCX' || u === 'RDX';
}

export function stepCpu(state: CpuState): CpuState {
  if (state.halted || state.rip < 0 || state.rip >= state.instructions.length) {
    state.halted = true;
    return state;
  }
  const ins = state.instructions[state.rip];
  state.steps += 1;
  if (state.steps > 500) {
    state.halted = true;
    state.error = 'Step limit (500) reached (possible infinite loop).';
    return state;
  }

  const { op, args } = ins;
  const setReg = (name: string, val: number) => {
    const u = name.toUpperCase();
    if (isReg(u)) state.regs[u] = Math.trunc(val);
  };

  if (op === 'HLT') {
    state.halted = true;
    return state;
  }
  if (op === 'MOV' && args.length >= 2) {
    setReg(args[0], readCpuVal(state, args[1]));
    state.rip += 1;
  } else if (op === 'ADD' && args.length >= 2) {
    const res = readCpuVal(state, args[0]) + readCpuVal(state, args[1]);
    setReg(args[0], res);
    state.zf = res === 0;
    state.sf = res < 0;
    state.rip += 1;
  } else if (op === 'SUB' && args.length >= 2) {
    const res = readCpuVal(state, args[0]) - readCpuVal(state, args[1]);
    setReg(args[0], res);
    state.zf = res === 0;
    state.sf = res < 0;
    state.rip += 1;
  } else if (op === 'MUL' && args.length >= 2) {
    const res = readCpuVal(state, args[0]) * readCpuVal(state, args[1]);
    setReg(args[0], res);
    state.zf = res === 0;
    state.sf = res < 0;
    state.rip += 1;
  } else if (op === 'CMP' && args.length >= 2) {
    const diff = readCpuVal(state, args[0]) - readCpuVal(state, args[1]);
    state.zf = diff === 0;
    state.sf = diff < 0;
    state.rip += 1;
  } else if (op === 'JMP' && args.length >= 1) {
    const target = state.labels[args[0].toUpperCase()];
    state.rip = target !== undefined ? target : state.rip + 1;
  } else if (op === 'JE' && args.length >= 1) {
    const target = state.labels[args[0].toUpperCase()];
    state.rip = state.zf && target !== undefined ? target : state.rip + 1;
  } else if (op === 'JNE' && args.length >= 1) {
    const target = state.labels[args[0].toUpperCase()];
    state.rip = !state.zf && target !== undefined ? target : state.rip + 1;
  } else if (op === 'JL' && args.length >= 1) {
    const target = state.labels[args[0].toUpperCase()];
    state.rip = state.sf && target !== undefined ? target : state.rip + 1;
  } else if (op === 'JG' && args.length >= 1) {
    const target = state.labels[args[0].toUpperCase()];
    state.rip = !state.sf && !state.zf && target !== undefined ? target : state.rip + 1;
  } else if (op === 'PUSH' && args.length >= 1) {
    state.stack.push(readCpuVal(state, args[0]));
    state.rip += 1;
  } else if (op === 'POP' && args.length >= 1) {
    const val = state.stack.pop() ?? 0;
    setReg(args[0], val);
    state.rip += 1;
  } else if (op === 'CALL' && args.length >= 1) {
    const target = state.labels[args[0].toUpperCase()];
    if (target !== undefined) {
      state.stack.push(state.rip + 1);
      state.rip = target;
    } else {
      state.rip += 1;
    }
  } else if (op === 'RET') {
    const retAddr = state.stack.pop();
    if (retAddr === undefined) state.halted = true;
    else state.rip = retAddr;
  } else {
    state.error = `Unknown instruction "${op}" on line ${ins.lineNo}.`;
    state.halted = true;
  }

  if (state.rip >= state.instructions.length) state.halted = true;
  return state;
}

const ASM_PRESETS = [
  {
    id: 'sum',
    title: 'Sum 1..5 Loop',
    code: `; Sum 1 + 2 + 3 + 4 + 5 into RAX\nMOV RAX, 0\nMOV RCX, 5\nLOOP:\n  ADD RAX, RCX\n  SUB RCX, 1\n  CMP RCX, 0\n  JG LOOP\nHLT`,
  },
  {
    id: 'call',
    title: 'Function CALL / RET & Stack',
    code: `; Call DOUBLE(21) -> RAX = 42\nMOV RAX, 21\nCALL DOUBLE\nHLT\nDOUBLE:\n  PUSH RBX\n  MOV RBX, 2\n  MUL RAX, RBX\n  POP RBX\n  RET`,
  },
];

export function renderAssemblyLab(mount: HTMLElement) {
  let presetId = ASM_PRESETS[0].id;
  let code = ASM_PRESETS[0].code;
  let cpu = createCpuState(code);

  const paint = () => {
    const activeLine = !cpu.halted && cpu.instructions[cpu.rip] ? cpu.instructions[cpu.rip].lineNo : null;
    mount.innerHTML = `
      <div class="taro-card study-editor-section">
        <div class="study-editor-head" style="margin-bottom:8px">
          <div class="study-section-label" style="margin:0">Mini Assembly &amp; CPU Register Simulator</div>
          <select class="taro-input study-select" data-asm-preset>
            ${ASM_PRESETS.map((p) => `<option value="${p.id}" ${p.id === presetId ? 'selected' : ''}>${escapeHtml(p.title)}</option>`).join('')}
          </select>
        </div>
        <div class="study-btn-group" style="margin-bottom:8px">
          <button type="button" class="taro-btn taro-btn-primary" data-asm-step ${cpu.halted ? 'disabled' : ''}>Step (1 instruction)</button>
          <button type="button" class="taro-btn" data-asm-run ${cpu.halted ? 'disabled' : ''}>Run to HLT</button>
          <button type="button" class="taro-btn" data-asm-reset>Reset</button>
        </div>
        <div data-asm-editor></div>
        <div class="study-stat-row" style="margin-top:10px">
          <div class="study-stat-box"><div class="study-stat-num">${cpu.regs.RAX}</div><div class="study-stat-label">RAX</div></div>
          <div class="study-stat-box"><div class="study-stat-num">${cpu.regs.RBX}</div><div class="study-stat-label">RBX</div></div>
          <div class="study-stat-box"><div class="study-stat-num">${cpu.regs.RCX}</div><div class="study-stat-label">RCX</div></div>
          <div class="study-stat-box"><div class="study-stat-num">${cpu.regs.RDX}</div><div class="study-stat-label">RDX</div></div>
        </div>
        <div class="study-pill-row" style="margin-top:8px">
          <span class="study-badge">RIP: ${cpu.rip}</span>
          <span class="study-badge ${cpu.zf ? 'is-good' : ''}">ZF: ${cpu.zf ? 1 : 0}</span>
          <span class="study-badge ${cpu.sf ? 'is-warn' : ''}">SF: ${cpu.sf ? 1 : 0}</span>
          <span class="study-badge">Stack: [${cpu.stack.join(', ')}]</span>
          ${cpu.halted ? `<span class="study-badge is-good">HALTED (${cpu.steps} steps)</span>` : ''}
        </div>
        ${cpu.error ? `<div class="study-error-box" style="margin-top:8px">${escapeHtml(cpu.error)}</div>` : ''}
      </div>
    `;

    const edHost = mount.querySelector<HTMLElement>('[data-asm-editor]')!;
    mountCodeEditor(edHost, {
      value: code,
      lang: 'x86asm',
      minHeightPx: 150,
      errorLine: activeLine,
      onChange: (next) => {
        code = next;
      },
    });

    mount.querySelector<HTMLSelectElement>('[data-asm-preset]')?.addEventListener('change', (e) => {
      presetId = (e.target as HTMLSelectElement).value;
      const found = ASM_PRESETS.find((p) => p.id === presetId) || ASM_PRESETS[0];
      code = found.code;
      cpu = createCpuState(code);
      paint();
    });
    mount.querySelector('[data-asm-step]')?.addEventListener('click', () => {
      stepCpu(cpu);
      paint();
    });
    mount.querySelector('[data-asm-run]')?.addEventListener('click', () => {
      while (!cpu.halted) stepCpu(cpu);
      paint();
    });
    mount.querySelector('[data-asm-reset]')?.addEventListener('click', () => {
      cpu = createCpuState(code);
      paint();
    });
  };

  paint();
}

// ===== 3. Interactive Git Branching & Commit DAG Lab =====

export interface GitCommit {
  id: string;
  parents: string[];
  msg: string;
  lane: number;
}

export interface GitState {
  commits: GitCommit[];
  branches: Record<string, string>;
  headBranch: string;
  log: string[];
}

export function createGitState(): GitState {
  return {
    commits: [
      { id: 'c0', parents: [], msg: 'Initial commit', lane: 0 },
      { id: 'c1', parents: ['c0'], msg: 'Add renderer', lane: 0 },
    ],
    branches: { main: 'c1' },
    headBranch: 'main',
    log: ['Initialised repo on main at c1'],
  };
}

export function runGitCommand(state: GitState, rawCmd: string): { ok: boolean; message: string } {
  const parts = rawCmd.trim().replace(/^git\s+/i, '').split(/\s+/).filter(Boolean);
  const sub = (parts[0] || '').toLowerCase();
  const nextId = () => `c${state.commits.length}`;
  const headCommitId = state.branches[state.headBranch];
  const laneForBranch = (b: string) => {
    const names = Object.keys(state.branches);
    const idx = names.indexOf(b);
    return idx >= 0 ? idx % 3 : names.length % 3;
  };

  if (sub === 'commit') {
    const id = nextId();
    state.commits.push({
      id,
      parents: headCommitId ? [headCommitId] : [],
      msg: parts.slice(1).join(' ') || `Commit ${id}`,
      lane: laneForBranch(state.headBranch),
    });
    state.branches[state.headBranch] = id;
    const msg = `[${state.headBranch} ${id}] committed`;
    state.log.unshift(msg);
    return { ok: true, message: msg };
  }
  if (sub === 'branch' && parts[1]) {
    const b = parts[1];
    state.branches[b] = headCommitId;
    const msg = `Created branch "${b}" at ${headCommitId}`;
    state.log.unshift(msg);
    return { ok: true, message: msg };
  }
  if (sub === 'checkout' || sub === 'switch') {
    if ((parts[1] === '-b' || parts[1] === '-c') && parts[2]) {
      const b = parts[2];
      state.branches[b] = headCommitId;
      state.headBranch = b;
      const msg = `Switched to new branch "${b}"`;
      state.log.unshift(msg);
      return { ok: true, message: msg };
    }
    const b = parts[1];
    if (b && state.branches[b]) {
      state.headBranch = b;
      const msg = `Switched to branch "${b}" (${state.branches[b]})`;
      state.log.unshift(msg);
      return { ok: true, message: msg };
    }
    return { ok: false, message: `Unknown branch "${b || ''}".` };
  }
  if (sub === 'merge' && parts[1]) {
    const other = parts[1];
    const otherTip = state.branches[other];
    if (!otherTip) return { ok: false, message: `Unknown branch "${other}".` };
    if (otherTip === headCommitId) return { ok: true, message: 'Already up to date.' };
    const id = nextId();
    state.commits.push({
      id,
      parents: [headCommitId, otherTip],
      msg: `Merge ${other} into ${state.headBranch}`,
      lane: laneForBranch(state.headBranch),
    });
    state.branches[state.headBranch] = id;
    const msg = `Merged "${other}" into "${state.headBranch}" as ${id}`;
    state.log.unshift(msg);
    return { ok: true, message: msg };
  }
  if (sub === 'rebase' && parts[1]) {
    const target = parts[1];
    const targetTip = state.branches[target];
    if (!targetTip) return { ok: false, message: `Unknown branch "${target}".` };
    const id = nextId();
    state.commits.push({
      id,
      parents: [targetTip],
      msg: `Rebased ${state.headBranch} onto ${target}`,
      lane: laneForBranch(target),
    });
    state.branches[state.headBranch] = id;
    const msg = `Rebased "${state.headBranch}" onto "${target}" -> ${id}`;
    state.log.unshift(msg);
    return { ok: true, message: msg };
  }
  if (sub === 'reset' && parts[1]) {
    const target = parts[parts.length - 1];
    const resolved = state.branches[target] || (state.commits.some((c) => c.id === target) ? target : '');
    if (!resolved) return { ok: false, message: `Unknown commit or branch "${target}".` };
    state.branches[state.headBranch] = resolved;
    const msg = `Reset "${state.headBranch}" to ${resolved}`;
    state.log.unshift(msg);
    return { ok: true, message: msg };
  }
  return { ok: false, message: 'Try: git commit, git checkout -b feat, git checkout main, git merge feat, git rebase main, git reset c1' };
}

export function renderGitLab(mount: HTMLElement) {
  let git = createGitState();
  let cmd = 'git checkout -b feat';
  let status = '';

  const paint = () => {
    const laneColors = ['#8A52F7', '#2E97F5', '#1FBB74'];
    const coords = new Map<string, { x: number; y: number }>();
    git.commits.forEach((c, idx) => {
      coords.set(c.id, { x: 34 + idx * 54, y: 42 + c.lane * 46 });
    });
    const width = Math.max(360, 68 + git.commits.length * 54);
    const edgesSvg = git.commits
      .flatMap((c) =>
        c.parents.map((pid) => {
          const a = coords.get(pid);
          const b = coords.get(c.id);
          if (!a || !b) return '';
          return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${laneColors[c.lane % laneColors.length]}" stroke-width="2.5" />`;
        })
      )
      .join('');
    const nodesSvg = git.commits
      .map((c) => {
        const pt = coords.get(c.id)!;
        const col = laneColors[c.lane % laneColors.length];
        const refs = Object.entries(git.branches)
          .filter(([, cid]) => cid === c.id)
          .map(([b]) => (b === git.headBranch ? `*${b}` : b));
        return `<g>
          <circle cx="${pt.x}" cy="${pt.y}" r="13" fill="${col}" />
          <text x="${pt.x}" y="${pt.y + 4}" fill="#fff" font-size="10" font-weight="700" text-anchor="middle">${escapeHtml(c.id)}</text>
          ${refs.length ? `<text x="${pt.x}" y="${pt.y - 18}" fill="var(--taro-text)" font-size="10" font-weight="700" text-anchor="middle">${escapeHtml(refs.join(', '))}</text>` : ''}
        </g>`;
      })
      .join('');

    mount.innerHTML = `
      <div class="taro-card study-editor-section">
        <div class="study-editor-head" style="margin-bottom:8px">
          <div class="study-section-label" style="margin:0">Interactive Git Branching &amp; DAG Lab</div>
          <button type="button" class="taro-btn" data-git-reset>Reset repo</button>
        </div>
        <div style="overflow-x:auto">
          <svg viewBox="0 0 ${width} 175" style="width:${width}px;height:175px" class="study-lab-svg">${edgesSvg}${nodesSvg}</svg>
        </div>
        <div class="study-btn-group" style="margin:8px 0">
          <button type="button" class="taro-btn" data-git-quick="git commit">git commit</button>
          <button type="button" class="taro-btn" data-git-quick="git checkout -b feat">git checkout -b feat</button>
          <button type="button" class="taro-btn" data-git-quick="git checkout main">git checkout main</button>
          <button type="button" class="taro-btn" data-git-quick="git merge feat">git merge feat</button>
          <button type="button" class="taro-btn" data-git-quick="git rebase main">git rebase main</button>
        </div>
        <div class="study-manage-row">
          <input type="text" class="taro-input" value="${escapeHtml(cmd)}" data-git-cmd placeholder="Enter git command..." />
          <button type="button" class="taro-btn taro-btn-primary" data-git-run>Run</button>
        </div>
        ${status ? `<div class="taro-muted" style="font-size:12px;margin-top:6px">${escapeHtml(status)}</div>` : ''}
      </div>
    `;

    mount.querySelector('[data-git-reset]')?.addEventListener('click', () => {
      git = createGitState();
      status = '';
      paint();
    });
    mount.querySelectorAll<HTMLButtonElement>('[data-git-quick]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = runGitCommand(git, b.dataset.gitQuick || '');
        status = res.message;
        paint();
      });
    });
    mount.querySelector<HTMLInputElement>('[data-git-cmd]')?.addEventListener('input', (e) => {
      cmd = (e.target as HTMLInputElement).value;
    });
    mount.querySelector('[data-git-run]')?.addEventListener('click', () => {
      const res = runGitCommand(git, cmd);
      status = res.message;
      paint();
    });
  };

  paint();
}

// ===== 4. Live Regex Tester =====

export function renderRegexLab(mount: HTMLElement) {
  let pattern = '0x[0-9A-Fa-f]+';
  let flags = 'g';
  let sample = 'Flags: 0x00FF, 0x7FC00001 (NaN), 42, 0xDEADBEEF';

  const paint = () => {
    let matches: Array<{ full: string; groups: string[]; index: number }> = [];
    let highlighted = escapeHtml(sample);
    let errMsg = '';
    try {
      const rx = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g');
      let m: RegExpExecArray | null;
      let last = 0;
      let out = '';
      let guard = 0;
      while ((m = rx.exec(sample)) !== null && guard++ < 100) {
        matches.push({ full: m[0], groups: m.slice(1).map((g) => g ?? ''), index: m.index });
        out += escapeHtml(sample.slice(last, m.index));
        out += `<mark class="study-rx-hit">${escapeHtml(m[0])}</mark>`;
        last = m.index + m[0].length;
        if (m[0].length === 0) rx.lastIndex += 1;
      }
      out += escapeHtml(sample.slice(last));
      highlighted = out;
    } catch (err: any) {
      errMsg = String(err?.message || 'Invalid regex');
    }

    mount.innerHTML = `
      <div class="taro-card study-editor-section">
        <div class="study-section-label">Live Regex Tester &amp; Capture Groups</div>
        <div class="study-form-grid">
          <label class="study-field"><span>Pattern</span><input type="text" class="taro-input" value="${escapeHtml(pattern)}" data-rx-pat /></label>
          <label class="study-field"><span>Flags (e.g. g, gi, gm)</span><input type="text" class="taro-input" value="${escapeHtml(flags)}" data-rx-flags /></label>
        </div>
        <label class="study-field" style="margin-top:8px"><span>Test string</span><textarea class="taro-input study-json-area" rows="3" data-rx-text>${escapeHtml(sample)}</textarea></label>
        ${
          errMsg
            ? `<div class="study-error-box" style="margin-top:8px">${escapeHtml(errMsg)}</div>`
            : `<div class="study-stepper-out" style="margin-top:8px"><strong>Matches (${matches.length}):</strong><div style="margin-top:4px;white-space:pre-wrap;font-family:var(--taro-font-mono,monospace)">${highlighted}</div></div>`
        }
      </div>
    `;

    mount.querySelector<HTMLInputElement>('[data-rx-pat]')?.addEventListener('input', (e) => {
      pattern = (e.target as HTMLInputElement).value;
      paint();
      const inp = mount.querySelector<HTMLInputElement>('[data-rx-pat]');
      if (inp) { inp.focus(); inp.setSelectionRange(pattern.length, pattern.length); }
    });
    mount.querySelector<HTMLInputElement>('[data-rx-flags]')?.addEventListener('input', (e) => {
      flags = (e.target as HTMLInputElement).value;
      paint();
    });
    mount.querySelector<HTMLTextAreaElement>('[data-rx-text]')?.addEventListener('input', (e) => {
      sample = (e.target as HTMLTextAreaElement).value;
      paint();
    });
  };

  paint();
}
