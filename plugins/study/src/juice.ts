// Shared "feel" helpers for Study sessions (parity with built-in studyJuice.tsx):
// zero-dependency canvas confetti, XP count-up with rising pitch ticks,
// combo milestone toasts, floating +XP pops, and lesson tier-up detection.

import type { MasteryTier, StudyModule, StudyProgress } from './types';
import { getComboMultiplier, getLessonMastery } from './srs';
import { soundEngine } from './sound';

export const TIER_LABELS: Record<MasteryTier, string> = {
  unstarted: 'New',
  bronze: 'Learning',
  silver: 'Familiar',
  gold: 'Strong',
  crowned: 'Solid',
};

export const TIER_RING_COLORS: Record<MasteryTier, string> = {
  unstarted: '#64748b',
  bronze: '#d97706',
  silver: '#38bdf8',
  gold: '#f59e0b',
  crowned: '#1FBB74',
};

const TIER_RANK: Record<MasteryTier, number> = {
  unstarted: 0,
  bronze: 1,
  silver: 2,
  gold: 3,
  crowned: 4,
};

export interface LessonTierUp {
  lessonId: string;
  lessonTitle: string;
  from: MasteryTier;
  to: MasteryTier;
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function isComboMilestone(combo: number): boolean {
  return combo === 3 || combo === 5 || combo === 8 || (combo >= 10 && combo % 5 === 0);
}

export function comboMilestoneLabel(combo: number): string {
  return `${combo} in a row · ${getComboMultiplier(combo)}× XP`;
}

// ---------------------------------------------------------------------------
// Lightweight zero-dependency canvas confetti overlay inside the plugin frame
// ---------------------------------------------------------------------------

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rot: number;
  vrot: number;
  life: number;
  maxLife: number;
  shape: 'rect' | 'circle';
}

const DEFAULT_CONFETTI_COLORS = [
  '#8A52F7',
  '#2E97F5',
  '#1FBB74',
  '#FFB700',
  '#FF4785',
  '#FA5130',
];

let confettiCanvas: HTMLCanvasElement | null = null;
let confettiParticles: Particle[] = [];
let confettiRaf = 0;

function ensureConfettiCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!confettiCanvas || !document.body.contains(confettiCanvas)) {
    confettiCanvas = document.createElement('canvas');
    confettiCanvas.className = 'study-confetti-canvas';
    confettiCanvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(confettiCanvas);
  }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (confettiCanvas.width !== Math.floor(w * dpr) || confettiCanvas.height !== Math.floor(h * dpr)) {
    confettiCanvas.width = Math.floor(w * dpr);
    confettiCanvas.height = Math.floor(h * dpr);
    confettiCanvas.style.width = `${w}px`;
    confettiCanvas.style.height = `${h}px`;
  }
  return confettiCanvas;
}

function spawnBurst(opts: {
  count: number;
  originX?: number;
  originY?: number;
  angleDeg?: number;
  spreadDeg?: number;
  speed?: number;
  colors?: string[];
}) {
  if (prefersReducedMotion()) return;
  const canvas = ensureConfettiCanvas();
  if (!canvas) return;

  const w = window.innerWidth;
  const h = window.innerHeight;
  const ox = (opts.originX ?? 0.5) * w;
  const oy = (opts.originY ?? 0.65) * h;
  const baseAngle = ((opts.angleDeg ?? 90) * Math.PI) / 180;
  const spread = ((opts.spreadDeg ?? 65) * Math.PI) / 180;
  const baseSpeed = opts.speed ?? 9;
  const palette = opts.colors ?? DEFAULT_CONFETTI_COLORS;

  for (let i = 0; i < opts.count; i++) {
    const a = baseAngle + (Math.random() - 0.5) * spread;
    const spd = baseSpeed * (0.45 + Math.random() * 0.85);
    confettiParticles.push({
      x: ox,
      y: oy,
      vx: Math.cos(a) * spd,
      vy: -Math.sin(a) * spd,
      size: 5 + Math.random() * 5,
      color: palette[Math.floor(Math.random() * palette.length)],
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.28,
      life: 0,
      maxLife: 65 + Math.random() * 45,
      shape: Math.random() < 0.3 ? 'circle' : 'rect',
    });
  }

  if (!confettiRaf) {
    const tick = () => {
      const c = confettiCanvas;
      if (!c) {
        confettiRaf = 0;
        return;
      }
      const ctx = c.getContext('2d');
      if (!ctx) {
        confettiRaf = 0;
        return;
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      const alive: Particle[] = [];
      for (const p of confettiParticles) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.24; // gravity
        p.vx *= 0.985; // drag
        p.rot += p.vrot;
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
        }
        ctx.restore();
        alive.push(p);
      }
      confettiParticles = alive;

      if (confettiParticles.length > 0) {
        confettiRaf = requestAnimationFrame(tick);
      } else {
        confettiRaf = 0;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };
    confettiRaf = requestAnimationFrame(tick);
  }
}

export const celebrate = {
  combo(combo: number) {
    spawnBurst({
      count: Math.min(20 + combo * 3, 55),
      originX: 0.5,
      originY: 0.85,
      angleDeg: 90,
      spreadDeg: 60,
      speed: 10,
    });
  },
  session(perfect: boolean) {
    spawnBurst({
      count: 70,
      originX: 0.5,
      originY: 0.6,
      angleDeg: 90,
      spreadDeg: 85,
      speed: 11,
    });
    if (perfect && !prefersReducedMotion()) {
      for (let i = 0; i < 4; i++) {
        window.setTimeout(() => {
          spawnBurst({ count: 14, originX: 0.04, originY: 0.72, angleDeg: 62, spreadDeg: 45, speed: 12 });
          spawnBurst({ count: 14, originX: 0.96, originY: 0.72, angleDeg: 118, spreadDeg: 45, speed: 12 });
        }, i * 180);
      }
    }
  },
  levelUp() {
    spawnBurst({
      count: 100,
      originX: 0.5,
      originY: 0.35,
      angleDeg: 90,
      spreadDeg: 110,
      speed: 12,
      colors: ['#FFB700', '#FFD24F', '#9E6EFF', '#FF4785'],
    });
  },
};

/** Brief celebratory pill that drops in from the top when a combo milestone hits. */
export function showComboToast(text: string): void {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('.study-combo-toast-wrap').forEach((el) => el.remove());
  const wrap = document.createElement('div');
  wrap.className = 'study-combo-toast-wrap';
  const pill = document.createElement('div');
  pill.className = 'study-combo-toast';
  pill.textContent = text;
  wrap.appendChild(pill);
  document.body.appendChild(wrap);
  window.setTimeout(() => wrap.remove(), 1850);
}

/** Floating "+12 XP" pop anchored above the XP pill. */
export function showFloatingXp(anchor: HTMLElement | null, xp: number): void {
  if (!anchor || xp <= 0 || typeof document === 'undefined') return;
  const pop = document.createElement('span');
  pop.className = 'study-xp-float';
  pop.textContent = `+${xp} XP`;
  anchor.style.position = 'relative';
  anchor.appendChild(pop);
  window.setTimeout(() => pop.remove(), 1150);
}

/** Animates an element's text from +0 to +target with rising-pitch XP ticks. */
export function animateCountUp(
  el: HTMLElement | null,
  target: number,
  opts?: { prefix?: string; suffix?: string; durationMs?: number }
): () => void {
  if (!el) return () => {};
  const prefix = opts?.prefix ?? '+';
  const suffix = opts?.suffix ?? '';
  const durationMs = opts?.durationMs ?? 850;
  if (prefersReducedMotion() || target <= 0) {
    el.textContent = `${prefix}${target}${suffix}`;
    return () => {};
  }
  let raf = 0;
  let lastTick = 0;
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / durationMs);
    const eased = 1 - Math.pow(1 - t, 3);
    const val = Math.round(target * eased);
    el.textContent = `${prefix}${val}${suffix}`;
    if (now - lastTick > 55 && t < 1) {
      lastTick = now;
      soundEngine.playXpTick(t);
    }
    if (t < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

/** Snapshots lesson mastery tiers before a session starts. */
export function snapshotLessonTiers(
  mod: StudyModule | null | undefined,
  lessonIds: string[],
  progressMap: Record<string, StudyProgress>
): Record<string, { title: string; tier: MasteryTier }> {
  const out: Record<string, { title: string; tier: MasteryTier }> = {};
  if (!mod) return out;
  const wanted = new Set(lessonIds);
  for (const u of mod.units) {
    for (const l of u.lessons) {
      if (!wanted.has(l.id)) continue;
      out[l.id] = { title: l.title, tier: getLessonMastery(l, progressMap).tier };
    }
  }
  return out;
}

/** Compares lesson tiers after a session finishes and returns lessons that levelled up past Learning. */
export function computeLessonTierUps(
  mod: StudyModule | null | undefined,
  before: Record<string, { title: string; tier: MasteryTier }>,
  afterProgress: Record<string, StudyProgress>
): LessonTierUp[] {
  if (!mod) return [];
  const ups: LessonTierUp[] = [];
  for (const u of mod.units) {
    for (const l of u.lessons) {
      const prev = before[l.id];
      if (!prev) continue;
      const next = getLessonMastery(l, afterProgress).tier;
      if (TIER_RANK[next] > TIER_RANK[prev.tier] && next !== 'bronze') {
        ups.push({
          lessonId: l.id,
          lessonTitle: l.title,
          from: prev.tier,
          to: next,
        });
      }
    }
  }
  return ups;
}
