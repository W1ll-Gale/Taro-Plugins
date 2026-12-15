// Compact Web Audio API synthesizer for Study feedback sounds.
// Respects the user's `sound_enabled` plugin setting.

class StudySoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getCtx(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as any).webkitAudioContext;
      if (Ctor) this.ctx = new Ctor();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private pent(step: number): number {
    const degrees = [0, 2, 4, 7, 9];
    const octave = Math.floor(step / 5);
    const semis = degrees[((step % 5) + 5) % 5] + octave * 12;
    return 523.25 * Math.pow(2, semis / 12);
  }

  private note(
    freq: number,
    delay: number,
    dur: number,
    opts?: { type?: OscillatorType; gain?: number; glideTo?: number }
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts?.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (opts?.glideTo) osc.frequency.exponentialRampToValueAtTime(opts.glideTo, t + dur);
    const vol = (opts?.gain ?? 0.08) * 0.75;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  playFlip() {
    try {
      this.note(420, 0, 0.06, { type: 'sine', gain: 0.06, glideTo: 680 });
    } catch {}
  }

  playSelect() {
    try {
      this.note(820, 0, 0.045, { type: 'sine', gain: 0.045, glideTo: 1180 });
    } catch {}
  }

  playCorrect(combo = 1) {
    try {
      const step = Math.min(Math.max(combo - 1, 0), 9);
      this.note(this.pent(step), 0, 0.22, { type: 'sine', gain: 0.09 });
      this.note(this.pent(step + 2), 0.07, 0.34, { type: 'triangle', gain: 0.1 });
      if (combo >= 3) {
        this.note(this.pent(step + 5), 0.13, 0.2, { type: 'sine', gain: 0.035 });
      }
    } catch {}
  }

  playComboMilestone(combo: number) {
    try {
      const base = Math.min(combo, 10);
      [0, 1, 2, 3, 5].forEach((s, i) => {
        this.note(this.pent(base - 3 + s), 0.14 + i * 0.05, 0.26, { type: 'sine', gain: 0.06 });
      });
    } catch {}
  }

  playWrong() {
    try {
      this.note(311.13, 0, 0.15, { type: 'triangle', gain: 0.085 });
      this.note(233.08, 0.1, 0.24, { type: 'triangle', gain: 0.08, glideTo: 215 });
    } catch {}
  }

  playUnsure() {
    try {
      this.note(392, 0, 0.2, { type: 'sine', gain: 0.065 });
    } catch {}
  }

  playSessionComplete(perfect = false) {
    try {
      const run = [0, 2, 3, 5, 7];
      run.forEach((s, i) => this.note(this.pent(s), i * 0.065, 0.3, { type: 'sine', gain: 0.075 }));
      const at = run.length * 0.065 + 0.02;
      [261.63, 329.63, 392, 523.25].forEach((f) => {
        this.note(f, at, 0.75, { type: 'triangle', gain: 0.045 });
      });
      if (perfect) {
        [10, 12, 14].forEach((s, i) =>
          this.note(this.pent(s), at + 0.16 + i * 0.06, 0.25, { type: 'sine', gain: 0.04 })
        );
      }
    } catch {}
  }
}

export const soundEngine = new StudySoundEngine();
