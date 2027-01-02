/* R7.3 升級：核心規則（裝甲、技能次數／冷卻、雷達、只在單人戰役玩家方生效）。 用法：node tests/upgrades.js */
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.join(__dirname, '..');
const ctx = vm.createContext({ console, Math }); vm.runInContext('var NV={data:{}};', ctx);
['data/ships.js','data/skills.js','data/campaigns.js','data/rules.js','data/events.js','data/upgrades.js','js/core/rng.js','js/core/rules.js','js/core/game.js','js/core/multi.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
const NV = vm.runInContext('NV', ctx), C = NV.core, R = C.rules, GM = C.game;
NV.data.events.on = false;
let fails = 0; const ok = (n, c, x) => { console.log(c ? 'ok  ' : 'FAIL', n, c || x === undefined ? '' : x); if (!c) { fails++; } };
const mk = (up, camp = 3, seed = 123456) => { const G = GM.newGame({ camp, seed, layoutN: 0, up }); GM.startBattle(G); return G; };
const S = NV.data.skills;
ok('預設：空襲 1 次、大錘 2 次', S.air.max === 1 && S.hammer.max === 2 && S.hunter.max === 1);
let G = mk(null); ok('沒有升級：玩家方沒有 mod', G.sides[0].mod === null);
G = mk(['atk1']); ok('加裝彈藥：空襲 2 次、大錘 3 次（電腦不變）', R.skMax(G.sides[0], 'air') === 2 && R.skMax(G.sides[0], 'hammer') === 3 && R.skMax(G.sides[1], 'air') === 1);
G = mk(['atk1', 'atk2']); ok('加裝彈藥二：空襲 3 次、大錘 4 次', R.skMax(G.sides[0], 'air') === 3 && R.skMax(G.sides[0], 'hammer') === 4);
G = mk(['cd']); ok('快速裝填：冷卻 −1（空襲 5、大錘 4、獵殺 6、攔截網仍 0）', R.skCd(G.sides[0], 'air') === 5 && R.skCd(G.sides[0], 'hammer') === 4 && R.skCd(G.sides[0], 'hunter') === 6 && R.skCd(G.sides[0], 'shield') === 0 && R.skCd(G.sides[1], 'air') === 6);
G.turn = 6; R.useSkill(G, 0, 'air'); ok('用空襲後，第 11 回合可再用（6＋5）', G.sides[0].sk.air.at === 11);
G = mk(['rad1', 'son1']); ok('輔助雷達＋超聲波：5 個區塊、潛艇提示第 20 回合', R.radarN(G) === 5 && R.sonarT(G) === 20);
G = mk(['rad1', 'rad2', 'son1', 'son2']); ok('全買：6 個區塊、第 18 回合；實際給出 6 塊', R.radarN(G) === 6 && R.sonarT(G) === 18 && R.radarBlocks(G, G.sides[1]).length === 6);
G = mk(null); ok('沒升級：4 塊、第 22 回合', R.radarN(G) === 4 && R.sonarT(G) === 22);
// 範圍
G = mk(['airx', 'hamx']); const cnt = (m, who) => R.pattern(G, m, 'h', 5, 5, who).length;
ok('空襲擴大：13 格；沒升級 9 格；電腦不受影響', cnt('air', 0) === 13 && cnt('air', 1) === 9 && cnt('air') === 9);
ok('大錘擴大：7 格；沒升級 5 格', cnt('hammer', 0) === 7 && cnt('hammer', 1) === 5);
ok('邊角會被裁切', R.pattern(G, 'air', 'h', 0, 0, 0).length === 6, R.pattern(G, 'air', 'h', 0, 0, 0).length);
// 裝甲與傷害
const hitN = (G, key, dmg = 1) => { const P = G.sides[0], sh = P.ships.find(s => s.key === key), [r, c] = sh.cells[0]; const n = []; for (let i = 0; i < 5; i++) { R.fire(G, P, [[r, c]], dmg); n.push(P.map[r][c]); if (P.map[r][c] === 2) break; } return n.join(); };
G = mk(['arm1']); ok('全艦強化：航母格 3,2', hitN(G, 'carrier') === '3,2');
G = mk(['arm1', 'arm2']); ok('重裝甲：航母格 3,3,2；戰艦 3,3,2；攔截艦 3,2', hitN(G, 'carrier') === '3,3,2' && hitN(G, 'battleship') === '3,3,2' && hitN(G, 'interceptor') === '3,2');
G = mk(['arm1', 'arm2']); ok('必殺技一擊 2 下：航母格 3,3→一次 3（3 耐久打 2 下還剩 1）', hitN(G, 'carrier', 2) === '3,2', hitN(G, 'carrier', 2));
G = mk(['arm1']); ok('必殺技（2 下）打 2 耐久格：一擊就命中', hitN(G, 'carrier', 2) === '2');
G = mk(['arm1', 'arm2']); ok('核彈（99）：不管耐久一擊清零', hitN(G, 'battleship', 99) === '2');
G = mk(null); ok('沒裝甲：1 下就命中', hitN(G, 'carrier') === '2');
G = mk(['arm1', 'arm2']); const E = G.sides[1], es = E.ships[0], [er, ec] = es.cells[0]; R.fire(G, E, [[er, ec]]); ok('電腦方不受升級影響（1 下命中）', E.map[er][ec] === 2);
// 電腦裝甲（戰役 6 起的敵方裝甲會放在 side.armor）
G = mk(null); G.sides[1].armor = { carrier: 2 }; const ce = G.sides[1].ships.find(s => s.key === 'carrier'); R.fire(G, G.sides[1], [ce.cells[0]]); const m1 = G.sides[1].map[ce.cells[0][0]][ce.cells[0][1]]; R.fire(G, G.sides[1], [ce.cells[0]]);
ok('敵方 side.armor：第一下受損、第二下命中', m1 === 3 && G.sides[1].map[ce.cells[0][0]][ce.cells[0][1]] === 2);
// 戰役 6 起敵方裝甲（潛艇除外）
G = mk(null, 5); const A = G.sides[1].armor; ok('戰役 6：敵方除潛艇外每格 2 耐久', A && A.carrier === 2 && A.battleship === 2 && A.interceptor === 2 && A.hunter === 2 && !('sub' in A), JSON.stringify(A));
const ecar = G.sides[1].ships.find(s => s.key === 'carrier'); const [a0, b0] = ecar.cells[0]; const e1 = R.fire(G, G.sides[1], [[a0, b0]]); ok('敵艦第一下只受損、還能再打', G.sides[1].map[a0][b0] === 3 && e1.dmg && e1.dmg.length === 1);
G.phase = 'player'; G.mode = null; const ev = GM.attack(G, a0, b0); ok('玩家可以再攻擊受損格（命中）', ev.some(e => e.t === 'attack') && G.sides[1].map[a0][b0] === 2);
G = mk(null, 5); const esub = G.sides[1].ships.find(s => s.key === 'sub'); const [s0, s1] = esub.cells[0]; R.fire(G, G.sides[1], [[s0, s1]]); ok('敵方潛艇維持 1 下', G.sides[1].map[s0][s1] === 2);
G = mk(null, 4); ok('戰役 5 敵方沒有裝甲', !G.sides[1].armor);
G = mk(['arm1']); ok('全艦強化不含潛艇', !('sub' in G.sides[0].mod.hp));
// 單人戰役核彈（戰役 5 起）
G = mk(null, 4); ok('戰役 5：有核彈旗標；戰役 4 沒有', G.cfg.nuke === true && !mk(null, 3).cfg.nuke);
G.turn = 24; ok('第 24 回合還不能用', !GM.nukeReady(G, 0)); G.turn = 25; ok('第 25 回合起可用（核子潛艇存活）', GM.nukeReady(G, 0));
G.phase = 'player'; G.mode = 'nuke'; const en = G.sides[1], ef = en.ships.find(s => s.key === 'carrier'); const nv = GM.attack(G, ef.cells[0][0], ef.cells[0][1]);
ok('核彈：5×5、範圍內艦艇格全數命中、用掉一次', nv[0].t === 'attack' && nv[0].mode === 'nuke' && nv[0].cells.length <= 25 && G.sides[0].nukeUsed && !GM.nukeReady(G, 0) && ef.cells.filter(([a, b]) => Math.abs(a - ef.cells[0][0]) <= 2 && Math.abs(b - ef.cells[0][1]) <= 2).every(([a, b]) => en.map[a][b] === 2));
G = mk(['arm1'], 5); G.turn = 25; G.phase = 'player'; G.mode = 'nuke'; const e6 = G.sides[1], bs = e6.ships.find(s => s.key === 'battleship'); GM.attack(G, bs.cells[0][0], bs.cells[0][1]);
ok('核彈無視敵方裝甲（戰役 6 一擊清零）', bs.cells.filter(([a, b]) => Math.abs(a - bs.cells[0][0]) <= 2 && Math.abs(b - bs.cells[0][1]) <= 2).every(([a, b]) => e6.map[a][b] === 2));
G = mk(null, 4); G.turn = 25; G.phase = 'enemy'; let fired = 0; for (let i = 0; i < 40; i++) { const g = mk(null, 4, 300000 + i * 104729); g.turn = 25; g.phase = 'enemy'; g.actor = 1; const ev2 = GM.enemyTurn(g); if (ev2.some(e => e.t === 'attack' && e.mode === 'nuke')) fired++; }
ok('電腦約 3 成機率發射核彈（' + fired + '/40）', fired >= 3 && fired <= 25, fired);
G = mk(null, 3); G.turn = 30; ok('戰役 4 沒有核彈', !GM.nukeReady(G, 0));
// 強力攻擊與攔截
G = mk(['power']); let pw = 0; for (let i = 0; i < 2000; i++) if (G.rng.next() < G.sides[0].mod.power) pw++; ok('強力攻擊機率約 1/5（' + pw + '/2000）', pw > 340 && pw < 460);
G = mk(['fighter', 'aim']); G.radarUsed = true; const base = mk(null); base.radarUsed = true;
ok('戰鬥機升空：空襲攔截率 1/6→1/4；準度提升：普通 1/12→1/8', Math.abs(R.playerShieldRate(G) + G.sides[0].mod.icptAir - 0.25) < 1e-9 && Math.abs(G.rules.intercept.normal + G.sides[0].mod.icptNormal - 0.125) < 1e-9);
// 整艘艦要全部打穿才沉
G = mk(['arm1']); const P = G.sides[0], hu = P.ships.find(s => s.key === 'interceptor'); let sunk = false;
for (let k = 0; k < 2; k++) { const res = R.fire(G, P, hu.cells); if (res.sunk.length) sunk = true; if (k === 0) ok('打一輪：全部只是受損、沒有沉', !sunk && hu.cells.every(([a, b]) => P.map[a][b] === 3)); }
ok('打第二輪才沉', sunk && hu.sunk);
// AI 會回頭補打受損格
G = mk(['arm1', 'arm2']); const P2 = G.sides[0], cs = P2.ships[0].cells[0]; R.fire(G, P2, [cs]);
let back = 0; for (let i = 0; i < 60; i++) { const g2 = mk(['arm1', 'arm2'], 3, 100000 + i * 7919), p = g2.sides[0], c0 = p.ships[0].cells[0]; R.fire(g2, p, [c0]); const [r, c] = R.aiNormal(g2, 0); if (r === c0[0] && c === c0[1]) back++; }
ok('電腦約 8 成會回頭補打受損格（' + back + '/60）', back >= 35 && back <= 58, back);
// 連線／多方不吃升級
G = mk(['arm1','arm2','atk1','atk2','cd','power','rad1','rad2','son1','son2','airx','hamx','fighter','aim']); G.pvp = true; GM.setUp(G, G.up); ok('連線：modOf 為 null', G.sides[0].mod === null);
GM.setUp(G, null); ok('setUp(null) 清除', G.sides[0].mod === null && G.up === null);
G = C.multi.newGame({ camp: 3, seed: 'm1', n: 3 }); ok('多方：沒有升級', !G.up && G.sides.every(s => !s.mod));
// 完整局：有升級也能打完（電腦 vs 亂打）
let fin = 0; for (let sd = 0; sd < 20; sd++) { const g = mk(['arm1','arm2','atk1','atk2','cd','power','rad1','rad2','son1','son2','airx','hamx','fighter','aim'], 3 + (sd % 2), 200000 + sd * 104729); let guard = 0;
  while (g.phase !== 'over' && guard++ < 800) { if (g.phase === 'player') { const o = R.skillOptions(g, 0, [g.sides[1]]); const free = []; for (let r = 0; r < g.n; r++) for (let c = 0; c < g.n; c++) if (!g.sides[1].map[r][c]) free.push([r, c]); const [r, c] = free[Math.floor(g.rng.next() * free.length)]; GM.attack(g, r, c); } else if (g.phase === 'enemy') GM.enemyTurn(g); else break; }
  if (g.phase === 'over') fin++; }
ok('有升級的 20 局都能打完', fin === 20, fin);
console.log(fails ? 'FAIL upgrades (' + fails + ')' : 'OK upgrades'); process.exit(fails ? 1 : 0);
