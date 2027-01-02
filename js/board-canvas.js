/* board-canvas.js — 棋盤本體與特效層（原生 Canvas 2D）
   - 格子按鈕仍在（透明，負責點擊／鍵盤／讀屏／觸控）；畫面由這裡畫在 <canvas class="bcv"> 上。
   - 格子狀態（miss / hit / dmg / wreck / preview / rd-ship…）直接讀按鈕的 class，所以 render.js 不用另外傳資料。
   - 艦艇圖：把 shipSVG 轉成圖片，依格子大小預先畫好再貼上（快取）。
   - 特效：爆炸、環波、火花、煙、水柱、火焰都是粒子，畫在 <canvas class="fxc">。
   - 設定「繪圖：畫布／經典」可切回舊的 DOM/CSS 版本（A.cv）。省電模式或減少動畫時不跑動畫迴圈。 */
const CV = (() => {
  try { const v = localStorage.getItem('mnb-cv'); A.cv = v === null ? true : v === '1'; } catch (e) { A.cv = true; }
  const on = () => A.cv !== false;
  const DPR = () => Math.min(window.devicePixelRatio || 1, 2);
  const calm = () => LITE || REDUCE;                       // 省電／減少動畫：只畫靜態
  const sunkAt = new WeakMap();
  const sprites = new Map();
  const boards = new Set(), fxs = new Set();
  let rafId = 0, lastT = 0;

  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };

  /* ---------- 艦艇圖 ---------- */
  function sprite(ship, enemy, w, h, el) {
    const k = `${ship.key}|${ship.h ? 'h' : 'v'}|${enemy ? 'e' : 'p'}|${Math.round(w)}x${Math.round(h)}`;
    let e = sprites.get(k);
    if (e) { if (!e.ready) e.waiters.add(el); return e.ready ? e.cv : null; }
    const cv = document.createElement('canvas'), d = DPR();
    cv.width = Math.max(2, Math.round(w * d)); cv.height = Math.max(2, Math.round(h * d));
    e = { cv, ready: false, waiters: new Set([el]) }; sprites.set(k, e);
    const svg = shipSVG(ship, enemy).replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${cv.width}" height="${cv.height}" `);
    const img = new Image();
    // 圖載入完成後，所有在等這張圖的棋盤都要重畫（要清掉「內容沒變就不重畫」的記號，否則艦艇會只剩黑影）
    img.onload = () => { cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); e.ready = true; e.waiters.forEach(b => { b._sig = null; paint(b, performance.now()); }); e.waiters.clear(); };
    img.onerror = () => { const ws = e.waiters; sprites.delete(k); ws.forEach(b => { b._sig = null; setTimeout(() => paint(b, performance.now()), 300); }); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    if (sprites.size > 80) sprites.delete(sprites.keys().next().value);
    return null;
  }

  /* ---------- 棋盤 ---------- */
  function attach(id) {
    const el = $(id); if (!el) return;
    el.classList.toggle('cv', on());
    if (el._cvc) el._cvc.remove();
    const c = document.createElement('canvas'); c.className = 'bcv'; c.setAttribute('aria-hidden', 'true');
    el.prepend(c); el._cvc = c; el._geo = null; el._W = 0; el._sig = null; el._cvState = null;
    boards.add(el);
    if (!el._ro && window.ResizeObserver) { el._ro = new ResizeObserver(() => { el._geo = null; el._W = 0; el._sig = null; paint(el, performance.now()); }); el._ro.observe(el); }
  }
  function geo(el) {
    if (el._geo) return el._geo;
    const g = [];
    for (let r = 0; r < N; r++) { g[r] = []; for (let c = 0; c < N; c++) { const b = el._cells[r][c]; g[r][c] = [b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight]; } }
    return (el._geo = g);
  }
  function draw(id, side, isEnemy) {
    const el = $(id); if (!el || !on() || !el._cvc) return;
    el._cvState = { side, isEnemy };
    paint(el, performance.now());
    kick();
  }
  function flameCell(c, x, y, w, h, t, ph, wreck) {
    c.save(); c.globalCompositeOperation = 'lighter';
    const pulse = 0.78 + 0.22 * Math.sin(t / 90 + ph);
    const g = c.createRadialGradient(x + w / 2, y + h * 0.7, 0, x + w / 2, y + h * 0.7, w * 0.75);
    g.addColorStop(0, `rgba(255,140,40,${0.5 * pulse})`); g.addColorStop(0.45, `rgba(255,90,20,${0.18 * pulse})`); g.addColorStop(1, 'rgba(255,60,20,0)');
    c.fillStyle = g; c.fillRect(x - w * 0.3, y - h * 0.3, w * 1.6, h * 1.4);
    const fl = [[0.5, 0.7, 0.46, 0, 0], [0.32, 0.54, 0.4, 1.7, 0.4], [0.68, 0.6, 0.4, 3.1, 0.8]];
    fl.forEach(([fx, fh, fw, p, o]) => {
      const k = (wreck ? 1.36 : 1) * (0.82 + 0.18 * Math.sin(t / (110 + o * 40) + ph + p));
      const bw = w * fw * (wreck ? 1.2 : 1), bh = h * fh * k, bx = x + w * fx, by = y + h * 0.7;
      const gg = c.createRadialGradient(bx, by - bh * 0.25, 0, bx, by - bh * 0.25, Math.max(bh * 0.6, 1));
      gg.addColorStop(0, '#fff4c2'); gg.addColorStop(0.2, '#ffb02e'); gg.addColorStop(0.55, '#ff5a1f'); gg.addColorStop(1, 'rgba(255,60,20,0)');
      c.fillStyle = gg; c.beginPath(); c.ellipse(bx, by - bh / 2, bw / 2, bh / 2, 0, 0, 6.2832); c.fill();
    });
    c.restore();
    // 煙
    c.save();
    for (let i = 0; i < 3; i++) {
      const u = ((t / 2400) + i / 3 + ph * 0.1) % 1;
      c.globalAlpha = 0.5 * (1 - u) * Math.min(1, u * 6);
      const sx = x + w * (0.4 + i * 0.12) + Math.sin(u * 5 + i) * w * 0.05, sy = y + h * (0.5 - u * 0.55), sr = w * (0.1 + u * 0.14);
      const sg = c.createRadialGradient(sx, sy, 0, sx, sy, sr);
      sg.addColorStop(0, 'rgba(70,70,78,.75)'); sg.addColorStop(1, 'rgba(50,50,58,0)');
      c.fillStyle = sg; c.beginPath(); c.arc(sx, sy, sr, 0, 6.2832); c.fill();
    }
    c.restore();
  }
  function paint(el, t) {
    const cvs = el._cvc; if (!cvs || !el._cells || !el._cells.length) return;
    // 內容沒變（格子 class、艦艇沉沒狀態都相同）又沒有動畫時，不重畫；也避免每次都強迫瀏覽器重新排版
    const stt = el._cvState;
    let sig = (S.phase === 'over' ? 'o' : '') + (stt ? stt.side.ships.map(x => (x.sunk ? 1 : 0) + x.cells[0].join(',')).join(';') : '') + '|';
    for (let r = 0; r < el._cells.length; r++) for (let q = 0; q < el._cells[r].length; q++) sig += el._cells[r][q].className + '/';
    if (sig === el._sig && !el._burn) return;
    el._sig = sig;
    if (!el._W) { el._W = el.clientWidth; el._H = el.clientHeight; }
    const W = el._W, H = el._H; if (!W || !H) return;
    const d = DPR(), pw = Math.round(W * d), ph = Math.round(H * d);
    if (cvs.width !== pw || cvs.height !== ph) { cvs.width = pw; cvs.height = ph; }
    const c = cvs.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
    const g = geo(el), st = el._cvState;
    let burning = false;
    // 1) 海面格
    for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
      const [x, y, w, h] = g[r][q];
      const gr = c.createLinearGradient(x, y, x + w * 0.35, y + h); gr.addColorStop(0, 'rgba(20,53,80,.6)'); gr.addColorStop(1, 'rgba(13,36,56,.66)');
      rr(c, x, y, w, h, 3); c.fillStyle = gr; c.fill();
      c.lineWidth = 1; c.strokeStyle = 'rgba(33,67,95,.9)'; c.stroke();
    }
    // 2) 雷達／聲納（艦艇之下）
    for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
      const b = el._cells[r][q], cl = b.classList, [x, y, w, h] = g[r][q];
      if (cl.contains('rd-ship')) { c.fillStyle = 'rgba(255,200,70,.28)'; c.fillRect(x, y, w, h); c.lineWidth = 2; c.strokeStyle = 'rgba(255,200,70,.85)'; c.strokeRect(x + 1, y + 1, w - 2, h - 2); c.fillStyle = '#ffc846'; c.font = `${Math.max(9, w * 0.4)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('◉', x + w / 2, y + h / 2); }
      else if (cl.contains('rd-empty')) { c.fillStyle = 'rgba(110,190,255,.14)'; c.fillRect(x, y, w, h); c.lineWidth = 1; c.strokeStyle = 'rgba(110,190,255,.5)'; c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
    }
    // 3) 艦艇
    if (st) {
      const over = S.phase === 'over', now = performance.now();
      st.side.ships.forEach(s => {
        const visible = !st.isEnemy || s.sunk || over; if (!visible) return;
        const [r0, c0] = s.cells[0], [r1, c1] = s.cells[s.cells.length - 1];
        const a = g[Math.min(r0, r1)][Math.min(c0, c1)], z = g[Math.max(r0, r1)][Math.max(c0, c1)];
        const x = a[0] - 2, y = a[1] - 2, w = z[0] + z[2] - a[0] + 4, h = z[1] + z[3] - a[1] + 4;
        let p = 0;
        if (s.sunk) { if (!sunkAt.has(s)) sunkAt.set(s, calm() ? now - 99999 : now); p = Math.min(1, (now - sunkAt.get(s)) / 2200); if (p < 1) burning = true; }
        else sunkAt.delete(s);
        const sp = sprite(s, st.isEnemy, w, h, el);
        c.save();
        c.translate(x + w / 2, y + h / 2 + h * 0.03 * p); c.rotate(-0.07 * p); c.scale(1 - 0.07 * p, 1 - 0.07 * p); c.translate(-(x + w / 2), -(y + h / 2));
        c.globalAlpha = st.isEnemy && !s.sunk ? 0.38 : 1;
        c.fillStyle = 'rgba(0,0,0,.22)'; rr(c, x + 2, y + 4, w, h, 5); c.fill();
        if (sp) { c.drawImage(sp, x, y, w, h); }
        if (p > 0) { c.globalAlpha = 0.45 * p; c.fillStyle = 'rgb(12,30,48)'; rr(c, x, y, w, h, 6); c.fill(); }
        c.restore();
      });
    }
    // 4) 標記
    for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
      const b = el._cells[r][q], cl = b.classList, [x, y, w, h] = g[r][q], cx = x + w / 2, cy = y + h / 2;
      if (cl.contains('miss')) {
        c.beginPath(); c.arc(cx, cy, w * 0.16 + 3, 0, 6.2832); c.lineWidth = 4; c.strokeStyle = 'rgba(188,214,231,.12)'; c.stroke();
        c.beginPath(); c.arc(cx, cy, w * 0.16, 0, 6.2832); c.lineWidth = 2; c.strokeStyle = 'rgba(188,214,231,.75)'; c.stroke();
      }
      if (cl.contains('dmg')) {
        const gg = c.createRadialGradient(cx, cy, 0, cx, cy, w * 0.55); gg.addColorStop(0, 'rgba(255,170,60,.75)'); gg.addColorStop(0.7, 'rgba(255,120,30,.25)'); gg.addColorStop(1, 'rgba(255,120,30,0)');
        c.fillStyle = gg; c.fillRect(x, y, w, h);
      }
      if (cl.contains('hit')) {
        const sg = c.createRadialGradient(cx, cy, 0, cx, cy, w * 0.28); sg.addColorStop(0, 'rgba(30,12,6,.75)'); sg.addColorStop(1, 'rgba(30,12,6,0)');
        c.fillStyle = sg; c.fillRect(x, y, w, h);
        flameCell(c, x, y, w, h, calm() ? 0 : t, (r * 7 + q * 3) % 6.28, cl.contains('wreck'));
        if (!calm()) burning = true;
      }
      if (cl.contains('fog')) {   // 濃霧：灰白半透明＋幾團霧氣（我方棋盤較淡，自己的艦艇仍看得到）
        c.fillStyle = st && !st.isEnemy ? 'rgba(200,214,228,.42)' : 'rgba(200,214,228,.66)'; c.fillRect(x, y, w, h);
        for (let k = 0; k < 3; k++) {
          const px = x + w * (0.2 + ((r * 5 + q * 3 + k * 4) % 7) / 10), py = y + h * (0.25 + ((r * 3 + q * 7 + k * 2) % 6) / 9), pr = w * (0.38 + k * 0.08);
          const fg = c.createRadialGradient(px, py, 0, px, py, pr); fg.addColorStop(0, 'rgba(255,255,255,.55)'); fg.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = fg; c.fillRect(x, y, w, h);
        }
      }
      if (cl.contains('sn')) { c.lineWidth = 2; c.strokeStyle = 'rgba(255,170,60,.85)'; c.strokeRect(x + 1, y + 1, w - 2, h - 2); }
      if (cl.contains('preview')) {
        const spent = cl.contains('spent'), ctr = cl.contains('center');
        c.fillStyle = spent ? 'rgba(227,171,74,.06)' : ctr ? 'rgba(227,171,74,.4)' : 'rgba(227,171,74,.22)'; c.fillRect(x, y, w, h);
        c.lineWidth = 2; c.strokeStyle = '#e3ab4a'; c.strokeRect(x, y, w, h);
      }
    }
    el._burn = burning;
  }

  /* ---------- 動畫迴圈（只在有火焰／沉沒／粒子時跑，約 30fps） ---------- */
  function kick() { if (!rafId && !document.hidden) rafId = requestAnimationFrame(loop); }
  function loop() {
    rafId = 0; const t = performance.now();
    if (t - lastT >= (calm() ? 100 : 32)) {
      lastT = t;
      boards.forEach(el => { if (el.isConnected && el._burn && el.offsetParent) paint(el, t); });
      fxs.forEach(f => stepFx(f, t));
    }
    let more = false;
    boards.forEach(el => { if (el.isConnected && el._burn) more = true; });
    fxs.forEach(f => { if (f.list.length) more = true; });
    if (more) rafId = requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });

  /* ---------- 特效層 ---------- */
  function fxOf(boardId) {
    const wrap = $(boardId).parentElement;
    let f = wrap._fx;
    if (!f) {
      const cv = document.createElement('canvas'); cv.className = 'fxc'; cv.setAttribute('aria-hidden', 'true'); wrap.appendChild(cv);
      f = wrap._fx = { cv, wrap, list: [] }; fxs.add(f);
    }
    return f;
  }
  function sizeFx(f) {
    const W = f.wrap.clientWidth, H = f.wrap.clientHeight, d = DPR();
    if (f.cv.width !== Math.round(W * d) || f.cv.height !== Math.round(H * d)) { f.cv.width = Math.round(W * d); f.cv.height = Math.round(H * d); }
    return [W, H, d];
  }
  const add = (f, p) => { p.t0 = performance.now(); if (f.list.length < 260) f.list.push(p); kick(); };
  function stepFx(f, now) {
    const [W, H, d] = sizeFx(f), c = f.cv.getContext('2d');
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
    f.list = f.list.filter(p => now - p.t0 < p.life);
    f.list.forEach(p => {
      const u = Math.max(0, Math.min(1, (now - p.t0) / p.life)), s = Math.max(0, now - p.t0) / 1000;
      c.save();
      if (p.k === 'fire') {
        c.globalCompositeOperation = 'lighter'; const r = p.s * (0.2 + 0.45 * Math.sqrt(u));
        const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, `rgba(255,250,210,${1 - u})`); g.addColorStop(0.35, `rgba(255,170,50,${0.9 * (1 - u)})`); g.addColorStop(0.7, `rgba(255,70,20,${0.55 * (1 - u)})`); g.addColorStop(1, 'rgba(255,50,10,0)');
        c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, r, 0, 6.2832); c.fill();
      } else if (p.k === 'ring') {
        const r = p.s / 2 * (0.15 + 0.85 * u); c.globalAlpha = 0.85 * (1 - u); c.lineWidth = Math.max(1.5, p.w * (1 - u)); c.strokeStyle = p.col || 'rgba(255,230,170,1)';
        c.beginPath(); c.arc(p.x, p.y, r, 0, 6.2832); c.stroke();
      } else if (p.k === 'ripple') {
        const r = p.s / 2 * (0.2 + 0.8 * u); c.globalAlpha = 0.6 * (1 - u); c.lineWidth = 2; c.strokeStyle = 'rgba(210,235,250,1)';
        c.beginPath(); c.ellipse(p.x, p.y, r, r * 0.55, 0, 0, 6.2832); c.stroke();
      } else if (p.k === 'spark') {
        const x = p.x + p.vx * s, y = p.y + p.vy * s + 260 * s * s; c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1 - u;
        c.fillStyle = '#ffd36b'; c.beginPath(); c.arc(x, y, 2.2 * (1 - u * 0.6), 0, 6.2832); c.fill();
      } else if (p.k === 'drop') {
        const x = p.x + p.vx * s, y = p.y + p.vy * s + 520 * s * s; c.globalAlpha = 0.9 * (1 - u * u);
        c.fillStyle = '#dff1ff'; c.beginPath(); c.arc(x, y, p.r, 0, 6.2832); c.fill();
      } else if (p.k === 'column') {
        const hh = p.s * 1.5 * Math.sin(Math.min(1, u * 1.6) * Math.PI / 2) * (1 - Math.max(0, u - 0.55) / 0.45), w = p.s * 0.36 * (1 - u * 0.4);
        c.globalAlpha = 0.85 * (1 - u); const g = c.createLinearGradient(0, p.y - hh, 0, p.y); g.addColorStop(0, 'rgba(235,248,255,.9)'); g.addColorStop(1, 'rgba(150,200,235,.55)');
        c.fillStyle = g; c.beginPath(); c.ellipse(p.x, p.y - hh / 2, w / 2, Math.max(hh / 2, 0.1), 0, 0, 6.2832); c.fill();
      } else if (p.k === 'puff') {
        const r = p.s * (0.3 + 0.55 * u), y = p.y - p.s * 0.9 * u; c.globalAlpha = 0.55 * (1 - u) * Math.min(1, u * 8);
        const g = c.createRadialGradient(p.x, y, 0, p.x, y, r); g.addColorStop(0, 'rgba(80,80,88,.85)'); g.addColorStop(1, 'rgba(60,60,68,0)');
        c.fillStyle = g; c.beginPath(); c.arc(p.x, y, r, 0, 6.2832); c.fill();
      } else if (p.k === 'flame') {   // 大火柱（命中後持續約 4 秒，最後淡出）
        c.globalCompositeOperation = 'lighter'; const fade = u > 0.75 ? 1 - (u - 0.75) / 0.25 : Math.min(1, u * 12);
        [[0.5, 1], [0.3, 0.7], [0.7, 0.8]].forEach(([fx, fh], i) => {
          const k = (0.75 + 0.25 * Math.sin(now / (90 + i * 30) + i * 2)) * fh, bh = p.h * 1.3 * k, bw = p.w * 0.5, bx = p.x - p.w / 2 + p.w * fx, by = p.y + p.h * 0.35;
          const g = c.createRadialGradient(bx, by - bh * 0.3, 0, bx, by - bh * 0.3, bh * 0.65); g.addColorStop(0, `rgba(255,244,194,${fade})`); g.addColorStop(0.3, `rgba(255,176,46,${0.9 * fade})`); g.addColorStop(0.65, `rgba(255,90,31,${0.6 * fade})`); g.addColorStop(1, 'rgba(255,60,20,0)');
          c.fillStyle = g; c.beginPath(); c.ellipse(bx, by - bh / 2, bw / 2, bh / 2, 0, 0, 6.2832); c.fill();
        });
      } else if (p.k === 'flash') {
        c.globalCompositeOperation = 'lighter'; const r = p.s * (0.4 + 0.5 * u);
        const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, `rgba(255,255,255,${0.9 * (1 - u)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, r, 0, 6.2832); c.fill();
      }
      c.restore();
    });
  }
  const center = (boardId, r, c) => { const q = rectOf(boardId, r, c); return { x: q.x + q.w / 2, y: q.y + q.h / 2, w: q.w, h: q.h }; };

  function boom(boardId, r, c, scale = 1) {
    if (calm()) return;   // 省電／減少動畫：不放粒子特效（格子標記仍會畫出來）
    const f = fxOf(boardId), q = center(boardId, r, c);
    add(f, { k: 'fire', x: q.x, y: q.y, s: q.w * 1.3 * scale * 1.5, life: 800 });
    add(f, { k: 'flash', x: q.x, y: q.y, s: q.w * 1.2 * scale, life: 220 });
  }
  function mega(boardId, r, c, scale = 1) {
    if (calm()) return;
    const f = fxOf(boardId), q = center(boardId, r, c);
    add(f, { k: 'fire', x: q.x, y: q.y, s: q.w * 2.7 * scale * 1.5, life: 1100 });
    add(f, { k: 'flash', x: q.x, y: q.y, s: q.w * 3 * scale, life: 260 });
    add(f, { k: 'ring', x: q.x, y: q.y, s: q.w * 4.2 * scale, w: 5, life: 900 });
    add(f, { k: 'puff', x: q.x, y: q.y - q.h * 0.2, s: q.w * 1.5, life: 2300 });
    const n = calm() ? 4 : 12;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.2832, v = q.w * (1 + Math.random() * 2.2); add(f, { k: 'spark', x: q.x, y: q.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - q.h * 0.4, life: 1000 }); }
  }
  function flash(boardId, cells, side, big) {
    if (calm()) return;
    const f = fxOf(boardId);
    cells.forEach(([r, c]) => {
      const v = side.map[r][c], q = center(boardId, r, c);
      if (big && v === 2 && !calm()) add(f, { k: 'flame', x: q.x, y: q.y - q.h * 0.1, w: q.w * 1.2, h: q.h, life: 4300 });
      if (v === 1) {
        add(f, { k: 'ripple', x: q.x, y: q.y + q.h * 0.25, s: q.w * 1.6, life: calm() ? 500 : 1200 });
        if (calm()) return;
        add(f, { k: 'column', x: q.x, y: q.y + q.h * 0.25, s: q.w, life: 1400 });
        const n = 7;
        for (let i = 0; i < n; i++) { const a = -1.57 + (Math.random() - 0.5) * 1.5, vv = q.w * (1.4 + Math.random() * 1.4); add(f, { k: 'drop', x: q.x, y: q.y, vx: Math.cos(a) * vv * 0.6, vy: Math.sin(a) * vv * 1.6, r: 1.5 + Math.random() * 1.5, life: 1100 }); }
      } else {
        add(f, { k: 'ring', x: q.x, y: q.y, s: q.w * 1.5, w: 4, col: 'rgba(255,120,80,1)', life: 600 });
        add(f, { k: 'flash', x: q.x, y: q.y, s: q.w * 1.2, life: 260 });
      }
    });
  }

  /* ---------- 設定按鈕 ---------- */
  function sync() {
    const b = $('cvBtn'); if (!b) return;
    b.setAttribute('aria-pressed', on()); b.textContent = NV.t('board.001') + (on() ? NV.t('board.002') : NV.t('board.003'));
  }
  function toggle() {
    A.cv = !on(); try { localStorage.setItem('mnb-cv', A.cv ? '1' : '0'); } catch (e) {}
    document.querySelectorAll('.board').forEach(el => { el.classList.toggle('cv', on()); if (!on() && el._cvc) el._cvc.getContext('2d').clearRect(0, 0, el._cvc.width, el._cvc.height); });
    document.querySelectorAll('.fxc').forEach(c => c.getContext('2d').clearRect(0, 0, c.width, c.height));
    if (typeof resetShipLayers === 'function') resetShipLayers();
    sync(); if (S) render();
  }
  document.addEventListener('DOMContentLoaded', () => { const b = $('cvBtn'); if (b) b.addEventListener('click', toggle); sync(); });
  return { on, attach, draw, boom, mega, flash, sync, toggle };
})();
