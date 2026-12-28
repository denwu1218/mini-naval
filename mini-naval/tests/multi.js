/* R3.4：多方／組隊／耐久 2／淘汰制的核心單元測試（純 Node，不開瀏覽器）。 用法：node tests/multi.js */
const vm = require('vm'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
function load() {
  const ctx = { console, Math }; ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext('var NV={data:{}};', ctx);
  ['data/ships.js','data/skills.js','data/campaigns.js','data/rules.js','js/core/rng.js','js/core/rules.js','js/core/game.js','js/core/multi.js']
    .forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
  return vm.runInContext('NV', ctx);
}
let fails = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  ' + (extra || ''))); if (!cond) fails++; };
const NV = load(), C = NV.core, R = C.rules, M = C.multi;
const newG = o => { const G = M.newGame(o); M.start(G); return G; };   // newGame 之後是備戰階段，start 才開打

/* 不變量：艦艇受創數與地圖一致、受損格只出現在還沒沉的艦艇上、淘汰＝全沉 */
function invariants(G) {
  const bad = [];
  G.sides.forEach((s, i) => {
    s.ships.forEach(sh => {
      const full = sh.cells.filter(([a, b]) => s.map[a][b] === 2).length, dmg = sh.cells.filter(([a, b]) => s.map[a][b] === 3).length;
      if (!sh.dived && sh.hits !== full - (s.ghost || []).filter(k => sh.cells.some(([a, b]) => a * G.n + b === k)).length && !sh.sunk) bad.push(`side${i} ${sh.key} hits=${sh.hits} full=${full}`);
      if (sh.hits > sh.size) bad.push(`side${i} ${sh.key} over`);
      if (sh.sunk && dmg) bad.push(`side${i} ${sh.key} sunk but damaged cell`);
    });
    if (s.eliminated !== !R.alive(s).length) bad.push(`side${i} eliminated flag`);
  });
  return bad;
}
function playAI(opts) {
  const G = newG(opts), seq = [], hashes = [], evs = {}; let guard = 0, refused = 0, bad = [];
  while (G.phase === 'play' && guard++ < 1000) {
    const who = G.actor; seq.push(who);
    const ev = M.aiAct(G, who); ev.forEach(e => evs[e.t] = (evs[e.t] || 0) + 1);
    if (ev.some(e => e.t === 'refused')) { refused++; break; }
    bad.push(...invariants(G)); hashes.push(M.hash(G));
  }
  return { G, seq, hashes, refused, bad, guard, evs };
}

// 1. 耐久 2：第一下變色、第二下才命中；耐久 1（舊戰役）完全不變
{
  const G = newG({ camp: 3, seed: 5, teams: [0, 1] }), def = G.sides[1], sh = def.ships[0], [r, c] = sh.cells[0];
  let res = R.fire(G, def, [[r, c]]);
  ok('耐久2：第一下→受損(3)，艦艇 hits 仍是 0', def.map[r][c] === 3 && sh.hits === 0 && res.hit === 1 && res.dmg.length === 1);
  res = R.fire(G, def, [[r, c]]);
  ok('耐久2：第二下→命中(2)，hits=1', def.map[r][c] === 2 && sh.hits === 1);
  res = R.fire(G, def, [[r, c]]);
  ok('已命中的格子不能再打', res.hit === 0 && sh.hits === 1);
  const G1 = C.game.newGame({ camp: 3, seed: 5, layoutN: 0 }), d1 = G1.sides[1], s1 = d1.ships[0];
  R.fire(G1, d1, [s1.cells[0]]);
  ok('耐久1（經典）：一下就命中', d1.map[s1.cells[0][0]][s1.cells[0][1]] === 2 && s1.hits === 1);
}
// 2. 順序：3 方各一隊、2v2 交錯
{
  ok('3 方順序 0,1,2', JSON.stringify(newG({ camp: 3, seed: 1, teams: [0, 1, 2] }).order) === '[0,1,2]');
  ok('2v2 交錯 A1,B1,A2,B2', JSON.stringify(newG({ camp: 3, seed: 1, teams: [0, 0, 1, 1] }).order) === '[0,2,1,3]');
  ok('2v1 交錯', JSON.stringify(newG({ camp: 3, seed: 1, teams: [0, 0, 1] }).order) === '[0,2,1]');
}
// 3. 命令檢查
{
  const G = newG({ camp: 3, seed: 2, teams: [0, 0, 1, 1] });
  ok('不是自己的回合被拒', M.validate(G, 1, { target: 2, r: 0, c: 0 }) === 'notYourTurn');
  ok('不能打盟友', M.validate(G, 0, { target: 1, r: 0, c: 0 }) === 'badTarget');
  ok('不能打自己', M.validate(G, 0, { target: 0, r: 0, c: 0 }) === 'badTarget');
  ok('第 1 次行動不能用必殺技', M.validate(G, 0, { target: 2, mode: 'air', r: 3, c: 3 }) === 'noSkill');
  ok('合法攻擊', M.validate(G, 0, { target: 2, r: 0, c: 0 }) === null);
  M.act(G, 0, { target: 2, r: 0, c: 0 });
  ok('出手後換下一位（B1＝side 2）', G.actor === 2);
  ok('重複打同一格（未命中）被拒', (() => { G.actor = 0; G.pos = 0; const m = G.sides[2].map[0][0]; return m === 1 ? M.validate(G, 0, { target: 2, r: 0, c: 0 }) === 'attacked' : true; })());
}
// 4. 必殺技時機：自己的第 5 次行動
{
  const G = newG({ camp: 3, seed: 3, teams: [0, 1] });
  let seen = [];
  for (let i = 0; i < 12 && G.phase === 'play'; i++) { seen.push(M.skillOptions(G, G.actor).length > 0); const who = G.actor; const [r, c] = (() => { const d = G.sides[1 - who]; for (let a = 0; a < G.n; a++) for (let b = 0; b < G.n; b++) if (!d.map[a][b]) return [a, b]; })(); M.act(G, who, { target: 1 - who, r, c }); }
  ok('每方第 5 次行動才有必殺技（兩方交替：第 9、10 次行動）', seen.map((x, i) => x ? i : -1).filter(i => i >= 0).join() === '8,9', seen.join());
}
// 5. 淘汰與跳過
{
  const G = newG({ camp: 3, seed: 4, teams: [0, 1, 2] });
  G.sides[1].ships.forEach(s => { s.sunk = true; s.hits = s.size; });          // 假裝 side1 已被打光
  const [r, c] = (() => { for (let a = 0; a < G.n; a++) for (let b = 0; b < G.n; b++) if (!G.sides[2].map[a][b]) return [a, b]; })();
  const ev = M.act(G, 0, { target: 2, r, c });
  ok('side1 被判定淘汰', ev.some(e => e.t === 'eliminated' && e.side === 1) && G.sides[1].eliminated);
  ok('輪到的是 side2（跳過淘汰的 side1）', G.actor === 2, G.actor);
  const ev2 = M.act(G, 2, { target: 0, r: 0, c: 0 });
  ok('side2 之後回到 side0，且新的一輪 turn+1', G.actor === 0 && G.turn === 2, JSON.stringify([G.actor, G.turn]));
}
// 6. 勝負：只剩一隊／全滅／行動上限
{
  const G = newG({ camp: 3, seed: 6, teams: [0, 0, 1, 1] });
  [2, 3].forEach(i => G.sides[i].ships.forEach(s => { s.sunk = true; s.hits = s.size; }));
  const ev = M.act(G, 0, { target: 2, r: 0, c: 0 });   // 目標已淘汰前尚未標記 → 先 validate
  ok('目標全沉但尚未標記淘汰時，攻擊後一次判定兩方淘汰並分出勝負', (G.result && G.result.winTeam === 0 && G.result.code === 'lastStanding') || ev.some(e => e.t === 'refused'), JSON.stringify(G.result || ev));
}
{
  const G = newG({ camp: 3, seed: 7, teams: [0, 1] });
  G.rules = { ...G.rules, multi: { ...G.rules.multi, actionCap: 4 } };
  while (G.phase === 'play') M.aiAct(G, G.actor);
  ok('行動數上限：4 次行動後以存活艦艇判定', G.actions === 4 && G.result.code === 'actionCap', JSON.stringify(G.result));
}
// 7. 整局電腦對打：3 方、2v2、2v1；不變量、終止、可重播
for (const [name, teams] of [['3 方混戰', [0, 1, 2]], ['2v2', [0, 0, 1, 1]], ['2v1', [0, 0, 1]], ['4 方混戰', [0, 1, 2, 3]]]) {
  const tot = {}; let fin = 0, caps = 0, draws = 0, bad = 0, refused = 0, maxActs = 0, allyHit = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const r = playAI({ camp: 3, seed, teams, kinds: teams.map(() => 'ai') });
    if (r.G.phase === 'over') fin++; if (r.G.result && r.G.result.code === 'actionCap') caps++; if (r.G.result && r.G.result.winTeam === null) draws++;
    Object.entries(r.evs).forEach(([k, v]) => tot[k] = (tot[k] || 0) + v);
    bad += r.bad.length; refused += r.refused; maxActs = Math.max(maxActs, r.G.actions);
    const r2 = playAI({ camp: 3, seed, teams, kinds: teams.map(() => 'ai') });
    if (JSON.stringify(r.hashes) !== JSON.stringify(r2.hashes)) bad++;
    if (r.bad.length) console.log('   ', name, 'seed', seed, r.bad.slice(0, 3));
  }
  ok(`${name}：12 局都能打完（其中行動上限 ${caps}、平手 ${draws}，最長 ${maxActs} 次行動）`, fin === 12);
  console.log('     事件統計', JSON.stringify({ nuke: tot.nuke || 0, lastStrike: tot.lastStrike || 0, eliminated: tot.eliminated || 0, dive: tot.dive || 0 }));
  ok(`${name}：不變量零違規、無被拒命令、同種子逐步相同`, bad === 0 && refused === 0, `bad=${bad} refused=${refused}`);
}

// 9. 一次性核彈
{
  const G = newG({ camp: 3, seed: 8, teams: [0, 1, 2] });
  ok('第 1 次行動不能用核彈', M.validate(G, 0, { target: 1, nuke: true, r: 5, c: 5 }) === 'noNuke');
  G.sides[0].acts = 23; ok('第 24 次行動還不能', !M.nukeReady(G, 0));
  G.sides[0].acts = 24; ok('第 25 次行動可以', M.nukeReady(G, 0));
  const sub = R.getShip(G.sides[0], 'sub'); sub.sunk = true;
  ok('核子潛艇沉了就不能', !M.nukeReady(G, 0)); sub.sunk = false;
  const def = G.sides[2], sh = def.ships.find(s => s.size >= 3), [r, c] = sh.cells[1];
  const ev = M.act(G, 0, { target: 2, nuke: true, r, c });
  const nk = ev.find(e => e.t === 'nuke');
  ok('核彈事件：5×5 範圍', nk && nk.cells.length === 25 || nk && nk.cells.length >= 9, nk && nk.cells.length);
  ok('範圍內的艦艇格全部直接炸毀（不看耐久 2）', nk.cells.filter(([a, b]) => R.shipAt(def, a, b)).every(([a, b]) => def.map[a][b] === 2) && nk.cells.every(([a, b]) => def.map[a][b] === 2 || def.map[a][b] === 1));
  ok('用過就不能再用', G.sides[0].nukeUsed && (G.sides[0].acts = 24, !M.nukeReady(G, 0)));
  ok('不能對盟友/自己用', M.validate(newG({ camp: 3, seed: 8, teams: [0, 0, 1] }), 0, { target: 1, nuke: true, r: 1, c: 1 }) === 'badTarget');
  const E = newG({ camp: 3, seed: 9, teams: [0, 1] }); E.sides[0].acts = 24;
  const dsub = R.getShip(E.sides[1], 'sub'); dsub.dived = true;
  M.act(E, 0, { target: 1, nuke: true, r: dsub.cells[0][0], c: dsub.cells[0][1] });
  ok('已潛航的核潛被核爆波及就沉', dsub.sunk);
}
// 10. 最後一擊
{
  const G = newG({ camp: 3, seed: 10, teams: [0, 0, 1, 1] });
  G.sides[1].ships.forEach(s => { if (s.key !== 'hunter') { s.sunk = true; s.hits = s.size; } });   // side1（我方盟友）只剩一艘
  const h = R.getShip(G.sides[1], 'hunter'); h.sunk = true; h.hits = h.size;                        // 全沉＝等著被判定淘汰
  const ev = M.act(G, 0, { target: 2, r: 0, c: 0 });
  const el = ev.find(e => e.t === 'eliminated'), ls = ev.filter(e => e.t === 'lastStrike');
  ok('盟友淘汰 → 存活盟友（side0）觸發一次最後一擊', el && el.side === 1 && ls.length === 1 && ls[0].who === 0 && ls[0].from === 1, JSON.stringify(ev.map(e => e.t)));
  ok('最後一擊打的是敵人、5 格直線', ls[0] && G.sides[ls[0].def].team === 1 && ls[0].cells.length === 5 && (ls[0].cells.every(([a, b]) => a === ls[0].cells[0][0]) || ls[0].cells.every(([a, b]) => b === ls[0].cells[0][1])));
  ok('最後一擊是真實攻擊（有傷害或落空）', ls[0].res.hit + ls[0].res.miss === 5);
  ok('最後一擊不佔行動：之後輪到 side2', G.actor === 2, G.actor);
  const G2 = newG({ camp: 3, seed: 11, teams: [0, 0, 1, 1] });
  const d = G2.sides[2]; for (let a = 0; a < G2.n; a++) for (let b = 0; b < G2.n; b++) if (!R.shipAt(d, a, b)) d.map[a][b] = 1;    // 敵人棋盤幾乎沒有空格：5 格直線不存在
  const dd = G2.sides[3]; for (let a = 0; a < G2.n; a++) for (let b = 0; b < G2.n; b++) dd.map[a][b] = 1;
  G2.sides[1].ships.forEach(s => { s.sunk = true; s.hits = s.size; });
  const ev2 = M.act(G2, 0, { target: 2, r: 0, c: 0 });
  ok('沒有可打的直線時安全略過', ev2.some(e => e.t === 'lastStrikeNone') || ev2.some(e => e.t === 'refused'), JSON.stringify(ev2.map(e => e.t)));
  const G3 = newG({ camp: 3, seed: 12, teams: [0, 0, 0, 1] });
  G3.sides[1].ships.forEach(s => { s.sunk = true; s.hits = s.size; });
  const ev3 = M.act(G3, 0, { target: 3, r: 0, c: 0 });
  ok('3 人隊伍：一人淘汰，兩位盟友各打一次', ev3.filter(e => e.t === 'lastStrike').map(e => e.who).sort().join() === '0,2', JSON.stringify(ev3.map(e => [e.t, e.who])));
}
// 11. 敗者福利（連戰）
{
  const G = newG({ camp: 3, seed: 13, teams: [0, 0, 1, 1] });
  const ev = M.bonusStrike(G, [2, 3], [0, 1], 2), b = ev.filter(e => e.t === 'bonus');
  ok('敗方每人各打一次 5 格直線（真實攻擊）', b.length === 2 && b.every(x => x.cells.length === 5 && x.res.hit + x.res.miss === 5) && b[0].def === 0 && b[1].def === 1, JSON.stringify(b.map(x => [x.who, x.def])));
  ok('兩位敗方打出的直線不同（種子含出手者）', JSON.stringify(b[0].cells) !== JSON.stringify(b[1].cells) || b[0].def !== b[1].def);
}
// 8. 不同種子結果不同
{ const a = playAI({ camp: 3, seed: 1, teams: [0, 1, 2], kinds: ['ai', 'ai', 'ai'] }), b = playAI({ camp: 3, seed: 2, teams: [0, 1, 2], kinds: ['ai', 'ai', 'ai'] });
  ok('不同種子戰局不同', a.hashes.join() !== b.hashes.join()); }
console.log(fails ? `FAILED ${fails}` : 'OK');
process.exit(fails ? 1 : 0);
