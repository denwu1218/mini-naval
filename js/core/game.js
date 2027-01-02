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
      camp: o.camp, cfg: camp, n: camp.n, last: camp.turns || Infinity, rules,
      fleet: camp.fleet.map(k => ({ key: k, size: NV.data.ships[k].size })),
      seed: o.seed, layoutN: o.layoutN | 0, rng: C.makeRng(), pvp: false,
      me: 0, first: 0, actor: 0,   // me＝本機是 sides 的第幾個；first＝每回合誰先出手；actor＝現在輪到誰
      turn: 1, phase: 'setup', sides: null, mode: null, dir: 'h', radarUsed: false, sonar: null, result: null,
      event: null, evLast: null, supply: [], supplyN: 0,   // 隨機事件（R7.2）；supply＝藏著的補給點
      up: o.up || null,            // 升級等級 { armor, atk, radar }（R7.3；只有單人戰役，連線與多方會清掉）
    };
    G.rng.seed(C.hashSeed(G.seed, 900));
    const enemy = R.makeSide(G, 'foe');
    G.rng.seed(C.hashSeed(G.seed, G.layoutN));
    const player = R.makeSide(G, 'player');
    G.sides = [player, enemy];
    if (camp.armor) enemy.armor = R.armorOf(enemy, camp.armor);   // 戰役 6 起：敵方艦艇每格 2 耐久（潛艇除外）
    sideAliases(G);
    return G;
  }
  /* 畫面層習慣用 S.player / S.enemy；它們只是 sides[0] / sides[1] 的別名（同一個物件，沒有複製） */
  function sideAliases(G) {
    Object.defineProperty(G, 'player', { get() { return this.sides[this.me]; }, set(v) { this.sides[this.me] = v; }, enumerable: false, configurable: true });
    Object.defineProperty(G, 'enemy', { get() { return this.sides[this.multi ? this.target : 1 - this.me]; }, set(v) { this.sides[this.multi ? this.target : 1 - this.me] = v; }, enumerable: false, configurable: true });   // 多方模式：畫面上的「敵方」是目前選的目標
  }
  /* 設定／清除升級（連線對戰開始時要清掉）；同時重算玩家方的 mod */
  function setUp(G, up) { G.up = up && up.length ? up : null; G.sides[G.me].mod = R.modOf(G, G.up); if (!G.sides[G.me].mod) delete G.sides[G.me].dmg; }
  function redeploy(G) {
    if (G.phase !== 'setup') return [];
    G.layoutN++; G.rng.seed(C.hashSeed(G.seed, G.layoutN)); G.sides[PLAYER] = R.makeSide(G, 'player');
    return [{ t: 'redeploy', layoutN: G.layoutN }];
  }
  function startBattle(G) {
    if (G.phase !== 'setup') return [];
    G.rng.seed(C.hashSeed(G.seed, 7777));
    const ev0 = G.cfg.current && !G.pvp && !G.multi ? R.currentShift(G) : [];   // 戰役 6：洋流
    return ev0.concat(startTurn(G));
  }
  function startTurn(G) {
    const ev = [];
    G.mode = null; G.actor = G.first;
    if (G.cfg.radar && !G.pvp && G.turn === R.sonarT(G) && !G.radarUsed && !G.sonar && R.okShip(G.sides[FOE], 'sub')) {
      const N = G.n, cs = R.getShip(G.sides[FOE], 'sub').cells;
      const rs = cs.map(x => x[0]), cc = cs.map(x => x[1]);
      const lo = m => Math.max(0, Math.max(...m) - 4), hi = (m, n) => Math.min(Math.min(...m), n - 5);
      const r0 = lo(rs) + G.rng.int(hi(rs, N) - lo(rs) + 1), c0 = lo(cc) + G.rng.int(hi(cc, N) - lo(cc) + 1);
      G.sonar = [r0, c0]; ev.push({ t: 'sonar', box: [r0, c0] });
    }
    ev.push(...R.eventTick(G));   // 隨機事件：倒數／結束／新事件
    ev.push(...R.repairTick(G));  // 修理艦：每回合修復一格耐久
    ev.push({ t: 'turn', turn: G.turn });
    G.phase = 'player';
    return ev;
  }
  /* 這個回合可用的技能（冷卻完畢、次數沒用完、來源艦還活著）。畫面把它們顯示在上方列。 */
  function skillOptions(G) { return R.skillOptions(G, G.me, [G.sides[1 - G.me]]); }
  /* 選技能（player 階段、不花行動）：air／hammer＝改成技能攻擊（再選一次或傳 null 取消）；hunter＝立刻自爆攻擊；shield＝展開攔截網（本回合仍可普通攻擊） */
  function chooseSkill(G, mode) {
    if (G.phase !== 'player') return [];
    if (!mode) { G.mode = null; return []; }
    if (!skillOptions(G).includes(mode)) return [];
    G.dir = 'h';
    if (mode === 'hunter') return resolveAttack(G, G.me, { mode: 'hunter', dir: 'h', r: 0, c: 0, cells: [] });
    if (mode === 'shield') {
      G.sides[G.me].shield = true; R.useSkill(G, G.me, 'shield'); G.mode = null;
      return [{ t: 'shield', side: G.me }];
    }
    G.mode = mode;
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
  /* 單人戰役（camp.nuke）的核彈：沿用多方模式規則——自己的第 nukeAt 次行動起、核子潛艇還活著、整場一次、5×5、不管耐久全部炸毀，不會被攔截，也不受濃霧影響 */
  const nukeReady = (G, who) => { const s = G.sides[who]; return !!(!R.rainNow(G) && G.cfg.nuke && !G.pvp && !G.multi && !s.nukeUsed && R.okShip(s, 'sub') && R.turnIdx(G, who) >= G.rules.multi.nukeAt); };
  const nukeCells = (G, r, c) => R.pattern(G, 'nuke', 'h', r, c);
  function attack(G, r, c) {
    if (G.phase !== 'player') return [];
    if (G.mode === 'nuke') {
      if (!nukeReady(G, G.me)) return [{ t: 'refused', why: 'noNuke' }];
      return resolveAttack(G, G.me, { mode: 'nuke', dir: 'h', r, c, cells: nukeCells(G, r, c) });
    }
    const mode = G.mode, dir = G.dir, cells = R.pattern(G, mode, dir, r, c, G.me), di = 1 - G.me;
    if (!mode && R.fogged(G, di, r, c)) return [{ t: 'refused', why: 'fog' }];
    const fresh = cells.filter(([a, b]) => (!G.sides[di].map[a][b] || G.sides[di].map[a][b] === 3) && !R.fogged(G, di, a, b));   // 3＝受損格，還能再打
    if (!mode && !fresh.length) return [{ t: 'refused', why: 'attacked' }];
    if (mode && !fresh.length) return [{ t: 'refused', why: 'area' }];
    return resolveAttack(G, G.me, { mode, dir, r, c, cells });
  }
  function resolveAttack(G, who, spec) {
    const ev = [], N = G.n;
    const defIdx = spec.target != null ? spec.target : 1 - who, def = G.sides[defIdx];   // 多方模式由指令指定目標
    G.phase = 'anim';
    const mode = spec.mode, F = spec.roll || null;
    // 風暴：普通攻擊隨機偏移上／下／左／右一格（偏到場外就留在原格；可以偏到已經打過的格子）。技能不偏移
    let drift = null;
    if (!mode && G.event && G.event.kind === 'storm') {
      const di = F && F.dr != null ? F.dr | 0 : G.rng.int(4), d = [[-1, 0], [1, 0], [0, -1], [0, 1]][di];
      const r2 = spec.r + d[0], c2 = spec.c + d[1], moved = r2 >= 0 && r2 < N && c2 >= 0 && c2 < N;
      drift = { di, from: [spec.r, spec.c], moved };
      if (moved) { spec.r = r2; spec.c = c2; spec.cells = [[r2, c2]]; }
    }
    const rain = !mode && R.rainNow(G);   // 暴風雨：普通攻擊無效（回合照樣用掉）
    if (rain) spec.cells = [];
    if (mode !== 'hunter' && mode !== 'nuke') spec.cells = spec.cells.filter(([a, b]) => !R.fogged(G, defIdx, a, b));   // 濃霧：霧裡的格子攻擊無效
    let target = null;
    if (mode === 'hunter') {
      const t = R.suicideTargets(def); target = (F && F.tk && t.find(x => x.key === F.tk)) || t[G.rng.int(t.length)];
      const mid = target.cells[Math.floor(target.cells.length / 2)];
      const seen = new Set(), all = [];
      [...target.cells, ...R.pattern(G, 'air', 'h', mid[0], mid[1])].forEach(([a, b]) => { if (!seen.has(a * N + b)) { seen.add(a * N + b); all.push([a, b]); } });
      spec.r = mid[0]; spec.c = mid[1]; spec.cells = all.filter(([a, b]) => (!def.map[a][b] || def.map[a][b] === 3) && !R.fogged(G, defIdx, a, b));
    }
    const blocked = mode === 'nuke' ? false : F && 'b' in F ? !!F.b : R.shieldBlocks(G, defIdx, mode);
    const ds = F && F.ds != null ? F.ds | 0 : (G.rng.next() * 2147483647) | 0;
    const off = F && F.bo ? F.bo : [G.rng.int(2), G.rng.int(2)];
    let blast = null;
    if (blocked && mode === 'hunter') {
      const mid = target.cells[Math.floor(target.cells.length / 2)];
      const r0 = Math.max(0, Math.min(N - 2, mid[0] - off[0])), c0 = Math.max(0, Math.min(N - 2, mid[1] - off[1]));
      blast = [[r0, c0], [r0, c0 + 1], [r0 + 1, c0], [r0 + 1, c0 + 1]].filter(([a, b]) => (!def.map[a][b] || def.map[a][b] === 3) && !R.fogged(G, defIdx, a, b));
      spec.cells = blast;
    }
    let res = { hit: 0, miss: 0, sunk: [], shot: [] };
    // 傷害：普通攻擊 1；必殺技＝同一格打中 2 次；升級「強力攻擊」：普通攻擊約 1/5 機率變成 2 次（只有單人戰役玩家方）
    const pm = G.sides[who].mod, power = !mode && pm && pm.power ? (F && 'pw' in F ? !!F.pw : G.rng.next() < pm.power) : false, dmg = mode === 'nuke' ? 99 : mode || power ? 2 : 1;
    if (blocked) { if (blast) res = R.fire(G, def, blast, dmg); }
    else res = R.fire(G, def, spec.cells, dmg);
    if (power) res.power = true;
    ev.push({ t: 'attack', who, def: defIdx, mode, dir: spec.dir, r: spec.r, c: spec.c, cells: spec.cells, blocked, blast, target: target && target.key, res, drift, rain, roll: { pw: power, tk: target ? target.key : null, b: blocked, bo: off, ds, dr: drift ? drift.di : null } });
    if (mode === 'nuke') G.sides[who].nukeUsed = true; else if (mode) R.useSkill(G, who, mode);   // 技能用掉一次，進入冷卻；核彈整場一次
    checkDive(G, defIdx, ds, ev);
    ev.push(...R.claimSupply(G, who, defIdx, blocked ? (blast || []) : spec.cells));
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
    if (nukeReady(G, FOE) && G.rng.next() < 0.3) {   // 電腦的核彈：挑「機率密度」總和最高的 5×5（同多方模式）
      const P = G.sides[PLAYER], N = G.n, v0 = Object.create(G); v0.sides = G.sides.slice(); v0.sides[PLAYER] = { ...P, map: P.map.map(r => r.map(v => v === 3 ? 0 : v)) };
      const { D } = R.density(v0, v0.sides[PLAYER]); let best = null;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const s = nukeCells(G, r, c).reduce((t, [a, b]) => t + (P.map[a][b] === 2 || P.map[a][b] === 1 ? 0 : D[a][b]), 0); if (!best || s > best.s) best = { s, r, c }; }
      return { shield: false, skillMode: 'nuke', spec: { mode: 'nuke', dir: 'h', r: best.r, c: best.c, cells: nukeCells(G, best.r, best.c) } };
    }
    const avail = R.skillOptions(G, FOE, [G.sides[PLAYER]]);
    let sk = avail.length && G.rng.next() < G.rules.aiSkillUse ? R.aiSkill(G, FOE, PLAYER, avail) : null, shield = false;
    if (sk && sk.mode === 'shield') { G.sides[FOE].shield = true; R.useSkill(G, FOE, 'shield'); shield = true; sk = null; }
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
  const skStr = d => Object.keys(d.sk || {}).map(k => d.sk[k].n + '.' + d.sk[k].at).join(',');
  function hash(G) {
    const side = d => d.map.map(r => r.join('')).join('/') + '|' + (d.shield ? 1 : 0) + '|' + skStr(d) + '|' + (d.ghost || []).join(',') + '|' + d.ships.map(s => s.key + ':' + s.cells.map(x => x.join(',')).join(';') + ':' + s.hits + (s.sunk ? 'S' : '') + (s.dived ? 'D' : '')).sort().join('&');
    const s = [G.turn, G.first, G.actor, G.rng.a, G.rng.count, R.evStr(G), G.evLast, side(G.sides[0]), side(G.sides[1])].join('#');
    let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(16);
  }
  /* 重新同步：把一方的模型（雙方艦隊、回合、輪到誰、亂數位置）完整複製給另一方 */
  const serialize = G => JSON.stringify({ turn: G.turn, first: G.first, actor: G.actor, rng: { a: G.rng.a, count: G.rng.count }, event: G.event, evLast: G.evLast, supply: G.supply || [], supplyN: G.supplyN | 0, sides: G.sides });
  function adopt(G, json) {
    const d = JSON.parse(json);
    G.turn = d.turn; G.first = d.first; G.actor = d.actor; G.rng.a = d.rng.a; G.rng.count = d.rng.count; G.event = d.event || null; G.evLast = d.evLast || null; G.supply = d.supply || []; G.supplyN = d.supplyN | 0;
    d.sides.forEach((sd, i) => { const keep = {}; G.sides[i].ships.forEach(s => { keep[s.key] = s.name; }); sd.ships.forEach(s => { s.name = keep[s.key]; }); G.sides[i] = sd; });
  }
  C.game = { nukeReady, setUp, skStr, hash, serialize, adopt, bonus, checkDive, PLAYER, FOE, newGame, redeploy, sideAliases, startBattle, startTurn, skillOptions, chooseSkill, useRadar, attack, resolveAttack, enemyPlan, enemyTurn, settle, snapshot };
})();
