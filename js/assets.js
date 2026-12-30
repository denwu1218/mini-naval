/* assets.js — 素材載入：預設/自訂的圖片、影片、音樂（IndexedDB）、MIDI 解析與 BGM 載入 */

/* =========================================================
   Assets：圖片、影片、音樂都放在外部檔案（assets/），玩家也能在「自訂素材」換成自己的
   ========================================================= */
const ASSET_DEFAULT = { airImg: 'assets/air.jpg', airVid: 'assets/air.mp4', hammerImg: 'assets/hammer.jpg', hammerVid: 'assets/hammer.mp4', interceptVid: 'assets/intercept.mp4', diveVid: 'assets/dive.mp4', nukeVid: 'assets/nuke.mp4', reconVid: 'assets/recon.mp4', winVid: 'assets/win.mp4', fleetVid: 'assets/fleet.mp4', radarVid: 'assets/radar.mp4', cannonVid: 'assets/cannon.mp4', bgm: 'assets/bgm.js' };   // 預設音樂 assets/BGM.MID，另存成 assets/bgm.js（base64）：用 <script> 載入，直接開 index.html（file://）也有聲音
const ASSET_INFO = [
  { k: 'airImg', label: NV.t('assets.001'), accept: 'image/*' },
  { k: 'airVid', label: NV.t('assets.002'), accept: 'video/mp4,video/webm' },
  { k: 'hammerImg', label: NV.t('assets.003'), accept: 'image/*' },
  { k: 'hammerVid', label: NV.t('assets.004'), accept: 'video/mp4,video/webm' },
  { k: 'interceptVid', label: NV.t('assets.005'), accept: 'video/mp4,video/webm' },
  { k: 'diveVid', label: NV.t('assets.006'), accept: 'video/mp4,video/webm' },
  { k: 'nukeVid', label: NV.t('assets.007'), accept: 'video/mp4,video/webm' },
  { k: 'reconVid', label: NV.t('assets.008'), accept: 'video/mp4,video/webm' },
  { k: 'winVid', label: NV.t('assets.009'), accept: 'video/mp4,video/webm' },
  { k: 'fleetVid', label: NV.t('assets.010'), accept: 'video/mp4,video/webm' },
  { k: 'radarVid', label: NV.t('assets.011'), accept: 'video/mp4,video/webm' },
  { k: 'cannonVid', label: NV.t('assets.012'), accept: 'video/mp4,video/webm' },
  { k: 'bgm', label: NV.t('assets.013'), accept: '.mid,.midi,audio/*' },
];
A.custom = {};
const assetURL = k => (A.custom[k] ? A.custom[k].url : ASSET_DEFAULT[k]);
const idbOpen = () => new Promise((res, rej) => {
  try { const q = indexedDB.open('mnb-assets', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); } catch (e) { rej(e); }
});
async function idbRun(mode, fn) {
  const db = await idbOpen();
  return new Promise((res, rej) => { const tx = db.transaction('f', mode); const r = fn(tx.objectStore('f')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); });
}
async function loadCustomAssets() {
  try {
    for (const it of ASSET_INFO) {
      const rec = await idbRun('readonly', st => st.get(it.k));
      if (rec && rec.blob) A.custom[it.k] = { blob: rec.blob, name: rec.name, url: URL.createObjectURL(rec.blob) };
    }
  } catch (e) {}
}
async function setCustomAsset(k, file) {
  if (A.custom[k]) URL.revokeObjectURL(A.custom[k].url);
  let saved = true;
  if (file) {
    A.custom[k] = { blob: file, name: file.name, url: URL.createObjectURL(file) };
    try { await idbRun('readwrite', st => st.put({ blob: file, name: file.name }, k)); } catch (e) { saved = false; }
  } else {
    delete A.custom[k];
    try { await idbRun('readwrite', st => st.delete(k)); } catch (e) {}
  }
  if (k === 'bgm') await reloadBgm();
  return saved;
}
let MIDI = null;
function parseMidi(d) {
  const u16 = p => (d[p] << 8) | d[p + 1], u32 = p => ((d[p] << 24) | (d[p + 1] << 16) | (d[p + 2] << 8) | d[p + 3]) >>> 0;
  const div = u16(12), prog = {}, raw = [], tempo = [[0, 500000]];
  let p = 14, ticks = 0, run = 0, total = 0;
  const vlq = () => { let v = 0, b; do { b = d[p++]; v = (v << 7) | (b & 127); } while (b & 128); return v; };
  while (p < d.length - 8 && String.fromCharCode(d[p], d[p + 1], d[p + 2], d[p + 3]) === 'MTrk') {
    const end = p + 8 + u32(p + 4); p += 8; ticks = 0;
    while (p < end) {
      ticks += vlq();
      let st = d[p];
      if (st === 0xff) { const ty = d[p + 1]; p += 2; const l = vlq(); if (ty === 0x51) tempo.push([ticks, (d[p] << 16) | (d[p + 1] << 8) | d[p + 2]]); p += l; continue; }
      if (st === 0xf0 || st === 0xf7) { p++; const sl = vlq(); p += sl; continue; }
      if (st & 128) { run = st; p++; } else st = run;
      const k = st >> 4, ch = st & 15;
      if (k === 0xc) { prog[ch] = d[p++]; } else if (k === 0xd) { p++; }
      else { raw.push([ticks, k, ch, d[p], d[p + 1]]); p += 2; }
    }
    total = Math.max(total, ticks);
  }
  tempo.sort((x, y) => x[0] - y[0]);
  const toSec = t => { let sec = 0, lt = 0, us = 500000; for (const [tt, u] of tempo) { if (tt >= t) break; sec += (tt - lt) * us / div / 1e6; lt = tt; us = u; } return sec + (t - lt) * us / div / 1e6; };
  const open = {}, notes = [];
  raw.sort((x, y) => x[0] - y[0]);
  for (const [t, k, ch, a, v] of raw) {
    const key = ch * 128 + a;
    if (k === 9 && v > 0) { const n = { t: toSec(t), ch, note: a, vel: v, dur: 0.3 }; (open[key] = open[key] || []).push(n); notes.push(n); }
    else if (k === 8 || (k === 9 && v === 0)) { const n = open[key] && open[key].shift(); if (n) n.dur = Math.max(0.05, toSec(t) - n.t); }
  }
  return { notes, prog, length: toSec(total) };
}

function loadBgm() {
  A.bgmReady = (async () => {
    MIDI = null; A.bgmRaw = null; A.bgmBuf = null;
    try {
      let ab;
      if (A.custom.bgm) ab = await A.custom.bgm.blob.arrayBuffer();
      else {
        if (!window.BGM_B64) await new Promise(r => { const sc = document.createElement('script'); sc.src = 'assets/bgm.js'; sc.onload = sc.onerror = r; document.head.appendChild(sc); });
        if (window.BGM_B64) ab = Uint8Array.from(atob(window.BGM_B64), ch => ch.charCodeAt(0)).buffer;
        else throw new Error('bgm');
      }
      const u = new Uint8Array(ab);
      if (String.fromCharCode(u[0], u[1], u[2], u[3]) === 'MThd') MIDI = parseMidi(u); else A.bgmRaw = ab;
    } catch (e) { MIDI = null; A.bgmRaw = null; }
  })();
  return A.bgmReady;
}
async function reloadBgm() {
  stopMusic(); await loadBgm();
  if (!MIDI && !A.bgmRaw) toast(NV.t('assets.014'), 'info');
  else if (A.musicOn && A.ctx && !A.sad) startMusic();
}
