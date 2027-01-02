/* R7.6：戰役 6（風暴戰役）核心規則測試（純 Node）：12×12、修理艦／偵查艦、洋流、暴風雨、事件池。 用法：node tests/camp6.js */
const vm = require('vm'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const ctx = { console, Math }; ctx.window = ctx; vm.createContext(ctx); vm.runInContext('var NV={data:{}};', ctx);
['data/ships.js', 'data/skills.js', 'data/campaigns.js', 'data/rules.js', 'data/events.js', 'js/core/rng.js', 'js/core/rules.js', 'js/core/game.js', 'js/core/multi.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
const NV = ctx.NV, C = NV.core, R = C.rules, GM = C.game;
let fails = 0; const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  ' + (x === undefined ? '' : x))); if (!c) fails++; };
const CAMP = 5, cfg = NV.data.campaigns[CAMP];
ok('戰役 6：12×12、艦隊 7 艘 18 格、洋流、事件池＝補給＋暴風雨', cfg.n === 12 && cfg.fleet.length === 7 && cfg.fleet.includes('repair') && cfg.fleet.includes('scout') && cfg.current === true && cfg.events.join() === 'supply,rain');
ok('戰役 1～5 沒有洋流、沒有事件池限制', NV.data.campaigns.slice(0, 5).every(c => !c.current && !Array.isArray(c.events)) && NV.data.campaigns[4].n === 10);
const valid = G => G.sides.every(s => { const o = new Set(); return s.ships.every(x => x.cells.every(([a, b]) => { const k = a * G.n + b; if (a < 0 || b < 0 || a >= G.n || b >= G.n || o.has(k)) return false; o.add(k); return true; })); });
// 1. 洋流
{
  let good = true, moved = 0, total = 0, same = true, dist = true, playerEv = true;
  for (let seed = 1; seed <= 80; seed++) {
    const G = GM.newGame({ camp: CAMP, seed, layoutN: 0 }), H = GM.newGame({ camp: CAMP, seed, layoutN: 0 });
    const before = G.sides.map(s => s.ships.map(x => x.cells.map(c => c.slice())));
    const ev = GM.startBattle(G), ev2 = GM.startBattle(H);
    if (!valid(G)) good = false;
    if (JSON.stringify(G.sides.map(s => s.ships.map(x => x.cells))) !== JSON.stringify(H.sides.map(s => s.ships.map(x => x.cells)))) same = false;
    const cur = ev.filter(e => e.t === 'current'); if (cur.length !== 2) playerEv = false;
    G.sides.forEach((s, i) => s.ships.forEach((x, j) => { total++; const d = Math.abs(x.cells[0][0] - before[i][j][0][0]) + Math.abs(x.cells[0][1] - before[i][j][0][1]); if (d > 2) dist = false; if (d > 0) moved++; }));
  }
  ok('洋流：偏移後沒有出界或重疊（80 個種子）', good); ok('洋流：每艘最多移 2 格', dist); ok('洋流：同種子結果相同（連線一致）', same);
  ok('洋流：大多數船有移動，且每方都有紀錄', moved > total * 0.7 && playerEv, moved + '/' + total);
  const g5 = GM.newGame({ camp: 4, seed: 3, layoutN: 0 }); ok('戰役 5 沒有洋流', !GM.startBattle(g5).some(e => e.t === 'current'));
}
// 2. 修理艦
{
  const G = GM.newGame({ camp: CAMP, seed: 7, layoutN: 0 }); GM.startBattle(G); G.turn = 3;
  ok('沒有受損時修理艦不觸發', R.repairTick(G).length === 0);
  const me = G.sides[0], bs = me.ships.find(s => s.key === 'battleship');
  me.map[bs.cells[0][0]][bs.cells[0][1]] = 3; me.dmg = me.dmg || {}; me.dmg[bs.cells[0][0] * G.n + bs.cells[0][1]] = 1;
  const e1 = R.repairTick(G); ok('受損格被修理一格（只修己方）', e1.length === 1 && e1[0].side === 0 && me.map[bs.cells[0][0]][bs.cells[0][1]] === 0, JSON.stringify(e1));
  const sh = me.ships.find(s => s.key === 'carrier'); me.map[sh.cells[0][0]][sh.cells[0][1]] = 2; sh.hits = 1;
  const e2 = R.repairTick(G); ok('被打死的格子復活（未沉的船）', e2.length === 1 && sh.hits === 0 && me.map[sh.cells[0][0]][sh.cells[0][1]] === 0);
  me.map[sh.cells[0][0]][sh.cells[0][1]] = 2; sh.hits = 1; me.ships.find(s => s.key === 'repair').sunk = true;
  ok('修理艦沉沒後不再修理', R.repairTick(G).length === 0 && sh.hits === 1);
  const G2 = GM.newGame({ camp: 3, seed: 7, layoutN: 0 }); GM.startBattle(G2); G2.sides[0].map[0][0] = 2; ok('沒有修理艦的戰役不修理', R.repairTick(G2).length === 0);
}
// 3. 偵查艦：雷達強化要偵查艦活著才有效
{
  const G = GM.newGame({ camp: CAMP, seed: 5, layoutN: 0 }); GM.startBattle(G);
  G.sides[0].mod = { sonar: 2, blocks: 1 };
  const T0 = G.rules.sonarTurn, B0 = G.rules.radarBlocks;
  ok('偵查艦活著：雷達強化生效', R.sonarT(G) === T0 + 2 && R.radarN(G) === B0 + 1, R.sonarT(G) + ',' + R.radarN(G));
  G.sides[0].ships.find(s => s.key === 'scout').sunk = true;
  ok('偵查艦沉沒：雷達強化失效', R.sonarT(G) === T0 && R.radarN(G) === B0);
  const G2 = GM.newGame({ camp: 4, seed: 5, layoutN: 0 }); GM.startBattle(G2); G2.sides[0].mod = { sonar: 2, blocks: 1 };
  ok('戰役 5（沒有偵查艦）：強化照常有效', R.sonarT(G2) === G2.rules.sonarTurn + 2);
}
// 4. 暴風雨：必殺技與核彈不能用、普通攻擊無效（回合照樣用掉）；事件池只有補給＋暴風雨
{
  let rains = 0, kinds = new Set(), skillBlocked = true, voidOk = true, nukeBlocked = true, turnPass = true, otherMode = false;
  for (let seed = 1; seed <= 60; seed++) {
    const G = GM.newGame({ camp: CAMP, seed, layoutN: 0 }); GM.startBattle(G);
    for (let i = 0; i < 2500 && G.phase !== 'over' && G.turn < 120; i++) {
      if (G.event) kinds.add(G.event.kind);
      if (G.phase === 'enemy') { GM.enemyTurn(G); continue; }
      if (G.phase !== 'player') break;
      const E = G.sides[1];
      if (G.event && G.event.kind === 'rain') {
        rains++; G.sides[0].sk.air.at = 1; G.sides[0].sk.hammer.at = 1; G.turn = Math.max(G.turn, 30);
        if (GM.skillOptions(G).length) skillBlocked = false;
        if (GM.nukeReady(G, 0) || GM.nukeReady(G, 1)) nukeBlocked = false;
        let cell = null; for (let r = 0; r < G.n && !cell; r++) for (let c = 0; c < G.n && !cell; c++) if (!E.map[r][c]) cell = [r, c];
        const snap = JSON.stringify(E.map), t0 = G.turn, ev = GM.attack(G, cell[0], cell[1]), a = ev.find(e => e.t === 'attack');
        if (!a || !a.rain || a.cells.length || JSON.stringify(E.map) !== snap || a.res.hit) voidOk = false;
        if (G.phase !== 'enemy' && G.phase !== 'over' && G.turn === t0) turnPass = false;
        continue;
      }
      let cell = null; for (let r = 0; r < G.n && !cell; r++) for (let c = 0; c < G.n && !cell; c++) if (!E.map[r][c] || E.map[r][c] === 3) cell = [r, c];
      if (!cell) break; GM.attack(G, cell[0], cell[1]);
    }
  }
  ok('暴風雨出現過', rains > 0, rains); ok('事件池只有補給＋暴風雨', [...kinds].every(k => ['rain', 'supply'].includes(k)), [...kinds].join());
  ok('暴風雨：沒有可用的必殺技', skillBlocked); ok('暴風雨：核彈不能發射（雙方）', nukeBlocked); ok('暴風雨：普通攻擊無效、地圖不變', voidOk); ok('暴風雨：回合照樣前進', turnPass);
  const G = GM.newGame({ camp: CAMP, seed: 9, layoutN: 0 }); GM.startBattle(G); G.turn = 30; G.event = { kind: 'rain', left: 1, dur: 1 };
  ok('暴風雨結束後核彈可發射', (G.event = null, GM.nukeReady(G, 0)));
}
// 5. 其他模式不會出現暴風雨（連線／多方／戰役 5）
{
  let seen = false;
  for (let seed = 1; seed <= 60; seed++) for (const camp of [3, 4]) { const G = GM.newGame({ camp, seed, layoutN: 0 }); GM.startBattle(G); NV.data.campaigns[camp].events = true; for (G.turn = 1; G.turn <= 40; G.turn++) { R.eventTick(G); if (G.event && G.event.kind === 'rain') seen = true; } }
  ok('戰役 4／5 事件池不含暴風雨', !seen);
}
console.log(fails ? 'FAIL camp6' : 'OK camp6'); process.exit(fails ? 1 : 0);
