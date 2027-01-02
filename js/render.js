/* render.js — 畫面繪製：棋盤、艦隊列表、控制列、戰報 */

/* =========================================================
   Rendering
   ========================================================= */
function buildBoard(id, isEnemy) {
  const el = $(id);
  el.innerHTML = '';
  const put = (node, row, col) => { node.style.gridRow = row; node.style.gridColumn = col; el.appendChild(node); return node; };
  put(Object.assign(document.createElement('div'), { className: 'axis' }), 1, 1);
  for (let c = 0; c < N; c++) put(Object.assign(document.createElement('div'), { className: 'axis', textContent: COLS[c] }), 1, c + 2);
  el._cells = [];
  el._ships = {};
  for (let r = 0; r < N; r++) {
    put(Object.assign(document.createElement('div'), { className: 'axis', textContent: r + 1 }), r + 2, 1);
    el._cells[r] = [];
    for (let c = 0; c < N; c++) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'cell';
      b.innerHTML = '<span class="rd"></span><span class="burn"><i></i><i></i><i></i><b></b><b></b><b></b></span>';
      if (isEnemy) {
        b.addEventListener('click', () => onTarget(r, c));
        b.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') setPreview(r, c); });
        b.addEventListener('focus', () => { if (b.matches(':focus-visible')) setPreview(r, c); });   // 觸控點擊也會讓按鈕取得焦點；只有鍵盤操作才當作預覽，否則「第一次點＝預覽」會直接變成開火
      } else b.tabIndex = -1;
      put(b, r + 2, c + 2);
      el._cells[r][c] = b;
    }
  }
  CV.attach(id);
  if (isEnemy && !el._init) {
    el._init = true;
    el.addEventListener('pointerdown', e => { lastPointer = e.pointerType || 'mouse'; }, true);
    el.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') setPreview(null); });
  }
}
function resetShipLayers() {
  ['enemyBoard', 'playerBoard'].forEach(id => {
    const el = $(id);
    Object.values(el._ships || {}).forEach(n => n.remove());
    el._ships = {};
  });
}
function setPreview(r, c) {
  previewAt = (r === null || r === undefined) ? null : [r, c];
  paintBoard('enemyBoard', S.enemy, true);
}
function paintBoard(id, side, isEnemy) {
  const el = $(id), over = S.phase === 'over';
  // ship artwork layers（畫布模式由 board-canvas.js 畫）
  if (!CV.on()) side.ships.forEach(s => {
    const visible = !isEnemy || s.sunk || over;
    let node = el._ships[s.key];
    if (visible && !node) {
      node = document.createElement('div');
      node.className = 'shipimg';
      const [r0, c0] = s.cells[0];
      node.style.gridRow = `${r0 + 2} / span ${s.h ? 1 : s.size}`;
      node.style.gridColumn = `${c0 + 2} / span ${s.h ? s.size : 1}`;
      node.innerHTML = shipSVG(s, isEnemy);
      el.appendChild(node);
      el._ships[s.key] = node;
    }
    if (node) {
      node.classList.toggle('sunk', s.sunk);
      node.classList.toggle('ghost', isEnemy && !s.sunk);
    }
  });
  const prev = new Map();
  if (isEnemy && S.phase === 'player' && S.mode && previewAt) {
    pattern(S.mode, S.dir, previewAt[0], previewAt[1]).forEach(([a, b]) => prev.set(a * N + b, a === previewAt[0] && b === previewAt[1]));
  }
  const di = S.sides.indexOf(side), rd = new Map();
  if (isEnemy) (side.radar || []).forEach(([a, b, h]) => rd.set(a * N + b, h));
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const b = el._cells[r][c], cls = ['cell'];
    const at = shipAt(side, r, c);
    const v = side.map[r][c];
    if (v === 1) cls.push('miss');
    if (v === 3) cls.push('dmg');
    if (v === 2) { cls.push('hit'); if (at && at.s.sunk) cls.push('wreck'); }
    if (prev.has(r * N + c)) { cls.push('preview'); if (prev.get(r * N + c)) cls.push('center'); if (v && v !== 3) cls.push('spent'); }
    if (rd.has(r * N + c) && !v) cls.push(rd.get(r * N + c) ? 'rd-ship' : 'rd-empty');
    if (NV.core.rules.fogged(S, di, r, c)) cls.push('fog');
    if (isEnemy && S.sonar && r >= S.sonar[0] && r < S.sonar[0] + 5 && c >= S.sonar[1] && c < S.sonar[1] + 5) cls.push('sn');
    b.className = cls.join(' ');
    let state = v === 3 ? NV.t('multi.045') : v === 1 ? NV.t('render.001') : v === 2 ? (at && at.s.sunk ? NV.t('render.002') : NV.t('render.003')) : '';
    if (at && !isEnemy) state = NV.t('render.004', { p0: at.s.name }) + state;
    if (cls.includes('fog')) state += NV.t('event.018');
    b.setAttribute('aria-label', coord(r, c) + state);
  }
  if (isEnemy) { el.classList.toggle('armed', S.phase === 'player'); }
  if (CV.on()) CV.draw(id, side, isEnemy);
}
function flash(id, cells, side, big) {
  if (CV.on()) return CV.flash(id, cells, side, big);
  const el = $(id);
  cells.forEach(([r, c]) => {
    const v = side.map[r][c];
    if (big && v === 2) {
      const f = document.createElement('span'); f.className = 'flame-big'; f.style.inset = '-12% -10% 0';
      f.innerHTML = '<i></i><i></i><i></i>';
      el._cells[r][c].appendChild(f); setTimeout(() => f.remove(), 4300);
    }
    if (v === 1) {
      const g = document.createElement('span'); g.className = 'geyser';
      g.innerHTML = '<u></u><u></u><u></u><u></u><u></u><u></u><i></i>';
      el._cells[r][c].appendChild(g); setTimeout(() => g.remove(), 1500);
    }
    const span = document.createElement('span');
    span.className = 'fx ' + (v === 2 || v === 3 ? 'hit' : 'miss');
    el._cells[r][c].appendChild(span);
    setTimeout(() => span.remove(), 900);
  });
}

function render() {
  $('turnNum').textContent = String(S.turn).padStart(2, '0');
  document.body.classList.toggle('multi', !!S.multi);
  const small = !S.multi && S.phase !== 'setup';   // R7.4：開戰後敵方海域放大、我方海域縮小（點我方海域可放大查看）
  document.body.classList.toggle('pvsmall', small);
  if (!small) setPZoom(false);
  renderEventBadge();
  $('turnOf').textContent = S.multi ? NV.t('multi.044', { p0: S.sides[S.me].acts }) : '/ ' + (isFinite(LAST) ? LAST : '∞');
  const tr = $('track');
  if (S.multi) { /* 多方模式沒有回合進度條 */ } else {
  if (!tr.children.length && isFinite(LAST)) for (let i = 1; i <= LAST; i++) tr.appendChild(Object.assign(document.createElement('div'), { className: 'tick', textContent: i }));
  [...tr.children].forEach((t, i) => {
    const n = i + 1, cls = ['tick'];
    if (SKILL_TURNS.includes(n)) cls.push('skill');
    if (n === LAST) cls.push('final');
    if (S.phase !== 'setup') { if (n < S.turn || (S.phase === 'over' && n <= S.turn)) cls.push('done'); if (n === S.turn && S.phase !== 'over') cls.push('now'); }
    t.className = cls.join(' ');
  });
  }

  paintBoard('enemyBoard', S.enemy, true);
  paintBoard('playerBoard', S.player, false);
  $('enemyVeil').hidden = S.phase !== 'setup';
  document.body.classList.toggle('fxing', S.phase === 'anim');
  $('enemyCount').textContent = (S.multi ? mName(S.target) + ' ' : '') + NV.t('render.005', { p0: alive(S.enemy).length, p1: S.enemy.ships.length });
  $('playerCount').textContent = NV.t('render.005', { p0: alive(S.player).length, p1: S.player.ships.length });
  const cp = $('camps'), canPick = S.phase === 'setup' || S.phase === 'over';
  cp.innerHTML = CAMPS.map((c, i) => NV.t('render.006', { p0: i, p1: i === S.camp, p2: i > UNL || !canPick || S.pvp ? 'disabled' : '', p3: i > UNL ? '🔒 ' : '', p4: i + 1, p5: c.n, p6: c.n })).join('');

  const msg = $('msg'), ctl = $('controls');
  ctl.innerHTML = '';
  const btn = (text, fn, primary) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (primary ? ' primary' : ''); b.textContent = text; b.addEventListener('click', fn); ctl.appendChild(b); return b; };
  const pill = (text, normal) => { const w = document.createElement('span'); w.className = 'weapon' + (normal ? ' normal' : ''); w.textContent = text; ctl.appendChild(w); return w; };
  if (S.phase === 'setup') {
    if (S.pvp && S.pvp.ready) { msg.innerHTML = NV.t('render.007'); }
    else {
      msg.innerHTML = S.pvp ? NV.t('render.008') : NV.t('render.009');
      btn(NV.t('render.010'), redeploy);
      btn(S.pvp ? NV.t('render.011') : NV.t('render.012'), startBattle, true);
    }
    if (S.pvp) btn(NV.t('render.013'), pvpLeave);
    if (S.multi) btn(NV.t('multi.042'), () => newGame(UNL));
  } else if (S.multi) {
    mStatus(msg, btn, pill);
  } else if (S.phase === 'player') {
    if (S.mode === 'hunter') {
      msg.innerHTML = NV.t('skill.003'); pill(SKILLS.hunter.name); btn(NV.t('skill.004'), fireHunter, true); btn(NV.t('skill.006'), () => chooseSkill(null));
    } else if (S.mode === 'nuke') {
      msg.innerHTML = NV.t('multi.020'); pill('☢'); btn(NV.t('skill.006'), () => chooseSkill(null));
    } else if (S.mode) {
      const m = SKILLS[S.mode];
      msg.innerHTML = NV.t('render.015', { p0: m.name, p1: S.mode === 'hammer' ? NV.t('render.014') : '' });
      pill(m.name);
      if (S.mode === 'hammer') btn(S.dir === 'h' ? NV.t('render.016') : NV.t('render.017'), toggleDir);
      btn(NV.t('skill.006'), () => chooseSkill(null));   // 取消必殺技，回到普通攻擊
    } else {
      msg.innerHTML = S.event && S.event.kind === 'rain' ? NV.t('event.041') : NV.t('render.018');
      pill(NV.t('render.019'), true);
      if (okShip(S.player, 'interceptor') && S.player.shield) pill(NV.t('render.020'));
    }
    skillBar(S.player, S.turn, CG.skillOptions(S), S.mode, chooseSkill, btn, pill, false);
    if (!S.pvp && !S.multi && CG.nukeReady(S, S.me) && S.mode !== 'nuke') btn(NV.t('multi.021'), () => { S.mode = 'nuke'; previewAt = null; render(); });
    if (CAMPS[S.camp].radar && !S.pvp && S.turn <= RADAR_UNTIL && !S.radarUsed) btn(NV.t('render.021', { p0: RADAR_UNTIL }), useRadar);
  } else if (S.phase === 'anim') {
    msg.innerHTML = S.animOwner === 'me' ? NV.t('render.022') : NV.t('render.023');
  } else if (S.phase === 'enemy') {
    msg.innerHTML = S.pvp ? NV.t('render.024') : NV.t('render.025');
  } else if (S.phase === 'between') {
    msg.innerHTML = NV.t('render.026', { p0: S.turn });
  } else if (S.phase === 'settle') {
    msg.innerHTML = S.turn >= LAST && alive(S.player).length && alive(S.enemy).length ? NV.t('render.027', { p0: LAST }) : NV.t('render.028');
  } else if (S.phase === 'over' && S.result) {
    const t = { win: NV.t('render.030'), lose: NV.t('render.031'), draw: NV.t('render.032') }[S.result.outcome];
    msg.innerHTML = NV.t('render.033', { p0: t });
    btn(NV.t('render.034'), () => showResult(false));
    const o = S.result.outcome;
    if (S.pvp) { btn(S.pvp.match && S.pvp.match.over ? NV.t('render.035') : NV.t('render.036'), pvpRematch, true); btn(NV.t('render.013'), pvpLeave); }
    else if (o === 'win' && S.camp < CAMPS.length - 1) btn(NV.t('render.037'), () => newGame(S.camp + 1), true);
    else if (o === 'win') btn(NV.t('render.038'), () => newGame(0), true);
    else btn(NV.t('render.039'), () => newGame(S.camp), true);
  }

  const fl = (side, mine) => side.ships.map(s => {
    const pips = mine ? `<span class="pips">${s.cells.map(([r, c], i) => `<i class="${(s.dived && !s.sunk ? i === 0 : side.map[r][c] === 2) ? 'x' : ''}"></i>`).join('')}</span>` : '';
    return NV.t('render.044', { p0: s.sunk ? 'dead' : '', p1: s.name, p2: s.size, p3: pips, p4: s.sunk ? 'dead' : s.dived ? 'warn' : 'ok', p5: s.sunk ? NV.t('render.040') : (s.dived ? NV.t('render.041') : s.key === 'interceptor' && side.shield ? NV.t('render.042') : NV.t('render.043')) });
  }).join('');
  $('fleetMe').innerHTML = fl(S.player, true);
  $('fleetFoe').innerHTML = fl(S.enemy, false);
  $('log').innerHTML = S.log.map(l => `<li><span class="t">${l.t}</span><span class="${l.k}">${l.text}</span></li>`).join('');
  if (S.multi) mRenderThumbs(); else if ($('thumbs')) $('thumbs').innerHTML = '';
}
/* 上方列的技能按鈕：可用的做成按鈕（選中者標亮、再按取消，括號是剩餘次數）；冷卻中的顯示「第 N 回合可用」；用完或來源艦沉了就不顯示 */
function skillBar(side, t, avail, cur, pick, btn, pill, multi) {
  Object.entries(NV.data.skills).forEach(([k, d]) => {
    const sk = SKILLS[k], st = side.sk && side.sk[k];
    if (!st || !okShip(side, d.ship) || st.n >= NV.core.rules.skMax(side, k)) return;
    if (k === 'shield' && side.shield) return;
    const mx = NV.core.rules.skMax(side, k), left = mx - st.n, lt = NV.t('skill.007', { p0: left, p1: mx });
    if (avail.includes(k)) {
      const b = btn(sk.name, () => pick(k), cur === k);
      b.classList.add('skill'); b.setAttribute('aria-pressed', String(cur === k)); b.title = sk.desc;
      if (S.skNew && S.skNew.includes(k)) b.classList.add('ready');
      const sm = document.createElement('small'); sm.className = 'sk-left'; sm.textContent = lt; b.appendChild(sm);
    } else if (st.at > t) {
      const w = pill(multi ? NV.t('skill.002', { p0: sk.name, p1: st.at }) : NV.t('skill.001', { p0: sk.name, p1: st.at }));
      if (w) { const sm = document.createElement('small'); sm.className = 'sk-left'; sm.textContent = ' · ' + lt; w.appendChild(sm); }
    }
  });
}
/* 進行中的隨機事件：回合旁邊的小標籤＋整個頁面的氣氛（濃霧／風暴） */
function renderEventBadge() {
  const eb = $('evBadge'), e = S.event, root = document.documentElement;
  ['fog', 'storm', 'rain'].forEach(k => root.classList.toggle('ev-' + k, !!e && e.kind === k));
  if (!e) { eb.hidden = true; return; }
  const d = NV.data.events.kinds[e.kind];
  eb.hidden = false; eb.textContent = NV.t('event.012', { p0: NV.t(d.name), p1: e.left }); eb.title = NV.t(d.desc);
}
function toggleDir() {
  if (S.mode !== 'hammer') return;
  S.dir = S.dir === 'h' ? 'v' : 'h';
  render();
}
document.addEventListener('keydown', e => {
  if ((e.key === 'r' || e.key === 'R') && S && S.phase === 'player' && S.mode === 'hammer') toggleDir();
  if (e.key === 'Escape' && S && S.phase === 'player' && S.mode && !S.multi) chooseSkill(null);
});
function addLog(k, text) {
  const t = S.phase === 'setup' ? NV.t('render.045') : `R${String(S.turn).padStart(2, '0')}`;
  S.log.unshift({ k, text, t });
  if (S.log.length > 60) S.log.pop();
}

/* 我方海域縮小時：點一下放大到畫面中央，再點（或按 Esc、點背景）收回 */
function setPZoom(on) {
  const panel = document.querySelectorAll('.board-panel')[1]; if (!panel) return;
  let bg = $('pzoomBg');
  if (!bg) { bg = document.createElement('div'); bg.id = 'pzoomBg'; bg.hidden = true; bg.addEventListener('click', () => setPZoom(false)); document.body.appendChild(bg); }
  on = !!on && document.body.classList.contains('pvsmall');
  panel.classList.toggle('zoomed', on); bg.hidden = !on;
}
document.addEventListener('click', e => {
  const panel = e.target.closest && e.target.closest('.board-panel');
  if (!panel || panel !== document.querySelectorAll('.board-panel')[1] || !document.body.classList.contains('pvsmall')) return;
  setPZoom(!panel.classList.contains('zoomed'));
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') setPZoom(false); });
