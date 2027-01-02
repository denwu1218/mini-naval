/* data/validate.js — 資料檢查器（遊戲本身不載入它；tools/data-check.html 和 tests/data_check.js 使用）
   NV.validate(data, locales) → [{ level: 'error'|'warn', msg }]。error＝一定會出問題，warn＝可能不是你要的。 */
(function () {
  function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  /* 和遊戲同樣的方式隨機擺艦，試很多次，確認這個棋盤放得下整支艦隊 */
  function canPlace(n, sizes, tries) {
    const rnd = mulberry(12345);
    for (let k = 0; k < tries; k++) {
      const occ = new Set(); let ok = true;
      for (const size of sizes) {
        let placed = false;
        for (let t = 0; t < 200 && !placed; t++) {
          const h = rnd() < 0.5, r = Math.floor(rnd() * (h ? n : n - size + 1)), c = Math.floor(rnd() * (h ? n - size + 1 : n));
          const cells = Array.from({ length: size }, (_, i) => (h ? r * n + c + i : (r + i) * n + c));
          if (cells.some(x => occ.has(x))) continue;
          cells.forEach(x => occ.add(x)); placed = true;
        }
        if (!placed) { ok = false; break; }
      }
      if (!ok) return false;
    }
    return true;
  }
  const isInt = x => Number.isInteger(x);
  NV.validate = function (d, locales) {
    const out = [], E = m => out.push({ level: 'error', msg: m }), W = m => out.push({ level: 'warn', msg: m });
    const base = (locales && locales['zh-TW']) || {};
    const key = (k, where) => { if (typeof k !== 'string' || !(k in base)) E(`${where}：語系鍵「${k}」在 locales/zh-TW.js 裡找不到`); else for (const [c, l] of Object.entries(locales)) if (c !== 'zh-TW' && !(k in l)) W(`${where}：語系 ${c} 缺少「${k}」`); };
    if (!d || !d.ships || !d.skills || !d.campaigns || !d.unlocks || !d.rules) return [{ level: 'error', msg: '資料不完整：需要 ships、skills、campaigns、unlocks、rules 五份（data/*.js 都要載入）' }];
    // ships
    const ships = Object.entries(d.ships);
    if (!ships.length) E('ships：一艘艦艇都沒有');
    for (const [k, s] of ships) {
      if (!isInt(s.size) || s.size < 1 || s.size > 5) E(`ships.${k}：size 要是 1～5 的整數（現在是 ${s.size}）`);
      key(s.name, `ships.${k}.name`);
    }
    // skills
    for (const [k, s] of Object.entries(d.skills)) {
      if (!d.ships[s.ship]) E(`skills.${k}：ship「${s.ship}」不是 ships 裡的艦艇`);
      key(s.name, `skills.${k}.name`); key(s.desc, `skills.${k}.desc`);
      if (!isInt(s.first) || s.first < 1) E(`skills.${k}：first（第一次可用的回合）要是 1 以上的整數`);
      if (!isInt(s.cd) || s.cd < 0) E(`skills.${k}：cd（冷卻回合）要是 0 以上的整數`);
      if (!isInt(s.max) || s.max < 1) E(`skills.${k}：max（整場最多用幾次）要是 1 以上的整數`);
    }
    const builtin = ['air', 'hammer', 'hunter', 'shield'];
    for (const b of builtin) if (!d.skills[b]) E(`skills：缺少「${b}」，程式的出招邏輯需要它`);
    for (const k of Object.keys(d.skills)) if (!builtin.includes(k)) W(`skills.${k}：這是新技能，程式還沒有它的效果（要改 js/game.js、js/engine.js）`);
    for (const b of ['carrier', 'battleship', 'sub', 'interceptor', 'hunter']) if (!d.ships[b]) E(`ships：缺少「${b}」，程式裡寫死用到它`);
    // campaigns
    const cs = d.campaigns;
    if (!Array.isArray(cs) || !cs.length) E('campaigns：至少要有一關');
    (cs || []).forEach((c, i) => {
      const w = `campaigns[${i}]（戰役 ${i + 1}）`;
      if (!isInt(c.n) || c.n < 4 || c.n > 12) E(`${w}：n（棋盤邊長）要是 4～12 的整數（座標只有 A～L）`);
      if (!isInt(c.turns) || (c.turns !== 0 && c.turns < 2)) E(`${w}：turns 要是 2 以上的整數（0＝沒有回合限制）`);
      if (c.skills !== undefined) W(`${w}：skills 欄位已經不用了（R7.1 改成冷卻制，請改 data/skills.js 的 first／cd／max）`);
      if (!Array.isArray(c.fleet) || !c.fleet.length) { E(`${w}：fleet 不能是空的`); return; }
      const bad = c.fleet.filter(k => !d.ships[k]);
      if (bad.length) { E(`${w}：fleet 有不存在的艦艇：${bad.join('、')}`); return; }
      if (new Set(c.fleet).size !== c.fleet.length) E(`${w}：同一種艦艇不能出現兩次（程式用 key 找艦）`);
      if (!c.fleet.includes('sub')) W(`${w}：沒有核子潛艇，結算規則（核彈）會失去意義`);
      const sizes = c.fleet.map(k => d.ships[k].size), cells = sizes.reduce((a, b) => a + b, 0);
      if (isInt(c.n) && c.n >= 4) {
        const pct = Math.round(100 * cells / (c.n * c.n));
        if (sizes.some(x => x > c.n)) E(`${w}：有艦艇比棋盤還長`);
        else if (pct > 45) E(`${w}：艦艇佔了棋盤 ${pct}%，太擠，幾乎放不下`);
        else {
          if (pct > 30) W(`${w}：艦艇佔了棋盤 ${pct}%，偏擠`);
          if (!canPlace(c.n, [...sizes].sort((a, b) => b - a), 60)) E(`${w}：隨機部署試了 60 次有失敗，這個棋盤放不下這支艦隊`);
        }
      }
      key(c.title, `${w}.title`);
      if (c.armor !== undefined && !(Number.isInteger(c.armor) && c.armor >= 1)) E(`${w}：armor 要是 1 以上的整數`);
      if (Array.isArray(c.events)) { const kk = Object.keys((d.events && d.events.kinds) || {}); const bad = c.events.filter(k => !kk.includes(k)); if (!c.events.length || bad.length) E(`${w}：events 陣列要填 data/events.js 裡存在的事件種類${bad.length ? '（不存在：' + bad.join('、') + '）' : ''}`); }
      else if (c.events !== undefined && typeof c.events !== 'boolean') E(`${w}：events 只能是 true、false 或事件種類陣列（例：['supply', 'rain']）`);
      if (c.current !== undefined && typeof c.current !== 'boolean') E(`${w}：current 只能是 true 或 false`);
      if (c.radar && !d.ships.sub) E(`${w}：有雷達但沒有核子潛艇可偵測`);
    });
    // unlocks
    if (Array.isArray(cs)) {
      if (d.unlocks.length < cs.length - 1) E(`unlocks：要有 ${cs.length - 1} 項（通關每一關後的解鎖畫面，最後一關除外），現在只有 ${d.unlocks.length} 項`);
      d.unlocks.forEach((u, i) => {
        const w = `unlocks[${i}]`;
        if (!['ship', 'radar', 'event', 'plain'].includes(u.kind)) E(`${w}：kind 只能是 'ship'、'radar'、'event' 或 'plain'`);
        if (u.kind === 'ship' && !d.ships[u.key]) E(`${w}：key「${u.key}」不是艦艇`);
        ['head', 'desc', 'next'].forEach(f => key(u[f], `${w}.${f}`));
      });
    }
    // rules
    const R = d.rules;
    const num = (name, v, lo, hi) => { if (typeof v !== 'number' || !isFinite(v) || v < lo || v > hi) E(`rules.${name}：要是 ${lo}～${hi} 之間的數字（現在是 ${v}）`); };
    num('radarUntil', R.radarUntil, 1, 99); num('sonarTurn', R.sonarTurn, 1, 99); num('pvpWins', R.pvpWins, 1, 9); num('radarBlocks', R.radarBlocks, 1, 9);
    if (!isInt(R.pvpMinCamp) || R.pvpMinCamp < 0 || (Array.isArray(cs) && R.pvpMinCamp >= cs.length)) E(`rules.pvpMinCamp：要是 0～${(cs || []).length - 1} 的整數`);
    for (const [k, v] of Object.entries(R.intercept || {})) num('intercept.' + k, v, 0, 1);
    if (R.multi) {
      if (R.multi.cellHp !== 1 && R.multi.cellHp !== 2) E('rules.multi.cellHp：只能是 1 或 2');
      num('aiSkillUse', R.aiSkillUse, 0, 1); num('multi.actionCap', R.multi.actionCap, 10, 5000); num('multi.nukeAt', R.multi.nukeAt, 1, 1000);
    }
    if (Array.isArray(cs)) {
      const radarCamps = cs.filter(c => c.radar);
      if (radarCamps.some(c => c.turns > 0) && R.radarUntil >= Math.min(...radarCamps.filter(c => c.turns > 0).map(c => c.turns))) W('rules.radarUntil 大於等於有雷達的關卡回合數');
      if (radarCamps.some(c => c.turns > 0) && R.sonarTurn > Math.min(...radarCamps.filter(c => c.turns > 0).map(c => c.turns))) W('rules.sonarTurn 超過有雷達關卡的回合數，永遠不會觸發');
      if (cs.some(c => c.radar && R.radarBlocks * 4 > c.n * c.n / 2)) W('rules.radarBlocks 太大，雷達會蓋住超過一半的棋盤');
    }
    // events（可省略：沒有這份資料就當作沒有隨機事件）
    const EV = d.events;
    if (EV) {
      if (typeof EV.on !== 'boolean') E('events.on：要是 true 或 false');
      if (!isInt(EV.start) || EV.start < 1) E(`events.start：要是 1 以上的整數（現在是 ${EV.start}）`);
      if (typeof EV.chance !== 'number' || !(EV.chance >= 0 && EV.chance <= 1)) E(`events.chance：要是 0～1 之間的數字（現在是 ${EV.chance}）`);
      const ks = Object.entries(EV.kinds || {});
      if (!ks.length) E('events.kinds：至少要有一種事件');
      for (const [k, e] of ks) {
        if (!Array.isArray(e.dur) || e.dur.length !== 2 || !isInt(e.dur[0]) || !isInt(e.dur[1]) || e.dur[0] < 0 || e.dur[1] < e.dur[0]) E(`events.kinds.${k}.dur：要是 [最短, 最長] 兩個整數`);
        if (k === 'fog' && (!isInt(e.size) || e.size < 1 || e.size > 4)) E(`events.kinds.fog.size：要是 1～4 的整數（現在是 ${e.size}）`);
        if (k === 'supply' && (!isInt(e.trim) || e.trim < 1)) E(`events.kinds.supply.trim：要是 1 以上的整數（現在是 ${e.trim}）`);
        key(e.name, `events.kinds.${k}.name`); key(e.desc, `events.kinds.${k}.desc`);
      }
    }
    // upgrades（可省略）
    const UP = d.upgrades;
    if (UP) {
      if (typeof UP.on !== 'boolean') E('upgrades.on：要是 true 或 false');
      if (!isInt(UP.win) || UP.win < 0) E('upgrades.win：要是 0 以上的整數');
      if (!isInt(UP.bonus) || UP.bonus < 0) E('upgrades.bonus：要是 0 以上的整數');
      if (typeof UP.fast !== 'number' || !(UP.fast > 0 && UP.fast <= 1)) E('upgrades.fast：要是 0～1 之間的小數');
      const cats = (UP.cats || []).map(c => c[0]); (UP.cats || []).forEach(c => key(c[1], `upgrades.cats.${c[0]}`));
      const ids = new Set();
      (UP.items || []).forEach((it, i) => {
        const w = `upgrades.items[${i}]（${it.id}）`;
        if (!it.id || ids.has(it.id)) E(`${w}：id 不能空白或重複`); ids.add(it.id);
        if (!cats.includes(it.cat)) E(`${w}.cat：沒有這個分頁（${it.cat}）`);
        if (!isInt(it.cost) || it.cost < 1) E(`${w}.cost：要是 1 以上的整數`);
        key(it.name, `${w}.name`);
        if (it.gate && !(UP.gates && isInt(UP.gates[it.gate]))) E(`${w}.gate：gates 裡沒有 ${it.gate}`);
        Object.keys(it.hp || {}).forEach(s2 => { if (!d.ships[s2]) E(`${w}.hp.${s2}：沒有這種艦艇`); });
        Object.keys(it.max || {}).forEach(s2 => { if (!d.skills[s2]) E(`${w}.max.${s2}：沒有這種技能`); });
      });
      (UP.items || []).forEach(it => (it.req || []).forEach(r => { if (!ids.has(r)) E(`upgrades.items.${it.id}.req：沒有 ${r} 這個項目`); }));
    }
    return out;
  };
  /* 戰役一覽表：給工具頁顯示 */
  NV.campaignTable = d => d.campaigns.map((c, i) => {
    const sizes = (c.fleet || []).map(k => d.ships[k] ? d.ships[k].size : 0), cells = sizes.reduce((a, b) => a + b, 0);
    return { no: i + 1, n: c.n, turns: c.turns, skills: Object.entries(d.skills).filter(([, s]) => (c.fleet || []).includes(s.ship)).map(([k, s]) => k + '：第' + s.first + '回合起').join('、'), fleet: (c.fleet || []).join('、'), cells, pct: Math.round(100 * cells / (c.n * c.n)), radar: !!c.radar };
  });
})();
