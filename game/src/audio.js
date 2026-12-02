// Synthesised sound: every effect is built from oscillators at run time, so
// the game ships no audio files and makes no network request. All calls are
// guarded — a browser that refuses audio must never break the game.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = 0;
    this.musicStep = 0;
  }

  // Lazily create the context on the first user gesture or first sound.
  ensure() {
    if (this.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
    } catch {
      return false;
    }
    return true;
  }

  resume() {
    if (this.ensure() && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  // One short tone: frequency sweep, shape and length describe the effect.
  tone(freqFrom, freqTo, dur, type, vol, delay = 0) {
    if (this.muted || !this.ensure() || !this.ctx) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqFrom, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Sound is garnish; never let it throw into the game loop.
    }
  }

  collect(combo) {
    const base = 520 + Math.min(combo, 8) * 45;
    this.tone(base, base * 1.5, 0.09, 'sine', 0.16);
    this.tone(base * 2, base * 2.4, 0.07, 'triangle', 0.07, 0.04);
  }

  gold() {
    [660, 830, 990, 1320].forEach((f, i) => this.tone(f, f, 0.12, 'triangle', 0.12, i * 0.05));
  }

  powerup() {
    this.tone(300, 900, 0.22, 'sawtooth', 0.07);
    this.tone(600, 1200, 0.2, 'sine', 0.12, 0.06);
  }

  dash() {
    this.tone(900, 180, 0.16, 'sawtooth', 0.08);
  }

  shatter() {
    this.tone(220, 60, 0.18, 'square', 0.14);
    this.tone(1400, 300, 0.1, 'triangle', 0.1, 0.02);
  }

  nearMiss() {
    this.tone(1200, 1600, 0.06, 'sine', 0.08);
  }

  hit() {
    this.tone(160, 40, 0.35, 'sawtooth', 0.22);
    this.tone(90, 30, 0.4, 'square', 0.16, 0.03);
  }

  shieldBreak() {
    this.tone(700, 200, 0.25, 'triangle', 0.18);
  }

  waveClear() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.16, 'triangle', 0.13, i * 0.07));
  }

  bossRoar() {
    this.tone(70, 45, 0.7, 'sawtooth', 0.2);
    this.tone(110, 55, 0.6, 'square', 0.1, 0.1);
  }

  gameOver() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, f * 0.94, 0.32, 'triangle', 0.14, i * 0.18));
  }

  // A slow two-note drone under the game, stepped by the caller each frame.
  // Quiet on purpose: the trench hums, it does not sing.
  musicTick(dt) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 0.55;
    const roots = [110, 110, 130.8, 98];
    const root = roots[this.musicStep % roots.length];
    this.musicStep += 1;
    this.tone(root, root, 0.5, 'sine', 0.035);
    if (this.musicStep % 4 === 2) this.tone(root * 1.5, root * 1.5, 0.4, 'sine', 0.02);
  }
}
