import type {
  Diagram2dVisual,
  MemoryVisual,
  QuestionVisual,
  Scene3dObject,
  Scene3dVisual,
  ShaderVisual,
} from './types';
import { escapeHtml } from './rich';
import { computeStructLayout } from './codingTools';

type Vec3 = [number, number, number];

function add3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function sub3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function cross3(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function norm3(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function rotateXYZ(p: Vec3, rx: number, ry: number, rz: number): Vec3 {
  let [x, y, z] = p;
  if (rx) {
    const c = Math.cos(rx), s = Math.sin(rx);
    [y, z] = [y * c - z * s, y * s + z * c];
  }
  if (ry) {
    const c = Math.cos(ry), s = Math.sin(ry);
    [x, z] = [x * c + z * s, -x * s + z * c];
  }
  if (rz) {
    const c = Math.cos(rz), s = Math.sin(rz);
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  return [x, y, z];
}

function hexToRgb(hex: string): [number, number, number] {
  const h = (hex || '#8A52F7').replace('#', '').trim();
  if (h.length === 3) {
    return [parseInt(h[0] + h[0], 16) || 138, parseInt(h[1] + h[1], 16) || 82, parseInt(h[2] + h[2], 16) || 247];
  }
  if (h.length >= 6) {
    return [parseInt(h.slice(0, 2), 16) || 138, parseInt(h.slice(2, 4), 16) || 82, parseInt(h.slice(4, 6), 16) || 247];
  }
  return [138, 82, 247];
}

interface Mesh3d {
  verts: Vec3[];
  faces: number[][];
}

function buildMeshForKind(kind: Scene3dObject['kind']): Mesh3d | null {
  if (kind === 'cube') {
    const s = 0.7;
    return {
      verts: [
        [-s, -s, -s], [s, -s, -s], [s, s, -s], [-s, s, -s],
        [-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s],
      ],
      faces: [
        [4, 5, 6, 7], [1, 0, 3, 2], [5, 1, 2, 6],
        [0, 4, 7, 3], [3, 7, 6, 2], [0, 1, 5, 4],
      ],
    };
  }
  if (kind === 'pyramid') {
    const s = 0.8;
    return {
      verts: [[-s, -0.6, -s], [s, -0.6, -s], [s, -0.6, s], [-s, -0.6, s], [0, 0.9, 0]],
      faces: [[0, 1, 2, 3], [3, 2, 4], [2, 1, 4], [1, 0, 4], [0, 3, 4]],
    };
  }
  if (kind === 'plane') {
    const s = 1.4;
    return {
      verts: [[-s, 0, -s], [s, 0, -s], [s, 0, s], [-s, 0, s]],
      faces: [[0, 3, 2, 1], [0, 1, 2, 3]],
    };
  }
  if (kind === 'sphere') {
    const stacks = 8;
    const slices = 12;
    const r = 0.75;
    const verts: Vec3[] = [];
    const faces: number[][] = [];
    for (let i = 0; i <= stacks; i++) {
      const phi = (i / stacks) * Math.PI;
      for (let j = 0; j <= slices; j++) {
        const theta = (j / slices) * Math.PI * 2;
        verts.push([
          r * Math.sin(phi) * Math.cos(theta),
          r * Math.cos(phi),
          r * Math.sin(phi) * Math.sin(theta),
        ]);
      }
    }
    const stride = slices + 1;
    for (let i = 0; i < stacks; i++) {
      for (let j = 0; j < slices; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = a + stride + 1;
        const d = a + stride;
        faces.push([a, d, c, b]);
      }
    }
    return { verts, faces };
  }
  return null;
}

/**
 * Interactive 3D Scene Renderer (zero-dependency software rasteriser on HTML5 Canvas):
 * supports shaded & wireframe 3D primitives (cube, sphere, pyramid, plane), 3D vectors,
 * coordinate axes, floor grids, drag-to-orbit camera, zoom, and live spin animations.
 */
export function mountScene3dVisual(host: HTMLElement, visual: Scene3dVisual): void {
  const initYaw = ((visual.camera?.yaw ?? 34) * Math.PI) / 180;
  const initPitch = ((visual.camera?.pitch ?? 24) * Math.PI) / 180;
  const initDist = Math.max(2.2, Math.min(14, visual.camera?.distance ?? 4.6));
  const fovDeg = Math.max(25, Math.min(110, visual.camera?.fov ?? 52));
  const lightDir = norm3(visual.light ?? [1.1, 1.5, 1.2]);
  const hasAnim = visual.objects.some((o) => Boolean(o.spin));

  let yaw = initYaw;
  let pitch = initPitch;
  let dist = initDist;
  let wireframeOverride = false;
  let playing = hasAnim;
  let animTime = 0;
  let rafId = 0;
  let lastTs = 0;

  host.innerHTML = `
    <div class="study-visual-card">
      <div class="study-visual-toolbar">
        <span class="study-visual-kicker">Interactive 3D · Drag to orbit</span>
        <div class="study-btn-group">
          ${hasAnim ? `<button type="button" class="taro-btn study-mini-btn" data-3d-play>${playing ? 'Pause' : 'Play'}</button>` : ''}
          <button type="button" class="taro-btn study-mini-btn" data-3d-wire>Wireframe</button>
          <button type="button" class="taro-btn study-mini-btn" data-3d-zoom-in>+</button>
          <button type="button" class="taro-btn study-mini-btn" data-3d-zoom-out>-</button>
          <button type="button" class="taro-btn study-mini-btn" data-3d-reset>Reset</button>
        </div>
      </div>
      <canvas class="study-visual-canvas" width="560" height="280"></canvas>
      ${visual.caption ? `<div class="study-visual-caption taro-muted">${escapeHtml(visual.caption)}</div>` : ''}
    </div>
  `;

  const canvas = host.querySelector<HTMLCanvasElement>('canvas')!;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const project = (p: Vec3, w: number, h: number): { sx: number; sy: number; z: number } | null => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x1 = p[0] * cy - p[2] * sy;
    const z1 = p[0] * sy + p[2] * cy;
    const y2 = p[1] * cp - z1 * sp;
    const z2 = p[1] * sp + z1 * cp;
    const cz = z2 + dist;
    if (cz <= 0.2) return null;
    const scale = (h * 0.52) / Math.tan((fovDeg * Math.PI) / 360);
    return { sx: w / 2 + (x1 / cz) * scale, sy: h / 2 - (y2 / cz) * scale, z: cz };
  };

  const drawFrame = () => {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    type DrawItem = { z: number; draw: () => void };
    const queue: DrawItem[] = [];

    const pushLine = (a: Vec3, b: Vec3, color: string, width = 1.5, arrow = false, label?: string) => {
      const pa = project(a, w, h);
      const pb = project(b, w, h);
      if (!pa || !pb) return;
      queue.push({
        z: (pa.z + pb.z) / 2,
        draw: () => {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pb.sx, pb.sy);
          ctx.stroke();
          if (arrow) {
            const ang = Math.atan2(pb.sy - pa.sy, pb.sx - pa.sx);
            const sz = 9;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(pb.sx, pb.sy);
            ctx.lineTo(pb.sx - sz * Math.cos(ang - 0.42), pb.sy - sz * Math.sin(ang - 0.42));
            ctx.lineTo(pb.sx - sz * Math.cos(ang + 0.42), pb.sy - sz * Math.sin(ang + 0.42));
            ctx.closePath();
            ctx.fill();
          }
          if (label) {
            ctx.fillStyle = '#f8fafc';
            ctx.font = 'bold 12px monospace';
            ctx.fillText(label, pb.sx + 6, pb.sy - 4);
          }
        },
      });
    };

    for (const obj of visual.objects) {
      if (obj.kind === 'grid') {
        const y = obj.pos?.[1] ?? -0.8;
        for (let i = -3; i <= 3; i++) {
          pushLine([i * 0.7, y, -2.1], [i * 0.7, y, 2.1], 'rgba(148,163,184,0.22)', 1);
          pushLine([-2.1, y, i * 0.7], [2.1, y, i * 0.7], 'rgba(148,163,184,0.22)', 1);
        }
        continue;
      }
      if (obj.kind === 'axes') {
        const o: Vec3 = obj.pos ?? [0, 0, 0];
        const s = typeof obj.scale === 'number' ? obj.scale : 1.6;
        pushLine(o, add3(o, [s, 0, 0]), '#ef4444', 2, true, 'X');
        pushLine(o, add3(o, [0, s, 0]), '#22c55e', 2, true, 'Y');
        pushLine(o, add3(o, [0, 0, s]), '#3b82f6', 2, true, 'Z');
        continue;
      }
      if (obj.kind === 'vector' || obj.kind === 'line') {
        const from: Vec3 = obj.from ?? [0, 0, 0];
        const to: Vec3 = obj.to ?? [1, 1, 0];
        pushLine(from, to, obj.color || '#f59e0b', obj.kind === 'vector' ? 2.6 : 1.8, obj.kind === 'vector', obj.label);
        continue;
      }
      if (obj.kind === 'point') {
        const pt = project(obj.pos ?? [0, 0, 0], w, h);
        if (pt) {
          queue.push({
            z: pt.z,
            draw: () => {
              ctx.fillStyle = obj.color || '#f43f5e';
              ctx.beginPath();
              ctx.arc(pt.sx, pt.sy, 5, 0, Math.PI * 2);
              ctx.fill();
              if (obj.label) {
                ctx.fillStyle = '#f8fafc';
                ctx.font = 'bold 12px monospace';
                ctx.fillText(obj.label, pt.sx + 7, pt.sy - 5);
              }
            },
          });
        }
        continue;
      }

      const mesh = buildMeshForKind(obj.kind);
      if (!mesh) continue;
      const pos: Vec3 = obj.pos ?? [0, 0, 0];
      const baseRot: Vec3 = obj.rot ?? [0, 0, 0];
      const spinVec: Vec3 =
        obj.spin === true ? [0.25, 0.85, 0] : Array.isArray(obj.spin) ? obj.spin : [0, 0, 0];
      const rx = (baseRot[0] * Math.PI) / 180 + spinVec[0] * animTime;
      const ry = (baseRot[1] * Math.PI) / 180 + spinVec[1] * animTime;
      const rz = (baseRot[2] * Math.PI) / 180 + spinVec[2] * animTime;
      const sc: Vec3 = Array.isArray(obj.scale)
        ? obj.scale
        : typeof obj.scale === 'number'
          ? [obj.scale, obj.scale, obj.scale]
          : [1, 1, 1];

      const worldVerts: Vec3[] = mesh.verts.map((v) => {
        const scaled: Vec3 = [v[0] * sc[0], v[1] * sc[1], v[2] * sc[2]];
        const rotated = rotateXYZ(scaled, rx, ry, rz);
        return add3(rotated, pos);
      });
      const [r, g, b] = hexToRgb(obj.color || '#8A52F7');
      const isWire = wireframeOverride || Boolean(obj.wireframe);

      for (const face of mesh.faces) {
        const pts3 = face.map((idx) => worldVerts[idx]);
        const proj = pts3.map((p) => project(p, w, h));
        if (proj.some((p) => !p)) continue;
        const p2 = proj as Array<{ sx: number; sy: number; z: number }>;
        const avgZ = p2.reduce((acc, p) => acc + p.z, 0) / p2.length;

        const n = norm3(cross3(sub3(pts3[1], pts3[0]), sub3(pts3[2], pts3[0])));
        const diff = Math.max(0, dot3(n, lightDir));
        const shade = 0.28 + 0.72 * diff;

        queue.push({
          z: avgZ,
          draw: () => {
            ctx.beginPath();
            ctx.moveTo(p2[0].sx, p2[0].sy);
            for (let k = 1; k < p2.length; k++) ctx.lineTo(p2[k].sx, p2[k].sy);
            ctx.closePath();
            if (!isWire) {
              ctx.fillStyle = `rgb(${Math.round(r * shade)},${Math.round(g * shade)},${Math.round(b * shade)})`;
              ctx.fill();
              ctx.strokeStyle = 'rgba(15,23,42,0.45)';
              ctx.lineWidth = 1;
              ctx.stroke();
            } else {
              ctx.strokeStyle = obj.color || '#38bdf8';
              ctx.lineWidth = 1.4;
              ctx.stroke();
            }
          },
        });
      }

      if (obj.label) {
        const lp = project(add3(pos, [0, 1.05 * sc[1], 0]), w, h);
        if (lp) {
          queue.push({
            z: lp.z - 0.1,
            draw: () => {
              ctx.fillStyle = '#f8fafc';
              ctx.font = 'bold 12px monospace';
              ctx.fillText(obj.label!, lp.sx - 18, lp.sy);
            },
          });
        }
      }
    }

    queue.sort((a, b) => b.z - a.z);
    for (const item of queue) item.draw();

    if (visual.camera?.ndc) {
      ctx.fillStyle = 'rgba(226,232,240,0.75)';
      ctx.font = '11px monospace';
      ctx.fillText(
        visual.camera.ndc === 'vulkan' ? 'Vulkan NDC: Z[0,1] Y-down' : 'OpenGL NDC: Z[-1,1] Y-up',
        10,
        18
      );
    }
  };

  const tick = (ts: number) => {
    if (!canvas.isConnected) {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      return;
    }
    if (playing) {
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      animTime += dt;
      drawFrame();
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = 0;
    }
    lastTs = ts;
  };

  let dragging = false;
  let lx = 0;
  let ly = 0;
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    lx = e.clientX;
    ly = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lx;
    const dy = e.clientY - ly;
    lx = e.clientX;
    ly = e.clientY;
    yaw += dx * 0.01;
    pitch = Math.max(-1.45, Math.min(1.45, pitch + dy * 0.01));
    drawFrame();
  });
  const endDrag = () => {
    dragging = false;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  host.querySelector('[data-3d-wire]')?.addEventListener('click', (e) => {
    wireframeOverride = !wireframeOverride;
    (e.currentTarget as HTMLButtonElement).classList.toggle('is-active', wireframeOverride);
    drawFrame();
  });
  host.querySelector('[data-3d-zoom-in]')?.addEventListener('click', () => {
    dist = Math.max(2.2, dist - 0.6);
    drawFrame();
  });
  host.querySelector('[data-3d-zoom-out]')?.addEventListener('click', () => {
    dist = Math.min(14, dist + 0.6);
    drawFrame();
  });
  host.querySelector('[data-3d-reset]')?.addEventListener('click', () => {
    yaw = initYaw;
    pitch = initPitch;
    dist = initDist;
    drawFrame();
  });
  host.querySelector('[data-3d-play]')?.addEventListener('click', (e) => {
    playing = !playing;
    (e.currentTarget as HTMLButtonElement).textContent = playing ? 'Pause' : 'Play';
    if (playing && !rafId) {
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    }
  });

  drawFrame();
  if (playing) rafId = requestAnimationFrame(tick);
}

/**
 * Pure SVG builder for 2D diagrams (coordinate plots, vectors, shapes, points).
 * Also reused by `hotspot` and `vector_canvas` questions.
 */
export function buildDiagram2dSvgContent(
  visual: Diagram2dVisual,
  opts?: { width?: number; height?: number; extraSvg?: string }
): { svg: string; toSvg: (x: number, y: number) => [number, number]; fromSvg: (sx: number, sy: number) => [number, number] } {
  const W = opts?.width ?? 440;
  const H = opts?.height ?? 260;
  const PAD = 28;
  const [xMin, xMax] = visual.x_range ?? [-5, 5];
  const [yMin, yMax] = visual.y_range ?? [-3, 3];
  const dx = Math.max(0.0001, xMax - xMin);
  const dy = Math.max(0.0001, yMax - yMin);

  const toSvg = (x: number, y: number): [number, number] => [
    PAD + ((x - xMin) / dx) * (W - PAD * 2),
    H - PAD - ((y - yMin) / dy) * (H - PAD * 2),
  ];
  const fromSvg = (sx: number, sy: number): [number, number] => [
    xMin + ((sx - PAD) / (W - PAD * 2)) * dx,
    yMin + ((H - PAD - sy) / (H - PAD * 2)) * dy,
  ];

  const parts: string[] = [];

  if (visual.grid !== false) {
    const stepX = dx <= 2 ? 0.25 : dx <= 12 ? 1 : Math.ceil(dx / 10);
    const stepY = dy <= 2 ? 0.25 : dy <= 12 ? 1 : Math.ceil(dy / 8);
    for (let x = Math.ceil(xMin / stepX) * stepX; x <= xMax + 1e-6; x += stepX) {
      const [sx] = toSvg(x, yMin);
      parts.push(`<line x1="${sx.toFixed(1)}" y1="${PAD}" x2="${sx.toFixed(1)}" y2="${H - PAD}" stroke="var(--taro-border)" stroke-opacity="0.5" stroke-width="1" />`);
    }
    for (let y = Math.ceil(yMin / stepY) * stepY; y <= yMax + 1e-6; y += stepY) {
      const [, sy] = toSvg(xMin, y);
      parts.push(`<line x1="${PAD}" y1="${sy.toFixed(1)}" x2="${W - PAD}" y2="${sy.toFixed(1)}" stroke="var(--taro-border)" stroke-opacity="0.5" stroke-width="1" />`);
    }
  }

  if (visual.axes !== false) {
    if (yMin <= 0 && yMax >= 0) {
      const [, sy0] = toSvg(0, 0);
      parts.push(`<line x1="${PAD}" y1="${sy0.toFixed(1)}" x2="${W - PAD}" y2="${sy0.toFixed(1)}" stroke="var(--taro-muted)" stroke-width="1.6" />`);
      parts.push(`<text x="${W - PAD + 6}" y="${(sy0 + 4).toFixed(1)}" fill="var(--taro-muted)" font-size="11" font-family="monospace">x</text>`);
    }
    if (xMin <= 0 && xMax >= 0) {
      const [sx0] = toSvg(0, 0);
      parts.push(`<line x1="${sx0.toFixed(1)}" y1="${PAD}" x2="${sx0.toFixed(1)}" y2="${H - PAD}" stroke="var(--taro-muted)" stroke-width="1.6" />`);
      parts.push(`<text x="${(sx0 + 5).toFixed(1)}" y="${PAD - 6}" fill="var(--taro-muted)" font-size="11" font-family="monospace">y</text>`);
    }
  }

  for (const s of visual.shapes || []) {
    const col = s.color || '#8A52F7';
    const dash = s.dashed ? ' stroke-dasharray="4 3"' : '';
    if (s.kind === 'rect') {
      const [x1, y1] = toSvg(s.x ?? 0, (s.y ?? 0) + (s.h ?? 1));
      const [x2, y2] = toSvg((s.x ?? 0) + (s.w ?? 1), s.y ?? 0);
      parts.push(`<rect x="${Math.min(x1, x2).toFixed(1)}" y="${Math.min(y1, y2).toFixed(1)}" width="${Math.abs(x2 - x1).toFixed(1)}" height="${Math.abs(y2 - y1).toFixed(1)}" rx="5" fill="${s.fill || 'rgba(138,82,247,0.14)'}" stroke="${col}" stroke-width="1.8"${dash} />`);
      if (s.label) {
        parts.push(`<text x="${((x1 + x2) / 2).toFixed(1)}" y="${((y1 + y2) / 2 + 4).toFixed(1)}" text-anchor="middle" fill="var(--taro-text)" font-size="11" font-weight="700">${escapeHtml(s.label)}</text>`);
      }
    } else if (s.kind === 'circle') {
      const [cx, cy] = toSvg(s.x ?? 0, s.y ?? 0);
      const [rxPt] = toSvg((s.x ?? 0) + (s.r ?? 0.5), s.y ?? 0);
      const rPx = Math.max(4, Math.abs(rxPt - cx));
      parts.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rPx.toFixed(1)}" fill="${s.fill || 'rgba(46,151,245,0.14)'}" stroke="${col}" stroke-width="1.8"${dash} />`);
      if (s.label) {
        parts.push(`<text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="middle" fill="var(--taro-text)" font-size="11" font-weight="700">${escapeHtml(s.label)}</text>`);
      }
    } else if (s.kind === 'line') {
      const [x1, y1] = toSvg(s.x ?? 0, s.y ?? 0);
      const [x2, y2] = toSvg(s.x2 ?? 1, s.y2 ?? 1);
      parts.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="2"${dash} />`);
      if (s.label) {
        parts.push(`<text x="${((x1 + x2) / 2 + 5).toFixed(1)}" y="${((y1 + y2) / 2 - 4).toFixed(1)}" fill="var(--taro-text)" font-size="11">${escapeHtml(s.label)}</text>`);
      }
    } else if (s.kind === 'poly' && s.points && s.points.length >= 2) {
      const ptsStr = s.points.map(([px, py]) => toSvg(px, py).map((n) => n.toFixed(1)).join(',')).join(' ');
      parts.push(`<polygon points="${ptsStr}" fill="${s.fill || 'rgba(31,187,116,0.16)'}" stroke="${col}" stroke-width="1.8"${dash} />`);
    }
  }

  for (const v of visual.vectors || []) {
    const [x1, y1] = toSvg(v.from?.[0] ?? 0, v.from?.[1] ?? 0);
    const [x2, y2] = toSvg(v.to[0], v.to[1]);
    const col = v.color || '#2E97F5';
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const ah = 9;
    const ax1 = x2 - ah * Math.cos(ang - 0.42);
    const ay1 = y2 - ah * Math.sin(ang - 0.42);
    const ax2 = x2 - ah * Math.cos(ang + 0.42);
    const ay2 = y2 - ah * Math.sin(ang + 0.42);
    parts.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="2.4" />`);
    parts.push(`<polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${ax1.toFixed(1)},${ay1.toFixed(1)} ${ax2.toFixed(1)},${ay2.toFixed(1)}" fill="${col}" />`);
    if (v.label) {
      parts.push(`<text x="${(x2 + 6).toFixed(1)}" y="${(y2 - 5).toFixed(1)}" fill="${col}" font-size="12" font-weight="700" font-family="monospace">${escapeHtml(v.label)}</text>`);
    }
  }

  for (const pt of visual.points || []) {
    const [sx, sy] = toSvg(pt.x, pt.y);
    const col = pt.color || '#FF4785';
    parts.push(`<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="4.5" fill="${col}" />`);
    if (pt.label) {
      parts.push(`<text x="${(sx + 7).toFixed(1)}" y="${(sy - 5).toFixed(1)}" fill="var(--taro-text)" font-size="11" font-weight="700" font-family="monospace">${escapeHtml(pt.label)}</text>`);
    }
  }

  if (opts?.extraSvg) parts.push(opts.extraSvg);

  const svg = `<svg viewBox="0 0 ${W} ${H}" class="study-visual-svg" role="img" aria-label="Interactive diagram">${parts.join('')}</svg>`;
  return { svg, toSvg, fromSvg };
}

/**
 * Compiles and renders a GLSL ES 3.00 fragment shader onto a WebGL2 canvas,
 * optionally sampling RGBA pixels at given UV coordinates for automated grading.
 */
export function runWebGL2FragmentShader(
  canvas: HTMLCanvasElement,
  fragCode: string,
  opts?: { timeSec?: number; sampleUvs?: Array<[number, number]> }
): { ok: boolean; error?: string; samples?: Array<[number, number, number, number]> } {
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
  if (!gl) return { ok: false, error: 'WebGL2 is not available in this browser.' };

  const vsSrc = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  const compile = (type: number, src: string): WebGLShader | string => {
    const sh = gl.createShader(type);
    if (!sh) return 'Could not allocate shader.';
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh) || 'Shader compile error';
      gl.deleteShader(sh);
      return log;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  if (typeof vs === 'string') return { ok: false, error: vs };
  const fs = compile(gl.FRAGMENT_SHADER, fragCode);
  if (typeof fs === 'string') {
    gl.deleteShader(vs);
    return { ok: false, error: fs };
  }

  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return { ok: false, error: 'Could not create WebGL2 program.' };
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || 'Shader link error';
    gl.deleteProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return { ok: false, error: log };
  }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.useProgram(prog);
  const uTime = gl.getUniformLocation(prog, 'u_time');
  const uRes = gl.getUniformLocation(prog, 'u_res');
  if (uTime) gl.uniform1f(uTime, opts?.timeSec ?? 0);
  if (uRes) gl.uniform2f(uRes, canvas.width, canvas.height);
  gl.drawArrays(gl.TRIANGLES, 0, 6);

  let samples: Array<[number, number, number, number]> | undefined;
  if (opts?.sampleUvs && opts.sampleUvs.length > 0) {
    samples = opts.sampleUvs.map(([u, v]) => {
      const px = Math.max(0, Math.min(canvas.width - 1, Math.floor(u * canvas.width)));
      const py = Math.max(0, Math.min(canvas.height - 1, Math.floor(v * canvas.height)));
      const out = new Uint8Array(4);
      gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out);
      return [out[0] / 255, out[1] / 255, out[2] / 255, out[3] / 255];
    });
  }

  gl.deleteBuffer(buf);
  gl.deleteProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return { ok: true, samples };
}

/**
 * Pure pixel-sample comparator used to grade `shader_challenge` questions.
 */
export function compareShaderSamples(
  got: Array<[number, number, number, number]>,
  expected: Array<[number, number, number, number]>,
  tolerance = 0.08
): { passed: number; total: number; ok: boolean; perPoint: boolean[] } {
  const total = Math.min(got.length, expected.length);
  const perPoint: boolean[] = [];
  let passed = 0;
  for (let i = 0; i < total; i++) {
    const g = got[i];
    const e = expected[i];
    const ok =
      Math.abs(g[0] - e[0]) <= tolerance &&
      Math.abs(g[1] - e[1]) <= tolerance &&
      Math.abs(g[2] - e[2]) <= tolerance;
    perPoint.push(ok);
    if (ok) passed += 1;
  }
  return { passed, total, ok: total > 0 && passed === total, perPoint };
}

function mountShaderVisual(host: HTMLElement, visual: ShaderVisual): void {
  host.innerHTML = `
    <div class="study-visual-card">
      <div class="study-visual-toolbar">
        <span class="study-visual-kicker">Live WebGL2 Shader</span>
      </div>
      <canvas class="study-visual-canvas" width="320" height="180"></canvas>
      ${visual.caption ? `<div class="study-visual-caption taro-muted">${escapeHtml(visual.caption)}</div>` : ''}
    </div>
  `;
  const canvas = host.querySelector<HTMLCanvasElement>('canvas')!;
  const res = runWebGL2FragmentShader(canvas, visual.code, { timeSec: 0 });
  if (!res.ok) {
    host.innerHTML = `<div class="study-visual-card"><div class="taro-muted">${escapeHtml(res.error || 'Shader preview unavailable')}</div></div>`;
  }
}

function mountMemoryVisual(host: HTMLElement, visual: MemoryVisual): void {
  const rule = visual.rule || 'std140';
  const layout = computeStructLayout(visual.fields, rule);
  host.innerHTML = `
    <div class="study-visual-card">
      <div class="study-visual-toolbar">
        <span class="study-visual-kicker">Memory Layout (${escapeHtml(rule)}) · ${layout.totalSize} bytes (align ${layout.structAlign})</span>
      </div>
      <div class="study-mem-bar">
        ${layout.fields
          .map(
            (r) =>
              `${r.paddingBefore > 0 ? `<span class="study-mem-cell is-pad" title="Padding: ${r.paddingBefore}B">${r.paddingBefore}B pad</span>` : ''}<span class="study-mem-cell" title="${escapeHtml(r.name)} (${escapeHtml(r.type)}) @ +${r.offset}B">${escapeHtml(r.name)} (${r.size}B)</span>`
          )
          .join('')}
        ${layout.trailingPadding > 0 ? `<span class="study-mem-cell is-pad" title="Tail padding: ${layout.trailingPadding}B">${layout.trailingPadding}B tail</span>` : ''}
      </div>
      ${visual.caption ? `<div class="study-visual-caption taro-muted">${escapeHtml(visual.caption)}</div>` : ''}
    </div>
  `;
}

/**
 * Mounts any declarative `QuestionVisual` (`scene3d`, `diagram2d`, `shader`, or `memory`)
 * inside a question card or lesson preview.
 */
export function mountQuestionVisual(host: HTMLElement, visual: QuestionVisual | undefined): void {
  if (!visual) {
    host.innerHTML = '';
    return;
  }
  if (visual.kind === 'scene3d') {
    mountScene3dVisual(host, visual);
  } else if (visual.kind === 'diagram2d') {
    const { svg } = buildDiagram2dSvgContent(visual);
    host.innerHTML = `
      <div class="study-visual-card">
        ${svg}
        ${visual.caption ? `<div class="study-visual-caption taro-muted">${escapeHtml(visual.caption)}</div>` : ''}
      </div>
    `;
  } else if (visual.kind === 'shader') {
    mountShaderVisual(host, visual);
  } else if (visual.kind === 'memory') {
    mountMemoryVisual(host, visual);
  }
}
