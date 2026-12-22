// Retro synth sound effects built entirely with the Web Audio API (no audio files).

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// Half a second of 8-bit silence as a WAV, for the keep-alive element below.
function silentWavUrl() {
  const rate = 8000;
  const n = rate / 2;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const str = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  str(36, 'data');
  v.setUint32(40, n, true);
  new Uint8Array(buf, 44).fill(128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

export class Synth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.keepAlive = null;
    this.muted = false;
    this.chompFlip = false;
    this.loop = null;
    this.loopMode = 'none';
    try {
      this.muted = localStorage.getItem('pizzaman-muted') === '1';
    } catch {
      /* storage unavailable */
    }
  }

  // iOS mutes plain Web Audio when the phone is on silent. A looping silent
  // <audio> element makes it treat the game as media, which still plays.
  playThroughSilentSwitch() {
    try {
      if (!this.keepAlive) {
        const el = document.createElement('audio');
        el.setAttribute('playsinline', '');
        el.setAttribute('x-webkit-airplay', 'deny');
        el.loop = true;
        el.src = silentWavUrl();
        this.keepAlive = el;
      }
      if (this.keepAlive.paused) this.keepAlive.play().catch(() => {});
    } catch {
      /* not supported */
    }
  }

  // Must be called from a user gesture (iOS requirement).
  unlock() {
    try {
      // Safari 17+: play through the silent switch like a game/media app.
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch {
      /* not supported */
    }
    if (!this.muted) this.playThroughSilentSwitch();
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      // prime with a silent buffer (old iOS needs this)
      const b = this.ctx.createBuffer(1, 1, 22050);
      const s = this.ctx.createBufferSource();
      s.buffer = b;
      s.connect(this.ctx.destination);
      s.start(0);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  suspend() {
    this.keepAlive?.pause();
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  setMuted(m) {
    this.muted = m;
    if (m) this.keepAlive?.pause();
    else this.playThroughSilentSwitch();
    try {
      localStorage.setItem('pizzaman-muted', m ? '1' : '0');
    } catch {
      /* ignore */
    }
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.02);
  }

  get ready() {
    return this.ctx && this.ctx.state === 'running';
  }

  tone({ type = 'square', f0, f1 = f0, dur = 0.1, vol = 0.15, at = 0, curve = 'exp' }) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) {
      if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      else o.frequency.linearRampToValueAtTime(f1, t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.setValueAtTime(vol, t + Math.max(0.006, dur - 0.02));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  chomp() {
    this.chompFlip = !this.chompFlip;
    if (this.chompFlip) this.tone({ type: 'triangle', f0: 520, f1: 180, dur: 0.075, vol: 0.32 });
    else this.tone({ type: 'triangle', f0: 180, f1: 520, dur: 0.075, vol: 0.32 });
  }

  power() {
    this.tone({ type: 'square', f0: 220, f1: 880, dur: 0.18, vol: 0.12 });
  }

  eatTopping() {
    this.tone({ type: 'square', f0: 160, f1: 1800, dur: 0.32, vol: 0.12 });
    this.tone({ type: 'triangle', f0: 320, f1: 2400, dur: 0.32, vol: 0.12 });
  }

  bonus() {
    [72, 76, 79, 84, 88].forEach((n, i) => this.tone({ type: 'square', f0: midi(n), dur: 0.06, vol: 0.1, at: i * 0.05 }));
  }

  extraLife() {
    for (let i = 0; i < 6; i++) this.tone({ type: 'square', f0: midi(i % 2 ? 84 : 88), dur: 0.07, vol: 0.1, at: i * 0.09 });
  }

  death() {
    for (let i = 0; i < 9; i++) {
      const hi = 900 - i * 70;
      this.tone({ type: 'square', f0: hi, f1: hi * 0.55, dur: 0.13, vol: 0.11, at: i * 0.13, curve: 'lin' });
    }
    this.tone({ type: 'triangle', f0: 300, f1: 60, dur: 0.12, vol: 0.3, at: 1.25 });
    this.tone({ type: 'triangle', f0: 300, f1: 60, dur: 0.12, vol: 0.3, at: 1.42 });
  }

  // An original, upbeat "tarantella" style intro jingle. ~4 seconds.
  jingle() {
    const step = 0.125;
    const lead = [
      76, 0, 79, 76, 84, 0, 83, 81, 79, 0, 76, 0, 77, 79, 81, 0,
      79, 0, 81, 79, 77, 0, 76, 74, 72, 76, 79, 84, 88, 0, 84, 0,
    ];
    const bass = [48, 55, 52, 55, 53, 60, 57, 60, 55, 62, 59, 62, 48, 55, 60, 0];
    lead.forEach((n, i) => {
      if (n) this.tone({ type: 'square', f0: midi(n), dur: step * 0.9, vol: 0.09, at: i * step });
    });
    bass.forEach((n, i) => {
      if (n) this.tone({ type: 'triangle', f0: midi(n), dur: step * 1.8, vol: 0.28, at: i * step * 2 });
    });
    return lead.length * step;
  }

  levelUp() {
    [72, 76, 79, 84, 79, 84, 88, 91].forEach((n, i) =>
      this.tone({ type: 'square', f0: midi(n), dur: 0.09, vol: 0.09, at: i * 0.09 })
    );
  }

  // Continuous background loop: 'none' | 'siren' | 'fright' | 'eyes'
  setLoop(mode, intensity = 0) {
    if (!this.ready) return;
    if (!this.loop) {
      const o = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      lfo.type = 'triangle';
      g.gain.value = 0;
      lfo.connect(lfoGain).connect(o.frequency);
      o.connect(g).connect(this.master);
      o.start();
      lfo.start();
      this.loop = { o, lfo, lfoGain, g, intensity: -1 };
    }
    const L = this.loop;
    const t = this.ctx.currentTime;
    if (mode === this.loopMode && (mode !== 'siren' || Math.abs(intensity - L.intensity) < 0.05)) return;
    this.loopMode = mode;
    L.intensity = intensity;
    const set = (param, v) => param.setTargetAtTime(v, t, 0.03);
    if (mode === 'none') {
      set(L.g.gain, 0);
      return;
    }
    if (mode === 'siren') {
      L.o.type = 'triangle';
      L.lfo.type = 'triangle';
      set(L.o.frequency, 420 + intensity * 260);
      set(L.lfo.frequency, 2.6 + intensity * 2.4);
      set(L.lfoGain.gain, 140 + intensity * 60);
      set(L.g.gain, 0.07);
    } else if (mode === 'fright') {
      L.o.type = 'square';
      L.lfo.type = 'sawtooth';
      set(L.o.frequency, 260);
      set(L.lfo.frequency, 7.5);
      set(L.lfoGain.gain, 110);
      set(L.g.gain, 0.035);
    } else if (mode === 'eyes') {
      L.o.type = 'square';
      L.lfo.type = 'sawtooth';
      set(L.o.frequency, 1100);
      set(L.lfo.frequency, 14);
      set(L.lfoGain.gain, 500);
      set(L.g.gain, 0.025);
    }
  }
}
