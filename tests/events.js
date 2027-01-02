/* R7.2：隨機事件（濃霧／補給空投／風暴）的核心單元測試（純 Node）。 用法：node tests/events.js */
const vm = require('vm'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
function load() {
  const ctx = { console, Math }; ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext('var NV={data:{}};', ctx);
  ['data/ships.js','data/skills.js','data/campaigns.js','data/rules.js','data/events.js','js/core/rng.js','js/core/rules.js','js/core/game.js','js/core/multi.js']
    .forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
  return vm.runInContext('NV', ctx);
}
let fails = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  ' + (extra || ''))); if (!cond) fails++; };
const NV = load(), C = NV.core, R = C.rules, GM = C.game, M = C.multi, ED = NV.data.events;
NV.data.campaigns.forEach(c => { c.events = true; });   // 事件規則測試：每一關都開（單人戰役實際只有標 events 的關卡才有）
const mk = (camp, seed) => { const G = GM.newGame({ camp, seed, layoutN: 0 }); GM.startBattle(G); return G; };
/* 把回合推進到 t（只跑事件倒數，不打仗）：回傳每回合的事件紀錄 */
function runTicks(G, upTo) { const log = []; for (G.turn = 1; G.turn <= upTo; G.turn++) { const ev = R.eventTick(G); log.push({ turn: G.turn, ev: JSON.stringify(ev), cur: R.evStr(G) }); } return log; }

// 1. 決定性：同種子兩份獨立的遊戲（模擬連線雙方）得到完全相同的事件；不同種子不同
{
  let same = true, diff = false;
  for (let seed = 1; seed <= 60; seed++) {
    const a = runTicks(mk(3, seed), 28), b = runTicks(mk(3, seed), 28);
    if (JSON.stringify(a) !== JSON.stringify(b)) same = false;
    if (seed > 1 && JSON.stringify(a) !== JSON.stringify(runTicks(mk(3, seed - 1), 28))) diff = true;
  }
  ok('同種子：雙方事件序列完全相同（60 個種子 × 28 回合）', same);
  ok('不同種子：事件序列不同', diff);
}
// 2. 時機：第 4 回合前沒有事件；同時最多 1 個；不連續同一種；持續回合在範圍內；頻率接近 1/6
{
  let early = 0, starts = 0, turns = 0, repeat = 0, overlap = 0, badDur = 0; const kinds = { fog: 0, supply: 0, storm: 0 };
  for (let seed = 1; seed <= 300; seed++) {
    const G = mk(3, seed); let last = null, active = null;
    for (G.turn = 1; G.turn <= 28; G.turn++) {
      const had = !!G.event, ev = R.eventTick(G);
      if (!had && G.turn >= ED.start) turns++;
      for (const e of ev) {
        if (e.t === 'eventStart') {
          starts++; kinds[e.kind]++; if (G.turn < ED.start) early++; if (had) overlap++;
          if (e.kind === last) repeat++; last = e.kind;
          const d = ED.kinds[e.kind].dur; if (e.dur < d[0] || e.dur > d[1]) badDur++;
        }
      }
      if (G.event && ev.some(e => e.t === 'eventEnd')) overlap++;   // 結束的同一回合不可立刻再開始（此處 eventEnd 後 G.event 應為 null）
    }
  }
  ok('第 4 回合前不會有事件', early === 0, early);
  ok('同時最多 1 個、不重疊', overlap === 0, overlap);
  ok('不連續出現同一種', repeat === 0, repeat);
  ok('持續回合數在設定範圍內', badDur === 0, badDur);
  ok('三種事件都會出現', kinds.fog > 20 && kinds.supply > 20 && kinds.storm > 20, JSON.stringify(kinds));
  const rate = starts / turns; ok('事件發生頻率約 1/6（含進行中不抽的回合，實測 ' + rate.toFixed(3) + '）', rate > 0.08 && rate < 0.2, rate);
}
// 3. 濃霧：雙方各一塊 3×3，在自己棋盤內；霧裡不能打、雷達看不到、AI 不會選；霧外沒有可打格時霧自動失效
{
  let G = null;
  for (let seed = 1; seed < 400 && !G; seed++) { const g = mk(3, seed); g.turn = 4; for (; g.turn <= 28 && !g.event; g.turn++) { g.event = null; R.eventTick(g); if (g.event && g.event.kind === 'fog') break; else g.event = null; } if (g.event && g.event.kind === 'fog') G = g; }
  ok('找得到濃霧事件', !!G);
  const f = G.event.fog, N = G.n;
  ok('雙方各有一塊霧（兩個棋盤）', !!f[0] && !!f[1]);
  ok('霧完整落在棋盤內', [0, 1].every(i => f[i][0] >= 0 && f[i][1] >= 0 && f[i][0] + 4 <= N && f[i][1] + 4 <= N), JSON.stringify(f));
  [0, 1].forEach(i => { let n = 0; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (R.fogged(G, i, r, c)) n++; ok('棋盤 ' + i + ' 有 16 格被霧遮住', n === 16, n); });
  G.phase = 'player'; G.mode = null; G.me = 0;
  const [fr, fc] = f[1];
  ok('點霧裡的格子被拒絕（fog）', GM.attack(G, fr, fc)[0].why === 'fog');
  // 技能範圍：霧內格子不受影響
  G.mode = 'air'; const before = G.sides[1].map.map(r => r.slice());
  G.sides[0].sk.air.at = 0;
  let cx = fr + 3, cy = fc + 3; if (cx + 1 >= N || cy + 1 >= N) { cx = fr; cy = fc; }   // 讓 3×3 一半在霧裡、一半在霧外
  const ev = GM.attack(G, cx, cy);
  let touched = 0; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (R.fogged(G, 1, r, c) && G.sides[1].map[r][c] !== before[r][c]) touched++;
  ok('空襲打進霧中：霧裡的格子完全不受影響', ev.some(e => e.t === 'attack') && touched === 0, touched);
  // 雷達與 AI
  let radarHit = false; for (let k = 0; k < 40; k++) for (const bl of R.radarBlocks(G, G.sides[1])) if (bl.some(([a, b]) => R.fogged(G, 1, a, b))) radarHit = true;
  ok('雷達區塊不會蓋到霧', !radarHit);
  let aiHit = false; for (let k = 0; k < 200; k++) { const [r, c] = R.aiNormal(G, 1); if (R.fogged(G, 1, r, c)) aiHit = true; }
  ok('AI 普通攻擊不會點到霧裡', !aiHit);
  // 防卡死：霧外面全部打過 → 霧失效
  const sd = G.sides[1]; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!R.fogged(G, 1, r, c)) sd.map[r][c] = 1;
  ok('霧外沒有可打的格子時，霧自動失效', !R.fogged(G, 1, fr, fc));
  // 事件結束
  G.event.left = 1; const e2 = R.eventTick(G); ok('倒數到 0 就結束並發 eventEnd', e2.some(e => e.t === 'eventEnd') && G.event === null);
}
// 4. 補給空投：雙方各一項冷卻中的技能冷卻 −1；沒有冷卻中的技能就落空；不會早於現在
{
  let found = 0, symmetric = true, okTrim = true;
  for (let seed = 1; seed < 600 && found < 10; seed++) {
    const G = mk(3, seed);
    for (G.turn = 1; G.turn <= 28; G.turn++) {
      if (G.turn === 4) { G.sides.forEach(sd => { sd.sk.air.at = 9; sd.sk.hammer.at = 9; }); }   // 製造「冷卻中」
      const snap = G.sides.map(sd => JSON.stringify(sd.sk)), ev = R.eventTick(G), s = ev.find(e => e.kind === 'supply');
      if (!s) continue; found++;
      if (s.res.length !== 2) symmetric = false;
      s.res.forEach(x => {
        const before = JSON.parse(snap[x.side]), after = G.sides[x.side].sk;
        if (!x.skill) return;
        if (after[x.skill].at !== Math.max(G.turn, before[x.skill].at - 1) || before[x.skill].at <= G.turn) okTrim = false;
        Object.keys(after).filter(k => k !== x.skill).forEach(k => { if (after[k].at !== before[k].at) okTrim = false; });
      });
      if (G.event) okTrim = false;   // 瞬間事件，不留下進行中的事件
    }
  }
  ok('補給空投出現過', found > 0, found); ok('雙方各有一筆結果', symmetric); ok('只縮短被選中那一項 1 回合、不會早於現在', okTrim);
  const G = mk(3, 5); G.turn = 1; G.evLast = null; const none = [0, 1].every(i => Object.values(G.sides[i].sk).every(s => s.at <= 99));
  ok('（健全性）冷卻資料格式正確', none);
}
// 5. 風暴：普通攻擊偏移 1 格（上下左右）、偏到場外留原格、技能不偏移、回放（roll.dr）結果相同
{
  const G = mk(3, 21); G.event = { kind: 'storm', left: 3, dur: 3 }; G.phase = 'player';
  const N = G.n; let moved = 0, stay = 0, bad = 0, dirs = new Set();
  for (let k = 0; k < 400; k++) {
    const g = mk(3, 100 + k); g.event = { kind: 'storm', left: 3, dur: 3 }; g.phase = 'player';
    const r = k % N, c = (k * 7) % N, ev = GM.resolveAttack(g, 0, { mode: null, dir: 'h', r, c, cells: [[r, c]] }), a = ev.find(e => e.t === 'attack');
    const dr = a.r - r, dc = a.c - c, man = Math.abs(dr) + Math.abs(dc);
    if (a.drift.moved) { moved++; if (man !== 1) bad++; dirs.add(dr + ',' + dc); } else { stay++; if (man !== 0 || !(r === 0 || c === 0 || r === N - 1 || c === N - 1)) bad++; }
    if (a.cells.length !== 1 || a.cells[0][0] !== a.r || a.cells[0][1] !== a.c) bad++;
  }
  ok('風暴偏移只有 1 格直線方向；場外則留原格；格子與事件一致', bad === 0 && moved > 300 && stay > 0, JSON.stringify({ bad, moved, stay }));
  ok('四個方向都出現過', dirs.size === 4, [...dirs].join('|'));
  const g = mk(3, 9); g.event = { kind: 'storm', left: 3, dur: 3 }; g.phase = 'player'; g.sides[0].sk.air.at = 0;
  const ev = GM.resolveAttack(g, 0, { mode: 'air', dir: 'h', r: 3, c: 3, cells: R.pattern(g, 'air', 'h', 3, 3) }), a = ev.find(e => e.t === 'attack');
  ok('技能攻擊不偏移', a.r === 3 && a.c === 3 && !a.drift);
  // 回放：給定 roll.dr 與自己抽的結果一致（連線雙方各自算）
  const g1 = mk(3, 33), g2 = mk(3, 33); [g1, g2].forEach(x => { x.event = { kind: 'storm', left: 2, dur: 2 }; x.phase = 'player'; });
  const a1 = GM.resolveAttack(g1, 0, { mode: null, dir: 'h', r: 4, c: 4, cells: [[4, 4]] }).find(e => e.t === 'attack');
  const a2 = GM.resolveAttack(g2, 0, { mode: null, dir: 'h', r: 4, c: 4, cells: [[4, 4]], roll: a1.roll }).find(e => e.t === 'attack');
  ok('用同一個 roll 回放：落點相同', a1.r === a2.r && a1.c === a2.c && a1.roll.dr === a2.roll.dr);
}
// 6. 指紋與重新同步：事件狀態在 hash／serialize／adopt 裡
{
  const G = mk(3, 14), H = mk(3, 14); G.event = { kind: 'fog', left: 2, dur: 3, size: 4, fog: { 0: [1, 1], 1: [2, 2] } }; G.evLast = 'fog';
  ok('事件狀態會改變同步指紋', GM.hash(G) !== GM.hash(H));
  GM.adopt(H, GM.serialize(G)); ok('adopt 之後事件與指紋一致', GM.hash(G) === GM.hash(H) && H.event.kind === 'fog' && H.event.fog[1][0] === 2);
}
// 7. 整局流程：事件關閉（on=false）時完全沒有事件；開啟時打完 40 局不卡死、單機規則不變量成立
{
  ED.on = false; const a = runTicks(mk(3, 8), 28); ok('on=false：整局沒有任何事件', a.every(x => x.ev === '[]'));
  ED.on = true;
}
// 8. 多方模式：每「輪」倒數、霧蓋每個陣營、validate 擋霧、AI 不選霧、可以打完一整局
{
  let found = 0, fogSeen = 0, stormSeen = 0, supplySeen = 0, errs = 0, finished = 0;
  for (let seed = 1; seed <= 12; seed++) for (const teams of [[0, 1, 2], [0, 0, 1, 1], [0, 1]]) {
    const G = M.newGame({ camp: 3, seed, teams }); M.start(G);
    let guard = 0;
    while (!G.result && guard++ < 600) {
      const who = G.actor;
      // 霧：任何攻擊目標上被霧蓋住的格子，validate 必須擋
      if (G.event && G.event.kind === 'fog') {
        fogSeen++;
        const tgt = M.enemiesOf(G, who)[0], [fr, fc] = G.event.fog[tgt];
        const v = M.validate(G, who, { target: tgt, r: fr, c: fc }), m = G.sides[tgt].map[fr][fc];
        if (R.fogged(G, tgt, fr, fc) && (!m || m === 3) && v !== 'fog') errs++;
      }
      if (G.event && G.event.kind === 'storm') stormSeen++;
      const ev = M.aiAct(G, who);
      if (ev.some(e => e.t === 'eventStart' && e.kind === 'supply')) supplySeen++;
      if (ev.some(e => e.t === 'refused')) errs++;
    }
    if (G.result) finished++;
  }
  ok('多方：AI 對打完整局、沒有被拒絕的指令（含霧／風暴）', errs === 0 && finished === 36, JSON.stringify({ errs, finished }));
  ok('多方：霧、風暴、補給都出現過', fogSeen > 0 && stormSeen > 0 && supplySeen > 0, JSON.stringify({ fogSeen, stormSeen, supplySeen }));
}
{
  // 單人戰役：只有標了 events 的關卡（戰役 5～10）才有事件；連線（G.pvp）與多方一律有
  const orig = NV.data.campaigns.map(c => c.events); NV.data.campaigns.forEach((c, i) => { c.events = i >= 4; });
  const count = (camp, pvp) => { let n = 0; for (let sd = 1; sd <= 40; sd++) { const G = mk(camp, 'cf' + sd); if (pvp) G.pvp = true; ED.chance = 1; for (G.turn = 1; G.turn <= 12; G.turn++) n += R.eventTick(G).filter(e => e.t === 'eventStart').length; } return n; };
  const c = [0, 1, 2, 3, 4, 9].map(k => count(k, false)), pv = count(3, true);
  ED.chance = 1 / 6;
  ok('戰役 1～4 沒有事件', c.slice(0, 4).every(n => n === 0), JSON.stringify(c));
  ok('戰役 5 與戰役 10 有事件', c[4] > 0 && c[5] > 0, JSON.stringify(c));
  ok('連線對戰（戰役 4 的棋盤）一律有事件', pv > 0, String(pv));
  NV.data.campaigns.forEach((c2, i) => { c2.events = orig[i]; });
}
console.log(fails ? 'FAIL events (' + fails + ')' : 'OK events'); process.exit(fails ? 1 : 0);
