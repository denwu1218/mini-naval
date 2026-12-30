/* R3.1：用 Node 單獨載入 js/core（沒有瀏覽器、沒有畫面），打 40 場黃金對局，
   逐回合雜湊必須和瀏覽器版 v22 錄下的 tests/golden/v22.json 完全一致。  用法：node tests/core_golden.js */
const vm = require('vm'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const ctx = { console, Math }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext('var NV={data:{}};', ctx);
['data/ships.js','data/skills.js','data/campaigns.js','data/rules.js','js/core/rng.js','js/core/rules.js','js/core/game.js']
  .forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
const NV = vm.runInContext('NV', ctx), C = NV.core, R = C.rules, GM = C.game;
NV.data.rules.intercept.normal = 1 / 12; NV.data.rules.intercept.normalAI = 1 / 12;   // v22 金標準是用舊的普通攔截率 1/12 錄的；正式規則單機電腦已改 1/16（見 tests/intercept_rate.js）
const gold = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/golden/v22.json'), 'utf8')).games;
const STRATS = ['scan', 'sub', 'ships', 'empty'];
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16); };

function play(camp, seed) {
  const cfg = { strat: STRATS[seed % 4], k: seed % 5, radar: seed % 2 === 1, radarTurn: 1 + seed % 4 };
  const G = GM.newGame({ camp, seed, layoutN: 0 });
  const turns = []; let rec = null, skillUse = 0, final = null, evs = {};
  const count = ev => ev.forEach(e => evs[e.t] = (evs[e.t] || 0) + 1);
  for (let i = 0; i < 4000 && !final; i++) {
    const E = G.sides[1], n = G.n;
    const occ = new Set(E.ships.flatMap(s => s.cells.map(([r, c]) => r * n + c)));
    const enemyShipCells = cfg.strat === 'sub' ? E.ships.filter(s => s.key === 'sub' && !s.sunk).flatMap(s => s.cells) : E.ships.filter(s => !s.sunk).flatMap(s => s.cells);
    const free = (r, c) => !E.map[r][c];
    const pickCell = () => {
      if (cfg.strat === 'sub' || cfg.strat === 'ships') for (const [r, c] of enemyShipCells) if (free(r, c)) return [r, c];
      if (cfg.strat === 'empty') for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (free(r, c) && !occ.has(r * n + c)) return [r, c];
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (free(r, c)) return [r, c]; return null;
    };
    const pickSkill = mode => { let best = null; for (const dir of (mode === 'hammer' ? ['h', 'v'] : ['h'])) for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const cells = R.pattern(G, mode, dir, r, c), fresh = cells.filter(([a, b]) => free(a, b)); if (!fresh.length) continue;
      const sc = cells.reduce((t, [a, b]) => t + (free(a, b) ? 1 : 0) + ((cfg.strat === 'ships' || cfg.strat === 'sub') && free(a, b) && occ.has(a * n + b) ? 3 : 0) - (cfg.strat === 'empty' && free(a, b) && occ.has(a * n + b) ? 5 : 0), 0);
      if (!best || sc > best.sc) best = { sc, dir, r, c }; } return best; };
    if (G.phase === 'setup') { skillUse = 0; count(GM.startBattle(G)); continue; }
    if (G.phase === 'enemy') { count(GM.enemyTurn(G)); continue; }
    if (G.phase === 'over') { final = { outcome: G.result.outcome, turn: G.turn, h: fnv(GM.snapshot(G)) }; break; }
    // menu / player
    const key = G.turn + ':' + G.phase;
    if (rec !== key) { rec = key; turns.push({ t: G.turn, ph: G.phase, h: fnv(GM.snapshot(G)) }); }
    if (G.phase === 'menu') {
      const P = G.sides[0], avail = GM.skillOptions(G).filter(m => m !== 'shield' || !P.shield); avail.push(null);
      count(GM.chooseSkill(G, avail[(cfg.k + skillUse++) % avail.length])); continue;
    }
    if (G.cfg.radar && cfg.radar && !G.radarUsed && G.turn <= G.rules.radarUntil && G.turn === cfg.radarTurn) { count(GM.useRadar(G)); continue; }
    if (G.mode && G.mode !== 'hunter') { const b = pickSkill(G.mode); if (b) { G.dir = b.dir; count(GM.attack(G, b.r, b.c)); continue; } G.mode = null; }
    const t = pickCell(); if (!t) throw new Error('nocell'); count(GM.attack(G, t[0], t[1]));
  }
  if (!final) throw new Error('not finished');
  return { turns, final, evs };
}
let bad = 0, k = 0; const t0 = Date.now(), tot = {};
for (const camp of [0, 1, 2, 3]) for (const seed of [11,12,13,14,15,16,17,18,19,20]) {
  const g = gold[k++], r = play(camp, seed);
  Object.entries(r.evs).forEach(([a, b]) => tot[a] = (tot[a] || 0) + b);
  const same = JSON.stringify(r.turns) === JSON.stringify(g.turns) && JSON.stringify(r.final) === JSON.stringify(g.final);
  if (!same) { bad++; let i = 0; while (i < r.turns.length && i < g.turns.length && r.turns[i].h === g.turns[i].h) i++;
    console.log(`DIFF camp${camp} seed${seed}: 第 ${i} 筆不同（turn ${r.turns[i] && r.turns[i].t}）；結果 ${r.final.outcome} vs 金標準 ${g.final.outcome}`); }
}
console.log('事件總計', JSON.stringify(tot));
console.log(bad ? `FAILED ${bad}/40` : 'OK all 40 games identical', `(${Date.now() - t0}ms，純 Node、無瀏覽器)`);
process.exit(bad ? 1 : 0);
