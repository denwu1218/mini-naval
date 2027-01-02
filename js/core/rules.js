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
  /* 技能冷卻（R7.1）：side.sk[key] = { n: 已用次數, at: 下一次可用的回合 }。回合＝這一方自己的第幾次行動（單機＝G.turn；多方＝acts+1）。 */
  const newSk = () => { const o = {}; for (const [k, d] of Object.entries(NV.data.skills)) o[k] = { n: 0, at: d.first }; return o; };
  /* 升級（R7.3）：只有單人戰役的玩家方有 side.mod＝{ max:{技能:+n}, cd:n, hp:{艦艇:每格耐久}, blocks:n, sonar:n }；up＝{armor,atk,radar} 等級 */
  function modOf(G, up) {
    const U = NV.data.upgrades;
    if (!up || !up.length || !U || !U.on || G.pvp || G.multi) return null;
    const m = { max: {}, cd: 0, hp: {}, blocks: 0, sonar: 0, power: 0, airPlus: false, hammerPlus: false, icptAir: 0, icptNormal: 0, see: false, phantom: 0 };
    for (const it of U.items) {
      if (!up.includes(it.id)) continue;
      Object.assign(m.hp, it.hp || {});
      for (const [k, n] of Object.entries(it.max || {})) m.max[k] = (m.max[k] || 0) + n;
      m.cd += it.cd || 0; m.blocks += it.blocks || 0; m.sonar += it.sonar || 0; m.phantom += it.phantom || 0;
      m.power = Math.max(m.power, it.power || 0); m.icptAir += it.icptAir || 0; m.icptNormal += it.icptNormal || 0;
      m.airPlus = m.airPlus || !!it.airPlus; m.hammerPlus = m.hammerPlus || !!it.hammerPlus; m.see = m.see || !!it.see;
    }
    return m;
  }
  /* 敵方裝甲：艦隊每艘（潛艇除外，潛航機制）每格耐久 hp；camp.armor 可以是數字（預設 2） */
  function armorOf(side, hp) { const a = {}; side.ships.forEach(s => { if (s.key !== 'sub') a[s.key] = hp === true ? 2 : hp; }); return a; }
  const skMax = (side, k) => NV.data.skills[k].max + ((side.mod && side.mod.max[k]) || 0);
  const skCd = (side, k) => Math.max(NV.data.skills[k].cd ? 1 : 0, NV.data.skills[k].cd + ((side.mod && NV.data.skills[k].cd && side.mod.cd) || 0));
  /* 偵查艦（戰役 6 起）：艦隊裡有偵查艦的話，它活著，雷達強化（輔助雷達／超聲波）才有效；沉了本場失效 */
  const scoutOk = G => { const me = G.sides[G.me]; return !G.fleet.some(f => f.key === 'scout') || !!(getShip(me, 'scout') && !getShip(me, 'scout').sunk); };
  const sonarT = G => G.rules.sonarTurn + ((G.sides[G.me].mod && scoutOk(G) ? G.sides[G.me].mod.sonar : 0) || 0);
  const radarN = G => G.rules.radarBlocks + ((G.sides[G.me].mod && scoutOk(G) ? G.sides[G.me].mod.blocks : 0) || 0);
  const rainNow = G => !!(G.event && G.event.kind === 'rain');   // 暴風雨：必殺技、核彈不能用，普通攻擊無效
  const makeSide = (G, id) => ({ id, ships: placeFleet(G), map: Array.from({ length: G.n }, () => Array(G.n).fill(0)), shield: false, radar: [], ghost: [], sk: newSk(), mod: id === 'player' ? modOf(G, G.up) : null });
  const turnIdx = (G, who) => G.multi ? G.sides[who].acts + 1 : G.turn;
  /* 這一回合 who 可以用的技能（艦艇還活著、次數沒用完、冷卻完畢；獵殺還要對方有可自爆攻擊的目標；攔截網已展開就不再出現） */
  function skillOptions(G, who, foes) {
    const side = G.sides[who], t = turnIdx(G, who), out = [];
    if (rainNow(G)) return out;
    for (const [k, d] of Object.entries(NV.data.skills)) {
      const st = side.sk && side.sk[k];
      if (!st || !okShip(side, d.ship) || st.n >= skMax(side, k) || t < st.at) continue;
      if (k === 'shield' && side.shield) continue;
      if (k === 'hunter' && !foes.some(f => suicideTargets(f).length)) continue;
      out.push(k);
    }
    return out;
  }
  /* 用掉一次技能：次數＋1，下次可用回合＝這回合＋冷卻 */
  function useSkill(G, who, key) {
    const st = G.sides[who].sk[key], d = NV.data.skills[key];
    if (!st || !d) return;
    st.n++; st.at = turnIdx(G, who) + skCd(G.sides[who], key);
  }
  /* 補給等效果用：把某技能的冷卻縮短 k 回合（不會早於現在；回傳有沒有真的縮短） */
  function trimCooldown(G, who, key, k) {
    const st = G.sides[who].sk[key], t = turnIdx(G, who);
    if (!st || st.n >= skMax(G.sides[who], key) || st.at <= t) return false;
    st.at = Math.max(t, st.at - k); return true;
  }

  function radarBlocks(G, side) {
    const N = G.n, tops = [], di = G.sides.indexOf(side);
    for (let r = 0; r < N - 1; r++) for (let c = 0; c < N - 1; c++) tops.push([r, c]);
    for (let i = tops.length - 1; i > 0; i--) { const j = G.rng.int(i + 1); [tops[i], tops[j]] = [tops[j], tops[i]]; }
    const used = new Set(), out = [];
    for (const [r, c] of tops) {
      const cs = [[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]];
      if (cs.some(([a, b]) => used.has(a * N + b) || fogged(G, di, a, b)) || cs.every(([a, b]) => side.map[a][b])) continue;
      cs.forEach(([a, b]) => used.add(a * N + b)); out.push(cs);
      if (out.length === radarN(G)) break;
    }
    return out;
  }
  /* ---- 隨機事件（R7.2）：G.event = { kind, left, fog? } ；G.evLast＝上一個事件種類 ----
     事件由「種子＋回合」決定（不碰 G.rng），連線時雙方算出一樣的結果；效果對雙方對稱。 */
  const evStr = G => (G.event ? G.event.kind + ':' + G.event.left + ':' + JSON.stringify(G.event.fog || '') : '-') + '|' + (G.supply || []).map(x => x.id + '@' + x.def + ',' + x.r + ',' + x.c).join(';');
  /* 濃霧：某一方棋盤上的這一格被霧遮住（不能攻擊、雷達看不到）。如果霧外面已經沒有可打的格子，霧自動失效，避免卡死 */
  function fogged(G, defIdx, r, c) {
    const e = G.event;
    if (!e || e.kind !== 'fog' || !e.fog || !e.fog[defIdx]) return false;
    const [r0, c0] = e.fog[defIdx], z = e.size, inBox = (a, b) => a >= r0 && a < r0 + z && b >= c0 && b < c0 + z;
    if (!inBox(r, c)) return false;
    const map = G.sides[defIdx].map;
    for (let a = 0; a < G.n; a++) for (let b = 0; b < G.n; b++) if ((!map[a][b] || map[a][b] === 3) && !inBox(a, b)) return true;
    return false;
  }
  /* 每個回合開頭呼叫一次：進行中的事件倒數／結束；沒有事件時依機率抽一個。回傳事件陣列（eventStart／eventEnd） */
  function eventTick(G) {
    const E = NV.data.events, ev = [];
    if (!E || !E.on || !(G.multi || G.pvp || (G.cfg && G.cfg.events))) return ev;   // 單人戰役只有標了 events 的關卡才有事件
    if (G.event) { if (--G.event.left <= 0) { ev.push({ t: 'eventEnd', kind: G.event.kind }); G.event = null; } return ev; }
    if (G.turn < E.start) return ev;
    const rnd = C.mulberry(C.hashSeed(G.seed, 5000 + G.turn));
    if (rnd() >= E.chance) return ev;
    const pool = Array.isArray(G.cfg && G.cfg.events) && !G.multi && !G.pvp ? G.cfg.events : Object.keys(E.kinds).filter(k => !E.kinds[k].only);   // 戰役可以自訂事件池；標 only 的事件（暴風雨）只在指定的關卡出現
    const kinds = pool.filter(k => k !== G.evLast), kind = kinds[Math.floor(rnd() * kinds.length)], d = E.kinds[kind];
    const dur = d.dur[0] + Math.floor(rnd() * (d.dur[1] - d.dur[0] + 1));
    G.evLast = kind;
    if (kind === 'supply') {   // 瞬間事件：雙方海域各藏 1～2 個補給點（看不見；誰先打中對方海域上的點，誰得到補給，一直留到被挖走）
      G.supply = G.supply || []; G.supplyN = G.supplyN | 0;
      const counts = [];
      G.sides.forEach((sd, i) => {
        if (sd.eliminated) { counts.push(0); return; }
        const n = 1 + Math.floor(rnd() * 2), free = [];
        for (let r = 0; r < G.n; r++) for (let c = 0; c < G.n; c++) if (!sd.map[r][c] && !G.supply.some(x => x.def === i && x.r === r && x.c === c)) free.push([r, c]);
        let put = 0;
        for (let k = 0; k < n && free.length; k++) { const [r, c] = free.splice(Math.floor(rnd() * free.length), 1)[0]; G.supply.push({ id: ++G.supplyN, def: i, r, c }); put++; }
        counts.push(put);
      });
      ev.push({ t: 'eventStart', kind, dur: 0, counts });
      return ev;
    }
    G.event = { kind, left: dur, dur };
    if (kind === 'fog') {
      G.event.size = d.size; G.event.fog = {};
      G.sides.forEach((sd, i) => { G.event.fog[i] = [Math.floor(rnd() * (G.n - d.size + 1)), Math.floor(rnd() * (G.n - d.size + 1))]; });
    }
    ev.push({ t: 'eventStart', kind, dur, fog: G.event.fog || null });
    return ev;
  }

  /* 補給：攻擊結算後呼叫。cells＝這次真的打到的格子；挖到對方海域上的補給點，攻擊者得到補給（隨機：冷卻縮短／維修；維修但沒有可修的就改冷卻縮短）。
     結果由「種子＋補給編號」決定（不碰 G.rng），連線雙方一致。 */
  function repairUnits(G, sd) {
    const u = [];
    sd.ships.forEach(s => {
      if (s.sunk) return;
      if (s.dived) { if (s.hits > 0) u.push({ k: 'sub', s }); return; }
      s.cells.forEach(([r, c]) => { const v = sd.map[r][c]; if (v === 2 || v === 3) u.push({ k: v === 2 ? 'dead' : 'hurt', s, r, c }); });
    });
    return u;
  }
  function applyRepair(G, sd, u) {
    const N = G.n;
    if (u.k === 'sub') {   // 潛航中的潛艇：恢復成未受傷、未潛航（舊的受損記號清除）
      u.s.hits = 0; u.s.dived = false;
      sd.ghost = (sd.ghost || []).filter(k => { const r = Math.floor(k / N), c = k % N; if (sd.map[r][c] === 2 || sd.map[r][c] === 3) sd.map[r][c] = 0; return false; });
      return [u.s.cells[0][0], u.s.cells[0][1]];
    }
    const { r, c, s } = u, k = r * N + c, hp = (sd.armor && sd.armor[s.key]) || (sd.mod && sd.mod.hp[s.key]) || (G.cellHp === 2 ? 2 : 1);
    sd.dmg = sd.dmg || {};
    if (u.k === 'dead') { s.hits--; if (hp > 1) { sd.map[r][c] = 3; sd.dmg[k] = hp - 1; } else { sd.map[r][c] = 0; delete sd.dmg[k]; } }
    else { const d = sd.dmg[k] === undefined ? 0 : sd.dmg[k] - 1; if (d <= 0) { sd.map[r][c] = 0; delete sd.dmg[k]; } else sd.dmg[k] = d; }
    return [r, c];
  }
  function claimSupply(G, who, defIdx, cells) {
    const ev = [];
    if (!G.supply || !G.supply.length) return ev;
    const keys = new Set(cells.map(([r, c]) => r * G.n + c));
    G.supply.filter(x => x.def === defIdx && keys.has(x.r * G.n + x.c)).forEach(x => {
      G.supply.splice(G.supply.indexOf(x), 1);
      const rnd = C.mulberry(C.hashSeed(G.seed, 7000 + x.id)), sd = G.sides[who];
      let kind = rnd() < 0.5 ? 'trim' : 'repair', fixed = [], skills = [];
      if (kind === 'repair') {
        for (let i = 0; i < 2; i++) { const us = repairUnits(G, sd); if (!us.length) break; fixed.push(applyRepair(G, sd, us[Math.floor(rnd() * us.length)])); }
        if (!fixed.length) kind = 'trim';
      }
      if (kind === 'trim') Object.keys(NV.data.skills).forEach(k => { if (sd.sk[k] && okShip(sd, NV.data.skills[k].ship) && trimCooldown(G, who, k, 1)) skills.push(k); });
      ev.push({ t: 'supplyGet', who, def: defIdx, r: x.r, c: x.c, kind, skills, fixed });
    });
    return ev;
  }

  /* 修理艦（R7.6）：每回合開始，有修理艦活著的一方，隨機修復一格耐久（受損格＋1；被打死的格子復活成剩 1 點）。亂數不碰 G.rng */
  function repairTick(G) {
    const ev = [];
    if (!G.fleet.some(f => f.key === 'repair')) return ev;
    G.sides.forEach((sd, i) => {
      if (sd.eliminated || !okShip(sd, 'repair')) return;
      const us = repairUnits(G, sd); if (!us.length) return;
      const rnd = C.mulberry(C.hashSeed(G.seed, 6000 + G.turn * 4 + i)), u = us[Math.floor(rnd() * us.length)], key = u.s.key;
      const cell = applyRepair(G, sd, u);
      ev.push({ t: 'repair', side: i, ship: key, r: cell[0], c: cell[1] });
    });
    return ev;
  }
  /* 洋流（R7.6，戰役 6）：布陣完成後、第一回合前，每艘船隨機方向偏移 1～2 格；出界或撞到別艘就換方向，四個方向都不行就留在原位。亂數由種子決定 */
  function currentShift(G) {
    const N = G.n, DIR = [[-1, 0], [1, 0], [0, -1], [0, 1]], ev = [];
    G.sides.forEach((sd, i) => {
      const rnd = C.mulberry(C.hashSeed(G.seed, 8100 + i)), moves = [];
      sd.ships.forEach(s => {
        const dist = 1 + Math.floor(rnd() * 2), order = [0, 1, 2, 3];
        for (let k = 3; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
        const others = new Set(); sd.ships.forEach(o => { if (o !== s) o.cells.forEach(([a, b]) => others.add(a * N + b)); });
        for (const di of order) {
          const cells = s.cells.map(([a, b]) => [a + DIR[di][0] * dist, b + DIR[di][1] * dist]);
          if (cells.some(([a, b]) => a < 0 || b < 0 || a >= N || b >= N || others.has(a * N + b))) continue;
          moves.push({ key: s.key, dr: DIR[di][0] * dist, dc: DIR[di][1] * dist }); s.cells = cells; break;
        }
      });
      ev.push({ t: 'current', side: i, moves });
    });
    return ev;
  }
  const playerShieldRate = G => (!G.pvp && G.cfg.radar && !G.radarUsed) ? G.rules.intercept.skillPlayerRadarUnused : G.rules.intercept.skillPlayer;
  function shieldBlocks(G, defIdx, mode) {
    const def = G.sides[defIdx];
    if (!okShip(def, 'interceptor')) return false;
    if (!mode) return G.rng.next() < (!G.pvp && !G.multi && defIdx === 1 ? G.rules.intercept.normalAI : G.rules.intercept.normal + ((def.mod && def.mod.icptNormal) || 0));
    if (!def.shield) return false;
    return G.rng.next() < (G.pvp || G.multi ? G.rules.intercept.skillPvp : defIdx === 0 ? playerShieldRate(G) + (mode === 'air' && def.mod ? def.mod.icptAir : 0) : G.rules.intercept.skillAI);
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
  function pattern(G, mode, dir, r, c, who) {
    const N = G.n, mod = who != null && G.sides[who] && G.sides[who].mod; let cells;
    if (mode === 'air') { cells = [-1, 0, 1].flatMap(dr => [-1, 0, 1].map(dc => [r + dr, c + dc])); if (mod && mod.airPlus) cells.push([r - 2, c], [r + 2, c], [r, c - 2], [r, c + 2]); }   // 升級：九宮格上下左右各再延伸一格
    else if (mode === 'nuke') cells = [-2, -1, 0, 1, 2].flatMap(dr => [-2, -1, 0, 1, 2].map(dc => [r + dr, c + dc]));   // 預覽用（多方模式的核彈 5×5）
    else if (mode === 'hammer') cells = (mod && mod.hammerPlus ? [-3, -2, -1, 0, 1, 2, 3] : [-2, -1, 0, 1, 2]).map(d => dir === 'h' ? [r, c + d] : [r + d, c]);
    else cells = [[r, c]];
    return cells.filter(([a, b]) => a >= 0 && a < N && b >= 0 && b < N);
  }
  /* 回傳 sunk 為艦艇 key 陣列（舊版是顯示名稱；名稱由畫面層依語系取） */
  function fire(G, side, cells, dmg = 1) {   // dmg：每個命中格扣幾點耐久（普通攻擊 1、必殺技 2、核彈 99）
    const res = { hit: 0, miss: 0, sunk: [], shot: [] };
    for (const [r, c] of cells) {
      const cur = side.map[r][c];
      if (cur && cur !== 3) continue;          // 3＝受損（耐久 2 以上的格子還沒被打穿），還可以再打
      const at = shipAt(side, r, c);
      if (at) {
        res.hit++;
        const hp = (side.armor && side.armor[at.s.key]) || (side.mod && side.mod.hp[at.s.key]);   // 升級的裝甲（單人戰役玩家方）：每格要打 hp 下；計數放 side.dmg
        if (!at.s.dived && hp > 1) {
          const d = side.dmg = side.dmg || {}, k = r * G.n + c; d[k] = (d[k] || 0) + dmg;
          if (d[k] < hp) { side.map[r][c] = 3; (res.dmg = res.dmg || []).push([r, c]); res.shot.push([r, c]); continue; }
        } else if (!at.s.dived && G.cellHp === 2 && !cur && dmg < 2) { side.map[r][c] = 3; (res.dmg = res.dmg || []).push([r, c]); res.shot.push([r, c]); continue; }   // 新模式：每格 2 點，第一下只受損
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
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!side.map[r][c] && !fogged(G, foeIdx, r, c)) free.push([r, c]);
    if (side.mod && side.mod.hp && Object.keys(side.mod.hp).length) {   // 對方有裝甲：受損（3）的格子還沒打穿，優先補打
      const dm = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (side.map[r][c] === 3 && !fogged(G, foeIdx, r, c)) dm.push([r, c]);
      if (dm.length && G.rng.next() < 0.8) return dm[G.rng.int(dm.length)];
    }
    if (!anyOpen && G.rng.next() < 0.35) return free[G.rng.int(free.length)];
    let best = -1, picks = [];
    for (const [r, c] of free) { if (D[r][c] > best) { best = D[r][c]; picks = [[r, c]]; } else if (D[r][c] === best) picks.push([r, c]); }
    return picks[G.rng.int(picks.length)];
  }
  /* avail＝這回合電腦可以用的技能（冷卻完畢的）；只在裡面挑 */
  function aiSkill(G, aiIdx, foeIdx, avail) {
    const N = G.n, E = G.sides[aiIdx], P = G.sides[foeIdx], rnd = () => G.rng.next();
    if (avail.includes('shield') && rnd() < 0.5) return { mode: 'shield' };
    if (avail.includes('hunter') && suicideTargets(P).length && rnd() < 0.7) return { mode: 'hunter' };
    const opts = [];
    if (avail.includes('air')) opts.push(['air', 'h']);
    if (avail.includes('hammer')) opts.push(['hammer', 'h'], ['hammer', 'v']);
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
  NV.core.rules = { armorOf, modOf, skMax, skCd, sonarT, radarN, fogged, eventTick, claimSupply, repairTick, currentShift, rainNow, scoutOk, evStr, newSk, turnIdx, skillOptions, useSkill, trimCooldown, bonusLine, alive, getShip, okShip, suicideTargets, shipAt, placeFleet, makeSide, radarBlocks, playerShieldRate, shieldBlocks, diveSpot, pattern, fire, density, aiNormal, aiSkill };
})();
