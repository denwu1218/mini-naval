/* core/multi.js — 多方／無回合限制模式（淘汰制）。不碰畫面。
   和 1v1 經典戰役共用同一套命中、攔截、潛航規則（rules.js、game.js 的 resolveAttack），差別在：
   · 有 N 個陣營（sides），分成隊伍（teams）；每方各有自己的艦隊與棋盤。
   · 每格耐久 2（G.cellHp）：第一下變色（map 值 3＝受損），第二下才算命中。舊 1v1 戰役仍是耐久 1。
   · 沒有回合上限：全隊艦艇被打光的陣營淘汰；只剩一隊還有人活著就獲勝。行動數超過上限則比存活艦艇。
   · 出手順序是「隊伍交錯」：2v2 → A1, B1, A2, B2, …；淘汰者自動跳過。
   · 必殺技／攔截網用冷卻制（data/skills.js 的 first／cd／max；回合＝該陣營自己的第幾次行動）。
   · 一次性核彈：自己的第 25 次行動起、核子潛艇還活著、整場只能用一次；可選任一敵人、5×5 範圍、不會被攔截。
   · 最後一擊：盟友被淘汰的當下，每位還活著的盟友立刻對「隨機一個敵人」發動一次遠距攻擊（隨機 5 格直線，打不出 5 格就 4 格）。
   · 敗者福利（連戰時用）：上一局輸的陣營在下一局開打前，對勝方各打一次隨機 5 格直線（bonusStrike）。
   · 沒有雷達／聲納；盟友的艦隊位置可見（畫面層決定怎麼顯示）。
   用法：G = NV.core.multi.newGame({ camp, seed, teams:[0,0,1,1], kinds:['human','ai','ai','ai'] }) → 輪到誰看 G.actor →
         人類：multi.act(G, who, {target, mode, dir, r, c})；電腦：multi.act(G, who, multi.aiPlan(G, who))。每個命令回傳事件陣列。 */
(function () {
  const C = NV.core, R = C.rules, M = {};
  const fresh = v => !v || v === 3;

  function interleave(teams) {
    const by = {}; teams.forEach((t, i) => (by[t] = by[t] || []).push(i));
    const ks = Object.keys(by).sort((a, b) => a - b), out = [];
    for (let k = 0; out.length < teams.length; k++) ks.forEach(t => { if (by[t][k] != null) out.push(by[t][k]); });
    return out;
  }
  M.newGame = function (o) {
    const camp = NV.data.campaigns[o.camp], rules = NV.data.rules, teams = o.teams || [0, 1];
    const G = {
      up: null, camp: o.camp, cfg: camp, n: camp.n, rules, multi: true, cellHp: rules.multi.cellHp,
      fleet: camp.fleet.map(k => ({ key: k, size: NV.data.ships[k].size })),
      seed: o.seed, rng: C.makeRng(), pvp: false, me: o.me | 0, first: 0, layoutN: 0,
      teams: teams.slice(), kinds: o.kinds || teams.map((_, i) => i === 0 ? 'human' : 'ai'),
      order: interleave(teams), turn: 1, actions: 0, event: null, evLast: null, supply: [], supplyN: 0, phase: 'play', mode: null, dir: 'h', result: null, sides: [],
    };
    teams.forEach((t, i) => G.sides.push(initSide(G, i, 900 + i)));
    G.rng.seed(C.hashSeed(G.seed, 7777));
    G.actor = G.order[0]; G.pos = 0; G.phase = 'setup';
    G.target = M.enemiesOf(G, G.me)[0];
    C.game.sideAliases(G);
    return G;
  };
  function initSide(G, i, salt) {
    G.rng.seed(C.hashSeed(G.seed, salt));
    const sd = R.makeSide(G, 'side' + i); sd.team = G.teams[i]; sd.kind = G.kinds[i]; sd.acts = 0; sd.nukeUsed = false; sd.eliminated = false; sd.lastAttacker = null;
    return sd;
  }
  /* 開戰前重新配置我方艦隊（第 k 次配置由種子與 k 決定） */
  M.redeploy = G => {
    if (G.phase !== 'setup') return [];
    G.layoutN++; G.sides[G.me] = initSide(G, G.me, G.layoutN * 1000 + 17);
    return [{ t: 'redeploy', layoutN: G.layoutN }];
  };
  /* 按下「開始戰鬥」：戰鬥亂數流從種子重新開始 */
  M.start = G => { if (G.phase !== 'setup') return []; G.rng.seed(C.hashSeed(G.seed, 7777)); G.phase = 'play'; return [{ t: 'next', actor: G.actor, turn: G.turn }]; };
  M.alive = G => G.sides.map((s, i) => i).filter(i => !G.sides[i].eliminated);
  M.enemiesOf = (G, who) => M.alive(G).filter(i => G.sides[i].team !== G.sides[who].team);
  /* 這一次行動可以用的必殺技／攔截網（冷卻完畢、次數沒用完、來源艦還活著；獵殺要至少一位敵人有可自爆攻擊的目標） */
  M.skillOptions = (G, who) => R.skillOptions(G, who, M.enemiesOf(G, who).map(i => G.sides[i]));
  M.deployShield = (G, who) => {
    if (G.result || G.actor !== who || !M.skillOptions(G, who).includes('shield')) return [];
    G.sides[who].shield = true; R.useSkill(G, who, 'shield'); return [{ t: 'shield', side: who }];
  };
  /* 命令檢查：回傳 null＝合法，否則是原因代碼 */
  M.validate = (G, who, cmd) => {
    if (G.result) return 'over';
    if (G.actor !== who) return 'notYourTurn';
    const def = G.sides[cmd.target];
    if (!def || def.eliminated || def.team === G.sides[who].team) return 'badTarget';
    if (cmd.nuke) return !M.nukeReady(G, who) ? 'noNuke' : (cmd.r | 0) === cmd.r && (cmd.c | 0) === cmd.c && cmd.r >= 0 && cmd.c >= 0 && cmd.r < G.n && cmd.c < G.n ? null : 'badCell';
    const mode = cmd.mode || null;
    if (mode && !M.skillOptions(G, who).includes(mode)) return 'noSkill';
    if (mode === 'hunter') return R.suicideTargets(def).length ? null : 'noTarget';
    const cells = R.pattern(G, mode, cmd.dir || 'h', cmd.r, cmd.c);
    if (!cells.length || (cmd.r | 0) !== cmd.r || (cmd.c | 0) !== cmd.c) return 'badCell';
    if (cells.some(([a, b]) => fresh(def.map[a][b]) && !R.fogged(G, cmd.target, a, b))) return null;
    return cells.some(([a, b]) => fresh(def.map[a][b])) ? 'fog' : 'attacked';
  };
  /* 一次性核彈：自己的第 25 次行動起、核子潛艇還活著、還沒用過 */
  M.nukeReady = (G, who) => { const s = G.sides[who]; return !s.eliminated && !s.nukeUsed && s.acts + 1 >= G.rules.multi.nukeAt && R.okShip(s, 'sub'); };
  function nukeCells(G, r, c) { const o = []; for (let a = r - 2; a <= r + 2; a++) for (let b = c - 2; b <= c + 2; b++) if (a >= 0 && b >= 0 && a < G.n && b < G.n) o.push([a, b]); return o; }
  M.act = (G, who, cmd) => {
    const bad = M.validate(G, who, cmd);
    if (bad) return [{ t: 'refused', why: bad }];
    if (cmd.nuke) {
      const def = G.sides[cmd.target], cells = nukeCells(G, cmd.r, cmd.c);
      G.sides[who].nukeUsed = true; def.lastAttacker = who; G.sides[cmd.target].lastAttacker = who;
      const keep = G.cellHp; G.cellHp = 1;            // 核爆不看耐久：範圍內的艦艇格全部直接炸毀
      const res = R.fire(G, def, cells, 99); G.cellHp = keep;
      const ev = [{ t: 'nuke', who, def: cmd.target, r: cmd.r, c: cmd.c, cells, res }];
      C.game.checkDive(G, cmd.target, (G.rng.next() * 2147483647) | 0, ev);
      return ev.concat(M.after(G, who));
    }
    const mode = cmd.mode || null, dir = cmd.dir || 'h';
    const spec = mode === 'hunter' ? { mode, dir: 'h', r: 0, c: 0, cells: [], target: cmd.target }
      : { mode, dir, r: cmd.r, c: cmd.c, cells: R.pattern(G, mode, dir, cmd.r, cmd.c), target: cmd.target };
    if (mode !== 'hunter') spec.cells = spec.cells.filter(([a, b]) => fresh(G.sides[cmd.target].map[a][b]));
    G.sides[cmd.target].lastAttacker = who;
    return C.game.resolveAttack(G, who, spec);
  };
  /* 攻擊結算後（由 game.js 的 resolveAttack 呼叫）：淘汰、勝負、換下一位 */
  M.after = (G, who) => {
    const ev = [];
    G.sides[who].acts++; G.actions++;
    // 淘汰判定＋最後一擊：被淘汰者的每位存活盟友立刻出一次遠距攻擊；最後一擊也可能再淘汰別人（連鎖）
    const queue = [];
    const sweep = () => G.sides.forEach((s, i) => { if (!s.eliminated && !R.alive(s).length) { s.eliminated = true; ev.push({ t: 'eliminated', side: i }); queue.push(i); } });
    sweep();
    while (queue.length) {
      const e = queue.shift();
      for (const a of M.alive(G)) {
        if (G.sides[a].team !== G.sides[e].team) continue;
        if (new Set(M.alive(G).map(i => G.sides[i].team)).size <= 1) break;   // 已經分出勝負就不必再打
        ev.push(...M.lastStrike(G, a, e)); sweep();
      }
    }
    const teamsAlive = [...new Set(M.alive(G).map(i => G.sides[i].team))];
    if (teamsAlive.length <= 1) {
      return ev.concat(finish(G, teamsAlive.length ? { winTeam: teamsAlive[0], code: 'lastStanding' } : { winTeam: null, code: 'allWiped' }));
    }
    if (G.actions >= G.rules.multi.actionCap) {
      const score = t => M.alive(G).filter(i => G.sides[i].team === t).reduce((a, i) => a + R.alive(G.sides[i]).length, 0);
      const sc = teamsAlive.map(t => [t, score(t)]).sort((a, b) => b[1] - a[1]);
      const tie = sc[0][1] === sc[1][1];
      return ev.concat(finish(G, { winTeam: tie ? null : sc[0][0], code: 'actionCap', scores: sc }));
    }
    // 下一位（跳過淘汰者）；繞回順序起點就是新的一輪
    let pos = G.pos; const evTick = [];
    for (let k = 0; k < G.order.length; k++) {
      pos = (pos + 1) % G.order.length;
      if (pos === 0) { G.turn++; evTick.push(...R.eventTick(G)); }   // 新的一輪：事件倒數／結束／新事件
      if (!G.sides[G.order[pos]].eliminated) break;
    }
    G.pos = pos; G.actor = G.order[pos]; G.mode = null; G.phase = 'play';
    ev.push(...evTick, { t: 'next', actor: G.actor, turn: G.turn });
    return ev;
  };
  /* 最後一擊：from 淘汰後，盟友 who 對隨機一個敵人發動一次遠距攻擊（隨機 5 格直線、都還沒點過；沒有就 4 格） */
  M.lastStrike = (G, who, from) => {
    const en = M.enemiesOf(G, who); if (!en.length) return [];
    const tgt = en[G.rng.int(en.length)], def = G.sides[tgt], N = G.n;
    const pick = len => {
      const lines = [];
      for (let r = 0; r < N; r++) for (let c = 0; c <= N - len; c++) lines.push([...Array(len).keys()].map(k => [r, c + k]));
      for (let c = 0; c < N; c++) for (let r = 0; r <= N - len; r++) lines.push([...Array(len).keys()].map(k => [r + k, c]));
      const ok = lines.filter(cs => cs.every(([a, b]) => !def.map[a][b]));
      return ok.length ? ok[G.rng.int(ok.length)] : null;
    };
    const cells = pick(5) || pick(4);
    if (!cells) return [{ t: 'lastStrikeNone', who, from, def: tgt }];
    const res = R.fire(G, def, cells), ev = [{ t: 'lastStrike', who, from, def: tgt, cells, res }];
    C.game.checkDive(G, tgt, (G.rng.next() * 2147483647) | 0, ev);
    return ev;
  };
  /* 敗者福利（連戰用）：輸的陣營在新的一局開打前，各對一位勝方打一次隨機 5 格直線。losers/winners 是 side 編號陣列。 */
  M.bonusStrike = (G, losers, winners, game) => {
    const ev = [];
    losers.forEach((l, k) => { const w = winners[k % winners.length]; ev.push(...C.game.bonus(G, l, game * 100 + l, w)); });
    return ev;
  };
  function finish(G, info) {
    G.phase = 'over'; G.result = info;
    return [{ t: 'over', ...info }];
  }
  /* 電腦：目標＝剛打過我的敵人，否則剩餘艦艇最少的敵人；格子用機率密度（受損格優先補刀）；必殺技回合由 aiSkill 決定 */
  M.aiPlan = (G, who) => {
    const en = M.enemiesOf(G, who), me = G.sides[who];
    let tgt = me.lastAttacker != null && en.includes(me.lastAttacker) ? me.lastAttacker : null;
    if (tgt == null) { const m = Math.min(...en.map(i => R.alive(G.sides[i]).length)); const pool = en.filter(i => R.alive(G.sides[i]).length === m); tgt = pool[G.rng.int(pool.length)]; }
    const def = G.sides[tgt], N = G.n;
    if (M.nukeReady(G, who) && G.rng.next() < 0.3) {   // 核彈：挑「機率密度」總和最高的 5×5
      const v0 = Object.create(G); v0.sides = G.sides.slice(); v0.sides[tgt] = { ...def, map: def.map.map(r => r.map(v => v === 3 ? 0 : v)) };
      const { D } = R.density(v0, v0.sides[tgt]); let best = null;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const s = nukeCells(G, r, c).reduce((t, [a, b]) => t + (def.map[a][b] === 2 || def.map[a][b] === 1 ? 0 : D[a][b]), 0); if (!best || s > best.s) best = { s, r, c }; }
      return { target: tgt, nuke: true, r: best.r, c: best.c };
    }
    // 讓舊的 AI 函式看到「受損格＝還沒打」的盤面
    const view = Object.create(G); view.sides = G.sides.slice(); view.sides[tgt] = { ...def, map: def.map.map(r => r.map(v => v === 3 ? 0 : v)) };
    const avail = M.skillOptions(G, who);
    if (avail.length && G.rng.next() < G.rules.aiSkillUse) {
      const sk = R.aiSkill(view, who, tgt, avail);
      if (sk && sk.mode === 'shield') return { shield: true, ...M.aiPlan2(G, who, view, tgt) };
      if (sk && sk.mode === 'hunter') return { target: tgt, mode: 'hunter' };
      if (sk) return { target: tgt, mode: sk.mode, dir: sk.dir, r: sk.r, c: sk.c };
    }
    return M.aiPlan2(G, who, view, tgt);
  };
  M.aiPlan2 = (G, who, view, tgt) => {
    const def = G.sides[tgt], dmg = [];
    for (let r = 0; r < G.n; r++) for (let c = 0; c < G.n; c++) if (def.map[r][c] === 3 && R.shipAt(def, r, c) && !R.shipAt(def, r, c).s.sunk && !R.fogged(G, tgt, r, c)) dmg.push([r, c]);
    if (dmg.length && G.rng.next() < 0.7) { const [r, c] = dmg[G.rng.int(dmg.length)]; return { target: tgt, r, c }; }
    const [r, c] = R.aiNormal(view, tgt);
    return { target: tgt, r, c };
  };
  /* 電腦整個行動（含攔截網）：回傳事件 */
  M.aiAct = (G, who) => {
    const p = M.aiPlan(G, who), ev = [];
    if (p.shield) { ev.push(...M.deployShield(G, who)); delete p.shield; }
    if (!p.nuke && M.validate(G, who, p) === 'fog') {   // 技能範圍全在霧裡：改打普通攻擊
      const def = G.sides[p.target], view = Object.create(G); view.sides = G.sides.slice(); view.sides[p.target] = { ...def, map: def.map.map(r => r.map(v => v === 3 ? 0 : v)) };
      Object.assign(p, M.aiPlan2(G, who, view, p.target)); delete p.mode; delete p.dir;
    }
    return ev.concat(M.act(G, who, p));
  };
  M.hash = G => {
    const side = d => d.map.map(r => r.join('')).join('/') + '|' + (d.shield ? 1 : 0) + '|' + C.game.skStr(d) + '|' + (d.eliminated ? 1 : 0) + '|' + (d.ghost || []).join(',') + '|' + d.ships.map(s => s.key + ':' + s.cells.map(x => x.join(',')).join(';') + ':' + s.hits + (s.sunk ? 'S' : '') + (s.dived ? 'D' : '')).sort().join('&');
    const s = [G.turn, G.actor, G.actions, G.sides.map(s => (s.nukeUsed ? 1 : 0) + ':' + s.acts).join(), G.rng.a, G.rng.count, R.evStr(G), G.evLast, ...G.sides.map(side)].join('#');
    let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(16);
  };
  C.multi = M;
})();
