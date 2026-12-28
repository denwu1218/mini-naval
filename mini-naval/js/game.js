/* game.js — 遊戲流程：newGame、回合、必殺技選擇、resolveAttack、結算 */

/* =========================================================
   Game flow
   ========================================================= */
function setupBoards() {
  setTimeout(apply3D, 0);
  ['enemyBoard', 'playerBoard'].forEach(id => { $(id).style.gridTemplateColumns = `var(--axis,22px) repeat(${N},1fr)`; });
  buildBoard('enemyBoard', true); buildBoard('playerBoard', false);
  const tr = $('track'); tr.innerHTML = ''; tr.style.gridTemplateColumns = `repeat(${LAST},1fr)`;
  $('turnOf').textContent = '/ ' + LAST;
  refreshBrand();
  $('lgSkill').textContent = NV.t('game.002', { p0: SKILL_TURNS.join(NV.t('game.001')) });
  $('lgFinal').textContent = NV.t('game.003', { p0: LAST });
}
function refreshBrand() {
  if (S && S.multi) { $('brandSub').textContent = NV.t('multi.016', { p0: multiMode(S.mkey).n(), p1: N }); return; }
  $('brandSub').textContent = NV.t('game.004', { p0: CAMP + 1, p1: CAMPS.length, p2: N, p3: N, p4: FLEET.length, p5: LAST }) + (S && S.pvp ? pvpScoreText() : '');
}
/* 種子：同一個種子 ＝ 同一艘敵艦隊配置；「-k」代表你按了 k 次重新配置。網址 ?seed=123456 或 ?seed=123456-2 可重玩。 */
function parseSeed(str) { const m = /^(\d{1,10})(?:-(\d{1,3}))?$/.exec(String(str || '').trim()); return m ? { seed: +m[1], k: +(m[2] || 0) } : null; }
const CG = NV.core.game;
/* 規則核心（js/core）不知道畫面用的艦名，這裡補上 */
function nameShips(g) { g.sides.forEach(sd => sd.ships.forEach(sh => { sh.name = SHIPS[sh.key].name; })); }
function newGame(camp, seedStr) {
  clearTimers();
  if (typeof camp !== 'number') camp = CAMP;
  applyCamp(camp);
  let sd = parseSeed(seedStr || NV.urlSeed); NV.urlSeed = null;   // 網址的種子只用在載入後的第一局
  if (!sd) sd = { seed: newSeed(), k: 0 };
  /* S 就是規則核心的 G（回合、階段、雙方艦隊、亂數…都在裡面），畫面只多加 log、animOwner 等顯示用欄位 */
  S = CG.newGame({ camp, seed: sd.seed, layoutN: sd.k });
  nameShips(S);
  S.log = []; S.animOwner = null; S.pendSonar = null; S.pendSettle = null;
  previewAt = null;
  closeModal();
  if (A.sad) sadMode(false);
  setupBoards();
  addLog('sys', NV.t('game.005', { p0: camp + 1, p1: CAMPS[camp].title, p2: N, p3: N, p4: LAST, p5: SKILL_TURNS.join(NV.t('game.001')) }));
  if (camp === 1) addLog('sys', NV.t('game.006'));
  if (camp === 2) addLog('sys', NV.t('game.007'));
  if (CAMPS[camp].radar && !S.pvp) addLog('sys', NV.t('game.008'));
  addLog('sys', NV.t('game.009'));
  addLog('sys', NV.t('game.058', { p0: S.seed + (S.layoutN ? '-' + S.layoutN : '') }));
  render();
}
function redeploy() {
  if (S.phase !== 'setup' || (S.pvp && S.pvp.ready)) return;
  if (S.multi) NV.core.multi.redeploy(S); else CG.redeploy(S);
  nameShips(S);
  resetShipLayers();
  addLog('sys', NV.t('game.058', { p0: S.seed + '-' + S.layoutN }));
  render();
}
function startBattle() {
  if (S.phase !== 'setup') return;
  ensureAudio();
  if (S.pvp) {
    if (S.pvp.ready) return;
    S.pvp.ready = true;
    pvpSend({ t: 'ready', seed: S.seed, fleet: S.player.ships.map(x => ({ key: x.key, h: x.h, cells: x.cells })) });
    addLog('sys', NV.t('game.010'));
    render(); pvpBegin();
    return;
  }
  if (S.multi) return mBeginBattle();
  S.log = [];
  addLog('sys', NV.t('game.011'));
  takeTurnEvents(CG.startBattle(S));   // 戰鬥中的亂數從種子重新開始（核心內處理），同樣的配置＋同樣的操作會打出同樣的戰局
  startTurn();
}
/* 核心在「進入下一回合」時就把聲納提示算好了；畫面要等回合真的切換時才顯示，先暫存 */
function takeTurnEvents(ev) {
  const so = ev.find(e => e.t === 'sonar');
  if (so) { S.pendSonar = so.box; S.sonar = null; }
}
function startTurn() {
  S.mode = null; previewAt = null;
  if (S.pendSonar) {
    const [r0, c0] = S.sonar = S.pendSonar; S.pendSonar = null;
    addLog('sys', NV.t('game.012', { p0: SONAR_TURN, p1: coord(r0, c0) }));
    toast(NV.t('game.013'), 'info'); SFX.ping();
  }
  if (SKILL_TURNS.includes(S.turn)) { S.phase = 'menu'; render(); openSkillMenu(); SFX.chime(); }
  else { S.phase = 'player'; render(); }
}
function chooseSkill(mode) {
  closeModal();
  S.dir = 'h';
  if (mode === 'hunter') {
    S.phase = 'player';
    addLog('sys', NV.t('game.014', { p0: S.turn }));
    return resolveAttack('me', { mode: 'hunter', dir: 'h', r: 0, c: 0, cells: [] });
  }
  S.phase = 'menu';   // 核心只在選單階段接受選技能
  const ev = CG.chooseSkill(S, mode);
  if (mode === 'shield') {
    if (ev.length) {
      addLog('sys', NV.t('game.015', { p0: S.turn }));
      shieldFx('playerBoard'); toast(NV.t('game.016'), 'info');
      if (S.pvp) pvpSend({ t: 'shield' });
    }
    return render();
  }
  addLog('sys', mode ? NV.t('game.017', { p0: S.turn, p1: SKILLS[mode].name }) : NV.t('game.018', { p0: S.turn }));
  render();
}

function useRadar() {
  if (S.multi) return;
  if (S.phase !== 'player' || S.radarUsed) return;
  const ev = CG.useRadar(S);
  if (!ev.length) return;
  const blocks = ev[0].blocks;
  previewAt = null;
  let total = 0; const per = [];
  blocks.forEach(cs => {
    let n = 0;
    cs.forEach(([a, b]) => { if (shipAt(S.enemy, a, b)) n++; });
    per.push(NV.t('game.019', { p0: coord(cs[0][0], cs[0][1]), p1: n })); total += n;
  });
  SFX.ping(); setTimeout(() => SFX.ping(), 260);
  const L = layer('enemyBoard');
  blocks.forEach(cs => {
    const q = rectOf('enemyBoard', cs[0][0], cs[0][1]), sz = q.w * 3;
    spawn(L, 'ring blue', { left: q.x + q.w - sz / 2 + 'px', top: q.y + q.h - sz / 2 + 'px', width: sz + 'px', height: sz + 'px' }, '', 900);
  });
  addLog('me', NV.t('game.020', { p0: blocks.length, p1: per.join(NV.t('game.001')) }));
  toast(total ? NV.t('game.021', { p0: total }) : NV.t('game.022'), 'info');
  render();
}

async function onTarget(r, c) {
  if (S.phase !== 'player') return;
  if (S.multi) return mTarget(r, c);
  const mode = S.mode, dir = S.dir;
  const cells = pattern(mode, dir, r, c);
  const fresh = cells.filter(([a, b]) => !S.enemy.map[a][b]);
  if (!mode && !fresh.length) { toast(NV.t('game.023'), 'info'); return; }
  if (mode && lastPointer === 'touch' && (!previewAt || previewAt[0] !== r || previewAt[1] !== c)) { setPreview(r, c); return; }
  if (mode && !fresh.length) { toast(NV.t('game.024'), 'info'); return; }
  return resolveAttack('me', { mode, dir, r, c, cells });
}

function labelOf(spec) {
  const m = spec.mode;
  if (!m) return NV.t('game.025', { p0: coord(spec.r, spec.c) });
  if (m === 'hunter') return NV.t('game.026');
  return NV.t('game.029', { p0: SKILLS[m].name, p1: coord(spec.r, spec.c), p2: m === 'hammer' ? (spec.dir === 'h' ? NV.t('game.027') : NV.t('game.028')) : '' });
}
const settleReason = o => ({ bothWiped: () => NV.t('game.040'), foeWiped: () => NV.t('game.041'), meWiped: () => NV.t('game.042'),
  onlyMeSub: () => NV.t('game.051'), onlyFoeSub: () => NV.t('game.052'), bothSub: () => NV.t('game.053'),
  moreShips: () => NV.t('game.054', { p0: o.pa, p1: o.ea }), fewerShips: () => NV.t('game.055', { p0: o.pa, p1: o.ea }), equalShips: () => NV.t('game.056', { p0: o.pa }) }[o.code])();

/* 單機：規則由 js/core 一次算完並回傳事件，這裡只負責「照事件播動畫、寫紀錄、換階段」。
   核心已經改了盤面，所以先用 anim 階段重畫（顯示舊盤面），再呼叫核心。 */
async function resolveAttack(who, spec) {
  const tok = S, me = who === 'me', idx = me ? S.me : 1 - S.me;
  if (me && S.pvp) {
    if (S.pvp.actedTurn === S.turn) return;   // 同回合只送出一次攻擊，避免重複點擊/重入造成雙方回合錯位
    S.pvp.actedTurn = S.turn;
  }
  const def = me ? S.enemy : S.player;
  const boardId = me ? 'enemyBoard' : 'playerBoard';
  S.phase = 'anim'; S.animOwner = who; previewAt = null;
  render();
  // 連線：只送「操作指令」＋攻擊前的盤面指紋；對手用同一套核心、同一個亂數種子算出一模一樣的結果
  const cmd = S.pvp && me ? { t: 'atk', turn: S.turn, mode: spec.mode, dir: spec.dir, r: spec.r, c: spec.c, h: CG.hash(S) } : null;
  const ev = CG.resolveAttack(S, idx, spec);
  if (cmd) pvpSend(cmd);
  S.result = null;                       // 結果畫面要等動畫播完才出現（finish 會自己寫）
  takeTurnEvents(ev);
  S.phase = 'anim';                      // 核心把階段推進到下一步了，畫面先維持 anim，播完再自己換
  const A = ev.find(e => e.t === 'attack'), mode = A.mode;
  const target = A.target ? getShip(def, A.target) : null;
  const mid = target && target.cells[Math.floor(target.cells.length / 2)];
  const blocked = A.blocked, blast = A.blast;
  try {
    await animateAttack(boardId, mode, A.dir, A.r, A.c, A.cells, { blocked, blast, target, mid });
  } catch (e) { console.error('animateAttack failed', e); }   // 特效失敗不可讓 phase 永遠停在 anim
  if (S !== tok || S.phase !== 'anim') return;
  const res = { ...A.res, sunk: A.res.sunk.map(k => SHIPS[k].name) };
  const label = labelOf(A), pre = me ? '' : NV.t('game.030');
  const log = t => addLog(me ? 'me' : 'foe', t);
  if (blocked) {
    const who2 = me ? NV.t('game.030') : NV.t('game.031');
    toast(NV.t('game.032', { p0: who2 }), 'info');
    if (blast) {
      flash(boardId, res.shot, def, true);
      afterHitSounds(res);
      log(NV.t('game.033', { p0: pre, p1: label, p2: who2, p3: describe(res, true) }));
      res.sunk.forEach(n => log(me ? NV.t('game.034', { p0: n }) : NV.t('game.035', { p0: n })));
    } else log(NV.t('game.036', { p0: pre, p1: label, p2: who2 }));
  } else {
    flash(boardId, res.shot, def, !!mode);
    afterHitSounds(res);
    const tail = mode === 'hunter' ? NV.t('game.037', { p0: me ? NV.t('game.030') : NV.t('game.031'), p1: target.name, p2: describe(res, true) }) : describe(res, !!mode);
    log(NV.t('game.038', { p0: pre, p1: label, p2: tail }));
    res.sunk.forEach(n => log(me ? NV.t('game.034', { p0: n }) : NV.t('game.035', { p0: n })));
    if (res.sunk.length) toast(me ? NV.t('game.034', { p0: res.sunk.join(NV.t('game.001')) }) : NV.t('game.035', { p0: res.sunk.join(NV.t('game.001')) }), me ? 'info' : undefined);
  }
  if (ev.some(e => e.t === 'dive')) {
    try { await diveUi(def, boardId, me); } catch (e) { console.error('dive failed', e); }
  }
  if (S !== tok || S.phase !== 'anim') return;
  if (ev.some(e => e.t === 'hunterSelf')) {
    const own = me ? S.player : S.enemy, ownBoard = me ? 'playerBoard' : 'enemyBoard', k = getShip(own, 'hunter');
    k.cells.forEach(([a, b]) => boomAt(ownBoard, a, b, 1.2)); SFX.explosion(0, 1.2);
    addLog(me ? 'me' : 'foe', NV.t('game.039', { p0: me ? NV.t('game.031') : NV.t('game.030') }));
  }
  S.animOwner = null;
  const over = ev.find(e => e.t === 'over'), st = ev.find(e => e.t === 'settle');
  if (over && !st) {   // 一方（或雙方）全滅
    S.mode = null; S.phase = 'settle'; render();
    return later(() => finish(over.outcome, settleReason(over)), 1600);
  }
  if (st) { S.pendSettle = ev; S.phase = 'settle'; render(); return later(settle, 1200); }
  const gap = res.sunk.length ? 1400 : 700;
  if (S.actor === S.me) { S.phase = 'between'; render(); later(startTurn, gap); }   // 輪到我
  else { S.mode = null; S.phase = 'enemy'; render(); later(S.pvp ? pvpPump : enemyTurn, S.pvp ? 700 : gap + 150); }
}

/* 核子潛艇被命中一發 → 雙方畫面顯示「立即潛航」與影片（位置核心已經換好，這裡只拿掉舊的艦艇圖示並重畫） */
async function diveUi(def, boardId, me) {
  const owner = def === S.player ? NV.t('game.031') : NV.t('game.030');
  addLog(me ? 'me' : 'foe', NV.t('game.043', { p0: owner }));
  await diveFx(def === S.player);
  if (S.phase !== 'anim') return;
  const el = $(boardId); if (el._ships && el._ships.sub) { el._ships.sub.remove(); delete el._ships.sub; }
  render();
}

async function enemyTurn() {
  if (S.phase !== 'enemy') return;
  const plan = CG.enemyPlan(S);   // 電腦決定怎麼出手（攔截網會立刻架起來）；真正的攻擊由核心結算
  if (plan.shield) {
    render();
    shieldFx('enemyBoard'); toast(NV.t('game.044'));
    addLog('foe', NV.t('game.045'));
    await wait(1100);
    if (S.phase !== 'enemy') return;
  }
  if (plan.skillMode) toast(NV.t('game.046', { p0: SKILLS[plan.skillMode].name }));
  return resolveAttack('foe', plan.spec);
}

function describe(res, multi) {
  if (!multi) return res.hit ? NV.t('game.047') : NV.t('game.048');
  if (!res.shot.length) return NV.t('game.049');
  return NV.t('game.050', { p0: res.hit, p1: res.miss });
}

function settle() {
  let ev = S.pendSettle; S.pendSettle = null;
  if (!ev) { const ph = S.phase, rs = S.result; ev = CG.settle(S); S.phase = ph; S.result = rs; }   // 直接呼叫（測試／續玩）時才現算
  const over = ev.find(e => e.t === 'over'), st = ev.find(e => e.t === 'settle'), reason = settleReason(over);
  S.result = null;
  addLog('sys', NV.t('game.057', { p0: LAST }));
  if (st.launchers.length) nukeScene(st.launchers).then(() => { if (S.phase === 'settle') finish(over.outcome, reason); });
  else finish(over.outcome, reason);
}
function finish(outcome, reason) {
  if (!S.pvp && outcome === 'win' && S.camp < CAMPS.length - 1 && S.camp + 1 > UNL) { UNL = S.camp + 1; saveUnl(); }
  S.phase = 'over';
  S.result = { outcome, reason };
  if (S.pvp) pvpScore(outcome);
  addLog('sys', reason);
  render();
  showResult(true);
}
