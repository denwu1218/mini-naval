/* 用 Node 單獨載入 js/core（沒有瀏覽器、沒有畫面），打 40 場黃金對局，逐回合雜湊必須和錄好的基準完全一致。
   基準檔：tests/golden/r73.json（R7.1 技能改冷卻制後重錄）；tests/golden/v22.json 是舊規則（每 5 回合一次技能）的歷史基準，只用來印差異摘要。
   用法：node tests/core_golden.js          比對 r71.json
         node tests/core_golden.js --record  重新錄製 r71.json（規則有意改變時才用）
         node tests/core_golden.js --events [--record]  事件開啟版基準 r72.json（R7.2：濃霧／補給空投／風暴） */
const vm = require('vm'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const ctx = { console, Math }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext('var NV={data:{}};', ctx);
['data/ships.js','data/skills.js','data/campaigns.js','data/rules.js','data/events.js','data/upgrades.js','js/core/rng.js','js/core/rules.js','js/core/game.js']
  .forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
const NV = vm.runInContext('NV', ctx), C = NV.core, R = C.rules, GM = C.game;
NV.data.rules.intercept.normal = 1 / 12; NV.data.rules.intercept.normalAI = 1 / 16;   // 正式規則（單機電腦 1/16）；R7.1 重錄基準時已一併採用
const RECORD = process.argv.includes('--record'), EVENTS = process.argv.includes('--events'), R71 = path.join(ROOT, EVENTS ? 'tests/golden/r72.json' : 'tests/golden/r73.json');
NV.data.events.on = EVENTS;   // r71 基準＝沒有隨機事件；r72 基準＝事件開啟（R7.2）
NV.data.campaigns.forEach(c => { c.events = EVENTS; });   // r72 基準：每一關都開事件
const v22 = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/golden/v22.json'), 'utf8')).games;
const gold = RECORD ? [] : JSON.parse(fs.readFileSync(R71, 'utf8')).games;
const STRATS = ['scan', 'sub', 'ships', 'empty'];
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16); };

function play(camp, seed) {
  const cfg = { strat: STRATS[seed % 4], k: seed % 5, radar: seed % 2 === 1, radarTurn: 1 + seed % 4 };
  const G = GM.newGame({ camp, seed, layoutN: 0 });
  const turns = []; let rec = null, skillUse = 0, final = null, evs = {}, decided = 0;
  const count = ev => ev.forEach(e => evs[e.t] = (evs[e.t] || 0) + 1);
  for (let i = 0; i < 4000 && !final; i++) {
    const E = G.sides[1], n = G.n;
    const occ = new Set(E.ships.flatMap(s => s.cells.map(([r, c]) => r * n + c)));
    const enemyShipCells = cfg.strat === 'sub' ? E.ships.filter(s => s.key === 'sub' && !s.sunk).flatMap(s => s.cells) : E.ships.filter(s => !s.sunk).flatMap(s => s.cells);
    const free = (r, c) => !E.map[r][c] && !R.fogged(G, 1, r, c);   // 濃霧裡的格子打不到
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
    // player
    const key = G.turn + ':' + G.phase + (G.mode ? ':' + G.mode : '');
    if (rec !== key) { rec = key; turns.push({ t: G.turn, ph: G.phase, h: fnv(GM.snapshot(G)) }); }
    if (G.phase === 'player' && decided !== G.turn) {   // 每回合先決定一次要不要用技能（上方列的按鈕）
      decided = G.turn; const avail = GM.skillOptions(G); avail.push(null);
      const m = avail[(cfg.k + skillUse++) % avail.length];
      if (m) { count(GM.chooseSkill(G, m)); continue; }
    }
    if (G.cfg.radar && cfg.radar && !G.radarUsed && G.turn <= G.rules.radarUntil && G.turn === cfg.radarTurn) { count(GM.useRadar(G)); continue; }
    if (G.mode && G.mode !== 'hunter') { const b = pickSkill(G.mode); if (b) { G.dir = b.dir; count(GM.attack(G, b.r, b.c)); continue; } G.mode = null; }
    const t = pickCell(); if (!t) throw new Error('nocell'); count(GM.attack(G, t[0], t[1]));
  }
  if (!final) throw new Error('not finished');
  return { turns, final, evs };
}
let bad = 0, k = 0; const t0 = Date.now(), tot = {}, rec71 = [], oc = { old: {}, now: {} }, tn = { old: 0, now: 0 };
for (const camp of [0, 1, 2, 3]) for (const seed of [11,12,13,14,15,16,17,18,19,20]) {
  const r = play(camp, seed), g = RECORD ? r : gold[k]; const o = v22[k++];
  rec71.push({ camp, seed, turns: r.turns, final: r.final });
  oc.old[o.final.outcome] = (oc.old[o.final.outcome] || 0) + 1; oc.now[r.final.outcome] = (oc.now[r.final.outcome] || 0) + 1; tn.old += o.final.turn; tn.now += r.final.turn;
  Object.entries(r.evs).forEach(([a, b]) => tot[a] = (tot[a] || 0) + b);
  const same = JSON.stringify(r.turns) === JSON.stringify(g.turns) && JSON.stringify(r.final) === JSON.stringify(g.final);
  if (!same) { bad++; let i = 0; while (i < r.turns.length && i < g.turns.length && r.turns[i].h === g.turns[i].h) i++;
    console.log(`DIFF camp${camp} seed${seed}: 第 ${i} 筆不同（turn ${r.turns[i] && r.turns[i].t}）；結果 ${r.final.outcome} vs 金標準 ${g.final.outcome}`); }
}
console.log('事件總計', JSON.stringify(tot));
console.log('與 v22（舊規則）比較：結果', JSON.stringify(oc.old), '→', JSON.stringify(oc.now), '；平均結束回合', (tn.old / 40).toFixed(1), '→', (tn.now / 40).toFixed(1));
if (RECORD) { fs.writeFileSync(R71, JSON.stringify({ note: 'R7.1 技能冷卻制基準', games: rec71 })); console.log('已錄製', R71); process.exit(0); }
console.log(bad ? `FAILED ${bad}/40` : 'OK all 40 games identical', `(${Date.now() - t0}ms，純 Node、無瀏覽器)`);
process.exit(bad ? 1 : 0);
