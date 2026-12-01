/* 디어모먼트 — music box (public-domain melody, no audio files) */

const F = {
  G2: 98.0, C3: 130.81, E3: 164.81, G3: 196.0, A3: 220.0,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99
};

/* Jingle Bells (1857, public domain) — gentle music-box arrangement */
const MELODY = [
  ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 1], ['G4', 1], ['C4', 1], ['D4', 1], ['E4', 4],
  ['F4', 1], ['F4', 1], ['F4', 1], ['F4', 1],
  ['F4', 1], ['E4', 1], ['E4', 1], ['E4', 1],
  ['E4', 1], ['D4', 1], ['D4', 1], ['E4', 1], ['D4', 2], ['G4', 2],
  ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 1], ['G4', 1], ['C4', 1], ['D4', 1], ['E4', 4],
  ['F4', 1], ['F4', 1], ['F4', 1], ['F4', 1],
  ['F4', 1], ['E4', 1], ['E4', 1], ['E4', 1],
  ['G4', 1], ['G4', 1], ['F4', 1], ['D4', 1], ['C4', 4],
  ['REST', 4]
];
const BASS = ['C3', 'G3', 'C3', 'G3', 'F3', 'C3', 'G2', 'C3'];

export class MusicBox {
  constructor() {
    this.ctx = null;
    this.playing = false;
    this.timer = null;
    this.gain = null;
  }
  _init() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) throw new Error('no audio');
    this.ctx = new Ctx();
    this.gain = this.ctx.createGain();
    this.gain.gain.value = 0;
    this.gain.connect(this.ctx.destination);
    /* small generated hall */
    const len = Math.floor(this.ctx.sampleRate * 1.6);
    const ir = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6) * 0.24;
    }
    this.verb = this.ctx.createConvolver();
    this.verb.buffer = ir;
    this.wet = this.ctx.createGain();
    this.wet.gain.value = 0.5;
    this.verb.connect(this.wet);
    this.wet.connect(this.gain);
  }
  _note(freq, t, dur, vol) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.gain);
    g.connect(this.verb);
    [1, 2.01, 3.02].forEach((mult, i) => {
      const o = ctx.createOscillator();
      o.type = i === 0 ? 'triangle' : 'sine';
      o.frequency.value = freq * mult;
      const pg = ctx.createGain();
      pg.gain.value = [1, 0.18, 0.07][i];
      o.connect(pg); pg.connect(g);
      o.start(t); o.stop(t + dur + 0.05);
    });
  }
  async start() {
    this._init();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this.playing = true;
    this.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.gain.gain.setValueAtTime(this.gain.gain.value, this.ctx.currentTime);
    this.gain.gain.linearRampToValueAtTime(0.16, this.ctx.currentTime + 1.2);
    this._schedule();
  }
  _schedule() {
    const UNIT = 0.30;              /* seconds per eighth */
    let t = this.ctx.currentTime + 0.15;
    let barLen = 0;
    MELODY.forEach(([n, len]) => {
      if (n !== 'REST') this._note(F[n] || 440, t, Math.min(len * UNIT * 2.4, 2.6), 0.2);
      t += len * UNIT;
      barLen += len * UNIT;
    });
    /* bass every 4 eighths */
    let bt = this.ctx.currentTime + 0.15;
    for (let i = 0; i < Math.ceil(barLen / (UNIT * 4)); i++) {
      const b = BASS[i % BASS.length];
      this._note(F[b], bt, 2.2, 0.075);
      bt += UNIT * 4;
    }
    const total = barLen * 1000;
    this.timer = setTimeout(() => { if (this.playing) this._schedule(); }, total - 350);
  }
  stop() {
    this.playing = false;
    clearTimeout(this.timer);
    if (this.gain) {
      this.gain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.gain.gain.setValueAtTime(this.gain.gain.value, this.ctx.currentTime);
      this.gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.5);
    }
  }
  toggle() {
    if (this.playing) { this.stop(); return false; }
    this.start(); return true;
  }
}

export const musicBox = new MusicBox();
