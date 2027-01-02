/* game.js — 遊戲流程：newGame、回合、必殺技選擇、resolveAttack、結算 */

/* =========================================================
   Game flow
   ========================================================= */
function setupBoards() {
  setTimeout(apply3D, 0);
  ['enemyBoard', 'playerBoard'].forEach(id => { $(id).style.gridTemplateColumns = `var(--axis,22px) repeat(${N},minmax(0,1fr))`; });
  buildBoard('enemyBoard', true); buildBoard('playerBoard', false);
  const tr = $('track'); tr.innerHTML = ''; tr.hidden = !isFinite(LAST); if (isFinite(LAST)) tr.style.gridTemplateColumns = `repeat(${LAST},1fr)`;
  $('turnOf').textContent = '/ ' + (isFinite(LAST) ? LAST : '∞');
  refreshBrand();
  $('lgSkill').textContent = NV.t('game.002', { p0: SKILL_TURNS.join(NV.t('game.001')) });
  $('lgFinal').textContent = isFinite(LAST) ? NV.t('game.003', { p0: LAST }) : ''; $('lgFinal').parentNode.hidden = !isFinite(LAST);
}
function refreshBrand() {
  if (S && S.multi) { $('brandSub').textContent = NV.t('multi.016', { p0: multiMode(S.mkey).n(), p1: N }); return; }
  $('brandSub').textContent = (isFinite(LAST) ? NV.t('game.004', { p0: CAMP + 1, p1: CAMPS.length, p2: N, p3: N, p4: FLEET.length, p5: LAST }) : NV.t('game.059', { p0: CAMP + 1, p1: CAMPS.length, p2: N, p3: N, p4: FLEET.length })) + (S && S.pvp ? pvpScoreText() : '');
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
  S = CG.newGame({ camp, seed: sd.seed, layoutN: sd.k, up: upIds() });
  upReach(camp);
  nameShips(S);
  S.log = []; S.animOwner = null; S.pendSonar = null; S.pendSettle = null;
  previewAt = null;
  closeModal();
  if (A.sad) sadMode(false);
  setupBoards();
  addLog('sys', (isFinite(LAST) ? NV.t('game.005', { p0: camp + 1, p1: CAMPS[camp].title, p2: N, p3: N, p4: LAST, p5: SKILL_TURNS.join(NV.t('game.001')) }) : NV.t('game.060', { p0: camp + 1, p1: CAMPS[camp].title, p2: N, p3: N, p4: SKILL_TURNS.join(NV.t('game.001')) })));
  if (camp === 1) addLog('sys', NV.t('game.006'));
  if (camp === 2) addLog('sys', NV.t('game.007'));
  if (CAMPS[camp].radar && !S.pvp) addLog('sys', NV.t('game.008', { p0: NV.core.rules.sonarT(S), p1: NV.core.rules.radarN(S) }));
  if (CAMPS[camp].events && !S.pvp) addLog('sys', NV.t('event.021', { p0: NV.data.events.start }));
  addLog('sys', NV.t('game.009'));
  seedLog();
  render();
}
/* 本局種子只留最後一條（每次重新佈署會換掉舊的，訊息區才不會被洗版） */
function seedLog() {
  S.log = S.log.filter(e => !e.seed);
  addLog('sys', NV.t('game.058', { p0: S.seed + (S.layoutN ? '-' + S.layoutN : '') }));
  S.log[0].seed = true;
}
function redeploy() {
  if (S.phase !== 'setup' || (S.pvp && S.pvp.ready)) return;
  if (S.multi) NV.core.multi.redeploy(S); else CG.redeploy(S);
  nameShips(S);
  resetShipLayers();
  seedLog();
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
  const evs = ev.filter(e => e.t === 'eventStart' || e.t === 'eventEnd' || e.t === 'current' || e.t === 'repair');
  if (evs.length) S.pendEv = (S.pendEv || []).concat(evs);   // 隨機事件：等下一回合開始時再公布
}
/* 隨機事件公布（單機／連線在回合開頭；多方在事件播放時）：寫紀錄、跳提示、響一聲 */
const evSide = i => S.multi ? mName(i) : (i === S.me ? NV.t('event.013') : NV.t('event.014'));
function announceEvent(e) {
  if (e.t === 'current') {   // 洋流（戰役 6）：只公布我方被推到哪；敵方只說有被推動
    if (e.side !== S.me) { addLog('sys', NV.t('event.038')); return; }
    const dn = (dr, dc) => (dr < 0 ? NV.t('event.033') : dr > 0 ? NV.t('event.034') : dc < 0 ? NV.t('event.035') : NV.t('event.036')), mv = e.moves.filter(x => x.dr || x.dc);
    const m = mv.length ? NV.t('event.031', { p0: mv.map(x => NV.t('event.032', { p0: SHIPS[x.key].name, p1: dn(x.dr, x.dc), p2: Math.abs(x.dr || x.dc) })).join(NV.t('game.001')) }) : NV.t('event.037');
    addLog('sys', m); toast(m, 'info'); SFX.ping(); return;
  }
  if (e.t === 'repair') {
    if (e.side === S.me) addLog('sys', NV.t('event.039', { p0: SHIPS[e.ship].name, p1: coord(e.r, e.c) })); else addLog('sys', NV.t('event.040'));
    return;
  }
  const d = NV.data.events.kinds[e.kind], name = NV.t(d.name);
  if (e.t === 'eventEnd') { const m = NV.t('event.011', { p0: name }); addLog('sys', m); toast(m, 'info'); return; }
  if (e.kind === 'supply') { addLog('sys', NV.t('event.026')); toast('📦 ' + name, 'info'); SFX.chime(); return; }
  const m = e.kind === 'fog' ? NV.t('event.007', { p0: e.dur }) : e.kind === 'rain' ? NV.t('event.029', { p0: e.dur }) : NV.t('event.008', { p0: e.dur });
  addLog('sys', m); toast(m, 'info'); SFX.ping();
}
/* 風暴偏移的紀錄 */
function driftLog(A) {
  if (!A.drift) return;
  addLog('sys', A.drift.moved ? NV.t('event.015', { p0: coord(A.drift.from[0], A.drift.from[1]), p1: coord(A.r, A.c) }) : NV.t('event.016', { p0: coord(A.r, A.c) }));
}
function startTurn() {
  S.mode = null; previewAt = null;
  if (S.pendSonar) {
    const [r0, c0] = S.sonar = S.pendSonar; S.pendSonar = null;
    addLog('sys', NV.t('game.012', { p0: NV.core.rules.sonarT(S), p1: coord(r0, c0) }));
    toast(NV.t('game.013'), 'info'); SFX.ping();
  }
  if (S.pendEv) { const q = S.pendEv; S.pendEv = null; q.forEach(announceEvent); }
  if (!S.multi) {   // 冷卻完畢提示：這回合剛變成可用的技能，按鈕閃動＋提示
    const now = CG.skillOptions(S).filter(k => k !== 'shield'), prev = S.skAvail || [];
    S.skNew = S.turn > 1 ? now.filter(k => !prev.includes(k)) : [];
    S.skAvail = now;
    if (S.skNew.length) toast(NV.t('skill.008', { p0: S.skNew.map(k => SKILLS[k].name).join(NV.t('game.001')) }), 'info');
  }
  S.phase = 'player'; render();
  const key = CG.skillOptions(S).join();   // 有新技能可用時提示一聲
  if (key && key !== S.skKey) SFX.chime();
  S.skKey = key;
  if (!S.nukeTip && !S.pvp && !S.multi && CG.nukeReady(S, S.me)) { S.nukeTip = true; toast(NV.t('multi.052'), 'info'); }   // 核彈可用了（戰役 5 起）
}
/* 上方列的技能按鈕：air／hammer＝切換成技能攻擊（再按一次取消）；hunter＝先選取、再按「確認發動」；shield＝立刻展開（不花行動） */
function chooseSkill(mode) {
  if (S.phase !== 'player' || S.multi) return;
  previewAt = null; S.dir = 'h';
  if (!mode || mode === S.mode) { S.mode = null; return render(); }
  if (!CG.skillOptions(S).includes(mode)) return;
  if (mode === 'hunter') { S.mode = 'hunter'; return render(); }
  const ev = CG.chooseSkill(S, mode);
  if (mode === 'shield') {
    if (ev.length) {
      addLog('sys', NV.t('game.015', { p0: S.turn }));
      shieldFx('playerBoard'); toast(NV.t('game.016'), 'info');
      if (S.pvp) pvpSend({ t: 'shield' });
    }
    return render();
  }
  addLog('sys', NV.t('game.017', { p0: S.turn, p1: SKILLS[mode].name }));
  render();
}
function fireHunter() {
  if (S.phase !== 'player' || S.mode !== 'hunter') return;
  S.mode = null;
  addLog('sys', NV.t('game.014', { p0: S.turn }));
  return resolveAttack('me', { mode: 'hunter', dir: 'h', r: 0, c: 0, cells: [] });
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
  if (S.mode === 'hunter') { toast(NV.t('skill.005'), 'info'); return; }
  const mode = S.mode, dir = S.dir;
  const cells = pattern(mode, dir, r, c), ei = 1 - S.me;
  if (!mode && NV.core.rules.fogged(S, ei, r, c)) { toast(NV.t('event.017'), 'info'); return; }
  if (mode === 'nuke') {   // 核彈：5×5，不看已打過、不受霧影響；觸控要先點一次預覽
    if (lastPointer === 'touch' && (!previewAt || previewAt[0] !== r || previewAt[1] !== c)) { setPreview(r, c); return; }
    return resolveAttack('me', { mode, dir, r, c, cells });
  }
  const fresh = cells.filter(([a, b]) => (!S.enemy.map[a][b] || S.enemy.map[a][b] === 3) && !NV.core.rules.fogged(S, ei, a, b));   // 3＝敵艦受損格，還能再打
  if (!mode && !fresh.length) { toast(NV.t('game.023'), 'info'); return; }
  if (mode && lastPointer === 'touch' && (!previewAt || previewAt[0] !== r || previewAt[1] !== c)) { setPreview(r, c); return; }
  if (mode && !fresh.length) { toast(NV.t('game.024'), 'info'); return; }
  return resolveAttack('me', { mode, dir, r, c, cells });
}

function labelOf(spec) {
  const m = spec.mode;
  if (!m) return NV.t('game.025', { p0: coord(spec.r, spec.c) });
  if (m === 'hunter') return NV.t('game.026');
  if (m === 'nuke') return NV.t('game.061', { p0: coord(spec.r, spec.c) });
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
  driftLog(A);
  const target = A.target ? getShip(def, A.target) : null;
  const mid = target && target.cells[Math.floor(target.cells.length / 2)];
  const blocked = A.blocked, blast = A.blast;
  try {
    if (A.rain) { SFX.thunder(); await wait(900); } else if (mode === 'nuke') await nukeScene([me ? 'me' : 'foe']); else await animateAttack(boardId, mode, A.dir, A.r, A.c, A.cells, { blocked, blast, target, mid });
  } catch (e) { console.error('animateAttack failed', e); }   // 特效失敗不可讓 phase 永遠停在 anim
  if (S !== tok || S.phase !== 'anim') return;
  const res = { ...A.res, sunk: A.res.sunk.map(k => SHIPS[k].name) };
  const label = labelOf(A), pre = me ? '' : NV.t('game.030');
  const log = t => addLog(me ? 'me' : 'foe', t);
  if (A.rain) { log(NV.t('event.030', { p0: pre })); }
  else if (blocked) {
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
  for (const sg of ev.filter(e => e.t === 'supplyGet')) { try { await supplyUi(sg); } catch (e) { console.error('supply failed', e); } }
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
  if (isFinite(LAST)) addLog('sys', NV.t('game.057', { p0: LAST }));
  if (st.launchers.length) nukeScene(st.launchers).then(() => { if (S.phase === 'settle') finish(over.outcome, reason); });
  else finish(over.outcome, reason);
}
function finish(outcome, reason) {
  if (!S.pvp && outcome === 'win' && S.camp < CAMPS.length - 1 && S.camp + 1 > UNL) { UNL = S.camp + 1; saveUnl(); }
  S.upGain = !S.pvp && !S.multi && outcome === 'win' ? upAward(S.camp, S.turn, LAST, S.player.ships.every(s => !s.sunk)) : null;   // R7.3：獲勝得升級點數
  S.phase = 'over';
  S.result = { outcome, reason };
  if (S.pvp) pvpScore(outcome);
  addLog('sys', reason);
  render();
  showResult(true);
}

/* 補給：挖到補給點 → 箱子空投動畫＋彈幕文字＋紀錄（單機／連線／多方共用）。e＝核心的 supplyGet 事件 */
async function supplyUi(e, fast) {
  const who = S.multi ? mName(e.who) : (e.who === S.me ? NV.t('event.013') : NV.t('event.014'));
  const text = e.kind === 'repair' ? NV.t('event.023') : NV.t('event.022');
  addLog('sys', e.kind === 'repair' ? NV.t('event.010', { p0: who, p1: e.fixed.length }) : e.skills.length ? NV.t('event.009', { p0: who }) : NV.t('event.025', { p0: who }));
  render();
  if (fast) return;
  SFX.chime();
  const fx = document.createElement('div'); fx.className = 'supply-fx'; fx.setAttribute('aria-hidden', 'true');
  fx.innerHTML = `<div class="sf-box">${e.kind === 'repair' ? '🔧' : '⚙️'}📦</div><div class="sf-dm">${text}</div>`;
  document.body.appendChild(fx);
  await new Promise(r => setTimeout(r, 1800));
  fx.remove();
}
