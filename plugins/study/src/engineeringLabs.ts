import { escapeHtml } from './rich';
import { mountCodeEditor } from './codeEditor';

// ===== 1. Vulkan Synchronisation & Barrier Simulator =====

export interface VulkanBarrierInput {
  srcStage: string;
  srcAccess: string;
  dstStage: string;
  dstAccess: string;
  oldLayout?: string;
  newLayout?: string;
}

export interface VulkanValidationResult {
  ok: boolean;
  optimal: boolean;
  diagnostics: Array<{ level: 'error' | 'warn' | 'ok'; message: string }>;
}

export interface VulkanScenario {
  id: string;
  title: string;
  description: string;
  isImage: boolean;
  expected: {
    srcStage: string[];
    srcAccess: string[];
    dstStage: string[];
    dstAccess: string[];
    oldLayout?: string;
    newLayout?: string;
  };
}

export const VULKAN_SCENARIOS: VulkanScenario[] = [
  {
    id: 'upload_to_sample',
    title: 'Staging Upload -> Fragment Texture Sample',
    description: 'You just ran vkCmdCopyBufferToImage on a texture and now want to sample it in a Fragment Shader.',
    isImage: true,
    expected: {
      srcStage: ['TRANSFER'],
      srcAccess: ['TRANSFER_WRITE'],
      dstStage: ['FRAGMENT_SHADER'],
      dstAccess: ['SHADER_SAMPLED_READ', 'SHADER_READ'],
      oldLayout: 'TRANSFER_DST_OPTIMAL',
      newLayout: 'SHADER_READ_ONLY_OPTIMAL',
    },
  },
  {
    id: 'compute_to_vertex',
    title: 'Compute SSBO Write -> Vertex Shader Read',
    description: 'A compute shader updated particle positions in an SSBO; the vertex shader will read them next.',
    isImage: false,
    expected: {
      srcStage: ['COMPUTE_SHADER'],
      srcAccess: ['SHADER_STORAGE_WRITE', 'SHADER_WRITE'],
      dstStage: ['VERTEX_SHADER', 'VERTEX_INPUT'],
      dstAccess: ['SHADER_STORAGE_READ', 'SHADER_READ'],
    },
  },
  {
    id: 'color_to_present',
    title: 'Colour Attachment Write -> Swapchain Present',
    description: 'Finished rendering to the swapchain image and need to transition it for vkQueuePresentKHR.',
    isImage: true,
    expected: {
      srcStage: ['COLOR_ATTACHMENT_OUTPUT'],
      srcAccess: ['COLOR_ATTACHMENT_WRITE'],
      dstStage: ['BOTTOM_OF_PIPE', 'NONE'],
      dstAccess: ['NONE'],
      oldLayout: 'COLOR_ATTACHMENT_OPTIMAL',
      newLayout: 'PRESENT_SRC_KHR',
    },
  },
  {
    id: 'depth_to_sample',
    title: 'Shadow Map Depth Write -> Fragment Depth Sample',
    description: 'Shadow pass wrote a depth map; the main lighting pass will sample it in the fragment shader.',
    isImage: true,
    expected: {
      srcStage: ['LATE_FRAGMENT_TESTS', 'EARLY_FRAGMENT_TESTS'],
      srcAccess: ['DEPTH_STENCIL_ATTACHMENT_WRITE'],
      dstStage: ['FRAGMENT_SHADER'],
      dstAccess: ['SHADER_SAMPLED_READ', 'SHADER_READ'],
      oldLayout: 'DEPTH_STENCIL_ATTACHMENT_OPTIMAL',
      newLayout: 'DEPTH_STENCIL_READ_ONLY_OPTIMAL',
    },
  },
];

const VK_STAGES = [
  'NONE',
  'TRANSFER',
  'COMPUTE_SHADER',
  'VERTEX_INPUT',
  'VERTEX_SHADER',
  'EARLY_FRAGMENT_TESTS',
  'FRAGMENT_SHADER',
  'LATE_FRAGMENT_TESTS',
  'COLOR_ATTACHMENT_OUTPUT',
  'BOTTOM_OF_PIPE',
  'ALL_COMMANDS',
];

const VK_ACCESS = [
  'NONE',
  'TRANSFER_WRITE',
  'SHADER_READ',
  'SHADER_WRITE',
  'SHADER_SAMPLED_READ',
  'SHADER_STORAGE_READ',
  'SHADER_STORAGE_WRITE',
  'COLOR_ATTACHMENT_WRITE',
  'DEPTH_STENCIL_ATTACHMENT_WRITE',
  'MEMORY_READ',
  'MEMORY_WRITE',
];

const VK_LAYOUTS = [
  'UNDEFINED',
  'TRANSFER_DST_OPTIMAL',
  'SHADER_READ_ONLY_OPTIMAL',
  'COLOR_ATTACHMENT_OPTIMAL',
  'DEPTH_STENCIL_ATTACHMENT_OPTIMAL',
  'DEPTH_STENCIL_READ_ONLY_OPTIMAL',
  'PRESENT_SRC_KHR',
  'GENERAL',
];

export function validateVulkanBarrier(
  scenarioId: string,
  barrier: VulkanBarrierInput
): VulkanValidationResult {
  const sc = VULKAN_SCENARIOS.find((s) => s.id === scenarioId) || VULKAN_SCENARIOS[0];
  const diagnostics: VulkanValidationResult['diagnostics'] = [];
  let hasError = false;
  let hasWarn = false;

  if (barrier.srcStage === 'ALL_COMMANDS' || barrier.dstStage === 'ALL_COMMANDS') {
    hasWarn = true;
    diagnostics.push({
      level: 'warn',
      message: 'ALL_COMMANDS causes a full GPU pipeline bubble; narrow the stage mask for better overlap.',
    });
  } else {
    if (!sc.expected.srcStage.includes(barrier.srcStage)) {
      hasError = true;
      diagnostics.push({
        level: 'error',
        message: `RAW hazard: srcStage "${barrier.srcStage}" does not wait for the producer (${sc.expected.srcStage.join(' or ')}).`,
      });
    }
    if (!sc.expected.dstStage.includes(barrier.dstStage)) {
      hasError = true;
      diagnostics.push({
        level: 'error',
        message: `Sync gap: dstStage "${barrier.dstStage}" does not block the consumer (${sc.expected.dstStage.join(' or ')}).`,
      });
    }
  }

  if (barrier.srcAccess === 'MEMORY_WRITE' || barrier.dstAccess === 'MEMORY_READ') {
    hasWarn = true;
    diagnostics.push({
      level: 'warn',
      message: 'Generic MEMORY_READ/WRITE flushes more caches than necessary; prefer specific access flags.',
    });
  } else {
    if (!sc.expected.srcAccess.includes(barrier.srcAccess)) {
      hasError = true;
      diagnostics.push({
        level: 'error',
        message: `Cache availability missing: srcAccess should be ${sc.expected.srcAccess.join(' or ')}.`,
      });
    }
    if (!sc.expected.dstAccess.includes(barrier.dstAccess)) {
      hasError = true;
      diagnostics.push({
        level: 'error',
        message: `Cache visibility missing: dstAccess should be ${sc.expected.dstAccess.join(' or ')}.`,
      });
    }
  }

  if (sc.isImage) {
    if (barrier.oldLayout !== sc.expected.oldLayout) {
      hasError = true;
      diagnostics.push({
        level: 'error',
        message: `Image layout mismatch: oldLayout should be ${sc.expected.oldLayout} (got ${barrier.oldLayout || 'none'}).`,
      });
    }
    if (barrier.newLayout !== sc.expected.newLayout) {
      hasError = true;
      diagnostics.push({
        level: 'error',
        message: `Image layout mismatch: newLayout should be ${sc.expected.newLayout} (got ${barrier.newLayout || 'none'}).`,
      });
    }
  }

  if (!hasError && !hasWarn) {
    diagnostics.push({
      level: 'ok',
      message: '0 Validation Hazards · Optimal barrier! Producer caches are flushed and consumer stage is properly synchronised.',
    });
  } else if (!hasError) {
    diagnostics.push({
      level: 'ok',
      message: 'Valid synchronisation (no data race), though the scope can be tightened for higher GPU occupancy.',
    });
  }

  return { ok: !hasError, optimal: !hasError && !hasWarn, diagnostics };
}

// ===== 2. L1 Cache Line & AoS vs SoA Simulator =====

export interface CacheSimResult {
  entityCount: number;
  aosTotalBytes: number;
  soaTotalBytes: number;
  aosCacheLines: number;
  soaCacheLines: number;
  aosUsefulPct: number;
  soaUsefulPct: number;
  bandwidthRatio: number;
}

export function simulateCacheAccess(
  entityCount: number,
  structStrideBytes: number,
  hotFieldBytes: number,
  cacheLineBytes = 64
): CacheSimResult {
  const n = Math.max(1, Math.round(entityCount));
  const stride = Math.max(hotFieldBytes, Math.round(structStrideBytes));
  const hot = Math.max(1, Math.round(hotFieldBytes));
  const aosTotalBytes = n * stride;
  const soaTotalBytes = n * hot;
  const aosCacheLines = Math.ceil(aosTotalBytes / cacheLineBytes);
  const soaCacheLines = Math.ceil(soaTotalBytes / cacheLineBytes);
  const aosUsefulPct = Math.min(100, Math.round((soaTotalBytes / (aosCacheLines * cacheLineBytes)) * 100));
  const soaUsefulPct = Math.min(100, Math.round((soaTotalBytes / (soaCacheLines * cacheLineBytes)) * 100));
  const bandwidthRatio = Math.round((aosCacheLines / Math.max(1, soaCacheLines)) * 10) / 10;
  return {
    entityCount: n,
    aosTotalBytes,
    soaTotalBytes,
    aosCacheLines,
    soaCacheLines,
    aosUsefulPct,
    soaUsefulPct,
    bandwidthRatio,
  };
}

// ===== 3. WebGL2 Live GLSL Fragment Shader Playground =====

const SHADER_PRESETS: Array<{ id: string; title: string; frag: string }> = [
  {
    id: 'sdf',
    title: 'SDF Circle & Grid',
    frag: `precision highp float;
uniform vec2 u_resolution;
uniform float u_time;
uniform vec2 u_mouse;

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / u_resolution.y;
  float pulse = 0.26 + 0.04 * sin(u_time * 2.5);
  float d = length(uv) - pulse;
  vec3 col = mix(vec3(0.12, 0.14, 0.22), vec3(0.54, 0.32, 0.97), smoothstep(0.01, -0.01, d));
  float ring = smoothstep(0.012, 0.0, abs(d - 0.06));
  col += ring * vec3(0.18, 0.85, 0.62);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'phong',
    title: 'Blinn-Phong Lit Sphere',
    frag: `precision highp float;
uniform vec2 u_resolution;
uniform float u_time;

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / u_resolution.y;
  float r = 0.36;
  float len2 = dot(uv, uv);
  if (len2 > r * r) {
    gl_FragColor = vec4(0.08, 0.09, 0.13, 1.0);
    return;
  }
  vec3 N = normalize(vec3(uv, sqrt(r * r - len2)));
  vec3 L = normalize(vec3(cos(u_time), 0.6, sin(u_time) + 1.2));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), 48.0);
  vec3 col = vec3(0.18, 0.58, 0.96) * (0.14 + 0.86 * diff) + vec3(1.0) * spec * 0.7;
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'fresnel',
    title: 'PBR Fresnel Rim',
    frag: `precision highp float;
uniform vec2 u_resolution;
uniform float u_time;

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / u_resolution.y;
  float r = 0.36;
  float len2 = dot(uv, uv);
  if (len2 > r * r) {
    gl_FragColor = vec4(0.06, 0.07, 0.10, 1.0);
    return;
  }
  vec3 N = normalize(vec3(uv, sqrt(r * r - len2)));
  vec3 V = vec3(0.0, 0.0, 1.0);
  float ndotv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndotv, 4.0);
  vec3 base = mix(vec3(0.12, 0.10, 0.24), vec3(0.12, 0.75, 0.55), 0.5 + 0.5 * sin(u_time + N.y * 3.0));
  vec3 col = base + vec3(0.95, 0.75, 0.25) * fresnel;
  gl_FragColor = vec4(col, 1.0);
}`,
  },
];

let activeShaderRaf = 0;

export function stopShaderPlaygroundLoop() {
  if (activeShaderRaf) {
    cancelAnimationFrame(activeShaderRaf);
    activeShaderRaf = 0;
  }
}

export function renderShaderPlayground(mount: HTMLElement) {
  stopShaderPlaygroundLoop();
  let presetId = SHADER_PRESETS[0].id;
  let fragCode = SHADER_PRESETS[0].frag;
  let errorLog = '';
  let mouseX = 0.5;
  let mouseY = 0.5;

  const paint = () => {
    stopShaderPlaygroundLoop();
    mount.innerHTML = `
      <div class="taro-card study-editor-section">
        <div class="study-editor-head" style="margin-bottom:8px">
          <div class="study-section-label" style="margin:0">Live GLSL Fragment Shader Playground (WebGL)</div>
          <select class="taro-input study-select" data-sh-preset>
            ${SHADER_PRESETS.map((p) => `<option value="${p.id}" ${p.id === presetId ? 'selected' : ''}>${escapeHtml(p.title)}</option>`).join('')}
          </select>
        </div>
        <div class="study-gfx-grid">
          <div>
            <canvas width="320" height="220" class="study-shader-canvas" data-sh-canvas></canvas>
            <div class="taro-muted" style="font-size:11px;margin-top:4px">Uniforms: <code>u_time</code>, <code>u_resolution</code>, <code>u_mouse</code></div>
          </div>
          <div>
            <div data-sh-editor></div>
            <div class="study-row-end" style="margin-top:6px">
              <button type="button" class="taro-btn taro-btn-primary" data-sh-run>Compile &amp; Run</button>
            </div>
          </div>
        </div>
        ${errorLog ? `<div class="study-error-box" style="margin-top:8px"><code>${escapeHtml(errorLog)}</code></div>` : ''}
      </div>
    `;

    const shEdHost = mount.querySelector<HTMLElement>('[data-sh-editor]')!;
    const editorApi = mountCodeEditor(shEdHost, {
      value: fragCode,
      lang: 'glsl',
      minHeightPx: 200,
      onChange: (next) => {
        fragCode = next;
      },
    });

    mount.querySelector<HTMLSelectElement>('[data-sh-preset]')?.addEventListener('change', (e) => {
      presetId = (e.target as HTMLSelectElement).value;
      const found = SHADER_PRESETS.find((p) => p.id === presetId) || SHADER_PRESETS[0];
      fragCode = found.frag;
      errorLog = '';
      paint();
    });
    mount.querySelector('[data-sh-run]')?.addEventListener('click', () => {
      errorLog = '';
      paint();
    });

    const canvas = mount.querySelector<HTMLCanvasElement>('[data-sh-canvas]');
    if (!canvas) return;
    canvas.addEventListener('pointermove', (ev) => {
      const r = canvas.getBoundingClientRect();
      mouseX = (ev.clientX - r.left) / Math.max(1, r.width);
      mouseY = 1 - (ev.clientY - r.top) / Math.max(1, r.height);
    });

    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      errorLog = 'WebGL is unavailable in this browser context.';
      return;
    }

    const vsSrc = `attribute vec2 a_pos; void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        errorLog = gl.getShaderInfoLog(sh) || 'Shader compile error';
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fragCode);
    if (!vs || !fs) {
      const lineMatch = errorLog.match(/ERROR:\s*\d+:(\d+)/i);
      if (lineMatch) editorApi.setErrorLine(Number(lineMatch[1]));
      const errBox = document.createElement('div');
      errBox.className = 'study-error-box';
      errBox.style.marginTop = '8px';
      errBox.innerHTML = `<code>${escapeHtml(errorLog)}</code>`;
      mount.querySelector('.taro-card')?.appendChild(errBox);
      return;
    }

    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      errorLog = gl.getProgramInfoLog(prog) || 'Program link error';
      return;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    gl.useProgram(prog);
    const uRes = gl.getUniformLocation(prog, 'u_resolution');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uMouse = gl.getUniformLocation(prog, 'u_mouse');
    const startMs = performance.now();

    const frame = () => {
      if (!canvas.isConnected) {
        stopShaderPlaygroundLoop();
        return;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (uRes) gl.uniform2f(uRes, canvas.width, canvas.height);
      if (uTime) gl.uniform1f(uTime, (performance.now() - startMs) / 1000);
      if (uMouse) gl.uniform2f(uMouse, mouseX, mouseY);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      activeShaderRaf = requestAnimationFrame(frame);
    };
    activeShaderRaf = requestAnimationFrame(frame);
  };

  paint();
}

export function renderVulkanBarrierLab(mount: HTMLElement) {
  let scenarioId = VULKAN_SCENARIOS[0].id;
  let barrier: VulkanBarrierInput = {
    srcStage: 'TRANSFER',
    srcAccess: 'TRANSFER_WRITE',
    dstStage: 'FRAGMENT_SHADER',
    dstAccess: 'SHADER_SAMPLED_READ',
    oldLayout: 'TRANSFER_DST_OPTIMAL',
    newLayout: 'SHADER_READ_ONLY_OPTIMAL',
  };

  const paint = () => {
    const sc = VULKAN_SCENARIOS.find((s) => s.id === scenarioId) || VULKAN_SCENARIOS[0];
    const res = validateVulkanBarrier(scenarioId, barrier);

    mount.innerHTML = `
      <div class="taro-card study-editor-section">
        <div class="study-editor-head" style="margin-bottom:8px">
          <div class="study-section-label" style="margin:0">Vulkan Synchronisation &amp; Barrier Simulator</div>
          <select class="taro-input study-select" data-vk-sc>
            ${VULKAN_SCENARIOS.map((s) => `<option value="${s.id}" ${s.id === sc.id ? 'selected' : ''}>${escapeHtml(s.title)}</option>`).join('')}
          </select>
        </div>
        <p class="taro-muted">${escapeHtml(sc.description)}</p>
        <div class="study-form-grid" style="margin-top:10px">
          <label class="study-field"><span>srcStageMask</span><select class="taro-input" data-vk-f="srcStage">${VK_STAGES.map((v) => `<option value="${v}" ${barrier.srcStage === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label class="study-field"><span>srcAccessMask</span><select class="taro-input" data-vk-f="srcAccess">${VK_ACCESS.map((v) => `<option value="${v}" ${barrier.srcAccess === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label class="study-field"><span>dstStageMask</span><select class="taro-input" data-vk-f="dstStage">${VK_STAGES.map((v) => `<option value="${v}" ${barrier.dstStage === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label class="study-field"><span>dstAccessMask</span><select class="taro-input" data-vk-f="dstAccess">${VK_ACCESS.map((v) => `<option value="${v}" ${barrier.dstAccess === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          ${
            sc.isImage
              ? `<label class="study-field"><span>oldLayout</span><select class="taro-input" data-vk-f="oldLayout">${VK_LAYOUTS.map((v) => `<option value="${v}" ${barrier.oldLayout === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
                 <label class="study-field"><span>newLayout</span><select class="taro-input" data-vk-f="newLayout">${VK_LAYOUTS.map((v) => `<option value="${v}" ${barrier.newLayout === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`
              : ''
          }
        </div>
        <div class="study-manage-list" style="margin-top:12px">
          ${res.diagnostics
            .map(
              (d) => `<div class="${d.level === 'ok' ? 'study-valid-box' : d.level === 'warn' ? 'study-hint-box' : 'study-error-box'}">
                <strong>${d.level === 'ok' ? 'VALID' : d.level === 'warn' ? 'PERF' : 'HAZARD'}:</strong> ${escapeHtml(d.message)}
              </div>`
            )
            .join('')}
        </div>
      </div>
    `;

    mount.querySelector<HTMLSelectElement>('[data-vk-sc]')?.addEventListener('change', (e) => {
      scenarioId = (e.target as HTMLSelectElement).value;
      barrier = {
        srcStage: 'NONE',
        srcAccess: 'NONE',
        dstStage: 'NONE',
        dstAccess: 'NONE',
        oldLayout: 'UNDEFINED',
        newLayout: 'GENERAL',
      };
      paint();
    });
    mount.querySelectorAll<HTMLSelectElement>('[data-vk-f]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const key = sel.dataset.vkF as keyof VulkanBarrierInput;
        barrier = { ...barrier, [key]: sel.value };
        paint();
      });
    });
  };

  paint();
}

export function renderCacheLocalityLab(mount: HTMLElement) {
  let count = 64;
  let stride = 64;
  let hotBytes = 12; // e.g. vec3 position

  const paint = () => {
    const sim = simulateCacheAccess(count, stride, hotBytes, 64);
    const visualLines = Math.min(8, sim.aosCacheLines);

    mount.innerHTML = `
      <div class="taro-card study-editor-section">
        <div class="study-section-label">L1 Cache Line &amp; AoS vs SoA Visualiser (64-byte lines)</div>
        <p class="taro-muted">Compare iterating a hot field (e.g. <code>vec3 pos</code>, 12B) inside a large struct (AoS) vs a tightly packed contiguous array (SoA).</p>
        <div class="study-form-grid" style="margin-top:8px">
          <label class="study-field"><span>Entities: ${count}</span><input type="range" min="16" max="512" step="16" value="${count}" data-c-n /></label>
          <label class="study-field"><span>Struct stride: ${stride} B</span><input type="range" min="16" max="128" step="8" value="${stride}" data-c-s /></label>
          <label class="study-field"><span>Hot field size: ${hotBytes} B</span><input type="range" min="4" max="32" step="4" value="${hotBytes}" data-c-h /></label>
        </div>
        <div class="study-stat-row" style="margin-top:10px">
          <div class="study-stat-box"><div class="study-stat-num">${sim.aosCacheLines}</div><div class="study-stat-label">AoS cache lines (${sim.aosUsefulPct}% useful)</div></div>
          <div class="study-stat-box"><div class="study-stat-num">${sim.soaCacheLines}</div><div class="study-stat-label">SoA cache lines (${sim.soaUsefulPct}% useful)</div></div>
          <div class="study-stat-box"><div class="study-stat-num">${sim.bandwidthRatio}x</div><div class="study-stat-label">SoA bandwidth saving</div></div>
        </div>
        <div class="study-section-label" style="margin-top:12px">First ${visualLines} L1 Cache Lines (AoS: green = hot field, dashed = cold bytes pulled into cache)</div>
        <div class="study-cache-lines">
          ${Array.from({ length: visualLines })
            .map((_, idx) => {
              const hotPct = Math.min(100, Math.round((hotBytes / Math.max(hotBytes, stride)) * 100));
              return `<div class="study-cache-line-bar" title="Cache line ${idx}: ~${hotPct}% useful">
                <div class="study-cache-hot" style="width:${hotPct}%"></div>
              </div>`;
            })
            .join('')}
        </div>
      </div>
    `;

    mount.querySelector<HTMLInputElement>('[data-c-n]')?.addEventListener('input', (e) => {
      count = Number((e.target as HTMLInputElement).value);
      paint();
    });
    mount.querySelector<HTMLInputElement>('[data-c-s]')?.addEventListener('input', (e) => {
      stride = Number((e.target as HTMLInputElement).value);
      paint();
    });
    mount.querySelector<HTMLInputElement>('[data-c-h]')?.addEventListener('input', (e) => {
      hotBytes = Number((e.target as HTMLInputElement).value);
      paint();
    });
  };

  paint();
}

const REF_TABLES = {
  stl: [
    { item: 'std::vector / List<T>', access: 'O(1)', insert: 'O(1) amortised end', notes: 'Contiguous heap; reallocation invalidates all iterators/refs.' },
    { item: 'std::deque', access: 'O(1)', insert: 'O(1) front & back', notes: 'Chunked blocks; not contiguous like vector.' },
    { item: 'std::unordered_map / Dictionary', access: 'O(1) avg', insert: 'O(1) avg / O(n) worst', notes: 'Hash table; rehash invalidates iterators.' },
    { item: 'std::map / SortedDictionary', access: 'O(log n)', insert: 'O(log n)', notes: 'Red-Black tree; ordered iteration, pointer-chasing cache cost.' },
    { item: 'std::span / Span<T>', access: 'O(1)', insert: 'Non-owning view', notes: 'Zero-allocation slice over contiguous memory (stack, array, vector).' },
    { item: 'std::priority_queue', access: 'O(1) top', insert: 'O(log n) push/pop', notes: 'Binary max-heap over contiguous vector.' },
  ],
  shaders: [
    { item: 'Linear interpolation', glsl: 'mix(a, b, t)', hlsl: 'lerp(a, b, t)', wgsl: 'mix(a, b, t)' },
    { item: 'Fractional part', glsl: 'fract(x)', hlsl: 'frac(x)', wgsl: 'fract(x)' },
    { item: 'Matrix * Vector', glsl: 'M * v (column-major)', hlsl: 'mul(M, v)', wgsl: 'M * v' },
    { item: 'Screen derivative', glsl: 'dFdx(x), dFdy(x)', hlsl: 'ddx(x), ddy(x)', wgsl: 'dpdx(x), dpdy(x)' },
    { item: 'NDC Depth Range', glsl: 'OpenGL [-1, 1] / VK [0, 1]', hlsl: 'DirectX [0, 1]', wgsl: 'WebGPU [0, 1]' },
    { item: 'Texture Sample', glsl: 'texture(tex, uv)', hlsl: 'tex.Sample(samp, uv)', wgsl: 'textureSample(tex, samp, uv)' },
  ],
};

export function renderEngineeringReference(mount: HTMLElement) {
  let sub: 'stl' | 'shaders' = 'stl';
  let q = '';

  const paint = () => {
    const ql = q.trim().toLowerCase();
    mount.innerHTML = `
      <div class="taro-card study-editor-section">
        <div class="study-editor-head" style="margin-bottom:8px">
          <div class="study-section-label" style="margin:0">Engineering Quick Reference</div>
          <div class="study-seg-group">
            <button type="button" class="study-seg-btn${sub === 'stl' ? ' is-active' : ''}" data-ref-sub="stl">C++ STL &amp; C#</button>
            <button type="button" class="study-seg-btn${sub === 'shaders' ? ' is-active' : ''}" data-ref-sub="shaders">GLSL / HLSL / WGSL</button>
          </div>
        </div>
        <input type="search" class="taro-input" placeholder="Filter reference..." value="${escapeHtml(q)}" data-ref-q style="margin-bottom:10px" />
        <div class="study-glossary-table-wrap">
          ${
            sub === 'stl'
              ? `<table class="study-glossary-table">
                  <thead><tr><th>Container</th><th>Lookup</th><th>Insert</th><th>Notes</th></tr></thead>
                  <tbody>
                    ${REF_TABLES.stl
                      .filter((r) => !ql || `${r.item} ${r.notes}`.toLowerCase().includes(ql))
                      .map((r) => `<tr><td><code>${escapeHtml(r.item)}</code></td><td>${escapeHtml(r.access)}</td><td>${escapeHtml(r.insert)}</td><td>${escapeHtml(r.notes)}</td></tr>`)
                      .join('')}
                  </tbody>
                </table>`
              : `<table class="study-glossary-table">
                  <thead><tr><th>Operation</th><th>GLSL</th><th>HLSL</th><th>WGSL</th></tr></thead>
                  <tbody>
                    ${REF_TABLES.shaders
                      .filter((r) => !ql || `${r.item} ${r.glsl} ${r.hlsl} ${r.wgsl}`.toLowerCase().includes(ql))
                      .map((r) => `<tr><td><strong>${escapeHtml(r.item)}</strong></td><td><code>${escapeHtml(r.glsl)}</code></td><td><code>${escapeHtml(r.hlsl)}</code></td><td><code>${escapeHtml(r.wgsl)}</code></td></tr>`)
                      .join('')}
                  </tbody>
                </table>`
          }
        </div>
      </div>
    `;

    mount.querySelectorAll<HTMLButtonElement>('[data-ref-sub]').forEach((b) => {
      b.addEventListener('click', () => {
        sub = b.dataset.refSub === 'shaders' ? 'shaders' : 'stl';
        paint();
      });
    });
    mount.querySelector<HTMLInputElement>('[data-ref-q]')?.addEventListener('input', (e) => {
      q = (e.target as HTMLInputElement).value;
      paint();
      const inp = mount.querySelector<HTMLInputElement>('[data-ref-q]');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(q.length, q.length);
      }
    });
  };

  paint();
}
