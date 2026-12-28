/* multiui.js — 多方對戰的畫面：模式選單、縮圖、必殺技／核彈選單、事件動畫、結算。
   規則全在 js/core/multi.js；這裡只負責「照事件播動畫」與「把玩家的點擊變成指令」。 */
const MU = NV.core.multi;
const MULTI_MODES = [
  { k: 'free3', teams: [0, 1, 2], n: () => NV.t('multi.003'), d: () => NV.t('multi.008') },
  { k: 'duo', teams: [0, 0, 1, 1], n: () => NV.t('multi.004'), d: () => NV.t('multi.009') },
  { k: 'twoone', teams: [0, 0, 1], n: () => NV.t('multi.005'), d: () => NV.t('multi.010') },
  { k: 'free4', teams: [0, 1, 2, 3], n: () => NV.t('multi.006'), d: () => NV.t('multi.011') },
];
const multiMode = k => MULTI_MODES.find(m => m.k === k) || MULTI_MODES[0];

/* 陣營名稱：我方／盟友 A／敵方 A、B、C */
function mName(i) {
  if (i === S.me) return NV.t('multi.013');
  const same = S.sides[i].team === S.sides[S.me].team, L = 'ABCD';
  let k = 0; for (let j = 0; j < i; j++) if (j !== S.me && (S.sides[j].team === S.sides[S.me].team) === same) k++;
  return same ? NV.t('multi.014', { p0: L[k] }) : NV.t('multi.015', { p0: L[k] });
}

function openMulti() {
  if (S && S.pvp) { toast(NV.t('pvp.004'), 'info'); return; }
  if (S && S.phase === 'anim') return;
  const d = $('dialog'); d.classList.add('assets');
  d.innerHTML = `<div class="eyebrow">${NV.t('multi.001')}</div><h2>${NV.t('multi.002')}</h2><div class="opts">`
    + MULTI_MODES.map(m => `<button type="button" class="opt skill" data-k="${m.k}"><b>${m.n()}</b><span>${m.d()}</span></button>`).join('')
    + `</div><p class="muted" style="font-size:12px;margin:10px 0 0">${NV.t('multi.012')}</p>`
    + `<div class="controls" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn" id="mCancel">${NV.t('multi.007')}</button></div>`;
  d.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => startMulti(b.dataset.k)));
  $('mCancel').addEventListener('click', closeModal);
  $('modal').hidden = false;
}

function startMulti(key) {
  const mode = multiMode(key);
  clearTimers(); closeModal(); applyCamp(3);
  if (A.sad) sadMode(false);
  S = MU.newGame({ camp: 3, seed: newSeed(), teams: mode.teams, kinds: mode.teams.map((_, i) => i ? 'ai' : 'human'), me: 0 });
  nameShips(S);
  S.log = []; S.animOwner = null; S.pendSonar = null; S.pendSettle = null; S.mkey = mode.k; S.mWho = 0; mFast = false;
  previewAt = null;
  setupBoards(); resetShipLayers();
  addLog('sys', NV.t('multi.016', { p0: mode.n(), p1: N }));
  addLog('sys', NV.t('game.058', { p0: S.seed }));
  render();
}

/* ---------- 流程 ---------- */
function mBeginBattle() {
  S.log = [];
  MU.start(S);
  addLog('sys', NV.t('multi.047', { p0: S.order.map(mName).join(' → ') }));
  let seen = false; try { seen = localStorage.getItem('mnb-mtip') === '1'; localStorage.setItem('mnb-mtip', '1'); } catch (e) {}
  if (!seen) toast(NV.t('multi.051'), 'info');
  mNext();
}
let mFast = false;   // 快轉：電腦出手時略過動畫與等待；輪到我（且我的隊伍還有人）時自動恢復正常速度
function mToggleFast() { mFast = !mFast; render(); }
function mNext() {
  if (!S.multi || S.result) return;
  const a = S.actor;
  const teamAlive = MU.alive(S).some(i => S.sides[i].team === S.sides[S.me].team);
  if (!teamAlive && !mFast) { mFast = true; toast(NV.t('multi.050'), 'info'); }
  if (a === S.me && teamAlive) mFast = false;
  S.mode = null; previewAt = null; S.animOwner = null;
  if (S.sides[S.target].eliminated || S.sides[S.target].team === S.sides[S.me].team) {
    const en = MU.enemiesOf(S, S.me); if (en.length) { S.target = en[0]; resetShipLayers(); }
  }
  if (a !== S.me) { S.phase = 'enemy'; S.mWho = a; render(); return later(mAi, mFast ? 15 : 650); }
  S.dir = 'h';
  if (!S.mNukeTip && MU.nukeReady(S, a)) { S.mNukeTip = true; toast(NV.t('multi.052'), 'info'); }
  if (MU.skillOptions(S, a).length) { S.phase = 'menu'; render(); openMultiMenu(); SFX.chime(); }
  else { S.phase = 'player'; render(); }
}
async function mAi() {
  if (S.phase !== 'enemy') return;
  const who = S.actor;
  S.phase = 'anim'; S.animOwner = 'foe'; S.mWho = who; render();
  const ev = MU.aiAct(S, who);
  S.phase = 'anim';
  return mPlay(ev);
}
async function mAttack(r, c) {
  const nuke = S.mode === 'nuke';
  const cmd = nuke ? { target: S.target, nuke: true, r, c } : { target: S.target, mode: S.mode, dir: S.dir, r, c };
  const bad = MU.validate(S, S.me, cmd);
  if (bad) { toast(NV.t(S.mode ? 'game.024' : 'game.023'), 'info'); return; }
  S.phase = 'anim'; S.animOwner = 'me'; S.mWho = S.me; previewAt = null;
  render();
  const ev = MU.act(S, S.me, cmd);
  S.phase = 'anim';
  return mPlay(ev);
}
function mTarget(r, c) {
  if (S.phase !== 'player') return;
  const mode = S.mode, dir = S.dir, cells = pattern(mode, dir, r, c);
  const fresh = cells.filter(([a, b]) => !S.enemy.map[a][b] || S.enemy.map[a][b] === 3);
  if (!mode && !fresh.length) { toast(NV.t('game.023'), 'info'); return; }
  if (mode && lastPointer === 'touch' && (!previewAt || previewAt[0] !== r || previewAt[1] !== c)) { setPreview(r, c); return; }
  if (mode && mode !== 'nuke' && !fresh.length) { toast(NV.t('game.024'), 'info'); return; }
  return mAttack(r, c);
}
function mSelect(i) {
  if (!S.multi || S.target === i || S.sides[i].eliminated || S.sides[i].team === S.sides[S.me].team) return;
  if (S.phase !== 'player' && S.phase !== 'menu' && S.phase !== 'between' && S.phase !== 'enemy') return;
  S.target = i; previewAt = null; resetShipLayers(); render();
}

/* ---------- 技能選單 ---------- */
function openMultiMenu() {
  const d = $('dialog'), P = S.player, me = S.sides[S.me], o = MU.skillOptions(S, S.me), opts = [];
  if (o.includes('air')) opts.push(NV.t('dialogs.001', { p0: SKILLS.air.desc, p1: shapeHTML('air') }));
  if (o.includes('hammer')) opts.push(NV.t('dialogs.002', { p0: SKILLS.hammer.desc, p1: shapeHTML('hammer', 'h') }));
  if (o.includes('hunter')) opts.push(NV.t('dialogs.003', { p0: SKILLS.hunter.desc }));
  if (o.includes('shield')) opts.push(NV.t('dialogs.005', { p0: SKILLS.shield.desc }));
  if (MU.nukeReady(S, S.me)) opts.push(NV.t('multi.024'));
  else if (!me.nukeUsed && okShip(me, 'sub')) opts.push(NV.t('multi.025', { p0: S.rules.multi.nukeAt }));
  opts.push(NV.t('dialogs.007'));
  d.innerHTML = NV.t('multi.023', { p0: me.acts + 1, p1: opts.join('') });
  d.querySelectorAll('.opt:not([disabled])').forEach(b => b.addEventListener('click', () => mChoose(b.dataset.m || null)));
  $('modal').hidden = false;
  const first = d.querySelector('.opt:not([disabled])'); first && first.focus();
}
function mChoose(m) {
  closeModal(); S.dir = 'h';
  if (m === 'hunter') { S.phase = 'player'; S.mode = 'hunter'; addLog('sys', NV.t('game.014', { p0: S.sides[S.me].acts + 1 })); return mAttack(0, 0); }
  if (m === 'shield') {
    const ev = MU.deployShield(S, S.me);
    if (ev.length) { addLog('sys', NV.t('multi.032', { p0: mName(S.me) })); shieldFx('playerBoard'); toast(NV.t('game.016'), 'info'); }
    S.mode = null; S.phase = 'player'; return render();
  }
  S.mode = m; S.phase = 'player'; previewAt = null;
  if (m === 'nuke') { toast(NV.t('multi.020'), 'info'); }
  render();
}

/* ---------- 事件播放 ---------- */
const mBoardOf = i => i === S.me ? 'playerBoard' : i === S.target ? 'enemyBoard' : null;
async function mPlay(ev) {
  const tok = S, alive = () => S === tok && S.phase === 'anim';
  for (const e of ev) {
    if (!alive()) return;
    try { await mEvent(e); } catch (err) { console.error('mEvent failed', e && e.t, err); }
  }
  if (!alive()) return;
  S.animOwner = null; S.mode = null;
  const over = ev.find(e => e.t === 'over');
  if (over) return mOver(over);
  S.phase = 'between'; render();
  later(mNext, mFast ? 15 : 500);
}
async function mEvent(e) {
  const nm = k => SHIPS[k].name, W = ms => mFast ? 0 : wait(ms);
  if (e.t === 'attack') {
    const def = S.sides[e.def], bid = mBoardOf(e.def), mine = e.who === S.me, ally = S.sides[e.who].team === S.sides[S.me].team;
    const res = { ...e.res, sunk: e.res.sunk.map(nm) }, label = labelOf(e);
    const logk = ally ? 'me' : 'foe';
    if (bid && !mFast) {
      const target = e.target ? getShip(def, e.target) : null, mid = target && target.cells[Math.floor(target.cells.length / 2)];
      await animateAttack(bid, e.mode, e.dir, e.r, e.c, e.cells, { blocked: e.blocked, blast: e.blast, target, mid });
      if (S.phase !== 'anim') return;
      if (!e.blocked || e.blast) { flash(bid, res.shot, def, !!e.mode); afterHitSounds(res); }
    } else await W(350);
    if (e.blocked && !e.blast) addLog(logk, NV.t('multi.027', { p0: mName(e.who), p1: mName(e.def) }));
    else addLog(logk, NV.t('multi.026', { p0: mName(e.who), p1: mName(e.def), p2: label, p3: describe(res, true) }));
    if (res.sunk.length) {
      const txt = res.sunk.join(NV.t('game.001'));
      if (e.def === S.me) toast(NV.t('game.035', { p0: txt })); else if (mine) toast(NV.t('game.034', { p0: txt }), 'info');
      res.sunk.forEach(n => addLog(logk, e.def === S.me ? NV.t('game.035', { p0: n }) : NV.t('game.034', { p0: n })));
    }
  } else if (e.t === 'dive') {
    const bid = mBoardOf(e.side);
    if (bid && !mFast) await diveUi(S.sides[e.side], bid, e.side !== S.me);
    else addLog('sys', NV.t('game.043', { p0: mName(e.side) }));
  } else if (e.t === 'hunterSelf') {
    const bid = mBoardOf(e.side), k = getShip(S.sides[e.side], 'hunter');
    if (bid && k && !mFast) { k.cells.forEach(([a, b]) => boomAt(bid, a, b, 1.2)); SFX.explosion(0, 1.2); }
    addLog('sys', NV.t('game.039', { p0: mName(e.side) }));
  } else if (e.t === 'shield') {
    addLog('sys', NV.t('multi.032', { p0: mName(e.side) }));
    const bid = mBoardOf(e.side); if (bid && !mFast) { shieldFx(bid); await wait(900); }
  } else if (e.t === 'eliminated') {
    addLog('sys', NV.t('multi.028', { p0: mName(e.side) }));
    toast(NV.t('multi.028', { p0: mName(e.side) }).replace(/<[^>]+>/g, ''), e.side === S.me ? undefined : 'info'); if (!mFast) SFX.sink(0.6); await W(700);
  } else if (e.t === 'nuke') {
    const ally = S.sides[e.who].team === S.sides[S.me].team;
    if (!mFast) await nukeScene([ally ? 'me' : 'foe']);
    if (S.phase !== 'anim') return;
    const bid = mBoardOf(e.def), def = S.sides[e.def];
    if (bid && !mFast) { flash(bid, e.res.shot, def, true); SFX.explosion(0, 1.2); }
    addLog(ally ? 'me' : 'foe', NV.t('multi.029', { p0: mName(e.who), p1: mName(e.def), p2: e.res.hit }));
    await W(600);
  } else if (e.t === 'lastStrike') {
    const bid = mBoardOf(e.def), def = S.sides[e.def], res = { ...e.res, sunk: e.res.sunk.map(nm) };
    if (!mFast) SFX.chime();
    if (mFast) { /* 快轉：略過影片 */ } else if (vidOK()) await playVideo(assetURL('cannonVid'), { caps: [[0, NV.t('multi.033')]] });
    else { bigText(NV.t('multi.033'), 1700); await wait(1200); }
    if (S.phase !== 'anim') return;
    if (bid && !mFast) { flash(bid, res.shot, def, true); afterHitSounds(res); }
    addLog('sys', NV.t('multi.030', { p0: mName(e.who), p1: mName(e.from), p2: mName(e.def), p3: describe(res, true) }));
    await W(500);
  } else if (e.t === 'lastStrikeNone') {
    addLog('sys', NV.t('multi.031'));
  }
}

/* ---------- 結算 ---------- */
function mOver(over) {
  const myTeam = S.sides[S.me].team;
  const outcome = over.winTeam == null ? 'draw' : over.winTeam === myTeam ? 'win' : 'lose';
  const reason = over.code === 'lastStanding' ? NV.t('multi.038') : over.code === 'allWiped' ? NV.t('multi.039') : NV.t('multi.040', { p0: S.rules.multi.actionCap });
  S.phase = 'over'; S.mres = { outcome, reason }; S.animOwner = null;
  addLog('sys', reason);
  render();
  mResult(true);
}
function mResult(first) {
  if (!S.mres) return;
  const { outcome, reason } = S.mres, d = $('dialog');
  closeModal(); d.classList.add('assets');
  const t = { win: NV.t('multi.035'), lose: NV.t('multi.036'), draw: NV.t('multi.037') }[outcome];
  d.innerHTML = `<div class="eyebrow">${NV.t('multi.034')}</div><div class="result-big ${outcome === 'draw' ? 'draw' : ''}">${t}</div><p style="margin:0">${reason}</p>`
    + `<div class="controls" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn" id="mView">${NV.t('multi.043')}</button><button type="button" class="btn" id="mBack">${NV.t('multi.042')}</button><button type="button" class="btn primary" id="mAgain">${NV.t('multi.041')}</button></div>`;
  $('mView').addEventListener('click', closeModal);
  $('mBack').addEventListener('click', () => newGame(UNL));
  $('mAgain').addEventListener('click', () => startMulti(S.mkey));
  $('modal').hidden = false;
  if (first && outcome === 'win') SFX.fanfare();
  $('mAgain').focus();
}

/* ---------- 狀態列（render() 呼叫） ---------- */
function mStatus(msg, btn, pill) {
  const ph = S.phase;
  if (ph === 'player') {
    if (S.mode === 'nuke') { msg.innerHTML = NV.t('multi.020'); pill('☢'); btn(NV.t('multi.022'), () => { S.mode = null; previewAt = null; render(); }); return; }
    if (S.mode) {
      const m = SKILLS[S.mode];
      msg.innerHTML = NV.t('render.015', { p0: m.name, p1: S.mode === 'hammer' ? NV.t('render.014') : '' });
      pill(m.name);
      if (S.mode === 'hammer') btn(S.dir === 'h' ? NV.t('render.016') : NV.t('render.017'), toggleDir);
    } else {
      msg.innerHTML = NV.t('multi.017', { p0: mName(S.target) });
      pill(NV.t('render.019'), true);
      if (S.player.shield) pill(NV.t('render.020'));
      if (MU.nukeReady(S, S.me)) btn(NV.t('multi.021'), () => { S.mode = 'nuke'; previewAt = null; render(); });
    }
  } else if (ph === 'anim' || ph === 'enemy') {
    msg.innerHTML = S.animOwner === 'me' ? NV.t('render.022') : NV.t('multi.018', { p0: mName(S.mWho) });
    if (S.animOwner !== 'me') btn(mFast ? NV.t('multi.049') : NV.t('multi.048'), mToggleFast);
    if (MU.alive(S).every(i => S.sides[i].team !== S.sides[S.me].team)) { btn(NV.t('multi.041'), () => startMulti(S.mkey), true); btn(NV.t('multi.042'), () => newGame(UNL)); }
  } else if (ph === 'menu') msg.innerHTML = NV.t('multi.019');
  else if (ph === 'between') msg.innerHTML = NV.t('multi.018', { p0: mName(S.actor) });
  else if (ph === 'over' && S.mres) {
    const t = { win: NV.t('multi.035'), lose: NV.t('multi.036'), draw: NV.t('multi.037') }[S.mres.outcome];
    msg.innerHTML = NV.t('render.033', { p0: t });
    btn(NV.t('multi.043'), () => mResult(false));
    btn(NV.t('multi.042'), () => newGame(UNL));
    btn(NV.t('multi.041'), () => startMulti(S.mkey), true);
  }
}

/* ---------- 縮圖（盟友／其他敵人） ---------- */
function mRenderThumbs() {
  const box = $('thumbs'); if (!box) return;
  box.innerHTML = '';
  S.sides.forEach((sd, i) => {
    if (i === S.me) return;
    const ally = sd.team === S.sides[S.me].team, dead = sd.eliminated, tgt = i === S.target;
    const b = document.createElement(ally || dead ? 'div' : 'button');
    if (b.tagName === 'BUTTON') { b.type = 'button'; b.addEventListener('click', () => mSelect(i)); }
    b.className = 'thumb' + (ally ? ' ally' : '') + (dead ? ' dead' : '') + (tgt ? ' tgt' : '');
    let g = '';
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const v = sd.map[r][c], at = shipAt(sd, r, c), cls = [];
      if (ally && at && !v) cls.push('ship');
      if (v === 1) cls.push('miss'); else if (v === 3) cls.push('dmg'); else if (v === 2) cls.push(at && at.s.sunk ? 'wreck' : 'hit');
      g += `<i class="${cls.join(' ')}"></i>`;
    }
    const n = alive(sd).length;
    b.innerHTML = `<span class="tl"><b>${mName(i)}</b><em>${dead ? NV.t('multi.046') : NV.t('render.005', { p0: n, p1: sd.ships.length })}</em></span><span class="tg" style="grid-template-columns:repeat(${N},1fr)">${g}</span>`;
    b.setAttribute('aria-label', mName(i) + (dead ? ' ' + NV.t('multi.046') : ''));
    box.appendChild(b);
  });
}

(function initMultiUi() {
  const pb = $('pvpBtn'), b = document.createElement('button');
  b.type = 'button'; b.className = 'chip'; b.id = 'multiBtn'; b.dataset.i18n = 'multi.001'; b.textContent = NV.t('multi.001');
  pb.insertAdjacentElement('afterend', b);
  b.addEventListener('click', openMulti);
  const th = document.createElement('div'); th.id = 'thumbs'; th.className = 'thumbs';
  document.querySelectorAll('.board-panel')[1].appendChild(th);
})();
