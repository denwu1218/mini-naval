/* core/rules.js — 純規則（不碰畫面）。所有函式都明確傳入 G（遊戲狀態），不使用全域 N / S。
   與 v22 的 js/engine.js 逐行對應；亂數呼叫順序必須與舊版完全一致（黃金測試會檢查）。 */
(function () {
  const C = NV.core;
  const alive = side => side.ships.filter(s => !s.sunk);
  const getShip = (side, key) => side.ships.find(s => s.key === key);
  const okShip = (side, key) => { const x = getShip(side, key); return !!x && !x.sunk; };
  const suicideTargets = side => { const a = alive(side), pri = a.filter(x => x.key === 'carrier' || x.key === 'battleship'); return pri.length ? pri : a.filter(x => x.size >= 3); };
  const shipAt = (side, r, c) => { for (const s of side.ships) { const i = s.cells.findIndex(([a, b]) => a === r && b === c); if (i >= 0) return { s, i }; } return null; };

  function placeFleet(G) {
    const N = G.n, rnd = () => G.rng.next(), rand = n => G.rng.int(n);
    for (;;) {
      const occ = new Set(), ships = []; let ok = true;
      for (const f of G.fleet) {
        let placed = false;
        for (let t = 0; t < 200 && !placed; t++) {
          const h = rnd() < 0.5;
          const r = rand(h ? N : N - f.size + 1), c = rand(h ? N - f.size + 1 : N);
          const cells = [];
          for (let i = 0; i < f.size; i++) cells.push(h ? [r, c + i] : [r + i, c]);
          if (cells.some(([a, b]) => occ.has(a * N + b))) continue;
          cells.forEach(([a, b]) => occ.add(a * N + b));
          ships.push({ ...f, h, cells, hits: 0, sunk: false });
          placed = true;
        }
        if (!placed) { ok = false; break; }
      }
      if (ok) return ships;
    }
  }
  const makeSide = (G, id) => ({ id, ships: placeFleet(G), map: Array.from({ length: G.n }, () => Array(G.n).fill(0)), shield: false, radar: [], ghost: [] });

  function radarBlocks(G, side) {
    const N = G.n, tops = [];
    for (let r = 0; r < N - 1; r++) for (let c = 0; c < N - 1; c++) tops.push([r, c]);
    for (let i = tops.length - 1; i > 0; i--) { const j = G.rng.int(i + 1); [tops[i], tops[j]] = [tops[j], tops[i]]; }
    const used = new Set(), out = [];
    for (const [r, c] of tops) {
      const cs = [[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]];
      if (cs.some(([a, b]) => used.has(a * N + b)) || cs.every(([a, b]) => side.map[a][b])) continue;
      cs.forEach(([a, b]) => used.add(a * N + b)); out.push(cs);
      if (out.length === G.rules.radarBlocks) break;
    }
    return out;
  }
  const playerShieldRate = G => (!G.pvp && G.cfg.radar && !G.radarUsed) ? G.rules.intercept.skillPlayerRadarUnused : G.rules.intercept.skillPlayer;
  function shieldBlocks(G, defIdx, mode) {
    const def = G.sides[defIdx];
    if (!okShip(def, 'interceptor')) return false;
    if (!mode) return G.rng.next() < (!G.pvp && !G.multi && defIdx === 1 ? G.rules.intercept.normalAI : G.rules.intercept.normal);
    if (!def.shield) return false;
    return G.rng.next() < (G.pvp || G.multi ? G.rules.intercept.skillPvp : defIdx === 0 ? playerShieldRate(G) : G.rules.intercept.skillAI);
  }
  function diveSpot(G, defIdx, seed) {
    const N = G.n, def = G.sides[defIdx], sub = getShip(def, 'sub');
    if (!sub || sub.sunk || sub.dived || sub.hits !== 1) return null;
    const blocked = new Set();
    def.ships.forEach(s => s.cells.forEach(([a, b]) => blocked.add(a * N + b)));
    (def.ghost || []).forEach(k => blocked.add(k));
    if (!G.pvp && !G.multi) (def.radar || []).forEach(([a, b]) => blocked.add(a * N + b));
    const ok = (a, b) => a >= 0 && b >= 0 && a < N && b < N && !def.map[a][b] && !blocked.has(a * N + b);
    let cand = [];
    for (const h of [true, false]) for (let r = 0; r < (h ? N : N - 1); r++) for (let c = 0; c < (h ? N - 1 : N); c++) {
      const cells = [[r, c], h ? [r, c + 1] : [r + 1, c]];
      if (cells.every(([a, b]) => ok(a, b))) cand.push({ cells, h });
    }
    if (!cand.length) return null;
    if (!G.pvp && !G.multi && defIdx === 1 && G.sonar) {
      const inBox = cand.filter(x => x.cells.every(([a, b]) => a >= G.sonar[0] && a < G.sonar[0] + 5 && b >= G.sonar[1] && b < G.sonar[1] + 5));
      if (inBox.length) cand = inBox;
    }
    return cand[Math.floor(C.mulberry(seed)() * cand.length)];
  }
  function pattern(G, mode, dir, r, c) {
    const N = G.n; let cells;
    if (mode === 'air') cells = [-1, 0, 1].flatMap(dr => [-1, 0, 1].map(dc => [r + dr, c + dc]));
    else if (mode === 'nuke') cells = [-2, -1, 0, 1, 2].flatMap(dr => [-2, -1, 0, 1, 2].map(dc => [r + dr, c + dc]));   // 預覽用（多方模式的核彈 5×5）
    else if (mode === 'hammer') cells = [-2, -1, 0, 1, 2].map(d => dir === 'h' ? [r, c + d] : [r + d, c]);
    else cells = [[r, c]];
    return cells.filter(([a, b]) => a >= 0 && a < N && b >= 0 && b < N);
  }
  /* 回傳 sunk 為艦艇 key 陣列（舊版是顯示名稱；名稱由畫面層依語系取） */
  function fire(G, side, cells) {
    const res = { hit: 0, miss: 0, sunk: [], shot: [] };
    for (const [r, c] of cells) {
      const cur = side.map[r][c];
      if (cur && cur !== 3) continue;          // 3＝受損（耐久 2 的格子被打第一下），還可以再打
      const at = shipAt(side, r, c);
      if (at) {
        res.hit++;
        if (!at.s.dived && G.cellHp === 2 && !cur) { side.map[r][c] = 3; (res.dmg = res.dmg || []).push([r, c]); res.shot.push([r, c]); continue; }   // 新模式：每格 2 點，第一下只受損
        side.map[r][c] = 2;
        if (at.s.dived) at.s.hits = at.s.size; else at.s.hits++;
        if (at.s.hits === at.s.size) {
          at.s.sunk = true; res.sunk.push(at.s.key);
          if (at.s.dived) at.s.cells.forEach(([a, b]) => { if (!side.map[a][b] || side.map[a][b] === 3) { side.map[a][b] = 2; res.shot.push([a, b]); } });
        }
      } else { side.map[r][c] = 1; res.miss++; }
      res.shot.push([r, c]);
    }
    return res;
  }
  function density(G, side) {
    const N = G.n, map = side.map, sunkCells = new Set();
    side.ships.filter(s => s.sunk).forEach(s => s.cells.forEach(([r, c]) => sunkCells.add(r * N + c)));
    const ghost = new Set(side.ghost || []);
    const open = (r, c) => map[r][c] === 2 && !sunkCells.has(r * N + c) && !ghost.has(r * N + c);
    let anyOpen = false;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (open(r, c)) anyOpen = true;
    const D = Array.from({ length: N }, () => Array(N).fill(0));
    for (const s of alive(side)) for (const h of [true, false]) {
      for (let r = 0; r < (h ? N : N - s.size + 1); r++) for (let c = 0; c < (h ? N - s.size + 1 : N); c++) {
        const cells = [];
        for (let i = 0; i < s.size; i++) cells.push(h ? [r, c + i] : [r + i, c]);
        if (cells.some(([a, b]) => map[a][b] === 1 || sunkCells.has(a * N + b))) continue;
        const k = cells.filter(([a, b]) => open(a, b)).length;
        const w = k ? Math.pow(30, k) : 1;
        cells.forEach(([a, b]) => { if (!map[a][b]) D[a][b] += w; });
      }
    }
    return { D, anyOpen };
  }
  /* AI：aiIdx＝出手的一方，foeIdx＝被攻擊的一方 */
  function aiNormal(G, foeIdx) {
    const N = G.n, side = G.sides[foeIdx], { D, anyOpen } = density(G, side), free = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!side.map[r][c]) free.push([r, c]);
    if (!anyOpen && G.rng.next() < 0.35) return free[G.rng.int(free.length)];
    let best = -1, picks = [];
    for (const [r, c] of free) { if (D[r][c] > best) { best = D[r][c]; picks = [[r, c]]; } else if (D[r][c] === best) picks.push([r, c]); }
    return picks[G.rng.int(picks.length)];
  }
  function aiSkill(G, aiIdx, foeIdx) {
    const N = G.n, E = G.sides[aiIdx], P = G.sides[foeIdx], rnd = () => G.rng.next();
    if (okShip(E, 'interceptor') && !E.shield && rnd() < 0.5) return { mode: 'shield' };
    if (okShip(E, 'hunter') && suicideTargets(P).length && rnd() < 0.7) return { mode: 'hunter' };
    const opts = [];
    if (okShip(E, 'carrier')) opts.push(['air', 'h']);
    if (okShip(E, 'battleship')) opts.push(['hammer', 'h'], ['hammer', 'v']);
    if (!opts.length) return null;
    const { D } = density(G, P);
    let best = null;
    for (const [mode, dir] of opts) for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const cells = pattern(G, mode, dir, r, c).filter(([a, b]) => !P.map[a][b]);
      if (!cells.length) continue;
      const score = cells.reduce((t, [a, b]) => t + D[a][b], 0) * (0.85 + rnd() * 0.3);
      if (!best || score > best.score) best = { mode, dir, r, c, score };
    }
    return best;
  }
  /* 敗者福利：在對方海域隨機挑「5 格直線、都還沒被點過」（不限邊緣）；沒有時，允許中間夾 1 個已點過的格子。
     種子由雙方艦隊配置與局數雜湊而來，兩端各自算出的位置一致。回傳格子陣列，附 .seed 供潛航等後續隨機使用。 */
  function bonusLine(G, def, game) {
    const N = G.n, lines = [];
    for (let r = 0; r < N; r++) for (let c = 0; c <= N - 5; c++) lines.push([0, 1, 2, 3, 4].map(k => [r, c + k]));
    for (let c = 0; c < N; c++) for (let r = 0; r <= N - 5; r++) lines.push([0, 1, 2, 3, 4].map(k => [r + k, c]));
    const clicked = cs => cs.map(([a, b], i) => (def.map[a][b] ? i : -1)).filter(i => i >= 0);
    let cand = lines.filter(cs => clicked(cs).length === 0);
    if (!cand.length) cand = lines.filter(cs => { const k = clicked(cs); return k.length === 1 && k[0] >= 1 && k[0] <= 3; });
    if (!cand.length) return null;
    let h = (game | 0) * 7919;
    [...def.ships].sort((x, y) => (x.key < y.key ? -1 : 1)).forEach((s, i) => s.cells.forEach(([a, b]) => { h = (Math.imul(h, 31) + (a * N + b) * (i + 3)) | 0; }));
    const rnd = C.mulberry(h), pick = cand[Math.floor(rnd() * cand.length)].slice();
    pick.seed = (rnd() * 2147483647) | 0;
    return pick;
  }
  NV.core.rules = { bonusLine, alive, getShip, okShip, suicideTargets, shipAt, placeFleet, makeSide, radarBlocks, playerShieldRate, shieldBlocks, diveSpot, pattern, fire, density, aiNormal, aiSkill };
})();
