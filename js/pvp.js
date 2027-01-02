/* pvp.js — 雙人連線對戰（PeerJS） */

/* =========================================================
   連線對戰（PeerJS / WebRTC）：兩端各自跑同一套規則。
   對手艦隊與房主的種子在開打時交換；之後只傳「操作指令」（攻擊哪裡、用什麼技能），雙方用同一個規則核心（js/core）
   與同一個亂數種子各自算出一模一樣的結果。每個攻擊指令附上攻擊前的盤面指紋，對不上就自動重新同步。
   ========================================================= */
let peer = null, conn = null, pvpCampSel = PVP_MIN_CAMP;
/* 可靠傳輸狀態：PeerJS 訊息若在連線短暫未就緒時送出，舊版會直接遺失，
   出手方已進入「等待對手」、接收方也還在等，雙方就永久卡住。
   因此重要訊息都帶序號與局次，接收方回 ack，出手方未收到 ack 就重送；
   接收方以序號去重，舊局次訊息忽略、下一局訊息先排隊等重置完成再處理。 */
let pvpSid = Math.random().toString(36).slice(2, 10);   // 連線工作階段 id：對手重新整理再加入時序號會從 1 重來，靠 sid 區分新舊訊息
let pvpSeq = 0, pvpOutbox = new Map(), pvpSeen = new Set(), pvpPending = [], pvpWatch = null;
const pvpIFirst = () => !!S.pvp && S.pvp.match.first === S.pvp.role;
const pvpOther = r => (r === 'host' ? 'guest' : 'host');
const pvpKey = m => m ? `${m.epoch || 0}:${m.game}` : '';
function pvpIsFuture(g) {
  if (!S || !S.pvp || !g) return false;
  const [e, n] = String(g).split(':').map(Number), m = S.pvp.match;
  return (e || 0) > (m.epoch || 0) || ((e || 0) === (m.epoch || 0) && (n || 0) > m.game);
}
function pvpRaw(o) { try { if (conn && conn.open) { conn.send(o); return true; } } catch (e) {} return false; }
function pvpFlush(force) {
  const now = Date.now();
  for (const e of pvpOutbox.values()) {
    if (!force && now - e.last < 1500) continue;
    if (pvpRaw(e.msg)) {
      if (e.last && !e.warned && S && S.pvp) { e.warned = true; addLog('sys', NV.t('pvp.001')); render(); }
      e.last = now;
    }
  }
}
function pvpWatchdog() {
  pvpFlush(false);
  const P = S && S.pvp; if (!P) return;
  if (P.busy && Date.now() - (P.busyAt || 0) > 3000) P.busy = false;   // 攔截網提示的計時器若遺失，不要卡住佇列
  if (!P.started && P.ready && P.opReady) pvpBegin();
  if (S.phase === 'enemy') pvpPump();
  if (S.phase === 'between') {
    if (!P.betweenAt) P.betweenAt = Date.now();
    else if (Date.now() - P.betweenAt > 5000) { P.betweenAt = 0; startTurn(); }   // 回合切換計時器遺失時自救
  } else P.betweenAt = 0;
}
function pvpStartWatch() { if (!pvpWatch) pvpWatch = setInterval(pvpWatchdog, 1000); }
function pvpDrainPending() {
  const P = S && S.pvp; if (!P) return;
  const key = pvpKey(P.match), keep = [];
  for (const m of pvpPending) {
    if (m.g === key) setTimeout(() => pvpRecv(m, true), 0);
    else if (pvpIsFuture(m.g)) keep.push(m);
  }
  pvpPending = keep;
}
function pvpScoreText() {
  const m = S.pvp && S.pvp.match; if (!m) return '';
  const r = S.pvp.role; return NV.t('pvp.002', { p0: m.game, p1: m.wins[r], p2: m.wins[pvpOther(r)] });
}
function pvpScore(outcome) {
  const P = S.pvp, m = P.match; if (P.scored) return; P.scored = true;
  if (outcome === 'win') m.wins[P.role]++; else if (outcome === 'lose') m.wins[pvpOther(P.role)]++;
  if (outcome === 'lose') m.first = P.role; else if (outcome === 'win') m.first = pvpOther(P.role);   // 輸方下一局先攻；平手維持原順序
  m.bonus = outcome === 'draw' ? null : m.first;   // 敗者福利：下一局開打前，敗方先發動一次遠距攻擊
  if (m.wins.host >= PVP_WINS) m.over = 'host'; else if (m.wins.guest >= PVP_WINS) m.over = 'guest';
  refreshBrand();
}
const PEER_OPTS = { debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] } };
function pvpSend(o) {
  if (o.t === 'bye' || o.t === 'ack') { pvpRaw(o); return; }
  const msg = { ...o, seq: ++pvpSeq, sid: pvpSid, g: S && S.pvp ? pvpKey(S.pvp.match) : '', turn: o.turn != null ? o.turn : S ? S.turn : 0 };
  pvpOutbox.set(msg.seq, { msg, last: 0, warned: false });
  pvpStartWatch();
  pvpFlush(true);
}
function loadPeer() {
  return new Promise((res, rej) => {
    if (window.Peer) return res();
    // 先用隨遊戲附的 assets/peerjs.min.js（學校網路常擋 unpkg），失敗才改用 unpkg
    const tryLoad = (src, next) => {
      const sc = document.createElement('script'); sc.src = src; let t = setTimeout(fail, 12000);
      function fail() { clearTimeout(t); sc.remove(); next ? next() : rej(new Error('load')); }
      sc.onload = () => { clearTimeout(t); window.Peer ? res() : fail(); }; sc.onerror = fail;
      document.head.appendChild(sc);
    };
    tryLoad('assets/peerjs.min.js', () => tryLoad('https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'));
  });
}
const PVP_HINT = NV.t('pvp.003');
function pvpStatus(t, bad) { const e = $('pvpSt'); if (e) { e.textContent = t; e.className = 'pvpst' + (bad ? ' bad' : ''); } }
function openPvp() {
  if (S && S.pvp) return pvpPanel();
  if (!S || !['setup', 'over', 'player'].includes(S.phase)) { toast(NV.t('pvp.004'), 'info'); return; }
  const d = $('dialog'); d.classList.add('assets');
  d.innerHTML = NV.t('pvp.006', { p0: CAMPS.map((c, i) => i < PVP_MIN_CAMP || i > PVP_MAX_CAMP ? '' : NV.t('pvp.005', { p0: i, p1: i === pvpCampSel, p2: i + 1, p3: c.n, p4: c.n })).join('') });
  d.querySelectorAll('[data-pc]').forEach(b => b.addEventListener('click', () => { pvpCampSel = +b.dataset.pc; d.querySelectorAll('[data-pc]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.pc === pvpCampSel)); }));
  $('aClose').addEventListener('click', closeModal);
  $('pvpHost').addEventListener('click', pvpHost);
  $('pvpJoin').addEventListener('click', pvpJoin);
  $('modal').hidden = false;
}
function pvpDebugText() {
  const P = S.pvp, m = P && P.match;
  return JSON.stringify({ phase: S.phase, turn: S.turn, game: m && pvpKey(m), role: P && P.role, first: m && m.first, wins: m && m.wins, bonus: m && m.bonus,
    queue: P && P.q.length, busy: P && P.busy, started: P && P.started, ready: P && P.ready, opReady: P && P.opReady, conn: !!(conn && conn.open),
    hash: P && P.started ? CG.hash(S) : null, desync: P && P.desync, outbox: pvpOutbox.size, pending: pvpPending.length, seen: pvpSeen.size, log: S.log.slice(0, 5).map(l => l.text) });
}
function pvpPanel() {
  const d = $('dialog'); d.classList.add('assets');
  d.innerHTML = NV.t('pvp.010', { p0: conn && conn.open ? NV.t('pvp.007') : NV.t('pvp.008'), p1: S.pvp.room ? NV.t('pvp.009') + S.pvp.room + '</b>' : '' });
  $('pvpSt').innerHTML = S.pvp.room ? NV.t('pvp.009') + S.pvp.room + '</b>' : '';
  $('aClose').addEventListener('click', closeModal); $('pvpOut').addEventListener('click', pvpLeave);
  $('pvpKick').addEventListener('click', () => { closeModal(); pvpFlush(true); if (S.pvp && S.pvp.started && S.pvp.role === 'guest') pvpSend({ t: 'syncreq' }); if (S.phase === 'enemy') pvpPump(); else if (S.phase === 'between') startTurn(); else if (S.pvp && S.pvp.ready && S.pvp.opReady && !S.pvp.started) pvpBegin(); toast(NV.t('pvp.011'), 'info'); });
  $('pvpDbg').addEventListener('click', () => { const t = pvpDebugText(); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(NV.t('pvp.012'), 'info'), () => { prompt(NV.t('pvp.013'), t); }); });
  $('modal').hidden = false;
}
async function pvpHost() {
  pvpStatus(NV.t('pvp.014'));
  try { await loadPeer(); } catch (e) { return pvpStatus(PVP_HINT, true); }
  pvpClose();
  const room = Math.random().toString(36).slice(2, 8).toUpperCase();
  pvpStatus(NV.t('pvp.015'));
  const tm = setTimeout(() => pvpStatus(PVP_HINT, true), 12000);
  try { peer = new Peer('MININAVY-' + room, PEER_OPTS); } catch (e) { clearTimeout(tm); return pvpStatus(PVP_HINT, true); }
  peer.on('open', () => {
    clearTimeout(tm);
    pvpStatus(NV.t('pvp.016') + room + NV.t('pvp.017'));
    pvpNew(pvpCampSel, 'host'); S.pvp.room = room; render();
  });
  // 對手重新整理後很快重新加入時，舊連線可能還沒被偵測到斷線；直接拒絕新連線會讓對手卡住，所以新連線一律取代舊連線。
  peer.on('connection', c => {
    if (conn && conn !== c) { try { conn.off && conn.off('close'); conn.close(); } catch (e) {} }
    pvpAttach(c);
  });
  peer.on('error', e => { clearTimeout(tm); pvpStatus(NV.t('pvp.018') + (e.type || e.message) + NV.t('pvp.019') + PVP_HINT, true); });
}
async function pvpJoin() {
  const code = ($('pvpCode').value || '').trim().toUpperCase();
  if (!code) return pvpStatus(NV.t('pvp.020'), true);
  pvpStatus(NV.t('pvp.014'));
  try { await loadPeer(); } catch (e) { return pvpStatus(PVP_HINT, true); }
  pvpClose();
  pvpStatus(NV.t('pvp.021') + code + '…');
  const tm = setTimeout(() => pvpStatus(PVP_HINT, true), 15000);
  try { peer = new Peer(undefined, PEER_OPTS); } catch (e) { clearTimeout(tm); return pvpStatus(PVP_HINT, true); }
  peer.on('open', () => { const c = peer.connect('MININAVY-' + code, { reliable: true }); c.on('open', () => clearTimeout(tm)); pvpAttach(c); });
  peer.on('error', e => { clearTimeout(tm); pvpStatus(NV.t('pvp.022') + (e.type || e.message) + NV.t('pvp.023'), true); });
}
function pvpAttach(c) {
  const rejoin = !!conn && conn !== c;   // 對手斷線後重新加入同一房間
  if (rejoin) { pvpOutbox.clear(); pvpPending = []; }   // 舊連線未確認的訊息不可重送給新連線，否則舊局訊息會污染新局
  conn = c;
  pvpStartWatch();
  c.on('open', () => {
    toast(NV.t('pvp.007'), 'info');
    if (S.pvp && S.pvp.role === 'host') {
      if (rejoin) { const room = S.pvp.room, camp = S.camp; pvpNew(camp, 'host'); S.pvp.room = room; }   // 對手是全新頁面：不論房主停在哪個階段都重置成新的一場
      pvpSend({ t: 'init', camp: S.camp }); addLog('sys', NV.t('pvp.024')); closeModal(); render(); }
    pvpFlush(true);
  });
  c.on('data', m => { if (conn === c) pvpRecv(m); });   // 已被取代的舊連線若還送來舊訊息，直接忽略
  c.on('close', () => { if (conn === c) pvpLost(NV.t('pvp.025')); });
  c.on('error', () => { if (conn === c) pvpLost(NV.t('pvp.026')); });
}
function pvpNew(camp, role, match) {
  newGame(camp);
  const m = match || { wins: { host: 0, guest: 0 }, game: 1, first: 'host', over: null, epoch: 0, bonus: null };
  CG.setUp(S, null);   // 連線對戰不套用單機升級
  S.pvp = { role, match: m, ready: false, opReady: false, started: false, busy: false, busyAt: 0, q: [], room: '', actedTurn: 0, lastFoeTurn: 0 };
  refreshBrand();
  addLog('sys', NV.t('pvp.031', { p0: m.game, p1: role === 'host' ? NV.t('pvp.027') : NV.t('pvp.028'), p2: pvpIFirst() ? NV.t('pvp.029') : NV.t('pvp.030') }));
  render();
  pvpStartWatch();
  pvpDrainPending();   // 對手若已先送來本局 ready/atk（重置競態），現在補處理，不要遺失
}
function pvpClose() {
  try { if (conn) { conn.off && conn.off('close'); conn.close(); } } catch (e) {}
  try { peer && peer.destroy(); } catch (e) {}
  conn = null; peer = null;
  if (pvpWatch) { clearInterval(pvpWatch); pvpWatch = null; }
  pvpSeq = 0; pvpSid = Math.random().toString(36).slice(2, 10); pvpOutbox.clear(); pvpSeen.clear(); pvpPending = [];
}
function pvpLeave() {
  pvpSend({ t: 'bye' }); pvpClose(); closeModal();
  const c = S ? S.camp : 0; newGame(c); toast(NV.t('pvp.032'), 'info');
}
function pvpLost(msg) {
  if (!S || !S.pvp) return;
  pvpOutbox.clear();
  toast(msg, 'info'); addLog('sys', msg);
  if (S.phase !== 'over') { clearTimers(); S.phase = 'over'; S.result = { outcome: 'win', reason: msg + NV.t('pvp.033') }; }
  render();
}
function pvpRecv(m, fromPending) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'ack') { if (!m.sid || m.sid === pvpSid) pvpOutbox.delete(m.seq); return; }
  if (m.seq != null && !fromPending) {
    pvpRaw({ t: 'ack', seq: m.seq, sid: m.sid });
    const seenKey = (m.sid || '') + ':' + m.seq;
    if (pvpSeen.has(seenKey)) return;   // 重送的副本只回 ack，不可重複執行（攻擊/部署/再戰都一樣）
    pvpSeen.add(seenKey);
  }
  if (m.t === 'init') {
    const k = m.camp | 0;
    if (k < PVP_MIN_CAMP || k > PVP_MAX_CAMP || k >= CAMPS.length || (S.pvp && S.pvp.role === 'host')) return;
    if (S.pvp && S.pvp.role === 'guest') return;   // 重複 init 不可把進行中的對局重置
    pvpNew(k, 'guest'); closeModal(); toast(NV.t('pvp.034'), 'info'); return;
  }
  const P = S && S.pvp;
  if (!P) { if (['ready', 'atk', 'shield'].includes(m.t)) pvpPending.push(m); return; }
  if (['ready', 'atk', 'shield'].includes(m.t) && m.g && m.g !== pvpKey(P.match)) {
    if (pvpIsFuture(m.g)) pvpPending.push(m);   // 下一局的訊息先到：等本機重置後再處理
    return;                                      // 舊局次訊息直接忽略
  }
  if (m.t === 'rematch' && m.g && m.g !== pvpKey(P.match)) return;
  if (m.t === 'ready') {
    if (P.opReady || P.started) return;
    P.opSeed = m.seed | 0;   // 重複 ready 不可覆寫敵艦隊並清空已攻擊地圖
    const ok = Array.isArray(m.fleet) && m.fleet.length === FLEET.length && m.fleet.every(f => SHIPS[f.key] && Array.isArray(f.cells) && f.cells.length === SHIPS[f.key].size && f.cells.every(x => Array.isArray(x) && x[0] >= 0 && x[0] < N && x[1] >= 0 && x[1] < N));
    if (!ok) return toast(NV.t('pvp.035'), 'info');
    S.enemy = { ships: m.fleet.map(f => ({ ...SHIPS[f.key], h: !!f.h, cells: f.cells.map(x => [x[0] | 0, x[1] | 0]), hits: 0, sunk: false })), map: Array.from({ length: N }, () => Array(N).fill(0)), shield: false, radar: [], ghost: [], sk: NV.core.rules.newSk() };
    P.opReady = true; addLog('sys', NV.t('pvp.036')); render(); pvpBegin();
  } else if (m.t === 'atk' || m.t === 'shield') { P.q.push(m); pvpPump(); }
  else if (m.t === 'rematch') {
    // 對手可能比本機早進結算畫面並先按再戰；先記下同意，等本機結算後按再戰即可接上。
    P.reMatch = true;
    if (S.phase !== 'over') return;
    if (P.askedRe) pvpDoRematch();
    else { toast(NV.t('pvp.037'), 'info'); addLog('sys', NV.t('pvp.038')); render(); }
  }
  else if (m.t === 'syncreq') { if (P.role === 'host' && P.started) pvpSend({ t: 'sync', state: CG.serialize(S) }); }
  else if (m.t === 'sync') { if (P.role === 'guest' && P.started && (!m.g || m.g === pvpKey(P.match))) pvpAdopt(m.state); }
  else if (m.t === 'bye') pvpLost(NV.t('pvp.039'));
}
async function pvpBegin() {
  const P = S.pvp; if (!P || P.started || !P.ready || !P.opReady) return;
  P.started = true;
  // 規則核心：雙方狀態固定照 host、guest 的順序放（兩端相同），本機是第幾個由 S.me 決定；亂數種子用房主的
  const mine = S.player, theirs = S.enemy, host = P.role === 'host';
  S.me = host ? 0 : 1; S.sides = host ? [mine, theirs] : [theirs, mine];
  S.first = P.match.first === 'host' ? 0 : 1;
  if (!host) S.seed = P.opSeed;
  CG.startBattle(S);
  S.log = []; addLog('sys', NV.t('pvp.040') + (pvpIFirst() ? NV.t('pvp.041') : NV.t('pvp.042')));
  const tok = S, bonus = P.match.bonus;
  P.match.bonus = null;   // 只執行一次，避免重入時重播
  if (bonus) {
    S.phase = 'anim'; render();
    try { await pvpBonus(bonus); } catch (e) { console.error('pvpBonus failed', e); }
    if (S !== tok || !S.pvp) return;
  }
  if (pvpIFirst()) startTurn(); else { S.phase = 'enemy'; render(); pvpPump(); }
}
/* 敗者福利：開打前播放電磁砲影片，然後對勝方海域隨機一條 5 格直線（尚未點過的格子）發動真實攻擊：有艦艇就造成傷害 */
async function pvpBonus(bonusRole) {
  const P = S.pvp, m = P.match, tok = S, whoIdx = bonusRole === 'host' ? 0 : 1, mine = whoIdx === S.me;
  const def = mine ? S.enemy : S.player, bid = mine ? 'enemyBoard' : 'playerBoard';
  const ev = CG.bonus(S, whoIdx, m.game);   // 規則核心一次算完（位置由艦隊配置＋局數決定，不用亂數）
  const B = ev.find(e => e.t === 'bonus');
  if (!B) { addLog('sys', NV.t('pvp.043')); return; }
  const cells = B.cells;
  const who = mine ? NV.t('pvp.044') : NV.t('pvp.045'), tgt = mine ? NV.t('pvp.045') : NV.t('pvp.046');
  let applied = false;
  const apply = async () => {
    if (applied || S !== tok) return; applied = true;
    const res = { ...B.res, sunk: B.res.sunk.map(k => SHIPS[k].name) };
    flash(bid, res.shot, def, true); afterHitSounds(res);
    addLog(mine ? 'me' : 'foe', NV.t('pvp.047', { p0: who, p1: tgt, p2: coord(cells[0][0], cells[0][1]), p3: describe(res, true) }));
    res.sunk.forEach(n => addLog(mine ? 'me' : 'foe', mine ? NV.t('pvp.048', { p0: n }) : NV.t('pvp.049', { p0: n })));
    render();
    if (ev.some(e => e.t === 'dive')) { try { await diveUi(def, bid, mine); } catch (e) { console.error('bonus dive failed', e); } }
  };
  try {
    addLog('sys', NV.t('pvp.050', { p0: who, p1: tgt }));
    bigText(NV.t('pvp.051'), 2800);
    if (vidOK()) await playVideo(assetURL('cannonVid')); else await wait(1200);
    if (S !== tok || !S.pvp) return;
    spawn(document.body, 'storm', {}, '', 1500); SFX.thunder(); quake(); hot('white');
    cells.forEach(([a, b]) => boomAt(bid, a, b, 1));
    await wait(500);
    await apply();
    await wait(900);
  } catch (e) {
    console.error('pvpBonus animation failed', e);
    await apply();   // 影片/特效失敗也要套用同一批格子，否則雙方棋盤不一致
    if (S === tok) render();
  }
}
/* 指紋對不上：房主的盤面為準。房主發現就直接送出自己的狀態；房客發現就跟房主要。 */
function pvpDesync() {
  const P = S.pvp; P.desync = (P.desync || 0) + 1; P.q = [];
  addLog('sys', NV.t('pvp.056')); toast(NV.t('pvp.056'), 'info');
  if (P.role === 'host') pvpSend({ t: 'sync', state: CG.serialize(S) }); else pvpSend({ t: 'syncreq' });
}
function pvpAdopt(state) {
  const P = S.pvp; if (!P || S.phase === 'over') return;
  clearTimers();
  CG.adopt(S, state);
  P.q = []; P.busy = false; P.desync = 0; S.animOwner = null; S.mode = null;
  const mineTurn = S.actor === S.me;
  P.actedTurn = mineTurn ? 0 : S.turn;
  P.lastFoeTurn = mineTurn && S.first !== S.me ? S.turn : S.turn - 1;
  resetShipLayers();
  addLog('sys', NV.t('pvp.057'));
  if (mineTurn) { S.phase = 'between'; render(); startTurn(); } else { S.phase = 'enemy'; render(); pvpPump(); }
}
function pvpPump() {
  const P = S && S.pvp; if (!P || S.phase !== 'enemy' || P.busy || !P.q.length) return;
  const m = P.q.shift();
  if (m.t === 'shield') {
    if (S.enemy.shield) return pvpPump();   // 重複的攔截網訊息不要再卡 1.1 秒
    P.busy = true; P.busyAt = Date.now(); S.enemy.shield = true; NV.core.rules.useSkill(S, 1 - S.me, 'shield'); render(); shieldFx('enemyBoard'); toast(NV.t('pvp.052')); addLog('foe', NV.t('pvp.053'));
    return later(() => { P.busy = false; pvpPump(); }, 1100);
  }
  if (m.turn && m.turn <= (P.lastFoeTurn || 0)) return pvpPump();   // 同回合重複攻擊只執行一次
  if (m.h && m.h !== CG.hash(S)) return pvpDesync();   // 攻擊前盤面指紋不同 → 不執行這次攻擊，先重新同步
  if (m.turn) P.lastFoeTurn = m.turn;
  const mode = ['air', 'hammer', 'hunter'].includes(m.mode) ? m.mode : null;
  const dir = m.dir === 'v' ? 'v' : 'h', r = m.r | 0, c = m.c | 0;
  if (r < 0 || r >= N || c < 0 || c >= N) { if (mode !== 'hunter') return pvpPump(); }
  const spec = { mode, dir, r, c, cells: mode === 'hunter' ? [] : pattern(mode, dir, r, c) };
  if (mode) toast(NV.t('pvp.054', { p0: SKILLS[mode].name }));
  Promise.resolve(resolveAttack('foe', spec)).catch(e => {
    console.error('resolveAttack failed', e);
    if (S && S.pvp === P && S.phase === 'anim') { S.phase = 'enemy'; render(); pvpPump(); }
  });
}
function pvpRematch() {
  const P = S.pvp; if (!P || S.phase !== 'over' || P.askedRe) return;
  P.askedRe = true; pvpSend({ t: 'rematch' });
  if (P.reMatch) return pvpDoRematch();
  toast(NV.t('pvp.055'), 'info'); closeModal();
}
function pvpDoRematch() {
  const role = S.pvp.role, room = S.pvp.room, camp = S.camp, m = S.pvp.match;
  if (m.over) pvpNew(camp, role, { wins: { host: 0, guest: 0 }, game: 1, first: 'host', over: null, epoch: (m.epoch || 0) + 1, bonus: null });
  else { m.game++; pvpNew(camp, role, m); }
  S.pvp.room = room; render(); closeModal(); pvpDrainPending();
}
$('pvpBtn').addEventListener('click', openPvp);
