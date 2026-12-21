import type { StudyLabId } from './types';
import { escapeHtml } from './rich';
import {
  renderCacheLocalityLab,
  renderEngineeringReference,
  renderShaderPlayground,
  renderVulkanBarrierLab,
  stopShaderPlaygroundLoop,
} from './engineeringLabs';
import {
  renderConcurrencyLab,
  renderHtmlCssLab,
  renderMemoryOwnershipLab,
  renderSqlLab,
} from './systemsLabs';
import {
  renderAssemblyLab,
  renderGitLab,
  renderRegexLab,
  stripSimpleTypeScript,
} from './devLabs';
import { mountCodeEditor } from './codeEditor';

export type LayoutRule = 'cpp' | 'std140' | 'std430';

export interface StructFieldSpec {
  name: string;
  type: string;
}

export interface ComputedFieldLayout {
  name: string;
  type: string;
  offset: number;
  size: number;
  align: number;
  paddingBefore: number;
}

export interface StructLayoutResult {
  fields: ComputedFieldLayout[];
  totalSize: number;
  structAlign: number;
  trailingPadding: number;
  wastedBytes: number;
}

const TYPE_SPECS: Record<
  string,
  { cpp: [number, number]; std140: [number, number]; std430: [number, number] }
> = {
  bool: { cpp: [1, 1], std140: [4, 4], std430: [4, 4] },
  int8: { cpp: [1, 1], std140: [4, 4], std430: [4, 4] },
  int16: { cpp: [2, 2], std140: [4, 4], std430: [4, 4] },
  'int32 / float': { cpp: [4, 4], std140: [4, 4], std430: [4, 4] },
  'int64 / double': { cpp: [8, 8], std140: [8, 8], std430: [8, 8] },
  ptr64: { cpp: [8, 8], std140: [8, 8], std430: [8, 8] },
  vec2: { cpp: [8, 8], std140: [8, 8], std430: [8, 8] },
  vec3: { cpp: [12, 4], std140: [12, 16], std430: [12, 16] },
  vec4: { cpp: [16, 16], std140: [16, 16], std430: [16, 16] },
  mat3: { cpp: [36, 4], std140: [48, 16], std430: [48, 16] },
  mat4: { cpp: [64, 16], std140: [64, 16], std430: [64, 16] },
};

export function computeStructLayout(
  fields: StructFieldSpec[],
  rule: LayoutRule
): StructLayoutResult {
  let offset = 0;
  let maxAlign = 1;
  let wastedBytes = 0;
  const out: ComputedFieldLayout[] = [];

  for (const f of fields) {
    const spec = TYPE_SPECS[f.type]?.[rule] || [4, 4];
    const [size, align] = spec;
    const rem = offset % align;
    const paddingBefore = rem === 0 ? 0 : align - rem;
    offset += paddingBefore;
    wastedBytes += paddingBefore;
    out.push({ name: f.name, type: f.type, offset, size, align, paddingBefore });
    offset += size;
    if (align > maxAlign) maxAlign = align;
  }

  const structAlign = rule === 'std140' ? Math.max(16, maxAlign) : maxAlign;
  const tailRem = offset % structAlign;
  const trailingPadding = tailRem === 0 ? 0 : structAlign - tailRem;
  const totalSize = offset + trailingPadding;
  wastedBytes += trailingPadding;

  return { fields: out, totalSize, structAlign, trailingPadding, wastedBytes };
}

export function float32BitsToInfo(bits: number): {
  bits: number;
  sign: number;
  expRaw: number;
  expUnbiased: number;
  mantissa: number;
  floatVal: number;
  floatStr: string;
  int32: number;
  uint32: number;
  hex: string;
  kind: string;
} {
  const u = bits >>> 0;
  const buf = new ArrayBuffer(4);
  const view = new DataView(buf);
  view.setUint32(0, u, false);
  const floatVal = view.getFloat32(0, false);
  const int32 = view.getInt32(0, false);
  const sign = (u >>> 31) & 1;
  const expRaw = (u >>> 23) & 0xff;
  const mantissa = u & 0x7fffff;
  const expUnbiased = expRaw === 0 ? -126 : expRaw - 127;

  let kind = 'Normalised';
  let floatStr = Object.is(floatVal, -0) ? '-0.0' : String(floatVal);
  if (expRaw === 0 && mantissa === 0) {
    kind = sign ? 'Negative zero' : 'Positive zero';
  } else if (expRaw === 0) {
    kind = 'Subnormal';
  } else if (expRaw === 255 && mantissa === 0) {
    kind = sign ? 'Negative infinity' : 'Positive infinity';
    floatStr = sign ? '-Infinity' : '+Infinity';
  } else if (expRaw === 255) {
    kind = mantissa & 0x400000 ? 'Quiet NaN' : 'Signalling NaN';
    floatStr = 'NaN';
  }

  return {
    bits: u,
    sign,
    expRaw,
    expUnbiased,
    mantissa,
    floatVal,
    floatStr,
    int32,
    uint32: u,
    hex: '0x' + u.toString(16).toUpperCase().padStart(8, '0'),
    kind,
  };
}

export function floatToBits32(val: number): number {
  const buf = new ArrayBuffer(4);
  const view = new DataView(buf);
  view.setFloat32(0, val, false);
  return view.getUint32(0, false);
}

const PIPELINE_STAGES: Array<{
  id: string;
  name: string;
  kind: 'Fixed' | 'Programmable';
  summary: string;
  vulkanNote: string;
  openglNote: string;
}> = [
  {
    id: 'ia',
    name: 'Input Assembly',
    kind: 'Fixed',
    summary: 'Fetches vertex attributes from VBOs/vertex buffers using index buffers and assembles primitives (triangles, lines, points).',
    vulkanNote: 'Configured in VkPipelineVertexInputStateCreateInfo + VkPipelineInputAssemblyStateCreateInfo; baked into the PSO.',
    openglNote: 'Configured dynamically via VAO (glVertexAttribPointer) and draw mode (GL_TRIANGLES) in glDrawElements.',
  },
  {
    id: 'vs',
    name: 'Vertex Shader',
    kind: 'Programmable',
    summary: 'Runs once per vertex. Transforms positions from Model -> World -> View -> Clip space (gl_Position) and passes attributes onward.',
    vulkanNote: 'SPIR-V module. Clip space has Y pointing down and Z in [0, 1]. Uses gl_VertexIndex instead of gl_VertexID.',
    openglNote: 'GLSL source compiled at runtime. Clip space has Y pointing up and Z in [-1, 1].',
  },
  {
    id: 'clip',
    name: 'Clipping & Perspective Divide',
    kind: 'Fixed',
    summary: 'Clips primitives against the view frustum, divides xyz by w to obtain NDC, and maps NDC to viewport pixel coordinates.',
    vulkanNote: 'Depth clamp/clip behaviour is controlled in VkPipelineRasterizationStateCreateInfo; reverse-Z (near=1, far=0) gives far better float32 depth precision.',
    openglNote: 'Default glClipControl maps Z to [-1, 1]; GL 4.5+ glClipControl(GL_LOWER_LEFT, GL_ZERO_TO_ONE) enables Vulkan-style [0, 1] depth.',
  },
  {
    id: 'rast',
    name: 'Rasterisation',
    kind: 'Fixed',
    summary: 'Converts triangles into pixel fragments, performs face culling (CW/CCW), and interpolates vertex outputs perspective-correctly.',
    vulkanNote: 'Flipping projection Y flips triangle winding order, so adjust frontFace (VK_FRONT_FACE_COUNTER_CLOCKWISE vs CLOCKWISE) accordingly.',
    openglNote: 'glEnable(GL_CULL_FACE) + glFrontFace(GL_CCW). Winding is in screen space.',
  },
  {
    id: 'fs',
    name: 'Fragment / Pixel Shader',
    kind: 'Programmable',
    summary: 'Runs per covered sample/pixel. Evaluates lighting, PBR BRDFs, texture sampling (with mipmap derivatives), and outputs colour(s).',
    vulkanNote: 'Calling discard or writing gl_FragDepth disables Early-Z unless layout(early_fragment_tests) is declared.',
    openglNote: 'Outputs bind to framebuffer colour attachments via layout(location = N) out vec4.',
  },
  {
    id: 'om',
    name: 'Depth/Stencil & Blending',
    kind: 'Fixed',
    summary: 'Performs depth/stencil tests and blends fragment colour into render targets in draw order.',
    vulkanNote: 'Explicitly synchronise attachment writes/reads with subpass dependencies or vkCmdPipelineBarrier2 (VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT).',
    openglNote: 'Driver tracks attachment hazards implicitly; configured with glEnable(GL_DEPTH_TEST) and glBlendFunc.',
  },
  {
    id: 'cs',
    name: 'Compute Shader',
    kind: 'Programmable',
    summary: 'General-purpose GPU workgroups (local_size_x/y/z) with shared group memory for culling, particles, skinning, or post-processing.',
    vulkanNote: 'Insert a memory barrier between compute SSBO writes and vertex/fragment reads (VK_ACCESS_2_SHADER_WRITE_BIT -> SHADER_READ_BIT).',
    openglNote: 'Call glMemoryBarrier(GL_SHADER_STORAGE_BARRIER_BIT) after glDispatchCompute before reading the buffer.',
  },
];

const FIELD_COLORS = ['#8A52F7', '#2E97F5', '#1FBB74', '#FFB700', '#FF4785', '#FA5130', '#5765F5'];

const JS_CHALLENGES = [
  {
    id: 'clamp',
    title: 'Clamp a float to [min, max]',
    starter: 'function solve(x, lo, hi) {\n  // Return x clamped between lo and hi\n  return Math.min(hi, Math.max(lo, x));\n}',
    tests: [
      { label: 'solve(5, 0, 10) === 5', args: [5, 0, 10], expected: 5 },
      { label: 'solve(-3, 0, 10) === 0', args: [-3, 0, 10], expected: 0 },
      { label: 'solve(42, 0, 10) === 10', args: [42, 0, 10], expected: 10 },
    ],
  },
  {
    id: 'align_up',
    title: 'Align byte offset up to power-of-two alignment',
    starter: 'function solve(offset, align) {\n  // e.g. alignUp(5, 16) -> 16, alignUp(16, 16) -> 16\n  return (offset + align - 1) & ~(align - 1);\n}',
    tests: [
      { label: 'solve(0, 16) === 0', args: [0, 16], expected: 0 },
      { label: 'solve(5, 16) === 16', args: [5, 16], expected: 16 },
      { label: 'solve(16, 16) === 16', args: [16, 16], expected: 16 },
      { label: 'solve(17, 8) === 24', args: [17, 8], expected: 24 },
    ],
  },
  {
    id: 'dot3',
    title: '3D Vector Dot Product',
    starter: 'function solve(a, b) {\n  // a and b are [x, y, z]\n  return a[0]*b[0] + a[1]*b[1] + a[2]*b[2];\n}',
    tests: [
      { label: 'dot([1,0,0], [0,1,0]) === 0', args: [[1, 0, 0], [0, 1, 0]], expected: 0 },
      { label: 'dot([1,2,3], [4,5,6]) === 32', args: [[1, 2, 3], [4, 5, 6]], expected: 32 },
      { label: 'dot([2,-1,0], [2,-1,0]) === 5', args: [[2, -1, 0], [2, -1, 0]], expected: 5 },
    ],
  },
];

function projectCubeSvg(yawDeg: number, pitchDeg: number, fovDeg: number, api: 'opengl' | 'vulkan'): {
  svg: string;
  matrixRows: string[][];
} {
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const fov = (fovDeg * Math.PI) / 180;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const f = 1 / Math.tan(fov / 2);
  const near = 0.5;
  const far = 20;
  const camZ = 3.6;

  // Perspective matrix entries for display
  const m22 = api === 'opengl' ? -(far + near) / (far - near) : -far / (far - near);
  const m23 = api === 'opengl' ? (-2 * far * near) / (far - near) : (-far * near) / (far - near);
  const ySign = api === 'vulkan' ? -1 : 1;
  const fmt = (n: number) => (Math.abs(n) < 1e-4 ? '0.00' : n.toFixed(2));
  const matrixRows = [
    [fmt(f), '0.00', '0.00', '0.00'],
    ['0.00', fmt(f * ySign), '0.00', '0.00'],
    ['0.00', '0.00', fmt(m22), fmt(m23)],
    ['0.00', '0.00', '-1.00', '0.00'],
  ];

  const verts: Array<[number, number, number]> = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
  ];
  const edges: Array<[number, number]> = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];

  const pts = verts.map(([x, y, z]) => {
    // Rotate Y (yaw) then X (pitch)
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    const y2 = y * cp - z1 * sp;
    const z2 = y * sp + z1 * cp - camZ;
    const w = Math.max(0.2, -z2);
    const ndcX = (x1 * f) / w;
    const ndcY = (y2 * f * ySign) / w;
    // Map NDC to SVG (240x180)
    const sx = 120 + ndcX * 72;
    const syScreen = api === 'vulkan' ? 90 + ndcY * 72 : 90 - ndcY * 72;
    return [sx, syScreen] as [number, number];
  });

  const linesSvg = edges
    .map(([a, b], idx) => {
      const col = idx < 4 ? '#8A52F7' : idx < 8 ? '#2E97F5' : '#1FBB74';
      return `<line x1="${pts[a][0].toFixed(1)}" y1="${pts[a][1].toFixed(1)}" x2="${pts[b][0].toFixed(1)}" y2="${pts[b][1].toFixed(1)}" stroke="${col}" stroke-width="2" stroke-linecap="round" />`;
    })
    .join('');

  const svg = `<svg viewBox="0 0 240 180" class="study-lab-svg" role="img" aria-label="3D wireframe projection preview">
    <line x1="120" y1="10" x2="120" y2="170" stroke="var(--taro-border)" stroke-dasharray="3 3" />
    <line x1="16" y1="90" x2="224" y2="90" stroke="var(--taro-border)" stroke-dasharray="3 3" />
    ${linesSvg}
    <text x="10" y="18" fill="var(--taro-muted)" font-size="10" font-family="monospace">${api === 'vulkan' ? 'Vulkan NDC: Z[0,1] Y-down' : 'OpenGL NDC: Z[-1,1] Y-up'}</text>
  </svg>`;

  return { svg, matrixRows };
}

export interface StudyLabMeta {
  id: StudyLabId;
  label: string;
  summary: string;
  tryThis: string;
}

export const STUDY_LAB_GROUPS: Array<{
  id: 'code' | 'systems' | 'graphics' | 'ref';
  label: string;
  labs: StudyLabMeta[];
}> = [
  {
    id: 'code',
    label: 'Code & Web',
    labs: [
      {
        id: 'js',
        label: 'JS / TS',
        summary: 'Run JavaScript or TypeScript functions against unit tests completely offline.',
        tryThis: 'Pick a challenge, edit solve(), and press Run tests to check edge cases.',
      },
      {
        id: 'htmlcss',
        label: 'HTML / CSS',
        summary: 'Live-edit HTML and CSS inside an isolated Shadow DOM preview.',
        tryThis: 'Switch a preset to CSS Grid or Flexbox and change gap or grid-template-columns.',
      },
      {
        id: 'sql',
        label: 'SQL',
        summary: 'Query sample relational tables with SELECT, WHERE, JOIN, GROUP BY, and ORDER BY.',
        tryThis: 'Run a JOIN between students and enrollments and filter by score >= 90.',
      },
      {
        id: 'regex',
        label: 'Regex',
        summary: 'Test regular expressions with live match highlighting and capture groups.',
        tryThis: 'Toggle the g/i/m flags and inspect numbered capture groups below.',
      },
      {
        id: 'git',
        label: 'Git DAG',
        summary: 'Visualise commits, branches, HEAD, and merges as a directed acyclic graph.',
        tryThis: 'Create a feature branch, commit twice, switch to main, and merge.',
      },
    ],
  },
  {
    id: 'systems',
    label: 'Systems & Memory',
    labs: [
      {
        id: 'bits',
        label: 'Bits & IEEE 754',
        summary: 'Flip individual bits to see sign, exponent, mantissa, and two\'s complement values live.',
        tryThis: 'Load 0.1 + 0.2 or NaN, then flip the sign bit or an exponent bit.',
      },
      {
        id: 'layout',
        label: 'Memory & std140',
        summary: 'Inspect struct byte offsets, alignment, and padding under C++, std140, and std430.',
        tryThis: 'Reorder a vec3 and a bool field and compare total byte size in std140 vs std430.',
      },
      {
        id: 'memory',
        label: 'Stack & Heap',
        summary: 'Step through smart pointer reference counts, reallocations, and dangling pointers.',
        tryThis: 'Step to line 5 of shared_ptr to see the object destroyed while the control block stays alive.',
      },
      {
        id: 'cache',
        label: 'L1 Cache',
        summary: 'Compare Array-of-Structs (AoS) vs Struct-of-Arrays (SoA) cache line utilisation.',
        tryThis: 'Toggle AoS vs SoA and watch how many wasted bytes get pulled into each 64-byte line.',
      },
      {
        id: 'concurrency',
        label: 'Threads',
        summary: 'Step through thread interleavings to reproduce data races, mutexes, and deadlocks.',
        tryThis: 'Interleave Thread A and Thread B before the store to trigger a lost update.',
      },
      {
        id: 'asm',
        label: 'Assembly CPU',
        summary: 'Execute a mini x86-style instruction set while watching RAX-RDX, flags, and stack.',
        tryThis: 'Step instruction by instruction and watch ZF/SF update after CMP and SUB.',
      },
    ],
  },
  {
    id: 'graphics',
    label: '3D Graphics & Shaders',
    labs: [
      {
        id: 'shader',
        label: 'GLSL Shader',
        summary: 'Edit and compile live WebGL2 fragment shaders with uniforms like u_time and u_res.',
        tryThis: 'Modify the colour expression or SDF radius and click Compile & Run.',
      },
      {
        id: 'graphics',
        label: '3D & Pipeline',
        summary: 'Explore MVP matrices, OpenGL vs Vulkan NDC conventions, dot/cross products, and pipeline stages.',
        tryThis: 'Switch between OpenGL and Vulkan NDC and adjust FOV, yaw, and pitch.',
      },
      {
        id: 'vulkan',
        label: 'Vulkan Sync',
        summary: 'Configure VkImageMemoryBarrier / buffer barrier stages, access masks, and layouts.',
        tryThis: 'Pick a scenario, choose minimal src/dst stages, and validate for hazards or over-sync.',
      },
    ],
  },
  {
    id: 'ref',
    label: 'Quick Reference',
    labs: [
      {
        id: 'ref',
        label: 'STL / C# / Shaders',
        summary: 'Compact offline cheat sheet for C++ STL complexities, C# collections, and shader built-ins.',
        tryThis: 'Use the tabs below to jump between C++ STL, C#/.NET, and GLSL/HLSL.',
      },
    ],
  },
];

export function stopAllLabLoops(): void {
  stopShaderPlaygroundLoop();
}

/**
 * Interactive opt-in Labs (100% offline). Renders only the labs enabled for the module.
 */
export function renderCodingLabsView(
  container: HTMLElement,
  enabledLabs: StudyLabId[],
  opts?: { onConfigureLabs?: () => void }
): void {
  const allowed = new Set<StudyLabId>(enabledLabs);
  const visibleGroups = STUDY_LAB_GROUPS.map((g) => ({
    ...g,
    labs: g.labs.filter((l) => allowed.has(l.id)),
  })).filter((g) => g.labs.length > 0);
  const visibleLabs = visibleGroups.flatMap((g) => g.labs);

  if (visibleLabs.length === 0) {
    container.innerHTML = `<div class="taro-card study-editor-section"><p class="taro-muted">No interactive labs are enabled for this module. Enable specific labs in Settings if needed.</p></div>`;
    return;
  }

  let activeLab: StudyLabId = visibleLabs[0].id;

  // Bit inspector state
  let bits32 = floatToBits32(3.1415927);
  let bitA = 0b10110100;
  let bitB = 0b01101100;
  let bitShift = 2;

  // Struct layout state
  let layoutRule: LayoutRule = 'std140';
  let fields: StructFieldSpec[] = [
    { name: 'intensity', type: 'int32 / float' },
    { name: 'color', type: 'vec3' },
    { name: 'enabled', type: 'bool' },
    { name: 'model', type: 'mat4' },
  ];
  let newFieldName = 'position';
  let newFieldType = 'vec3';

  // Graphics state
  let yaw = 32;
  let pitch = 22;
  let fov = 55;
  let gfxApi: 'opengl' | 'vulkan' = 'vulkan';
  let selectedStageId = 'vs';
  let vecA = [1, 2, 0];
  let vecB = [0, 1, 3];

  // JS scratchpad state
  let activeChallengeId = JS_CHALLENGES[0].id;
  let jsCode = JS_CHALLENGES[0].starter;
  let jsResults: Array<{ label: string; ok: boolean; detail: string }> | null = null;
  let jsLogs: string[] = [];

  const render = () => {
    stopShaderPlaygroundLoop();
    const curGroup = visibleGroups.find((g) => g.labs.some((l) => l.id === activeLab)) || visibleGroups[0];
    const curMeta = visibleLabs.find((l) => l.id === activeLab) || visibleLabs[0];
    const useGroupedTabs = visibleGroups.length > 1 && visibleLabs.length > 6;
    const navHtml =
      visibleLabs.length <= 1
        ? ''
        : useGroupedTabs
          ? `<div class="study-tabs" style="margin-bottom:8px">
              ${visibleGroups
                .map(
                  (g) =>
                    `<button type="button" class="study-tab${g.id === curGroup.id ? ' is-active' : ''}" data-lab-group="${g.id}">${escapeHtml(g.label)}</button>`
                )
                .join('')}
            </div>
            ${
              curGroup.labs.length > 1
                ? `<div class="study-pill-row" style="margin-bottom:12px">
                    ${curGroup.labs
                      .map(
                        (l) =>
                          `<button type="button" class="study-filter-pill${activeLab === l.id ? ' is-active' : ''}" data-lab="${l.id}">${escapeHtml(l.label)}</button>`
                      )
                      .join('')}
                  </div>`
                : ''
            }`
          : `<div class="study-pill-row" style="margin-bottom:12px">
              ${visibleLabs
                .map(
                  (l) =>
                    `<button type="button" class="study-filter-pill${activeLab === l.id ? ' is-active' : ''}" data-lab="${l.id}">${escapeHtml(l.label)}</button>`
                )
                .join('')}
            </div>`;
    container.innerHTML = `
      <div class="study-labs-shell">
        <div class="study-lab-banner taro-card">
          <div class="study-lab-banner-head">
            <div>
              <div class="study-lab-banner-title">${escapeHtml(curMeta.label)}</div>
              <div class="taro-muted study-lab-banner-desc">${escapeHtml(curMeta.summary)}</div>
            </div>
            ${opts?.onConfigureLabs ? `<button type="button" class="taro-btn" data-configure-labs>Configure labs</button>` : ''}
          </div>
          <div class="study-lab-try"><strong>Try this:</strong> ${escapeHtml(curMeta.tryThis)}</div>
        </div>
        ${navHtml}
        <div data-lab-body></div>
      </div>
    `;

    container.querySelector('[data-configure-labs]')?.addEventListener('click', () => {
      stopShaderPlaygroundLoop();
      opts?.onConfigureLabs?.();
    });
    container.querySelectorAll<HTMLButtonElement>('[data-lab-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = visibleGroups.find((x) => x.id === btn.dataset.labGroup);
        if (g && g.labs[0]) {
          activeLab = g.labs[0].id;
          render();
        }
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-lab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeLab = btn.dataset.lab as StudyLabId;
        render();
      });
    });

    const body = container.querySelector<HTMLElement>('[data-lab-body]')!;

    if (activeLab === 'bits') {
      const info = float32BitsToInfo(bits32);
      const bin32 = info.uint32.toString(2).padStart(32, '0');
      const bin8 = (n: number) => (n & 0xff).toString(2).padStart(8, '0');
      body.innerHTML = `
        <div class="taro-card study-editor-section">
          <div class="study-section-label">IEEE 754 Float32 &amp; Two's Complement Inspector</div>
          <p class="taro-muted">Tap any bit below to flip it and inspect Sign (1), Exponent (8), and Mantissa (23) live.</p>
          <div class="study-btn-group" style="margin:8px 0">
            <button type="button" class="taro-btn" data-bit-preset="0">0.0</button>
            <button type="button" class="taro-btn" data-bit-preset="-0">-0.0</button>
            <button type="button" class="taro-btn" data-bit-preset="1">1.0</button>
            <button type="button" class="taro-btn" data-bit-preset="pi">3.14159</button>
            <button type="button" class="taro-btn" data-bit-preset="inf">+Inf</button>
            <button type="button" class="taro-btn" data-bit-preset="nan">NaN</button>
            <button type="button" class="taro-btn" data-bit-preset="sub">Subnormal</button>
            <button type="button" class="taro-btn" data-bit-preset="neg1">Int -1</button>
          </div>
          <div class="study-bit-grid">
            ${bin32
              .split('')
              .map((b, i) => {
                const bitPos = 31 - i;
                const seg = i === 0 ? 'is-sign' : i <= 8 ? 'is-exp' : 'is-mant';
                return `<button type="button" class="study-bit-cell ${seg}${b === '1' ? ' is-on' : ''}" data-flip-bit="${bitPos}" title="Bit ${bitPos}">${b}</button>`;
              })
              .join('')}
          </div>
          <div class="study-bit-legend taro-muted">
            <span><i class="study-dot is-sign"></i> Sign (${info.sign})</span>
            <span><i class="study-dot is-exp"></i> Exponent (${info.expRaw}, unbiased ${info.expUnbiased})</span>
            <span><i class="study-dot is-mant"></i> Mantissa (0x${info.mantissa.toString(16).toUpperCase().padStart(6, '0')})</span>
          </div>
          <div class="study-stat-row" style="margin-top:10px">
            <div class="study-stat-box"><div class="study-stat-num">${escapeHtml(info.floatStr)}</div><div class="study-stat-label">Float32 (${escapeHtml(info.kind)})</div></div>
            <div class="study-stat-box"><div class="study-stat-num">${info.int32}</div><div class="study-stat-label">Signed int32</div></div>
            <div class="study-stat-box"><div class="study-stat-num">${info.hex}</div><div class="study-stat-label">Hex</div></div>
          </div>
        </div>

        <div class="taro-card study-editor-section" style="margin-top:12px">
          <div class="study-section-label">8-Bit Bitwise Operations Scratchpad</div>
          <div class="study-form-grid">
            <label class="study-field"><span>A (0..255)</span><input type="number" class="taro-input" min="0" max="255" value="${bitA}" data-bit-a /></label>
            <label class="study-field"><span>B (0..255)</span><input type="number" class="taro-input" min="0" max="255" value="${bitB}" data-bit-b /></label>
            <label class="study-field"><span>Shift n (0..7)</span><input type="number" class="taro-input" min="0" max="7" value="${bitShift}" data-bit-sh /></label>
          </div>
          <div class="study-bitwise-table">
            <div><code>A       = ${bin8(bitA)}</code> (0x${(bitA & 0xff).toString(16).padStart(2, '0').toUpperCase()})</div>
            <div><code>B       = ${bin8(bitB)}</code> (0x${(bitB & 0xff).toString(16).padStart(2, '0').toUpperCase()})</div>
            <div><code>A &amp; B   = ${bin8(bitA & bitB)}</code> (${bitA & bitB})</div>
            <div><code>A | B   = ${bin8(bitA | bitB)}</code> (${bitA | bitB})</div>
            <div><code>A ^ B   = ${bin8(bitA ^ bitB)}</code> (${bitA ^ bitB})</div>
            <div><code>~A      = ${bin8(~bitA)}</code> (${~bitA & 0xff})</div>
            <div><code>A &lt;&lt; ${bitShift}  = ${bin8(bitA << bitShift)}</code> (${(bitA << bitShift) & 0xff})</div>
            <div><code>A &gt;&gt; ${bitShift}  = ${bin8(bitA >>> bitShift)}</code> (${(bitA >>> bitShift) & 0xff})</div>
          </div>
        </div>
      `;

      body.querySelectorAll<HTMLButtonElement>('[data-flip-bit]').forEach((b) => {
        b.addEventListener('click', () => {
          const pos = Number(b.dataset.flipBit);
          bits32 = (bits32 ^ (1 << pos)) >>> 0;
          render();
        });
      });
      body.querySelectorAll<HTMLButtonElement>('[data-bit-preset]').forEach((b) => {
        b.addEventListener('click', () => {
          const p = b.dataset.bitPreset;
          if (p === '0') bits32 = 0x00000000;
          else if (p === '-0') bits32 = 0x80000000;
          else if (p === '1') bits32 = floatToBits32(1);
          else if (p === 'pi') bits32 = floatToBits32(3.1415927);
          else if (p === 'inf') bits32 = 0x7f800000;
          else if (p === 'nan') bits32 = 0x7fc00001;
          else if (p === 'sub') bits32 = 0x00000001;
          else if (p === 'neg1') bits32 = 0xffffffff;
          render();
        });
      });
      body.querySelector<HTMLInputElement>('[data-bit-a]')?.addEventListener('input', (e) => {
        bitA = Math.max(0, Math.min(255, Number((e.target as HTMLInputElement).value) || 0));
        render();
      });
      body.querySelector<HTMLInputElement>('[data-bit-b]')?.addEventListener('input', (e) => {
        bitB = Math.max(0, Math.min(255, Number((e.target as HTMLInputElement).value) || 0));
        render();
      });
      body.querySelector<HTMLInputElement>('[data-bit-sh]')?.addEventListener('input', (e) => {
        bitShift = Math.max(0, Math.min(7, Number((e.target as HTMLInputElement).value) || 0));
        render();
      });
    } else if (activeLab === 'layout') {
      const res = computeStructLayout(fields, layoutRule);
      const byteCells: Array<{ label: string; color: string; pad?: boolean }> = [];
      res.fields.forEach((f, idx) => {
        for (let i = 0; i < f.paddingBefore; i++) byteCells.push({ label: 'pad', color: '', pad: true });
        const col = FIELD_COLORS[idx % FIELD_COLORS.length];
        for (let i = 0; i < f.size; i++) byteCells.push({ label: i === 0 ? f.name.slice(0, 6) : '', color: col });
      });
      for (let i = 0; i < res.trailingPadding; i++) byteCells.push({ label: 'pad', color: '', pad: true });

      body.innerHTML = `
        <div class="taro-card study-editor-section">
          <div class="study-editor-head" style="margin-bottom:8px">
            <div class="study-section-label" style="margin:0">Struct Memory &amp; Buffer Alignment Visualiser</div>
            <div class="study-seg-group">
              <button type="button" class="study-seg-btn${layoutRule === 'cpp' ? ' is-active' : ''}" data-rule="cpp">C/C++ Natural</button>
              <button type="button" class="study-seg-btn${layoutRule === 'std140' ? ' is-active' : ''}" data-rule="std140">GLSL std140</button>
              <button type="button" class="study-seg-btn${layoutRule === 'std430' ? ' is-active' : ''}" data-rule="std430">Vulkan std430</button>
            </div>
          </div>
          <div class="study-btn-group" style="margin-bottom:10px">
            <button type="button" class="taro-btn" data-preset-layout="ubo">Vulkan Light UBO</button>
            <button type="button" class="taro-btn" data-preset-layout="cpp">C++ Padding Trap</button>
            <button type="button" class="taro-btn" data-preset-layout="ssbo">Particle SSBO</button>
            <button type="button" class="taro-btn taro-btn-primary" data-opt-layout>Auto-optimise order</button>
          </div>
          <div class="study-stat-row" style="margin-bottom:10px">
            <div class="study-stat-box"><div class="study-stat-num">${res.totalSize} B</div><div class="study-stat-label">Total size</div></div>
            <div class="study-stat-box"><div class="study-stat-num">${res.structAlign} B</div><div class="study-stat-label">Struct alignment</div></div>
            <div class="study-stat-box"><div class="study-stat-num">${res.wastedBytes} B</div><div class="study-stat-label">Padding (${res.totalSize ? Math.round((res.wastedBytes / res.totalSize) * 100) : 0}%)</div></div>
          </div>
          <div class="study-byte-map" title="16 bytes per row (one vec4 / UBO slot)">
            ${byteCells
              .slice(0, 256)
              .map(
                (c, i) =>
                  `<div class="study-byte-cell${c.pad ? ' is-pad' : ''}" style="${c.color ? `background:${c.color}22;border-color:${c.color}` : ''}" title="Byte ${i}${c.pad ? ' (padding)' : ''}">${escapeHtml(c.label || String(i))}</div>`
              )
              .join('')}
          </div>
          <div class="study-manage-list" style="margin-top:10px">
            ${res.fields
              .map(
                (f, i) => `<div class="study-manage-row">
                  <span class="study-color-dot" style="background:${FIELD_COLORS[i % FIELD_COLORS.length]};width:10px;height:10px"></span>
                  <strong>${escapeHtml(f.name)}</strong>
                  <span class="study-badge">${escapeHtml(f.type)}</span>
                  <span class="taro-muted">offset ${f.offset} · size ${f.size} · align ${f.align}${f.paddingBefore ? ` (+${f.paddingBefore}B pad before)` : ''}</span>
                  <button type="button" class="taro-btn study-danger-btn" data-rm-field="${i}">Remove</button>
                </div>`
              )
              .join('')}
          </div>
          <div class="study-manage-row" style="margin-top:10px">
            <input type="text" class="taro-input" placeholder="Field name" value="${escapeHtml(newFieldName)}" data-new-fname />
            <select class="taro-input" data-new-ftype>
              ${Object.keys(TYPE_SPECS)
                .map((t) => `<option value="${escapeHtml(t)}" ${newFieldType === t ? 'selected' : ''}>${escapeHtml(t)}</option>`)
                .join('')}
            </select>
            <button type="button" class="taro-btn taro-btn-primary" data-add-field>+ Add field</button>
          </div>
        </div>
      `;

      body.querySelectorAll<HTMLButtonElement>('[data-rule]').forEach((b) => {
        b.addEventListener('click', () => {
          layoutRule = b.dataset.rule as LayoutRule;
          render();
        });
      });
      body.querySelectorAll<HTMLButtonElement>('[data-preset-layout]').forEach((b) => {
        b.addEventListener('click', () => {
          const p = b.dataset.presetLayout;
          if (p === 'ubo') {
            layoutRule = 'std140';
            fields = [
              { name: 'intensity', type: 'int32 / float' },
              { name: 'color', type: 'vec3' },
              { name: 'range', type: 'int32 / float' },
            ];
          } else if (p === 'cpp') {
            layoutRule = 'cpp';
            fields = [
              { name: 'flagA', type: 'bool' },
              { name: 'id', type: 'int64 / double' },
              { name: 'flagB', type: 'bool' },
              { name: 'count', type: 'int32 / float' },
            ];
          } else {
            layoutRule = 'std430';
            fields = [
              { name: 'pos', type: 'vec3' },
              { name: 'life', type: 'int32 / float' },
              { name: 'vel', type: 'vec3' },
              { name: 'mass', type: 'int32 / float' },
            ];
          }
          render();
        });
      });
      body.querySelector('[data-opt-layout]')?.addEventListener('click', () => {
        fields = [...fields].sort((a, b) => {
          const alA = TYPE_SPECS[a.type]?.[layoutRule]?.[1] || 4;
          const alB = TYPE_SPECS[b.type]?.[layoutRule]?.[1] || 4;
          return alB - alA;
        });
        render();
      });
      body.querySelectorAll<HTMLButtonElement>('[data-rm-field]').forEach((b) => {
        b.addEventListener('click', () => {
          fields.splice(Number(b.dataset.rmField), 1);
          render();
        });
      });
      body.querySelector<HTMLInputElement>('[data-new-fname]')?.addEventListener('input', (e) => {
        newFieldName = (e.target as HTMLInputElement).value;
      });
      body.querySelector<HTMLSelectElement>('[data-new-ftype]')?.addEventListener('change', (e) => {
        newFieldType = (e.target as HTMLSelectElement).value;
      });
      body.querySelector('[data-add-field]')?.addEventListener('click', () => {
        fields.push({ name: newFieldName.trim() || `field_${fields.length + 1}`, type: newFieldType });
        render();
      });
    } else if (activeLab === 'graphics') {
      const { svg, matrixRows } = projectCubeSvg(yaw, pitch, fov, gfxApi);
      const stage = PIPELINE_STAGES.find((s) => s.id === selectedStageId) || PIPELINE_STAGES[0];
      const dot = vecA[0] * vecB[0] + vecA[1] * vecB[1] + vecA[2] * vecB[2];
      const cross = [
        vecA[1] * vecB[2] - vecA[2] * vecB[1],
        vecA[2] * vecB[0] - vecA[0] * vecB[2],
        vecA[0] * vecB[1] - vecA[1] * vecB[0],
      ];
      const lenA = Math.hypot(vecA[0], vecA[1], vecA[2]);
      const lenB = Math.hypot(vecB[0], vecB[1], vecB[2]);
      const angleDeg =
        lenA > 0 && lenB > 0
          ? ((Math.acos(Math.max(-1, Math.min(1, dot / (lenA * lenB)))) * 180) / Math.PI).toFixed(1)
          : '0.0';

      body.innerHTML = `
        <div class="taro-card study-editor-section">
          <div class="study-editor-head" style="margin-bottom:8px">
            <div class="study-section-label" style="margin:0">Projection &amp; Coordinate Space Lab</div>
            <div class="study-seg-group">
              <button type="button" class="study-seg-btn${gfxApi === 'opengl' ? ' is-active' : ''}" data-gfx-api="opengl">OpenGL</button>
              <button type="button" class="study-seg-btn${gfxApi === 'vulkan' ? ' is-active' : ''}" data-gfx-api="vulkan">Vulkan / DX</button>
            </div>
          </div>
          <div class="study-gfx-grid">
            <div>${svg}</div>
            <div>
              <label class="study-field"><span>Yaw: ${yaw}°</span><input type="range" min="-180" max="180" value="${yaw}" data-sl-yaw /></label>
              <label class="study-field"><span>Pitch: ${pitch}°</span><input type="range" min="-85" max="85" value="${pitch}" data-sl-pitch /></label>
              <label class="study-field"><span>FOV: ${fov}°</span><input type="range" min="25" max="110" value="${fov}" data-sl-fov /></label>
              <div class="study-matrix-box">
                <div class="taro-muted" style="font-size:11px;margin-bottom:4px">Perspective Matrix (row-major view)</div>
                ${matrixRows.map((r) => `<div class="study-matrix-row">${r.map((v) => `<span>${v}</span>`).join('')}</div>`).join('')}
              </div>
            </div>
          </div>
        </div>

        <div class="taro-card study-editor-section" style="margin-top:12px">
          <div class="study-section-label">3D Vector Maths (Dot, Cross, Angle)</div>
          <div class="study-form-grid">
            <div class="study-vec-row">
              <strong>A:</strong>
              ${[0, 1, 2].map((i) => `<input type="number" step="0.5" class="taro-input study-vec-inp" value="${vecA[i]}" data-va="${i}" />`).join('')}
            </div>
            <div class="study-vec-row">
              <strong>B:</strong>
              ${[0, 1, 2].map((i) => `<input type="number" step="0.5" class="taro-input study-vec-inp" value="${vecB[i]}" data-vb="${i}" />`).join('')}
            </div>
          </div>
          <div class="study-bitwise-table" style="margin-top:8px">
            <div><code>A · B = ${dot.toFixed(2)}</code> (${dot > 0 ? 'same hemisphere' : dot < 0 ? 'opposite hemisphere' : 'perpendicular'})</div>
            <div><code>A × B = (${cross.map((n) => n.toFixed(2)).join(', ')})</code></div>
            <div><code>|A| = ${lenA.toFixed(3)} · |B| = ${lenB.toFixed(3)} · Angle = ${angleDeg}°</code></div>
          </div>
        </div>

        <div class="taro-card study-editor-section" style="margin-top:12px">
          <div class="study-section-label">Interactive GPU Graphics Pipeline Reference</div>
          <div class="study-pipeline-strip">
            ${PIPELINE_STAGES.map(
              (s) =>
                `<button type="button" class="study-stage-pill${s.id === stage.id ? ' is-active' : ''}${s.kind === 'Programmable' ? ' is-prog' : ''}" data-stage="${s.id}">${escapeHtml(s.name)}</button>`
            ).join('')}
          </div>
          <div class="study-stage-detail">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
              <strong>${escapeHtml(stage.name)}</strong>
              <span class="study-badge ${stage.kind === 'Programmable' ? 'is-good' : ''}">${stage.kind}</span>
            </div>
            <p>${escapeHtml(stage.summary)}</p>
            <p class="taro-muted" style="margin-top:6px"><strong>Vulkan:</strong> ${escapeHtml(stage.vulkanNote)}</p>
            <p class="taro-muted" style="margin-top:4px"><strong>OpenGL:</strong> ${escapeHtml(stage.openglNote)}</p>
          </div>
        </div>
      `;

      body.querySelectorAll<HTMLButtonElement>('[data-gfx-api]').forEach((b) => {
        b.addEventListener('click', () => {
          gfxApi = b.dataset.gfxApi === 'opengl' ? 'opengl' : 'vulkan';
          render();
        });
      });
      body.querySelector<HTMLInputElement>('[data-sl-yaw]')?.addEventListener('input', (e) => {
        yaw = Number((e.target as HTMLInputElement).value);
        render();
      });
      body.querySelector<HTMLInputElement>('[data-sl-pitch]')?.addEventListener('input', (e) => {
        pitch = Number((e.target as HTMLInputElement).value);
        render();
      });
      body.querySelector<HTMLInputElement>('[data-sl-fov]')?.addEventListener('input', (e) => {
        fov = Number((e.target as HTMLInputElement).value);
        render();
      });
      body.querySelectorAll<HTMLInputElement>('[data-va]').forEach((inp) => {
        inp.addEventListener('input', () => {
          vecA[Number(inp.dataset.va)] = Number(inp.value) || 0;
          render();
        });
      });
      body.querySelectorAll<HTMLInputElement>('[data-vb]').forEach((inp) => {
        inp.addEventListener('input', () => {
          vecB[Number(inp.dataset.vb)] = Number(inp.value) || 0;
          render();
        });
      });
      body.querySelectorAll<HTMLButtonElement>('[data-stage]').forEach((b) => {
        b.addEventListener('click', () => {
          selectedStageId = b.dataset.stage || 'vs';
          render();
        });
      });
    } else if (activeLab === 'shader') {
      renderShaderPlayground(body);
    } else if (activeLab === 'vulkan') {
      renderVulkanBarrierLab(body);
    } else if (activeLab === 'cache') {
      renderCacheLocalityLab(body);
    } else if (activeLab === 'memory') {
      renderMemoryOwnershipLab(body);
    } else if (activeLab === 'concurrency') {
      renderConcurrencyLab(body);
    } else if (activeLab === 'htmlcss') {
      renderHtmlCssLab(body);
    } else if (activeLab === 'sql') {
      renderSqlLab(body);
    } else if (activeLab === 'asm') {
      renderAssemblyLab(body);
    } else if (activeLab === 'git') {
      renderGitLab(body);
    } else if (activeLab === 'regex') {
      renderRegexLab(body);
    } else if (activeLab === 'ref') {
      renderEngineeringReference(body);
    } else {
      const challenge = JS_CHALLENGES.find((c) => c.id === activeChallengeId) || JS_CHALLENGES[0];
      body.innerHTML = `
        <div class="taro-card study-editor-section">
          <div class="study-editor-head" style="margin-bottom:8px">
            <div class="study-section-label" style="margin:0">Offline JS / TypeScript Sandbox</div>
            <select class="taro-input study-select" data-js-pick>
              ${JS_CHALLENGES.map((c) => `<option value="${c.id}" ${c.id === challenge.id ? 'selected' : ''}>${escapeHtml(c.title)}</option>`).join('')}
            </select>
          </div>
          <div data-js-editor></div>
          <div class="study-row-end" style="margin-top:8px">
            <button type="button" class="taro-btn" data-js-reset>Reset</button>
            <button type="button" class="taro-btn taro-btn-primary" data-js-run>Run tests</button>
          </div>
          ${
            jsLogs.length > 0
              ? `<div class="study-stepper-out" style="margin-top:8px"><strong>console.log:</strong><pre style="margin:4px 0 0">${escapeHtml(jsLogs.join('\n'))}</pre></div>`
              : ''
          }
          ${
            jsResults
              ? `<div class="study-manage-list" style="margin-top:10px">
                  ${jsResults
                    .map(
                      (r) => `<div class="study-manage-row">
                        <span class="study-badge ${r.ok ? 'is-good' : 'is-danger'}">${r.ok ? 'PASS' : 'FAIL'}</span>
                        <code>${escapeHtml(r.label)}</code>
                        <span class="taro-muted">${escapeHtml(r.detail)}</span>
                      </div>`
                    )
                    .join('')}
                </div>`
              : ''
          }
        </div>
      `;

      mountCodeEditor(body.querySelector<HTMLElement>('[data-js-editor]')!, {
        value: jsCode,
        lang: 'ts',
        minHeightPx: 168,
        onChange: (next) => {
          jsCode = next;
        },
      });

      body.querySelector<HTMLSelectElement>('[data-js-pick]')?.addEventListener('change', (e) => {
        activeChallengeId = (e.target as HTMLSelectElement).value;
        const found = JS_CHALLENGES.find((c) => c.id === activeChallengeId) || JS_CHALLENGES[0];
        jsCode = found.starter;
        jsResults = null;
        jsLogs = [];
        render();
      });
      body.querySelector('[data-js-reset]')?.addEventListener('click', () => {
        jsCode = challenge.starter;
        jsResults = null;
        jsLogs = [];
        render();
      });
      body.querySelector('[data-js-run]')?.addEventListener('click', () => {
        jsLogs = [];
        const pushLog = (prefix: string, args: unknown[]) => {
          if (jsLogs.length >= 25) return;
          const line = args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ');
          jsLogs.push(prefix ? `${prefix}${line}` : line);
        };
        const mockConsole = {
          log: (...args: unknown[]) => pushLog('', args),
          warn: (...args: unknown[]) => pushLog('[warn] ', args),
          error: (...args: unknown[]) => pushLog('[error] ', args),
        };
        try {
          const compiled = stripSimpleTypeScript(jsCode);
          // eslint-disable-next-line no-new-func
          const fn = new Function('console', `${compiled}\nreturn typeof solve === 'function' ? solve : null;`)(mockConsole);
          if (typeof fn !== 'function') {
            jsResults = [{ label: 'Entry point', ok: false, detail: 'Define function solve(...).' }];
          } else {
            jsResults = challenge.tests.map((t) => {
              try {
                const got = fn(...t.args);
                const ok = JSON.stringify(got) === JSON.stringify(t.expected);
                return { label: t.label, ok, detail: ok ? 'Matched' : `Got ${JSON.stringify(got)}` };
              } catch (err: any) {
                return { label: t.label, ok: false, detail: String(err?.message || err) };
              }
            });
          }
        } catch (err: any) {
          jsResults = [{ label: 'Syntax / Runtime error', ok: false, detail: String(err?.message || err) }];
        }
        render();
      });
    }
  };

  render();
}
