// Placeholder sound (decision #6): synthesised with Web Audio until Higgsfield / team sounds replace it.
// 2026-11-27: each method plays its file from config/sounds.ts first (audio/bank.ts); the synth is the fallback.
// Every public method maps to one sound name in §22 so files can be swapped in one place later.
import { playSound, setBankMuted } from './bank';

export class Sfx {
  /** The sound file for `id`, when one is loaded (muted counts as played). */
  private file(id: string): boolean {
    if (this.muted) return false;
    return playSound(id);
  }

  /** The file for `id` when it is loaded, else `fallback` (an existing synth sound). */
  either(id: string, fallback: () => void) {
    if (!this.file(id)) fallback();
  }

  /** A sound that only exists as a file (new cues of docs/sound-list.md): silent until its file is loaded. */
  cue(id: string) {
    if (!this.muted) playSound(id);
  }

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;

  /** Lobby sound switch, shared by every scene and kept across visits. */
  static globalMuted = (() => {
    try {
      return localStorage.getItem('ftn.mute') === '1';
    } catch {
      return false;
    }
  })();

  static setGlobalMuted(on: boolean) {
    Sfx.globalMuted = on;
    setBankMuted(on);
    try {
      localStorage.setItem('ftn.mute', on ? '1' : '0');
    } catch {
      /* ignore */
    }
  }

  private ensure(): AudioContext | null {
    if (this.muted || Sfx.globalMuted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private tone(freq: number, dur: number, o: { type?: OscillatorType; gain?: number; when?: number; slideTo?: number; attack?: number } = {}) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t = ctx.currentTime + (o.when ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain ?? 0.2, t + (o.attack ?? 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private noise(dur: number, o: { gain?: number; when?: number; freq?: number; q?: number; type?: BiquadFilterType; sweepTo?: number } = {}) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t = ctx.currentTime + (o.when ?? 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.frequency.setValueAtTime(o.freq ?? 2000, t);
    if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(o.sweepTo, t + dur);
    f.Q.value = o.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(o.gain ?? 0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  // ───────── the king's Russian roulette (2026-12-02): the RUL-xx files (ElevenLabs), the synth as fallback
  /** The revolver's hammer pulled back. */
  cock() {
    if (this.file('RUL-02')) return;
    this.noise(0.05, { gain: 0.35, freq: 3200, q: 4 });
    this.noise(0.04, { gain: 0.3, freq: 2200, q: 5, when: 0.07 });
  }

  /** An empty chamber: a dry metal click. */
  dryClick() {
    if (this.file('RUL-03')) return;
    this.noise(0.035, { gain: 0.5, freq: 4200, q: 6 });
    this.tone(1900, 0.04, { type: 'square', gain: 0.05 });
  }

  /** The shot. */
  gunshot() {
    if (this.file('RUL-04')) return;
    this.noise(0.08, { gain: 0.9, freq: 5000, type: 'highpass' });
    this.noise(0.9, { gain: 0.6, freq: 900, type: 'lowpass', sweepTo: 120 });
    this.tone(90, 0.6, { gain: 0.4, slideTo: 30 });
  }

  /** The cylinder spun: a run of fast ratchet ticks, slowing down. */
  spin() {
    if (this.file('RUL-05')) return;
    let t = 0;
    for (let i = 0; i < 16; i++) {
      this.noise(0.02, { gain: 0.22, freq: 3600, q: 5, when: t });
      t += 0.035 + i * 0.006;
    }
  }

  /** Hammer raise. */
  raise() {
    if (this.file('ENH-01')) return;
    this.noise(0.18, { gain: 0.05, freq: 600, sweepTo: 1800, q: 0.8 });
  }

  /** Metal impact. `weight` 0..5 grows with the weapon's milestone tier (§7.4, §22). */
  strike(weight: number) {
    if (this.file(`ENH-02-${Math.min(4, Math.max(1, Math.floor(weight) + 1))}`)) return;
    const base = 520 - weight * 55;
    this.noise(0.08, { gain: 0.35, freq: 4200, type: 'highpass', q: 0.7 });
    this.tone(base, 0.55 + weight * 0.12, { type: 'triangle', gain: 0.22 });
    this.tone(base * 2.76, 0.4 + weight * 0.08, { gain: 0.1 });
    this.tone(base * 5.4, 0.25, { gain: 0.05 });
    this.tone(70 + weight * 4, 0.25 + weight * 0.05, { gain: 0.3 + weight * 0.04, slideTo: 40 });
    if (weight >= 2) this.tone(base * 1.5, 1.1, { type: 'sine', gain: 0.05 + weight * 0.01, when: 0.02 }); // magic resonance
  }

  /**
   * 대성공: a sharper, brighter metal ring right on the blow (inharmonic partials like struck steel),
   * then a short rising sparkle. The ring is on the impact itself so sound, sparks and number land together.
   */
  great() {
    if (this.file('ENH-04')) return;
    this.noise(0.05, { gain: 0.3, freq: 7000, type: 'highpass', q: 0.9 });
    [1760, 2637, 3951, 5274].forEach((f, i) => this.tone(f, 0.9 - i * 0.15, { type: i === 0 ? 'triangle' : 'sine', gain: 0.13 - i * 0.025, attack: 0.001 }));
    [1046.5, 1318.5, 1568].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', gain: 0.07, when: 0.04 + i * 0.04 }));
  }

  /** 성공: one short clean ping on the blow. */
  success() {
    if (this.file('ENH-03')) return;
    this.tone(1320, 0.28, { type: 'sine', gain: 0.1, attack: 0.002 });
    this.tone(1980, 0.18, { type: 'sine', gain: 0.04, attack: 0.002 });
  }

  keep() {
    if (this.file('ENH-05')) return;
    this.tone(140, 0.22, { type: 'sine', gain: 0.18, slideTo: 90 });
  }

  down() {
    if (this.file('ENH-06')) return;
    this.tone(420, 0.45, { type: 'sawtooth', gain: 0.07, slideTo: 120 });
    this.noise(0.35, { gain: 0.12, freq: 900, sweepTo: 200, q: 3 });
  }

  /** 파괴: a short, dry break — crack, a scatter of shards, a low thud. */
  shatter() {
    if (this.file('ENH-07')) return;
    this.noise(0.28, { gain: 0.42, freq: 3000, type: 'highpass' });
    for (let i = 0; i < 6; i++) this.tone(1800 + Math.random() * 2600, 0.08 + Math.random() * 0.1, { gain: 0.05, when: Math.random() * 0.14 });
    this.tone(90, 0.32, { gain: 0.3, slideTo: 35 });
  }

  /** "순간적인 정적" after destruction: duck everything for a moment. */
  silence(ms: number) {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime + 0.22;
    this.master.gain.setValueAtTime(0.55, t);
    this.master.gain.linearRampToValueAtTime(0.0001, t + 0.05);
    this.master.gain.setValueAtTime(0.0001, t + ms / 1000);
    this.master.gain.linearRampToValueAtTime(0.55, t + ms / 1000 + 0.25);
  }

  // ───────── the king's wrath (unpaid rent ends the run, 2026-11-26)
  /** A low rumble under the dark: the king is coming. */
  rumble(dur = 2.4) {
    if (this.file('KNG-05')) return;
    this.noise(dur, { gain: 0.22, freq: 90, type: 'lowpass', q: 0.7 });
    this.tone(38, dur, { type: 'sawtooth', gain: 0.08, attack: 0.6 });
  }

  /** One heartbeat (lub-dub). */
  heartbeat() {
    if (this.file('CRD-03')) return;
    this.tone(62, 0.16, { gain: 0.35, slideTo: 40 });
    this.tone(55, 0.14, { gain: 0.25, slideTo: 38, when: 0.18 });
  }

  /** The doors slam open. */
  slam() {
    if (this.file('KNG-01')) return;
    this.noise(0.5, { gain: 0.5, freq: 400, type: 'lowpass' });
    this.tone(48, 0.9, { gain: 0.45, slideTo: 28 });
    this.noise(0.12, { gain: 0.25, freq: 2500, type: 'highpass' });
  }

  /** The king's voice: a deep, rough roar under the words. */
  roar(dur = 1.4) {
    if (this.file('KNG-02')) return;
    this.tone(70, dur, { type: 'sawtooth', gain: 0.16, slideTo: 52, attack: 0.05 });
    this.tone(105, dur, { type: 'square', gain: 0.05, slideTo: 80, attack: 0.05 });
    this.noise(dur, { gain: 0.16, freq: 380, sweepTo: 220, q: 2.5 });
  }

  /** A shriek of metal as the forge is torn away. */
  shriek() {
    this.tone(1900, 0.9, { type: 'sawtooth', gain: 0.05, slideTo: 300 });
    this.noise(0.9, { gain: 0.18, freq: 3500, sweepTo: 600, q: 4 });
  }

  awaken(tier: number) {
    if (this.file('ENH-09')) return;
    [392, 523.25, 659.25, 783.99].forEach((f, i) => this.tone(f * (1 + tier * 0.05), 1.2, { type: 'sine', gain: 0.08, when: 0.25 + i * 0.12 }));
  }

  click() {
    if (this.file('UI-01')) return;
    this.tone(1400, 0.05, { type: 'square', gain: 0.03 });
  }

  // ───────── economy
  coin() {
    if (this.file('ECO-01')) return;
    [1568, 2093, 2637].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', gain: 0.06, when: i * 0.06 }));
  }

  denied() {
    if (this.file('UI-02')) return;
    this.tone(220, 0.14, { type: 'square', gain: 0.04, slideTo: 160 });
  }

  revive() {
    if (this.file('ENH-12')) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.6, { type: 'sine', gain: 0.09, when: i * 0.07 }));
    this.noise(0.5, { gain: 0.06, freq: 800, sweepTo: 4000, q: 0.8 });
  }

  // ───────── night combat (§22 전투 사운드)
  swing(heavy: boolean) {
    if (this.file(heavy ? 'DUL-01-heavy' : 'DUL-01-light')) return;
    this.noise(heavy ? 0.22 : 0.14, { gain: heavy ? 0.12 : 0.08, freq: heavy ? 700 : 1400, sweepTo: heavy ? 300 : 3200, q: 1.2 });
  }

  hit(count: number) {
    if (this.file('DUL-02')) return;
    const g = Math.min(0.16, 0.06 + count * 0.01);
    this.noise(0.06, { gain: g, freq: 2400, type: 'highpass' });
    this.tone(180, 0.09, { gain: g, slideTo: 90 });
  }

  /** A critical hit: the hit, bigger (DUL-10-crit; falls back to the hit). */
  crit() {
    if (this.file('DUL-10-crit')) return;
    this.hit(6);
  }

  kill() {
    if (this.file('DUL-05')) return;
    this.tone(320 + Math.random() * 80, 0.08, { type: 'square', gain: 0.025, slideTo: 140 });
  }

  hurt() {
    if (this.file('DUL-03')) return;
    this.tone(110, 0.25, { type: 'sawtooth', gain: 0.12, slideTo: 60 });
  }

  dodge() {
    if (this.file('DUL-04')) return;
    this.noise(0.16, { gain: 0.07, freq: 900, sweepTo: 2600, q: 0.7 });
  }

  gem() {
    if (this.file('PRK-01')) return;
    this.tone(1500 + Math.random() * 300, 0.05, { type: 'sine', gain: 0.025 });
  }

  levelUp() {
    if (this.file('SKL-01')) return;
    [659.25, 830.61, 987.77, 1318.5].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', gain: 0.08, when: i * 0.06 }));
  }

  boom() {
    this.noise(0.4, { gain: 0.25, freq: 300, type: 'lowpass' });
    this.tone(70, 0.4, { gain: 0.25, slideTo: 35 });
  }

  dawn() {
    if (this.file('EVE-02')) return;
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 1.4, { type: 'sine', gain: 0.07, when: i * 0.12 }));
  }

  fall() {
    [392, 349.23, 311.13, 261.63].forEach((f, i) => this.tone(f, 0.7, { type: 'triangle', gain: 0.08, when: i * 0.22 }));
  }
}
