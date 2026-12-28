/* core/game.js — 單場對戰的流程核心（經典 1v1 規則）。不碰 DOM、不播動畫、不寫畫面文字。
   用法：G = NV.core.newGame({ camp, seed, layoutN }) → startBattle(G) → 依 G.phase 呼叫 chooseSkill / attack / useRadar / enemyTurn …
   每個命令回傳「事件」陣列（畫面層依事件播動畫）。階段（phase）：setup / menu / player / enemy / over。
   sides[0]＝玩家、sides[1]＝電腦。與 v22 的 js/game.js 逐行對應，亂數呼叫順序一致。 */
(function () {
  const C = NV.core, R = C.rules;
  const PLAYER = 0, FOE = 1;

  function newGame(o) {
    const camp = NV.data.campaigns[o.camp], rules = NV.data.rules;
    const G = {
      camp: o.camp, cfg: camp, n: camp.n, last: camp.turns, skillTurns: camp.skills.slice(), rules,
      fleet: camp.fleet.map(k => ({ key: k, size: NV.data.ships[k].size })),
      seed: o.seed, layoutN: o.layoutN | 0, rng: C.makeRng(), pvp: false,
      me: 0, first: 0, actor: 0,   // me＝本機是 sides 的第幾個；first＝每回合誰先出手；actor＝現在輪到誰
      turn: 1, phase: 'setup', sides: null, mode: null, dir: 'h', radarUsed: false, sonar: null, result: null,
    };
    G.rng.seed(C.hashSeed(G.seed, 900));
    const enemy = R.makeSide(G, 'foe');
    G.rng.seed(C.hashSeed(G.seed, G.layoutN));
    const player = R.makeSide(G, 'player');
    G.sides = [player, enemy];
    sideAliases(G);
    return G;
  }
  /* 畫面層習慣用 S.player / S.enemy；它們只是 sides[0] / sides[1] 的別名（同一個物件，沒有複製） */
  function sideAliases(G) {
    Object.defineProperty(G, 'player', { get() { return this.sides[this.me]; }, set(v) { this.sides[this.me] = v; }, enumerable: false, configurable: true });
    Object.defineProperty(G, 'enemy', { get() { return this.sides[this.multi ? this.target : 1 - this.me]; }, set(v) { this.sides[this.multi ? this.target : 1 - this.me] = v; }, enumerable: false, configurable: true });   // 多方模式：畫面上的「敵方」是目前選的目標
  }
  function redeploy(G) {
    if (G.phase !== 'setup') return [];
    G.layoutN++; G.rng.seed(C.hashSeed(G.seed, G.layoutN)); G.sides[PLAYER] = R.makeSide(G, 'player');
    return [{ t: 'redeploy', layoutN: G.layoutN }];
  }
  function startBattle(G) {
    if (G.phase !== 'setup') return [];
    G.rng.seed(C.hashSeed(G.seed, 7777));
    return startTurn(G);
  }
  function startTurn(G) {
    const ev = [];
    G.mode = null; G.actor = G.first;
    if (G.cfg.radar && !G.pvp && G.turn === G.rules.sonarTurn && !G.radarUsed && !G.sonar && R.okShip(G.sides[FOE], 'sub')) {
      const N = G.n, cs = R.getShip(G.sides[FOE], 'sub').cells;
      const rs = cs.map(x => x[0]), cc = cs.map(x => x[1]);
      const lo = m => Math.max(0, Math.max(...m) - 4), hi = (m, n) => Math.min(Math.min(...m), n - 5);
      const r0 = lo(rs) + G.rng.int(hi(rs, N) - lo(rs) + 1), c0 = lo(cc) + G.rng.int(hi(cc, N) - lo(cc) + 1);
      G.sonar = [r0, c0]; ev.push({ t: 'sonar', box: [r0, c0] });
    }
    ev.push({ t: 'turn', turn: G.turn });
    if (G.skillTurns.includes(G.turn)) G.phase = 'menu'; else G.phase = 'player';
    return ev;
  }
  /* 這個回合選單可選的技能（與 dialogs.js 的 openSkillMenu 一致） */
  function skillOptions(G) {
    const P = G.sides[G.me], o = [];
    if (!R.getShip(P, 'carrier').sunk) o.push('air');
    if (!R.getShip(P, 'battleship').sunk) o.push('hammer');
    if (R.okShip(P, 'hunter') && R.suicideTargets(G.sides[1 - G.me]).length) o.push('hunter');
    if (R.okShip(P, 'interceptor')) o.push('shield');
    return o;
  }
  function chooseSkill(G, mode) {
    if (G.phase !== 'menu') return [];
    G.dir = 'h';
    if (mode === 'hunter') { G.phase = 'player'; return resolveAttack(G, G.me, { mode: 'hunter', dir: 'h', r: 0, c: 0, cells: [] }); }
    if (mode === 'shield') {
      if (G.sides[G.me].shield) { G.mode = null; G.phase = 'player'; return []; }
      G.sides[G.me].shield = true; G.mode = null; G.phase = 'player';
      return [{ t: 'shield', side: G.me }];
    }
    G.mode = mode; G.phase = 'player';
    return [];
  }
  function useRadar(G) {
    if (G.phase !== 'player' || G.radarUsed) return [];
    const blocks = R.radarBlocks(G, G.sides[FOE]);
    G.radarUsed = true;
    blocks.forEach(cs => cs.forEach(([a, b]) => G.sides[FOE].radar.push([a, b, !!R.shipAt(G.sides[FOE], a, b)])));
    return [{ t: 'radar', blocks }];
  }
  /* 玩家點擊敵方格子（驗證與 game.js 的 onTarget 相同） */
  function attack(G, r, c) {
    if (G.phase !== 'player') return [];
    const mode = G.mode, dir = G.dir, cells = R.pattern(G, mode, dir, r, c);
    const fresh = cells.filter(([a, b]) => !G.sides[1 - G.me].map[a][b]);
    if (!mode && !fresh.length) return [{ t: 'refused', why: 'attacked' }];
    if (mode && !fresh.length) return [{ t: 'refused', why: 'area' }];
    return resolveAttack(G, G.me, { mode, dir, r, c, cells });
  }
  function resolveAttack(G, who, spec) {
    const ev = [], N = G.n;
    const defIdx = spec.target != null ? spec.target : 1 - who, def = G.sides[defIdx];   // 多方模式由指令指定目標
    G.phase = 'anim';
    const mode = spec.mode, F = spec.roll || null;
    let target = null;
    if (mode === 'hunter') {
      const t = R.suicideTargets(def); target = (F && F.tk && t.find(x => x.key === F.tk)) || t[G.rng.int(t.length)];
      const mid = target.cells[Math.floor(target.cells.length / 2)];
      const seen = new Set(), all = [];
      [...target.cells, ...R.pattern(G, 'air', 'h', mid[0], mid[1])].forEach(([a, b]) => { if (!seen.has(a * N + b)) { seen.add(a * N + b); all.push([a, b]); } });
      spec.r = mid[0]; spec.c = mid[1]; spec.cells = all.filter(([a, b]) => !def.map[a][b] || def.map[a][b] === 3);
    }
    const blocked = F && 'b' in F ? !!F.b : R.shieldBlocks(G, defIdx, mode);
    const ds = F && F.ds != null ? F.ds | 0 : (G.rng.next() * 2147483647) | 0;
    const off = F && F.bo ? F.bo : [G.rng.int(2), G.rng.int(2)];
    let blast = null;
    if (blocked && mode === 'hunter') {
      const mid = target.cells[Math.floor(target.cells.length / 2)];
      const r0 = Math.max(0, Math.min(N - 2, mid[0] - off[0])), c0 = Math.max(0, Math.min(N - 2, mid[1] - off[1]));
      blast = [[r0, c0], [r0, c0 + 1], [r0 + 1, c0], [r0 + 1, c0 + 1]].filter(([a, b]) => !def.map[a][b] || def.map[a][b] === 3);
      spec.cells = blast;
    }
    let res = { hit: 0, miss: 0, sunk: [], shot: [] };
    if (blocked) { if (blast) res = R.fire(G, def, blast); }
    else res = R.fire(G, def, spec.cells);
    ev.push({ t: 'attack', who, def: defIdx, mode, dir: spec.dir, r: spec.r, c: spec.c, cells: spec.cells, blocked, blast, target: target && target.key, res, roll: { tk: target ? target.key : null, b: blocked, bo: off, ds } });
    checkDive(G, defIdx, ds, ev);
    if (mode === 'hunter') {
      const own = G.sides[who], k = R.getShip(own, 'hunter');
      if (k && !k.sunk) { k.hits = k.size; k.sunk = true; k.cells.forEach(([a, b]) => { own.map[a][b] = 2; }); ev.push({ t: 'hunterSelf', side: who }); }
    }
    if (G.multi) return ev.concat(C.multi.after(G, who));
    const pDead = !R.alive(G.sides[G.me]).length, eDead = !R.alive(G.sides[1 - G.me]).length;
    if (pDead || eDead) {
      G.mode = null;
      const [o, code] = pDead && eDead ? ['draw', 'bothWiped'] : eDead ? ['win', 'foeWiped'] : ['lose', 'meWiped'];
      return ev.concat(finish(G, o, { code }));
    }
    // 回合內兩次行動：first 先、另一方後；第二個行動完成才進下一回合
    const second = who !== G.first;
    if (who === G.me) G.mode = null;
    ev.push({ t: 'actDone', who, second });
    if (!second) { G.phase = 'enemy'; G.actor = 1 - who; return ev; }
    if (G.turn >= G.last) return ev.concat(settle(G));
    G.turn++;
    return ev.concat(startTurn(G));
  }
  /* 核子潛艇被命中一發 → 潛航（把受傷格記進 ghost，換到新位置） */
  function checkDive(G, defIdx, ds, ev) {
    const spot = R.diveSpot(G, defIdx, ds);
    if (!spot) return;
    const def = G.sides[defIdx], sub = R.getShip(def, 'sub'), N = G.n;
    sub.cells.forEach(([a, b]) => { if (def.map[a][b] === 2 || def.map[a][b] === 3) (def.ghost = def.ghost || []).push(a * N + b); });
    sub.cells = spot.cells; sub.h = spot.h; sub.dived = true;
    ev.push({ t: 'dive', side: defIdx, spot });
  }
  /* 連線：敗者福利。對 1-who 的海域隨機 5 格直線發動真實攻擊（不用亂數產生器，位置由艦隊配置＋局數決定，雙方各自算出相同結果） */
  function bonus(G, who, game, target) {
    const defIdx = target != null ? target : 1 - who, def = G.sides[defIdx], cells = R.bonusLine(G, def, game);
    if (!cells) return [{ t: 'bonusNone' }];
    const res = R.fire(G, def, cells), ev = [{ t: 'bonus', who, def: defIdx, cells, res }];
    checkDive(G, defIdx, cells.seed, ev);
    return ev;
  }
  /* 電腦決定這回合怎麼出手（亂數照舊版順序：先 aiSkill，再 aiNormal）。若選了攔截網，立刻架起來。不執行攻擊。 */
  function enemyPlan(G) {
    let sk = G.skillTurns.includes(G.turn) ? R.aiSkill(G, FOE, PLAYER) : null, shield = false;
    if (sk && sk.mode === 'shield') { G.sides[FOE].shield = true; shield = true; sk = null; }
    let spec;
    if (sk && sk.mode === 'hunter') spec = { mode: 'hunter', dir: 'h', r: 0, c: 0, cells: [] };
    else if (sk) spec = { mode: sk.mode, dir: sk.dir, r: sk.r, c: sk.c, cells: R.pattern(G, sk.mode, sk.dir, sk.r, sk.c) };
    else { const [r, c] = R.aiNormal(G, PLAYER); spec = { mode: null, dir: 'h', r, c, cells: [[r, c]] }; }
    return { shield, skillMode: sk ? sk.mode : null, spec };
  }
  /* 電腦出招，之後（若尚未結束）進入下一回合 */
  function enemyTurn(G) {
    if (G.phase !== 'enemy') return [];
    const p = enemyPlan(G), ev = p.shield ? [{ t: 'shield', side: FOE }] : [];
    return ev.concat(resolveAttack(G, FOE, p.spec));
  }
  function settle(G) {
    const P = G.sides[G.me], E = G.sides[1 - G.me];
    const pSub = !R.getShip(P, 'sub').sunk, eSub = !R.getShip(E, 'sub').sunk;
    const pa = R.alive(P).length, ea = R.alive(E).length;
    let o, code;
    if (pSub && !eSub) { o = 'win'; code = 'onlyMeSub'; }
    else if (!pSub && eSub) { o = 'lose'; code = 'onlyFoeSub'; }
    else if (pSub && eSub) { o = 'draw'; code = 'bothSub'; }
    else if (pa > ea) { o = 'win'; code = 'moreShips'; }
    else if (pa < ea) { o = 'lose'; code = 'fewerShips'; }
    else { o = 'draw'; code = 'equalShips'; }
    const launchers = []; if (pSub) launchers.push('me'); if (eSub) launchers.push('foe');
    return [{ t: 'settle', launchers }].concat(finish(G, o, { code, pa, ea }));
  }
  function finish(G, outcome, info) {
    G.phase = 'over'; G.result = { outcome, ...info };
    return [{ t: 'over', outcome, ...info }];
  }
  /* 與瀏覽器版 tests/golden.js 完全相同格式的狀態快照（雙方＋回合＋雷達＋聲納） */
  function snapshot(G) {
    const side = d => ({ map: d.map.map(r => r.join('')).join('/'), shield: !!d.shield, radar: d.radar.map(x => x.join(',')).join(';'), ghost: (d.ghost || []).join(','), ships: d.ships.map(s => ({ k: s.key, c: s.cells.map(x => x.join(',')).join(';'), h: s.hits, s: !!s.sunk, d: !!s.dived })).sort((a, b) => a.k < b.k ? -1 : 1) });
    return JSON.stringify({ turn: G.turn, radarUsed: !!G.radarUsed, sonar: G.sonar, player: side(G.sides[G.me]), enemy: side(G.sides[1 - G.me]) });
  }
  /* 連線對戰用：雙方狀態的指紋（固定用 host／guest 順序，兩端必須相同）。含亂數產生器的位置，所以連亂數用了幾次都對得上。 */
  function hash(G) {
    const side = d => d.map.map(r => r.join('')).join('/') + '|' + (d.shield ? 1 : 0) + '|' + (d.ghost || []).join(',') + '|' + d.ships.map(s => s.key + ':' + s.cells.map(x => x.join(',')).join(';') + ':' + s.hits + (s.sunk ? 'S' : '') + (s.dived ? 'D' : '')).sort().join('&');
    const s = [G.turn, G.first, G.actor, G.rng.a, G.rng.count, side(G.sides[0]), side(G.sides[1])].join('#');
    let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(16);
  }
  /* 重新同步：把一方的模型（雙方艦隊、回合、輪到誰、亂數位置）完整複製給另一方 */
  const serialize = G => JSON.stringify({ turn: G.turn, first: G.first, actor: G.actor, rng: { a: G.rng.a, count: G.rng.count }, sides: G.sides });
  function adopt(G, json) {
    const d = JSON.parse(json);
    G.turn = d.turn; G.first = d.first; G.actor = d.actor; G.rng.a = d.rng.a; G.rng.count = d.rng.count;
    d.sides.forEach((sd, i) => { const keep = {}; G.sides[i].ships.forEach(s => { keep[s.key] = s.name; }); sd.ships.forEach(s => { s.name = keep[s.key]; }); G.sides[i] = sd; });
  }
  C.game = { hash, serialize, adopt, bonus, checkDive, PLAYER, FOE, newGame, redeploy, sideAliases, startBattle, startTurn, skillOptions, chooseSkill, useRadar, attack, resolveAttack, enemyPlan, enemyTurn, settle, snapshot };
})();
