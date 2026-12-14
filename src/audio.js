// All sounds are synthesized with Web Audio, so there are no sound files to load.
export class Sound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.engine = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? 0.6 : 0;
    this.master.connect(this.ctx.destination);
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.6 : 0;
  }

  // A cracked-bronze bell: inharmonic partials with long decay.
  bell(cracked = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 196;
    const partials = [0.5, 1, 1.19, 1.56, 2, 2.66, 3.01];
    partials.forEach((p, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = base * p * (cracked ? 1 + (i % 2 ? 0.013 : -0.009) : 1);
      const amp = 0.22 / (i + 1);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (cracked ? 0.6 : 2.4) / (1 + i * 0.25));
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 3);
    });
  }

  blip(freq = 880, dur = 0.08, type = 'square', vol = 0.12) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 1.5, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  noise(dur = 0.4, vol = 0.25, filterFreq = 1200) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
  }

  boost() { this.noise(0.6, 0.3, 2400); this.blip(220, 0.3, 'sawtooth', 0.08); }
  hit() { this.noise(0.35, 0.4, 500); this.blip(120, 0.2, 'triangle', 0.2); }
  pickup() { this.blip(660, 0.06); setTimeout(() => this.blip(990, 0.08), 70); }
  token() { this.blip(1320, 0.05, 'sine', 0.08); }
  splash() { this.noise(0.5, 0.3, 3000); }
  gavel() { this.blip(90, 0.12, 'square', 0.3); setTimeout(() => this.blip(90, 0.12, 'square', 0.3), 180); }
  horn() { this.blip(330, 0.25, 'sawtooth', 0.12); this.blip(415, 0.25, 'sawtooth', 0.08); }

  startEngine() {
    if (!this.ctx || this.engine) return;
    const o = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o2.type = 'square';
    f.type = 'lowpass';
    f.frequency.value = 600;
    g.gain.value = 0.05;
    o.connect(f);
    o2.connect(f);
    f.connect(g).connect(this.master);
    o.start();
    o2.start();
    this.engine = { o, o2, f, g };
  }

  setEngine(speedRatio, boosting) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const freq = 55 + speedRatio * 110 + (boosting ? 40 : 0);
    this.engine.o.frequency.setTargetAtTime(freq, t, 0.05);
    this.engine.o2.frequency.setTargetAtTime(freq * 0.5, t, 0.05);
    this.engine.f.frequency.setTargetAtTime(400 + speedRatio * 900, t, 0.05);
  }

  stopEngine() {
    if (!this.engine) return;
    this.engine.o.stop();
    this.engine.o2.stop();
    this.engine = null;
  }
}
