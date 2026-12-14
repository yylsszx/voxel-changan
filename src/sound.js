/**
 * sound.js —— 程序化音效（WebAudio，零音频素材）
 * 凿石 · 落块 · 足音 · 风声虫鸣 · 图志清磬
 */

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.6;
    this.ambience = true;
    this._wind = null;
    this._cricketTimer = 0;
    this._birdTimer = 5;
  }

  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }

  /** 短噪声脉冲 */
  _burst(dur, freq, q, vol, type = 'bandpass') {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const n = ctx.sampleRate * dur;
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 1.6;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start();
  }

  _tone(freq, dur, vol, type = 'sine', slide = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(this.master);
    o.start(); o.stop(ctx.currentTime + dur);
  }

  break_() { this._burst(0.12, 900 + Math.random() * 600, 1.2, 0.5); this._tone(180, 0.09, 0.18, 'triangle', 0.6); }
  place() { this._burst(0.06, 500, 2, 0.35); this._tone(140, 0.08, 0.22, 'sine', 0.7); }
  step() { this._burst(0.03, 400 + Math.random() * 200, 1, 0.07); }
  jump() { this._burst(0.05, 700, 1, 0.06); }
  ui() { this._tone(880, 0.06, 0.12, 'sine'); }
  /** 发现新胜迹 · 五声音阶清磬 */
  chime() {
    this._tone(660, 0.5, 0.16, 'sine');
    setTimeout(() => this._tone(880, 0.6, 0.14, 'sine'), 90);
    setTimeout(() => this._tone(1320, 0.8, 0.1, 'sine'), 200);
  }

  /** 风与晨昏虫鸟（每帧驱动） */
  ambient(dt, night) {
    if (!this.ctx || !this.ambience) return;
    if (!this._wind) {
      const ctx = this.ctx;
      const n = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * 0.16;
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
      const g = ctx.createGain(); g.gain.value = 0.05;
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start();
      this._wind = { src, g };
    }
    this._wind.g.gain.value = 0.03 + Math.sin(performance.now() / 2400) * 0.012;

    this._birdTimer -= dt;
    if (this._birdTimer <= 0 && night < 0.5) {
      this._birdTimer = 4 + Math.random() * 8;
      const base = 1800 + Math.random() * 1200;
      this._tone(base, 0.14, 0.05, 'sine', 1.35);
      setTimeout(() => this._tone(base * 1.2, 0.1, 0.04, 'sine', 0.8), 160);
    }
    this._cricketTimer -= dt;
    if (this._cricketTimer <= 0 && night >= 0.5) {
      this._cricketTimer = 1.4 + Math.random() * 2;
      for (let i = 0; i < 3; i++) setTimeout(() => this._burst(0.03, 4200, 8, 0.045), i * 70);
    }
  }
}
