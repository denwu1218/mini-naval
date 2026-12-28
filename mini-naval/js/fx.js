/* fx.js — 攻擊動畫與特效：爆炸、必殺技過場、影片、攔截特效 */

/* =========================================================
   Attack animations
   ========================================================= */
const wait = ms => new Promise(res => later(res, REDUCE ? Math.min(ms, 60) : ms));
function layer(boardId) {
  const wrap = $(boardId).parentElement;
  let L = wrap.querySelector('.anim');
  if (!L) { L = document.createElement('div'); L.className = 'anim'; wrap.appendChild(L); }
  return L;
}
function rectOf(boardId, r, c) {
  const bd = $(boardId), cl = bd._cells[r][c];
  return { x: bd.offsetLeft + cl.offsetLeft, y: bd.offsetTop + cl.offsetTop, w: cl.offsetWidth, h: cl.offsetHeight };
}
function spawn(L, cls, style, html, life) {
  const d = document.createElement('div'); d.className = cls;
  Object.assign(d.style, style); if (html) d.innerHTML = html;
  L.appendChild(d); setTimeout(() => d.remove(), life || 1500); return d;
}
function boomAt(boardId, r, c, scale = 1) {
  if (CV.on()) return CV.boom(boardId, r, c, scale);
  const L = layer(boardId), q = rectOf(boardId, r, c), s = q.w * 1.3 * scale;
  spawn(L, 'boom', { left: q.x + q.w / 2 - s / 2 + 'px', top: q.y + q.h / 2 - s / 2 + 'px', width: s + 'px', height: s + 'px' }, '', 900);
}
function shake(boardId) { const w = $(boardId).parentElement; w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake'); }
const JET_SVG = `<svg viewBox="-40 -40 80 80" width="100%" height="100%"><path d="M36,0 L14,-4 L2,-30 L-6,-30 L-2,-5 L-22,-5 L-28,-14 L-33,-14 L-30,0 L-33,14 L-28,14 L-22,5 L-2,5 L-6,30 L2,30 L14,4 Z" fill="#9aa8b4" stroke="#36414b" stroke-width="1.5"/><path d="M30,0 L16,-2 L16,2 Z" fill="#2f3a44"/><path d="M-30,-3 L-38,0 L-30,3" fill="#ffb347"/></svg>`;

function megaBoom(boardId, r, c, scale = 1) {
  if (CV.on()) return CV.mega(boardId, r, c, scale);
  const L = layer(boardId), q = rectOf(boardId, r, c), cx = q.x + q.w / 2, cy = q.y + q.h / 2;
  const s = q.w * 2.7 * scale;
  spawn(L, 'boom mega', { left: cx - s / 2 + 'px', top: cy - s / 2 + 'px', width: s + 'px', height: s + 'px' }, '', 1100);
  const rs = q.w * 4.2 * scale;
  spawn(L, 'ring', { left: cx - rs / 2 + 'px', top: cy - rs / 2 + 'px', width: rs + 'px', height: rs + 'px' }, '', 900);
  const ps = q.w * 1.5;
  spawn(L, 'puff', { left: cx - ps / 2 + 'px', top: cy - ps / 2 - q.h * 0.2 + 'px', width: ps + 'px', height: ps + 'px' }, '', 2300);
  for (let i = 0; i < 12; i++) {
    const ang = Math.random() * Math.PI * 2, dist = q.w * (1 + Math.random() * 2.2);
    const sp = spawn(L, 'spark', { left: cx + 'px', top: cy + 'px' }, '', 1000);
    sp.style.setProperty('--dx', Math.cos(ang) * dist + 'px'); sp.style.setProperty('--dy', Math.sin(ang) * dist - q.h * 0.4 + 'px');
  }
}
function quake() { const w = document.querySelector('.wrap'); w.classList.remove('quake'); void w.offsetWidth; w.classList.add('quake'); setTimeout(() => w.classList.remove('quake'), 900); }
function hot(kind) { spawn(document.body, 'screenflash ' + (kind || 'hot'), {}, '', 500); }

const CUTS = {
  air: { imgK: 'airImg', vidK: 'airVid', line: '' },
  hammer: { imgK: 'hammerImg', vidK: 'hammerVid', who: NV.t('fx.001'), stamp: NV.t('fx.002'), line: NV.t('fx.003') },
  hunter: { vidK: 'reconVid', who: NV.t('fx.004'), stamp: NV.t('fx.005'), line: NV.t('fx.006') },
};

async function foeAlarm() {
  const cut = document.createElement('div'); cut.className = 'cut foe';
  cut.innerHTML = `<div class="cut-alarm"></div><div class="cut-warn t"></div><div class="cut-warn b"></div>
    <svg class="cut-tri" viewBox="0 0 100 90" aria-hidden="true"><path d="M50,5 L96,85 L4,85 Z" fill="#f5c518" stroke="#14181c" stroke-width="6" stroke-linejoin="round"/><rect x="45" y="30" width="10" height="30" rx="3" fill="#14181c"/><circle cx="50" cy="70" r="6" fill="#14181c"/></svg>`;
  document.body.appendChild(cut);
  duckMusic(true); SFX.siren();
  const skip = new Promise(res => cut.addEventListener('pointerdown', res, { once: true }));
  await Promise.race([wait(REDUCE ? 300 : 1700), skip]);
  cut.classList.add('out'); await wait(REDUCE ? 50 : 260);
  cut.remove(); duckMusic(false);
}
async function cutscene(mode, side) {
  if (side === 'foe') return foeAlarm();
  const def = CUTS[mode], imgSrc = def.imgK ? assetURL(def.imgK) : null;
  const cut = document.createElement('div'); cut.className = 'cut';
  cut.innerHTML = NV.t('fx.009', { p0: imgSrc ? `<img class="cut-img" src="${imgSrc}" alt="">` : '<div class="cut-bg plain"></div><div class="cut-radar"></div>', p1: def.who ? `<div class="cut-who">${def.who}</div>` : '', p2: side === 'foe' ? 'foe' : '', p3: side === 'foe' ? NV.t('fx.007') : NV.t('fx.008'), p4: def.stamp ? `<div class="cut-stamp">${def.stamp}</div>` : '', p5: def.line ? `<div class="cut-line" id="cutLine"></div>` : '' });
  document.body.appendChild(cut);
  duckMusic(true); SFX.siren();
  let skipped = false;
  const skip = new Promise(res => cut.addEventListener('pointerdown', () => { skipped = true; res(); }, { once: true }));
  const type = async () => {
    const el = cut.querySelector('#cutLine'); if (!el) return;
    await wait(250);
    const txt = def.line;
    for (let i = 1; i <= txt.length && !skipped; i++) { el.textContent = txt.slice(0, i); await wait(REDUCE ? 0 : 55); }
    el.textContent = txt; el.classList.add('pulse');
  };
  type();
  await Promise.race([wait(REDUCE ? 400 : 1900), skip]);
  cut.classList.add('zoom'); SFX.whoosh();
  await wait(REDUCE ? 100 : 520);
  cut.remove();
  if (def.vidK && !REDUCE) await playVideo(assetURL(def.vidK));
  duckMusic(false);
}
let vidWarned = false;
function playVideo(src, opts = {}) {
  return new Promise(res => {
    const probe = document.createElement('video');
    if (probe.canPlayType && !/^blob:/.test(src) && !probe.canPlayType('video/mp4; codecs="avc1.42E01E"')) {
      if (!vidWarned) { vidWarned = true; toast(NV.t('fx.010'), 'info'); }
      return res();
    }
    const box = document.createElement('div'); box.className = 'vid';
    const v = document.createElement('video');
    v.src = src; v.playsInline = true; v.preload = 'auto'; v.muted = !A.sfxOn; v.controls = false;
    const fr = document.createElement('div'); fr.className = 'vid-frame'; fr.appendChild(v); fr.insertAdjacentHTML('beforeend', NV.t('fx.011')); box.appendChild(fr);
    let cap = null;
    if (opts.caps && opts.caps.length) { cap = document.createElement('div'); cap.className = 'vid-cap'; cap.innerHTML = opts.caps[0][1]; box.appendChild(cap); }
    box.insertAdjacentHTML('beforeend', NV.t('fx.012'));
    document.body.appendChild(box);
    let done = false;
    duckMusic(true, 0.03);   // 影片播放時把背景音樂壓得很低，才聽得到影片的聲音
    const end = () => { if (done) return; done = true; clearTimeout(tm); duckMusic(false); box.classList.add('out'); setTimeout(() => { box.remove(); res(); }, 180); };
    const tm = setTimeout(end, opts.max || 15000);
    if (cap) v.addEventListener('timeupdate', () => { let h = opts.caps[0][1]; for (const [at, html] of opts.caps) if (v.currentTime >= at) h = html; if (cap.innerHTML !== h) cap.innerHTML = h; });
    v.addEventListener('ended', end); v.addEventListener('error', end);
    box.addEventListener('pointerdown', end);
    const p = v.play();
    if (p && p.catch) p.catch(() => {   // 瀏覽器擋掉「有聲音的自動播放」：先靜音播，並給一個點一下就開聲音的按鈕
      v.muted = true; v.play().catch(end);
      if (A.sfxOn) {
        const ub = document.createElement('button'); ub.type = 'button'; ub.className = 'vid-unmute'; ub.textContent = NV.t('video.001');
        ub.addEventListener('pointerdown', e => e.stopPropagation());
        ub.addEventListener('click', e => { e.stopPropagation(); v.muted = false; v.volume = 1; v.play().catch(() => {}); ub.remove(); });
        fr.appendChild(ub);
      }
    });
  });
}

async function animateAttack(boardId, mode, dir, r, c, cells, opts = {}) {
  const L = layer(boardId);
  if (!mode) {
    SFX.cannon();
    const q = rectOf(boardId, r, c);
    spawn(L, 'shell', { left: q.x + q.w * 0.3 + 'px', top: q.y + q.h * 0.3 + 'px', width: q.w * 0.4 + 'px', height: q.h * 0.4 + 'px' }, '', 400);
    await wait(300);
    if (opts.blocked) await interceptFx(boardId, !A.animOn);
    return;
  }
  if (!A.animOn) {
    if (opts.blocked && !opts.blast) { await interceptFx(boardId, true); return; }
    if (opts.blocked) bigText(NV.t('fx.013'), 1400);
    const cs = cells;
    SFX.explosion(0, 1.2); quake();
    cs.forEach(([a, b]) => boomAt(boardId, a, b, 1));
    await wait(550);
    return;
  }
  await cutscene(mode, boardId === 'enemyBoard' ? 'me' : 'foe');
  if (opts.blocked) {
    await interceptFx(boardId);
    if (opts.blast) { SFX.explosion(0, 1.2); quake(); for (const [a, d] of opts.blast) { megaBoom(boardId, a, d, 0.9); await wait(90); } await wait(500); }
    return;
  }
  if (mode === 'air') {
    SFX.jet();
    const q = rectOf(boardId, r, c);
    [-1, 0, 1].forEach((k, i) => {
      const size = q.w * 1.2;
      spawn(L, 'jet', { top: q.y + q.h / 2 - size / 2 + k * q.h * 1.0 + 'px', width: size + 'px', animationDelay: i * 0.08 + 's' }, JET_SVG, 1700);
    });
    await wait(550);
    quake();
    for (const [a, d] of cells) {
      const qq = rectOf(boardId, a, d);
      spawn(L, 'bomb', { left: qq.x + qq.w / 2 + 'px', top: qq.y + qq.h / 2 - 8 + 'px' }, '', 400);
      await wait(150);
      megaBoom(boardId, a, d, 0.8); SFX.mega(); hot();
      await wait(90);
    }
    await wait(650);
  } else if (mode === 'hammer') {
    spawn(document.body, 'storm', {}, '', 1900);
    SFX.thunder();
    const q = rectOf(boardId, r, c), cx = q.x + q.w / 2, cy = q.y + q.h / 2;
    const bolt = (x, ty, w) => {
      let pts = `${x + 10},-80`, y = -80;
      while (y < ty - 20) { y += 22 + Math.random() * 16; pts += ` ${x + (Math.random() * 44 - 22)},${Math.min(y, ty)}`; }
      pts += ` ${x},${ty}`;
      spawn(L, 'bolt', { left: 0, top: 0, width: '100%', height: '100%' },
        `<svg width="100%" height="100%" style="overflow:visible;position:absolute;inset:0"><polyline points="${pts}" fill="none" stroke="#7fc4ff" stroke-width="${w * 3}" opacity=".4" stroke-linejoin="round"/><polyline points="${pts}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linejoin="round"/></svg>`, 800);
    };
    await wait(380);
    bolt(cx - q.w * 2.2, cy - q.h, 2); hot('white');
    await wait(180);
    bolt(cx + q.w * 2.4, cy + q.h, 2);
    await wait(160);
    bolt(cx, cy, 6); hot('white'); SFX.thunder();
    await wait(220);
    const rs = cells.map(([a, d]) => rectOf(boardId, a, d));
    const x0 = Math.min(...rs.map(o => o.x)), x1 = Math.max(...rs.map(o => o.x + o.w));
    const y0 = Math.min(...rs.map(o => o.y)), y1 = Math.max(...rs.map(o => o.y + o.h));
    const thick = q.w * 0.7;
    const style = dir === 'h'
      ? { left: x0 + 'px', width: x1 - x0 + 'px', top: cy - thick / 2 + 'px', height: thick + 'px', '--dir': '90deg', '--sx': 0, '--sy': 1 }
      : { top: y0 + 'px', height: y1 - y0 + 'px', left: cx - thick / 2 + 'px', width: thick + 'px', '--dir': '180deg', '--sx': 1, '--sy': 0 };
    const beam = spawn(L, 'beam', {}, '', 900);
    Object.entries(style).forEach(([k, v]) => beam.style.setProperty(k, v));
    await wait(200);
    quake();
    const ordered = cells.slice().sort((p, o) => Math.abs(p[0] - r) + Math.abs(p[1] - c) - Math.abs(o[0] - r) - Math.abs(o[1] - c));
    for (const [a, d] of ordered) {
      megaBoom(boardId, a, d, 1.1);
      const qq = rectOf(boardId, a, d), rs2 = qq.w * 4;
      spawn(L, 'ring blue', { left: qq.x + qq.w / 2 - rs2 / 2 + 'px', top: qq.y + qq.h / 2 - rs2 / 2 + 'px', width: rs2 + 'px', height: rs2 + 'px' }, '', 900);
      SFX.explosion(0, 1.1);
      await wait(95);
    }
    SFX.mega(); hot('white'); hot();
    await wait(800);
  } else if (mode === 'hunter') {
    const target = opts.target;
    const lock = (cell, hit) => {
      const q = rectOf(boardId, cell[0], cell[1]), sz = q.w * 2.6;
      return spawn(L, 'lock' + (hit ? ' hit' : ''), { left: q.x + q.w / 2 - sz / 2 + 'px', top: q.y + q.h / 2 - sz / 2 + 'px', width: sz + 'px', height: sz + 'px' }, '', hit ? 1000 : 260);
    };
    for (let i = 0; i < 6; i++) { lock([Math.floor(Math.random() * N), Math.floor(Math.random() * N)]); SFX.ping(); await wait(210); }
    lock(opts.mid, true); SFX.lockon();
    await wait(750);
    hot(); quake();
    megaBoom(boardId, opts.mid[0], opts.mid[1], 1.6); SFX.explosion(0, 1.4); await wait(150);
    for (const [a, d] of cells) { megaBoom(boardId, a, d, 0.9); SFX.explosion(0, 0.9); await wait(70); }
    SFX.mega(); hot();
    await wait(750);
  }
}
const vidOK = () => A.animOn && !REDUCE;     // 「必殺技動畫」關閉（或減少動畫）時，所有影片都不播
function bigText(txt, life = 1700, cls = '') {
  const d = document.createElement('div'); d.className = 'bigtxt ' + cls; d.textContent = txt;
  document.body.appendChild(d); setTimeout(() => d.remove(), life); return d;
}
async function diveFx(mine) {
  const side = (mine ? NV.t('fx.019') : NV.t('fx.020'));
  SFX.ping();
  if (vidOK()) await playVideo(assetURL('diveVid'), { caps: [[0, NV.t('fx.016', { p0: NV.t('fx.014'), p1: NV.t('fx.018', { p0: side }) })]] });
  else { bigText(NV.t('fx.014') + ' ' + NV.t('fx.018', { p0: side }), 2000, 'dive'); await wait(1300); }
}
async function interceptFx(boardId, light) {
  const L = layer(boardId), wrap = $(boardId).parentElement;
  const side = (boardId === 'playerBoard' ? NV.t('fx.019') : NV.t('fx.020')), sub = NV.t('fx.017', { p0: side });
  SFX.chime();
  if (light || !vidOK()) { bigText(NV.t('fx.013') + ' ' + sub, 1900); }
  if (light) { spawn(L, 'dome', {}, '', 1200); await wait(900); return; }
  spawn(L, 'dome', {}, '', 1500);
  if (vidOK()) await playVideo(assetURL('interceptVid'), { caps: [[0, NV.t('fx.016', { p0: NV.t('fx.013'), p1: sub })]] });
  const w = wrap.clientWidth, h = wrap.clientHeight;
  for (let i = 0; i < 6; i++) {
    const sz = w * 0.16;
    spawn(L, 'boom', { left: w * 0.1 + Math.random() * w * 0.8 - sz / 2 + 'px', top: h * 0.1 + Math.random() * h * 0.8 - sz / 2 + 'px', width: sz + 'px', height: sz + 'px' }, '', 900);
    SFX.explosion(0, 0.5); await wait(130);
  }
  await wait(650);
}
function shieldFx(boardId) {
  const L = layer(boardId);
  spawn(L, 'dome', {}, '', 1700); spawn(L, 'banner', {}, NV.t('fx.015'), 1600); SFX.chime();
}
function afterHitSounds(res) {
  if (res.hit) SFX.explosion(0, res.shot.length > 1 ? 0.8 : 0.7);
  else SFX.splash();
  if (res.sunk.length) SFX.sink(0.35);
}

/* 核彈：只播一段影片（擊中水面），字幕列在影片下方：先「核彈發射」、爆炸後換成「核爆」。
   「必殺技動畫」關閉或「減少動畫」開啟時，不播影片，只顯示大字幕約 1.8 秒。 */
async function nukeScene(launchers) {
  const name = { me: NV.t('nuke.001'), foe: NV.t('nuke.002') };
  const who = launchers.length === 2 ? NV.t('nuke.003') : NV.t('nuke.004', { p0: name[launchers[0]] });
  const cap1 = NV.t('nuke.005', { p0: who }), cap2 = NV.t('nuke.008', { p0: NV.t('nuke.006'), p1: NV.t('nuke.007') });
  if (vidOK()) await playVideo(assetURL('nukeVid'), { caps: [[0, cap1], [NUKE_BOOM_AT, cap2]], max: 30000 });
  else { bigText(NV.t('nuke.006'), 1800); await wait(1800); }
}
const NUKE_BOOM_AT = 7.1;   // 影片 = 發射段（約 6.05 秒）+ 導彈擊中水面段；水面爆炸約在第 7.1 秒
