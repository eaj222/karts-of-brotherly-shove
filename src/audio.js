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
  // Low wobbly cartoon groan.
  groan() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lg = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(140, t);
    o.frequency.linearRampToValueAtTime(95, t + 0.9);
    lfo.frequency.value = 7;
    lg.gain.value = 8;
    lfo.connect(lg).connect(o.frequency);
    f.type = 'lowpass';
    f.frequency.value = 700;
    f.Q.value = 6;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    o.connect(f).connect(g).connect(this.master);
    o.start(t); lfo.start(t);
    o.stop(t + 1.05); lfo.stop(t + 1.05);
  }
  // A few buzzy string-band notes.
  strut() {
    [392, 494, 587, 494].forEach((fq, i) => setTimeout(() => this.blip(fq, 0.11, 'sawtooth', 0.07), i * 120));
  }
  poof() { this.noise(0.25, 0.25, 1800); }
  beep() { this.blip(440, 0.12, 'square', 0.1); setTimeout(() => this.blip(440, 0.16, 'square', 0.1), 170); }
  airBrake() { this.noise(0.7, 0.35, 4200); this.blip(90, 0.3, 'sawtooth', 0.06); }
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

// Spoken lines through the phone's built-in text-to-speech.
// Each driver gets their own pitch and speed so they sound different.
const VOICE_STYLE = {
  joey: { pitch: 0.9, rate: 1.08 },
  nonna: { pitch: 1.35, rate: 0.95, female: true },
  bigdee: { pitch: 0.55, rate: 0.9 },
  sal: { pitch: 1.15, rate: 1.2 },
  pidge: { pitch: 1.9, rate: 1.3 },
  marge: { pitch: 1.0, rate: 1.0, female: true },
  kid: { pitch: 1.05, rate: 1.15 },
  kiki: { pitch: 1.25, rate: 1.05, female: true },
  tricorn: { pitch: 0.8, rate: 0.85 },
  rowan: { pitch: 1.1, rate: 1.3 },
  bree: { pitch: 1.3, rate: 1.15, female: true },
  wisp: { pitch: 0.4, rate: 0.7 },
  jawn: { pitch: 2.0, rate: 0.6 },
  'Big Sal': { pitch: 0.75, rate: 1.1 },
  'Tina from Tacony': { pitch: 1.2, rate: 1.1, female: true },
  'Dougie the Producer': { pitch: 1.0, rate: 1.0 },
  announcer: { pitch: 0.9, rate: 1.05 },
  judge: { pitch: 0.55, rate: 0.95 },
  santa: { pitch: 0.5, rate: 0.85 },
};
const FEMALE = /female|samantha|karen|victoria|zira|susan|allison|ava|serena|moira|tessa|fiona|joanna|salli|kimberly|google us english$/i;
const MALE = /male|daniel|alex|fred|david|mark|aaron|tom|rishi|arthur|guy/i;

export class Voice {
  constructor() {
    this.enabled = true;
    this.synth = window.speechSynthesis || null;
    this.voices = [];
    this.priority = 0;
    if (this.synth) {
      const load = () => {
        this.voices = this.synth.getVoices().filter((v) => /^en/i.test(v.lang));
      };
      load();
      this.synth.addEventListener?.('voiceschanged', load);
    }
  }

  // iPhones only allow speech after a tap, so prime it from a button press.
  unlock() {
    if (!this.synth || this.unlocked) return;
    this.unlocked = true;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    this.synth.speak(u);
  }

  pickVoice(female) {
    if (!this.voices.length) return null;
    const us = this.voices.filter((v) => /en[-_]US/i.test(v.lang));
    const pool = us.length ? us : this.voices;
    const want = pool.filter((v) => (female ? FEMALE.test(v.name) : MALE.test(v.name) && !/female/i.test(v.name)));
    return want[0] || pool[0];
  }

  // priority: 3 race-critical, 2 radio, 1 chatter. Lower priority never cuts off higher.
  say(text, who = 'announcer', priority = 1, custom = null) {
    if (!this.enabled || !this.synth) return;
    const clean = String(text).replace(/\*[^*]*\*/g, '').replace(/[^\p{L}\p{N}\s'’,.!?-]/gu, '').trim();
    if (!clean) return;
    if (this.synth.speaking && priority < this.priority) return;
    this.synth.cancel();
    const style = VOICE_STYLE[who] || custom || VOICE_STYLE.announcer;
    const u = new SpeechSynthesisUtterance(clean);
    u.pitch = style.pitch;
    u.rate = style.rate;
    u.volume = 1;
    const v = this.pickVoice(style.female);
    if (v) u.voice = v;
    this.priority = priority;
    u.onend = () => { this.priority = 0; };
    this.synth.speak(u);
  }

  stop() {
    if (this.synth) this.synth.cancel();
    this.priority = 0;
  }
}

// Voice settings for racers made in the creator.
export function customVoice(driver) {
  const heavy = driver.weight === 'heavy';
  const light = driver.weight === 'light';
  return { pitch: heavy ? 0.75 : light ? 1.25 : 1.0, rate: 1.05 };
}
