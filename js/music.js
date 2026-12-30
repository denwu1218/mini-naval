/* music.js — 背景音樂播放（MIDI 合成器、悲傷主題） */

const hz = m => 440 * Math.pow(2, (m - 69) / 12);
function voice(n, t) {
  const c = A.ctx, out = A.mbus, f = hz(n.note), v = n.vel / 127, pr = MIDI.prog[n.ch] ?? 48;
  const dur = n.dur;
  const lp = filt('lowpass', 2000, 0.8), g = c.createGain();
  if (pr >= 56 && pr <= 63) {            // brass
    lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.07); lp.frequency.linearRampToValueAtTime(1500, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * v + 0.01, t + 0.04);
    g.gain.setValueAtTime(0.13 * v + 0.01, t + Math.max(0.05, dur - 0.05)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);
  } else {                               // strings
    lp.frequency.value = 2300;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1 * v + 0.01, t + 0.09);
    g.gain.setValueAtTime(0.09 * v + 0.01, t + Math.max(0.1, dur - 0.05)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.28);
  }
  lp.connect(g).connect(out);
  const stop = t + dur + 0.35;
  [-7, 7].forEach(cents => {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = cents;
    o.connect(lp); o.start(t); o.stop(stop);
  });
}
function startMusic() {
  if (!A.ctx || A.timer) return;
  if (!MIDI && !A.bgmRaw) {
    (A.bgmReady || loadBgm()).then(() => { if (A.musicOn && !A.sad && !A.timer && (MIDI || A.bgmRaw)) startMusic(); });
    return;
  }
  A.mbus = A.ctx.createGain(); A.mbus.connect(A.music);
  if (!MIDI) {                          // 玩家自訂的 mp3 / ogg / wav：循環播放
    A.timer = setInterval(() => {}, 1e6);
    const bus = A.mbus; bus.gain.value = 2.4;
    (async () => {
      if (!A.bgmBuf) { try { A.bgmBuf = await A.ctx.decodeAudioData(A.bgmRaw.slice(0)); } catch (e) { toast(NV.t('music.001'), 'info'); return; } }
      if (A.mbus !== bus) return;
      const src = A.ctx.createBufferSource(); src.buffer = A.bgmBuf; src.loop = true; src.connect(bus); src.start(); A.bgmSrc = src;
    })();
    return;
  }
  A.base = A.ctx.currentTime + 0.2; A.idx = 0;
  const bus = A.mbus;
  A.timer = setInterval(() => {
    const ahead = A.ctx.currentTime + 0.5;
    while (A.base + MIDI.notes[A.idx].t < ahead) {
      voice(MIDI.notes[A.idx], A.base + MIDI.notes[A.idx].t);
      if (++A.idx >= MIDI.notes.length) { A.idx = 0; A.base += MIDI.length; }
    }
  }, 100);
  A.busOf = bus;
}
function stopMusic() {
  clearInterval(A.timer); A.timer = null;
  if (A.bgmSrc) { try { A.bgmSrc.stop(); } catch (e) {} A.bgmSrc = null; }
  if (A.mbus) { const b = A.mbus; b.gain.setTargetAtTime(0, A.ctx.currentTime, 0.04); setTimeout(() => { try { b.disconnect(); } catch (e) {} }, 600); A.mbus = null; }
}
function duckMusic(on, low) { if (A.music) A.music.gain.setTargetAtTime(on ? (low || 0.12) : 0.32, A.ctx.currentTime, 0.12); }

function playBgm() { if (A.sad) { if (!A.sadTimer) startSad(); } else if (!A.timer) startMusic(); }
/* Sad theme (A minor, slow) for the defeat screen */
const SAD_PAD = [[45,57,60,64],[41,57,60,65],[48,55,60,64],[40,56,59,64],[38,57,62,65],[45,57,60,64],[40,56,59,64],[45,57,60,64]];
const SAD_MEL = [
  [[76,2],[72,1],[69,1]], [[77,2],[72,1],[69,1]], [[67,1],[72,1],[76,2]], [[71,1.5],[68,.5],[71,2]],
  [[74,2],[77,1],[74,1]], [[72,2],[69,2]], [[68,2],[71,1],[68,1]], [[69,4]],
];
const SAD_BEAT = 60 / 50;
function sadBar(i, t) {
  const c = A.ctx, out = A.sbus, bar = SAD_BEAT * 4;
  SAD_PAD[i].forEach(m => {
    const lp = filt('lowpass', 900), g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(m < 50 ? 0.16 : 0.09, t + 0.9);
    g.gain.setValueAtTime(m < 50 ? 0.16 : 0.09, t + bar - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + bar + 0.9);
    lp.connect(g).connect(out);
    [-5, 5].forEach(cents => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = cents; o.connect(lp); o.start(t); o.stop(t + bar + 1); });
  });
  let tt = t;
  SAD_MEL[i].forEach(([m, b]) => {
    const dur = b * SAD_BEAT, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = hz(m); o2.frequency.value = hz(m + 12);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5; lg.gain.value = 5; lfo.connect(lg).connect(o.detune); lfo.start(tt); lfo.stop(tt + dur + 0.8);
    g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.2, tt + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, tt + dur + 0.7);
    const g2 = c.createGain(); g2.gain.value = 0.25;
    o.connect(g); o2.connect(g2).connect(g); g.connect(out);
    o.start(tt); o2.start(tt); o.stop(tt + dur + 0.8); o2.stop(tt + dur + 0.8);
    tt += dur;
  });
}
function startSad() {
  if (!A.ctx || A.sadTimer) return;
  A.sbus = A.ctx.createGain(); A.sbus.connect(A.music);
  A.sadNext = A.ctx.currentTime + 0.3; A.sadBar = 0;
  A.sadTimer = setInterval(() => {
    while (A.sadNext < A.ctx.currentTime + 0.8) { sadBar(A.sadBar % 8, A.sadNext); A.sadNext += SAD_BEAT * 4; A.sadBar++; }
  }, 200);
}
function stopSad() {
  clearInterval(A.sadTimer); A.sadTimer = null;
  if (A.sbus) { const b = A.sbus; b.gain.setTargetAtTime(0, A.ctx.currentTime, 0.1); setTimeout(() => { try { b.disconnect(); } catch (e) {} }, 1200); A.sbus = null; }
}
function sadMode(on) { A.sad = on; if (on) { stopMusic(); if (A.musicOn && A.ctx) startSad(); } else { stopSad(); if (A.musicOn && A.ctx) startMusic(); } }
