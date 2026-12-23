// The sound of the close view: rain, wind and fire are made here from noise, the music is in the app or in the user's own folder.
// It starts and ends with the close view, and nothing here comes from the internet. While the YouTube player is on, the music here waits (`hold`).
const TRACKS = { rain: ['glad-to-be-stuck-inside', 'morning-coffee', 'a-little-shade'], blue: ['vintage', 'whatever', 'ramen'], winter: ['fire-place', 'snow-drift', 'first-snow'] };
const R = Math.random, rr = (a, b) => a + (b - a) * R(), shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(R() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; };

export class Sound {
  constructor({ scene, on, vol, own = [] }) {
    const c = this.c = new AudioContext({ latencyHint: 'playback' }); this.on = on; this.vol = vol; this.own = own; this.nodes = []; this.list = []; this.bad = 0;
    this.out = c.createGain(); this.out.gain.value = 0; this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.out.connect(this.comp).connect(c.destination);
    this.air = c.createGain(); this.air.gain.value = 0; this.air.connect(this.out); this.mus = c.createGain(); this.mus.gain.value = 0; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000; this.mus.connect(lp).connect(this.out);
    this.el = new Audio(); this.el.preload = 'auto'; c.createMediaElementSource(this.el).connect(this.mus); this.el.onended = () => this.song(); this.el.onerror = () => { if (this.el.src && !this.gone && ++this.bad < 6) setTimeout(() => this.gone || this.song(), 400); }; this.el.onplaying = () => { this.bad = 0; };
    this.noise = [0, 1, 2].map((k) => this.make(k)); this.scene(scene); this.level();
  }
  make(kind) {                                          // 0 white, 1 pink, 2 brown; 7 s in stereo, the ends melt together
    const c = this.c, n = Math.floor(c.sampleRate * 7), f = Math.floor(c.sampleRate * 0.5), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const x = new Float32Array(n + f); let p = [0, 0, 0], z = 0; for (let i = 0; i < n + f; i++) { const w = R() * 2 - 1; if (kind === 0) x[i] = w * 0.5; else if (kind === 1) { p[0] = 0.99765 * p[0] + w * 0.099; p[1] = 0.963 * p[1] + w * 0.2965; p[2] = 0.57 * p[2] + w * 1.0527; x[i] = (p[0] + p[1] + p[2] + w * 0.1848) * 0.16; } else { z = (z + 0.02 * w) / 1.02; x[i] = z * 3.2; } } const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = i < f ? x[i] * Math.sqrt(i / f) + x[n + i] * Math.sqrt(1 - i / f) : x[i]; }
    return b;
  }
  bed(kind, type, freq, q, gain, wob, speed) {
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise[kind]; s.loop = true; s.loopStart = 0; s.playbackRate.value = rr(0.96, 1.04); f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain; s.connect(f).connect(g).connect(this.air); s.start(0, R() * 6); this.nodes.push(s);
    if (wob) { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = speed; a.gain.value = gain * wob; o.connect(a).connect(g.gain); o.start(); this.nodes.push(o); const o2 = c.createOscillator(), a2 = c.createGain(); o2.frequency.value = speed * 0.37; a2.gain.value = freq * 0.3; o2.connect(a2).connect(f.frequency); o2.start(); this.nodes.push(o2); }
  }
  tick(at, len, freq, q, gain, type = 'bandpass') {      // one drop on the glass or one crack of the fire
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.noise[0]; f.type = type; f.frequency.value = freq; f.Q.value = q; p.pan.value = rr(-0.8, 0.8); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.0015); g.gain.exponentialRampToValueAtTime(0.0001, at + len); s.connect(f).connect(g).connect(p).connect(this.air); s.start(at, R() * 6, len + 0.03);
  }
  scene(k) {
    const c = this.c, now = c.currentTime; if (k === this.k) return; this.k = k; this.air.gain.cancelScheduledValues(now); this.air.gain.setTargetAtTime(0, now, 0.25); const old = this.nodes; this.nodes = []; clearTimeout(this.st);
    this.st = setTimeout(() => {
      if (this.gone) return; for (const n of old) { try { n.stop(); } catch { /* it ended */ } n.disconnect(); }
      if (k === 'rain') { this.bed(1, 'lowpass', 2600, 0.3, 0.34, 0.1, 0.07); this.bed(0, 'highpass', 3800, 0.2, 0.034, 0.16, 0.11); this.bed(2, 'lowpass', 240, 0.4, 0.3, 0.25, 0.05); }
      else if (k === 'blue') { this.bed(2, 'lowpass', 340, 0.5, 0.34, 0.4, 0.06); this.bed(1, 'bandpass', 620, 0.8, 0.07, 0.6, 0.09); }
      else { this.bed(2, 'lowpass', 300, 0.6, 0.26, 0.5, 0.08); this.bed(1, 'bandpass', 480, 1.4, 0.05, 0.7, 0.05); this.bed(1, 'bandpass', 900, 0.6, 0.06, 0.3, 3.1); }
      this.air.gain.setTargetAtTime({ rain: 0.42, blue: 0.34, winter: 0.34 }[k], c.currentTime, 0.8); this.at = c.currentTime + 0.2; clearInterval(this.iv); this.iv = setInterval(() => this.drops(), 900); this.drops();
    }, 700); this.list = []; this.song();
  }
  drops() {                                              // planned 2.5 s ahead, so a slow timer makes no hole
    if (this.gone || this.c.state !== 'running') return; const end = this.c.currentTime + 2.5; this.at = Math.max(this.at || 0, this.c.currentTime + 0.05);
    while (this.at < end) { if (this.k === 'rain') { this.at += -Math.log(1 - R()) * 0.085; const s = R() ** 3; this.tick(this.at, rr(0.012, 0.05), rr(1400, 5200) - s * 800, rr(2, 9), 0.05 + s * 0.24); } else if (this.k === 'winter') { this.at += -Math.log(1 - R()) * 0.34; const n = R() < 0.18 ? 5 : 1; for (let i = 0; i < n; i++) this.tick(this.at + i * rr(0.012, 0.05), rr(0.006, 0.03), rr(900, 4200), rr(1, 5), 0.06 + R() ** 4 * 0.5); } else this.at = end; }
  }
  song() {                                               // the next piece in a new order; every piece once before one comes again
    if (this.gone) return; if (!this.list.length) { const l = this.own.length ? this.own.map((n) => '/music/' + encodeURIComponent(n)) : TRACKS[this.k].map((n) => `/assets/music/${n}.ogg`); this.list = shuffle(l); if (this.list.length > 1 && this.list[0] === this.cur) this.list.push(this.list.shift()); }
    const next = this.cur = this.list.shift(), now = this.c.currentTime, g = this.mus.gain; g.cancelScheduledValues(now); g.setTargetAtTime(0, now, 0.3); clearTimeout(this.sw); this.sw = setTimeout(() => { if (this.gone) return; this.el.src = next; if (this.on && !this.held) this.el.play().catch(() => {}); g.cancelScheduledValues(this.c.currentTime); g.setTargetAtTime(this.own.length ? 0.5 : 0.8, this.c.currentTime + 0.3, 1.2); }, this.el.src ? 1100 : 200);
  }
  level() { const c = this.c; clearTimeout(this.pause); if (this.on) { c.resume().catch(() => {}); if (this.el.src && this.el.paused && !this.held) this.el.play().catch(() => {}); } this.out.gain.cancelScheduledValues(c.currentTime); this.out.gain.setTargetAtTime(this.on ? this.vol ** 1.5 : 0, c.currentTime, 0.25); if (!this.on) this.pause = setTimeout(() => { if (!this.on && !this.gone) { this.el.pause(); c.suspend().catch(() => {}); } }, 1500); }
  hold(v) { if (this.gone || v === !!this.held) return; this.held = v; if (v) this.el.pause(); else this.level(); }
  set(on, vol) { this.on = on; this.vol = vol; this.level(); }
  free() { this.gone = true; clearInterval(this.iv); for (const k of ['st', 'sw', 'pause']) clearTimeout(this[k]); const c = this.c; this.out.gain.cancelScheduledValues(c.currentTime); this.out.gain.setTargetAtTime(0, c.currentTime, 0.12); setTimeout(() => { this.el.pause(); this.el.removeAttribute('src'); this.el.load(); c.close().catch(() => {}); }, 700); }
}
