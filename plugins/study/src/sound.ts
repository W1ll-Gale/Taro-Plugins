// Full Web Audio API Synthesizer for Taro Study (parity with built-in Study soundEffects.ts)
// Supports selectable sound themes (Chime, Arcade, Bubble), master volume, FM bells with delay echo, and haptics.

export type SoundTheme = 'chime' | 'arcade' | 'bubble';

class StudySoundEngine {
  private ctx: AudioContext | null = null;
  private outNode: GainNode | null = null;
  private echoIn: GainNode | null = null;
  public enabled = true;
  public theme: SoundTheme = 'chime';
  public volume = 0.8;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const savedTheme = localStorage.getItem('taro_study_sound_theme') as SoundTheme | null;
        if (savedTheme && ['chime', 'arcade', 'bubble'].includes(savedTheme)) {
          this.theme = savedTheme;
        }
        const v = parseFloat(localStorage.getItem('taro_study_sound_volume') || '');
        if (!Number.isNaN(v)) this.volume = Math.min(1, Math.max(0, v));
      } catch {}
    }
  }

  setTheme(newTheme: SoundTheme) {
    this.theme = newTheme;
    try {
      localStorage.setItem('taro_study_sound_theme', newTheme);
    } catch {}
  }

  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v));
    try {
      localStorage.setItem('taro_study_sound_volume', String(this.volume));
    } catch {}
    if (this.ctx && this.outNode) {
      this.outNode.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  private get soundOn(): boolean {
    return this.enabled && this.volume > 0;
  }

  private getCtx(): AudioContext | null {
    if (!this.soundOn || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as any).webkitAudioContext;
      if (Ctor) this.ctx = new Ctor();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getOut(ctx: AudioContext): AudioNode {
    if (!this.outNode) {
      this.outNode = ctx.createGain();
      this.outNode.gain.setValueAtTime(this.volume, ctx.currentTime);
      this.outNode.connect(ctx.destination);
    }
    return this.outNode;
  }

  /** Subtle warm feedback delay bus shared by bells and shimmer notes. */
  private getEcho(ctx: AudioContext): AudioNode {
    if (!this.echoIn) {
      const input = ctx.createGain();
      const delay = ctx.createDelay(0.5);
      delay.delayTime.value = 0.145;
      const fb = ctx.createGain();
      fb.gain.value = 0.24;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 3200;
      const wet = ctx.createGain();
      wet.gain.value = 0.28;

      input.connect(delay);
      delay.connect(filter);
      filter.connect(fb);
      fb.connect(delay);
      filter.connect(wet);
      wet.connect(this.getOut(ctx));
      this.echoIn = input;
    }
    return this.echoIn;
  }

  private pent(step: number): number {
    const degrees = [0, 2, 4, 7, 9];
    const octave = Math.floor(step / 5);
    const semis = degrees[((step % 5) + 5) % 5] + octave * 12;
    return 523.25 * Math.pow(2, semis / 12);
  }

  private vibrate(pattern: number | number[]) {
    if (!this.soundOn) return;
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(pattern);
      }
    } catch {}
  }

  private note(
    freq: number,
    delay: number,
    dur: number,
    opts?: {
      type?: OscillatorType;
      gain?: number;
      glideTo?: number;
      attack?: number;
      echo?: number;
    }
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts?.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (opts?.glideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.glideTo), t + dur);
    }
    const peak = opts?.gain ?? 0.08;
    const attack = opts?.attack ?? 0.008;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.getOut(ctx));
    if (opts?.echo && opts.echo > 0) {
      const send = ctx.createGain();
      send.gain.value = opts.echo;
      g.connect(send);
      send.connect(this.getEcho(ctx));
    }
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  /** Warm harmonic bell: fundamental + soft 2nd/3rd overtones routed into subtle echo. */
  private bell(freq: number, delay: number, dur: number, gain = 0.1, echo = 0.45) {
    this.note(freq, delay, dur, { type: 'sine', gain, echo });
    this.note(freq * 2, delay, dur * 0.55, { type: 'triangle', gain: gain * 0.28, echo: echo * 0.6 });
    this.note(freq * 3, delay, dur * 0.25, { type: 'sine', gain: gain * 0.1 });
  }

  playFlip() {
    if (!this.soundOn) return;
    try {
      if (this.theme === 'arcade') {
        this.note(440, 0, 0.055, { type: 'square', gain: 0.04, glideTo: 660 });
      } else if (this.theme === 'bubble') {
        this.note(340, 0, 0.085, { type: 'sine', gain: 0.11, glideTo: 820 });
      } else {
        this.note(420, 0, 0.065, { type: 'sine', gain: 0.06, glideTo: 680 });
      }
    } catch {}
  }

  playSelect() {
    if (!this.soundOn) return;
    try {
      if (this.theme === 'arcade') {
        this.note(760, 0, 0.04, { type: 'square', gain: 0.035 });
      } else {
        this.note(880, 0, 0.05, { type: 'sine', gain: 0.045, glideTo: 1320 });
      }
    } catch {}
  }

  /** Correct answer: bright two-note bell that climbs the pentatonic scale as the combo grows. */
  playCorrect(combo = 1) {
    if (!this.soundOn) return;
    try {
      const step = Math.min(Math.max(combo - 1, 0), 9);
      const a = this.pent(step);
      const b = this.pent(step + 2);
      if (this.theme === 'arcade') {
        this.note(a, 0, 0.09, { type: 'square', gain: 0.05 });
        this.note(b, 0.07, 0.16, { type: 'square', gain: 0.05, echo: 0.3 });
      } else if (this.theme === 'bubble') {
        this.note(a * 0.75, 0, 0.1, { type: 'sine', gain: 0.14, glideTo: a * 1.5 });
        this.note(b, 0.07, 0.18, { type: 'sine', gain: 0.11, echo: 0.4 });
      } else {
        this.bell(a, 0, 0.32, 0.1);
        this.bell(b, 0.075, 0.5, 0.11);
      }
      if (combo >= 3) {
        this.note(b * 2, 0.13, 0.25, { type: 'triangle', gain: 0.025, echo: 0.6 });
      }
      this.vibrate(12);
    } catch {}
  }

  /** Combo milestone (3, 5, 8, 10...): quick upward arpeggio flourish. */
  playComboMilestone(combo: number) {
    if (!this.soundOn) return;
    try {
      const base = Math.min(combo, 10);
      [0, 1, 2, 3, 5].forEach((s, i) => {
        this.bell(this.pent(base - 3 + s), 0.16 + i * 0.05, 0.35, 0.07, 0.6);
      });
      this.vibrate([10, 40, 18]);
    } catch {}
  }

  /** Wrong answer: soft, low two-note fall. Noticeable, never harsh. */
  playWrong() {
    if (!this.soundOn) return;
    try {
      this.note(311.13, 0, 0.16, { type: 'triangle', gain: 0.09 });
      this.note(233.08, 0.11, 0.26, { type: 'triangle', gain: 0.085, glideTo: 220 });
      this.vibrate([30, 50, 30]);
    } catch {}
  }

  /** "Not sure": neutral single soft tone. */
  playUnsure() {
    if (!this.soundOn) return;
    try {
      this.note(392, 0, 0.22, { type: 'sine', gain: 0.07, echo: 0.3 });
    } catch {}
  }

  /** Tiny blip used while the XP total counts up; pitch rises with progress (0..1). */
  playXpTick(progress: number) {
    if (!this.soundOn) return;
    try {
      const f = 900 + Math.min(1, Math.max(0, progress)) * 900;
      this.note(f, 0, 0.035, { type: 'triangle', gain: 0.03 });
    } catch {}
  }

  /** End of a quiz/deck: arpeggio into a held chord, bigger for a perfect run. */
  playSessionComplete(perfect = false) {
    if (!this.soundOn) return;
    try {
      const run = [0, 2, 3, 5, 7];
      run.forEach((s, i) => this.bell(this.pent(s), i * 0.07, 0.4, 0.08, 0.5));
      const chordAt = run.length * 0.07 + 0.02;
      [261.63, 329.63, 392, 523.25].forEach((f) =>
        this.note(f, chordAt, 1.1, { type: 'triangle', gain: 0.05, attack: 0.02, echo: 0.4 })
      );
      if (perfect) {
        [10, 12, 13, 15].forEach((s, i) =>
          this.note(this.pent(s), chordAt + 0.18 + i * 0.06, 0.3, { type: 'sine', gain: 0.04, echo: 0.7 })
        );
      }
      this.vibrate(perfect ? [20, 60, 20, 60, 40] : [20, 60, 30]);
    } catch {}
  }

  /** A lesson moved up a mastery tier: bright bell triad plus a shimmer run. */
  playTierUp() {
    if (!this.soundOn) return;
    try {
      [0, 2, 4].forEach((st, i) => this.bell(this.pent(st + 5), i * 0.09, 0.6, 0.08, 0.6));
      [12, 13, 14].forEach((st, i) =>
        this.note(this.pent(st), 0.3 + i * 0.05, 0.25, { type: 'sine', gain: 0.03, echo: 0.7 })
      );
      this.vibrate([15, 40, 15]);
    } catch {}
  }

  /** Level up: brass-ish stabs then a rising shimmer. */
  playLevelUp() {
    if (!this.soundOn) return;
    try {
      const stab = (freqs: number[], at: number, dur: number) =>
        freqs.forEach((f) => {
          this.note(f, at, dur, { type: 'sawtooth', gain: 0.022, attack: 0.012 });
          this.note(f, at, dur, { type: 'triangle', gain: 0.05, attack: 0.012, echo: 0.3 });
        });
      stab([392, 493.88, 587.33], 0, 0.14);
      stab([392, 493.88, 587.33], 0.16, 0.12);
      stab([523.25, 659.25, 783.99], 0.32, 0.9);
      [10, 11, 12, 13, 14, 15].forEach((s, i) =>
        this.note(this.pent(s), 0.4 + i * 0.045, 0.22, { type: 'sine', gain: 0.035, echo: 0.6 })
      );
      this.vibrate([30, 40, 30, 40, 60]);
    } catch {}
  }
}

export const soundEngine = new StudySoundEngine();
