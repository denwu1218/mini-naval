/* audio.js — Web Audio 初始化與合成音效 SFX */

/* =========================================================
   Audio: synthesized sound effects (Web Audio, no sample files)
   ========================================================= */
const A = { ctx: null, master: null, sfx: null, music: null, noise: null, musicOn: true, sfxOn: true, timer: null, next: 0, step: 0 };
A.animOn = true; A.d3 = true;
try { const v = localStorage.getItem('mnb-3d'); if (v !== null) A.d3 = v === '1'; } catch (e) {}
try { A.animOn = localStorage.getItem('mnb-anim') !== '0'; } catch (e) {}
try { A.musicOn = localStorage.getItem('sgn-music') !== '0'; A.sfxOn = localStorage.getItem('sgn-sfx') !== '0'; } catch (e) {}

function ensureAudio() {
  if (!A.ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    A.ctx = new AC();
    A.master = A.ctx.createGain(); A.master.gain.value = 0.9;
    const comp = A.ctx.createDynamicsCompressor();
    A.master.connect(comp).connect(A.ctx.destination);
    A.sfx = A.ctx.createGain(); A.sfx.gain.value = A.sfxOn ? 0.8 : 0; A.sfx.connect(A.master);
    A.music = A.ctx.createGain(); A.music.gain.value = 0.32; A.music.connect(A.master);
    const len = A.ctx.sampleRate * 2, buf = A.ctx.createBuffer(1, len, A.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    A.noise = buf;
  }
  if (A.ctx.state === 'suspended') A.ctx.resume();
  if (A.musicOn) playBgm();
  return true;
}
document.addEventListener('pointerdown', ensureAudio, true);
document.addEventListener('keydown', ensureAudio, true);

const now = () => A.ctx ? A.ctx.currentTime : 0;
function envGain(t, attack, peak, decay) {
  const g = A.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return g;
}
function noise(t, dur) { const s = A.ctx.createBufferSource(); s.buffer = A.noise; s.loop = true; s.start(t); s.stop(t + dur + 0.05); return s; }
function filt(type, f, q) { const x = A.ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q) x.Q.value = q; return x; }

const SFX = {
  ok() { return A.ctx && A.sfxOn; },
  explosion(delay = 0, size = 1) {
    if (!this.ok()) return; const t = now() + delay;
    const f = filt('lowpass', 2400); f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(90, t + 1.1 * size);
    noise(t, 1.4 * size).connect(f).connect(envGain(t, 0.008, 0.9, 1.1 * size)).connect(A.sfx);
    const o = A.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.6 * size);
    o.connect(envGain(t, 0.004, 0.9, 0.7 * size)).connect(A.sfx); o.start(t); o.stop(t + 0.9 * size);
  },
  cannon() {
    if (!this.ok()) return; const t = now();
    const o = A.ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
    o.connect(envGain(t, 0.003, 0.7, 0.3)).connect(A.sfx); o.start(t); o.stop(t + 0.4);
    noise(t, 0.2).connect(filt('bandpass', 900, 0.8)).connect(envGain(t, 0.002, 0.5, 0.15)).connect(A.sfx);
  },
  splash(delay = 0) {
    if (!this.ok()) return; const t = now() + delay;
    const f = filt('bandpass', 1400, 0.7); f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.6);
    noise(t, 0.7).connect(f).connect(envGain(t, 0.02, 0.45, 0.6)).connect(A.sfx);
  },
  jet() {
    if (!this.ok()) return; const t = now();
    const f = filt('bandpass', 400, 1.2);
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2200, t + 0.6); f.frequency.exponentialRampToValueAtTime(350, t + 1.5);
    const g = A.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    noise(t, 1.7).connect(f).connect(g).connect(A.sfx);
    const o = A.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(110, t + 1.5);
    const g2 = A.ctx.createGain(); g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(0.06, t + 0.5); g2.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    o.connect(filt('lowpass', 900)).connect(g2).connect(A.sfx); o.start(t); o.stop(t + 1.6);
  },
  thunder() {
    if (!this.ok()) return; const t = now();
    noise(t, 0.3).connect(filt('highpass', 2500)).connect(envGain(t, 0.002, 1, 0.25)).connect(A.sfx);
    const o = A.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(2400, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.45);
    o.connect(envGain(t, 0.002, 0.35, 0.45)).connect(A.sfx); o.start(t); o.stop(t + 0.5);
    for (let i = 0; i < 5; i++) {
      const tt = t + 0.04 + i * 0.05;
      noise(tt, 0.06).connect(filt('highpass', 1800)).connect(envGain(tt, 0.001, 0.5, 0.05)).connect(A.sfx);
    }
    const f = filt('lowpass', 400); f.frequency.setValueAtTime(500, t + 0.15); f.frequency.exponentialRampToValueAtTime(60, t + 2);
    noise(t + 0.15, 2).connect(f).connect(envGain(t + 0.15, 0.08, 0.9, 1.8)).connect(A.sfx);
  },
  sink(delay = 0.3) {
    if (!this.ok()) return; const t = now() + delay;
    const o = A.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(38, t + 1.8);
    o.connect(filt('lowpass', 300)).connect(envGain(t, 0.15, 0.35, 1.7)).connect(A.sfx); o.start(t); o.stop(t + 2);
    for (let i = 0; i < 10; i++) {
      const tt = t + 0.3 + Math.random() * 1.6, b = A.ctx.createOscillator(); b.type = 'sine';
      const f0 = 300 + Math.random() * 600; b.frequency.setValueAtTime(f0, tt); b.frequency.exponentialRampToValueAtTime(f0 * 1.8, tt + 0.06);
      b.connect(envGain(tt, 0.005, 0.12, 0.07)).connect(A.sfx); b.start(tt); b.stop(tt + 0.1);
    }
  },
  siren() {
    if (!this.ok()) return; const t = now();
    const o = A.ctx.createOscillator(); o.type = 'sawtooth';
    for (let i = 0; i < 5; i++) { o.frequency.setValueAtTime(620, t + i * 0.4); o.frequency.exponentialRampToValueAtTime(1050, t + i * 0.4 + 0.38); }
    const g = A.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 0.05); g.gain.setValueAtTime(0.32, t + 1.7); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.0);
    o.connect(filt('lowpass', 2600)).connect(g).connect(A.sfx); o.start(t); o.stop(t + 2.05);
  },
  whoosh() {
    if (!this.ok()) return; const t = now();
    const f = filt('bandpass', 300, 1.5); f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(5000, t + 0.45);
    noise(t, 0.6).connect(f).connect(envGain(t, 0.25, 0.9, 0.25)).connect(A.sfx);
  },
  mega() {
    if (!this.ok()) return; const t = now();
    this.explosion(0, 2.2); this.explosion(0.12, 1.6);
    const o = A.ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(22, t + 1.6);
    o.connect(envGain(t, 0.005, 1, 1.5)).connect(A.sfx); o.start(t); o.stop(t + 1.7);
  },
  ping() {
    if (!this.ok()) return; const t = now(); const o = A.ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 1500;
    o.connect(envGain(t, 0.004, 0.25, 0.14)).connect(A.sfx); o.start(t); o.stop(t + 0.2);
  },
  lockon() {
    if (!this.ok()) return; const t = now();
    [0, 0.13, 0.26].forEach(d => { const o = A.ctx.createOscillator(); o.type = 'square'; o.frequency.value = 1900; o.connect(envGain(t + d, 0.003, 0.18, 0.08)).connect(A.sfx); o.start(t + d); o.stop(t + d + 0.12); });
  },
  rumble() {
    if (!this.ok()) return; const t = now();
    const f = filt('lowpass', 150); f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(50, t + 5);
    noise(t, 5.5).connect(f).connect(envGain(t, .15, 1, 5)).connect(A.sfx);
    for (let i = 0; i < 30; i++) { const tt = t + .4 + Math.random() * 3.5; noise(tt, .08).connect(filt('highpass', 1200)).connect(envGain(tt, .002, .25, .07)).connect(A.sfx); }
  },
  fanfare() {
    if (!this.ok()) return; const t = now();
    [[523,0],[659,.14],[784,.28],[1047,.46],[784,.7],[1047,.84],[1319,1.0]].forEach(([f, d], i) => {
      const long = i === 6, dur = long ? 1.2 : 0.3;
      [0, 1].forEach(k => { const o = A.ctx.createOscillator(); o.type = k ? 'square' : 'sawtooth'; o.frequency.value = f; o.detune.value = k ? 4 : -4;
        o.connect(filt('lowpass', 2800)).connect(envGain(t + d, 0.02, 0.1, dur)).connect(A.sfx); o.start(t + d); o.stop(t + d + dur + 0.1); });
    });
    this.chime();
  },
  chime() {
    if (!this.ok()) return; const t = now();
    [659, 880, 1175].forEach((f, i) => { const o = A.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(envGain(t + i * 0.09, 0.01, 0.25, 0.5)).connect(A.sfx); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.6); });
  },
  launch() {
    if (!this.ok()) return; const t = now();
    const f = filt('lowpass', 600); f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(2500, t + 1.6);
    const g = A.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.8, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 2);
    noise(t, 2).connect(f).connect(g).connect(A.sfx);
  },
};
