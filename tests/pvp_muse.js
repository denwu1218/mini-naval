const { chromium } = require('playwright');

/* 連線測試：以假 Peer 在兩個分頁間互傳，打完第 1 局、再戰、再打完第 2 局。
   刻意丟掉每局第一封 atk 與第 2 局第一封 ready，驗證 ack/重送能自救，
   不會出現雙方都在等對方行動的死結。為縮短時間把結算回合改為第 6 回合（仍含第 5 回合必殺技）。 */
(async () => {
  const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } });
  const A = await ctx.newPage(), B = await ctx.newPage();
  const errs = [];
  for (const [n, p] of [['A', A], ['B', B]]) p.on('pageerror', e => errs.push(n + ':' + e.message));
  const pages = { A, B };
  const droppedAtkGames = new Set();
  let droppedGame2Ready = false;
  for (const [n, p] of Object.entries(pages)) {
    await p.exposeFunction('__relay', async msg => {
      if (msg.k === 'data' && msg.d) {
        if (msg.d.t === 'atk' && !droppedAtkGames.has(msg.d.g)) { droppedAtkGames.add(msg.d.g); console.log('dropped first atk of', msg.d.g, 'seq', msg.d.seq); return; }
        if (msg.d.t === 'ready' && msg.d.g === '0:2' && !droppedGame2Ready) { droppedGame2Ready = true; console.log('dropped game-2 first ready, seq', msg.d.seq); return; }
      }
      const o = pages[n === 'A' ? 'B' : 'A'];
      await o.evaluate(m => window.__deliver(m), msg);
    });
    await p.addInitScript(() => {try{localStorage.setItem('mnb-reduce','1');localStorage.setItem('mnb-lite','1');localStorage.setItem('mnb-anim','0')}catch(e){}
      window.__deliver = m => {
        if (m.k === 'connect') { const c = mk(); window.__peerH.connection && window.__peerH.connection(c); window.__c = c; setTimeout(() => { c.h.open && c.h.open(); }, 5); }
        else if (m.k === 'accept') { setTimeout(() => { window.__c.h.open && window.__c.h.open(); }, 5); }
        else if (m.k === 'data') { window.__c.h.data && window.__c.h.data(JSON.parse(JSON.stringify(m.d))); }
      };
      function mk() { return { open: true, h: {}, on(e, f) { this.h[e] = f; }, off() {}, close() {}, send(d) { window.__relay({ k: 'data', d }); } }; }
      window.Peer = function () {
        window.__peerH = this.h = {};
        setTimeout(() => this.h.open && this.h.open(), 5);
        this.on = (e, f) => { this.h[e] = f; };
        this.destroy = () => {};
        this.connect = () => { const c = mk(); window.__c = c; window.__relay({ k: 'connect' }); setTimeout(() => window.__relay({ k: 'accept' }), 10); return c; };
      };
    });
    await p.goto(process.argv[2] || 'http://localhost:8767/index.html?test=1');
    await p.waitForTimeout(300);
    await p.click('#animBtn');   // 關閉必殺技動畫/影片，加速並避免影片時序干擾
  }

  const phase = p => p.evaluate(() => __t.getS().phase);
  const state = p => p.evaluate(() => {
    const S = __t.getS();
    return {
      turn: S.turn, ph: S.phase, res: S.result && S.result.outcome,
      game: S.pvp && S.pvp.match.game, wins: S.pvp && S.pvp.match.wins,
      mine: S.player.map.flat().join(''), foe: S.enemy.map.flat().join(''),
      sunk: S.player.ships.map(s => s.key + s.sunk).join(),
      q: S.pvp && S.pvp.q.length, dbg: S.pvp && S.pvp.desync, role: S.pvp && S.pvp.role, hash: S.pvp && S.pvp.started ? NV.core.game.hash(S) : null, lg: S.log.slice(0,4).map(l=>l.text),
    };
  });

  async function mv(p, strategy) {
    await p.waitForFunction(() => ['player', 'over'].includes(__t.getS().phase), null, { timeout: 60000 });
    let ph = await phase(p);
    if (ph === 'over') return false;
    if (ph === 'player') {   // R7.1：技能在上方列，可用就優先用（攔截網 > 獵殺 > 空襲 > 大錘）
      const pick = await p.evaluate(() => { const S = __t.getS(), o = NV.core.game.skillOptions(S); const m = o.includes('shield') ? 'shield' : (o.includes('hunter') ? 'hunter' : (o.includes('air') ? 'air' : (o.includes('hammer') ? 'hammer' : null))); if (!m || (S.mode && m !== 'shield')) return null; __t.chooseSkill(m); if (m === 'hunter') __t.fireHunter(); return m; });
      if (pick) { await p.waitForTimeout(300); ph = await phase(p); if (ph === 'anim' || ph === 'enemy') return true; }
    }
    if (await phase(p) !== 'player') return true;
    const i = await p.evaluate(strategy => {
      const S = __t.getS(), n = S.enemy.map.length;
      if (strategy === 'sub') {
        const sub = S.enemy.ships.find(s => s.key === 'sub');
        const cell = sub.cells.find(([r, c]) => !S.enemy.map[r][c]);
        if (cell) return cell[0] * n + cell[1];
      }
      const occupied = new Set(S.enemy.ships.flatMap(s => s.cells.map(([r, c]) => r * n + c)));
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (!S.enemy.map[r][c] && (strategy !== 'empty' || !occupied.has(r * n + c))) return r * n + c;
      }
      return -1;
    }, strategy);
    if (i < 0) return true;
    await p.hover(`#enemyBoard .cell >> nth=${i}`);
    await p.click(`#enemyBoard .cell >> nth=${i}`);
    await p.waitForTimeout(200);
    return true;
  }

  async function playGame(label, strategies = {}) {
    let guard = 0, lastKey = '', stuckSince = Date.now();
    while (guard++ < 300) {
      const [pa, pb] = await Promise.all([phase(A), phase(B)]);
      if (pa === 'over' && pb === 'over') break;
      const key = pa + '/' + pb + '/' + (await A.evaluate(() => __t.getS().turn)) + '/' + (await B.evaluate(() => __t.getS().turn));
      if (key !== lastKey) { lastKey = key; stuckSince = Date.now(); }
      else if (Date.now() - stuckSince > 45000) throw new Error(`${label} stuck at ${key} A=${JSON.stringify(await state(A))} B=${JSON.stringify(await state(B))}`);
      for (const [p, ph] of [[A, pa], [B, pb]]) {
        if (ph === 'settle') await p.evaluate(() => document.querySelector('.vid')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))).catch(() => {});
      }
      if (['player'].includes(pa)) await mv(A, strategies.A);
      if (['player'].includes(await phase(B))) await mv(B, strategies.B);
      await A.waitForTimeout(300);
    }
    await A.waitForTimeout(400);
    const a = await state(A), bb = await state(B);
    console.log(label, 'turn', a.turn, bb.turn, 'phase', a.ph, bb.ph, 'result', a.res, bb.res,
      'sync', a.mine === bb.foe && a.foe === bb.mine, 'game', a.game, bb.game, 'wins', a.wins, bb.wins);
    console.log(label, 'sunk', a.sunk, '|', bb.sunk);
    if (a.ph !== 'over' || bb.ph !== 'over') throw new Error(label + ' did not finish');
    if (!(a.mine === bb.foe && a.foe === bb.mine)) throw new Error(label + ' boards out of sync');
    return [a, bb];
  }

  // 房主先部署完成、對手才加入：ready 訊息必須排隊重送，不可遺失。
  await A.click('#pvpBtn');
  await A.click('[data-pc="3"]');
  await A.click('#pvpHost');
  await A.waitForTimeout(250);
  await A.evaluate(() => __t.setLast(6));
  await A.click('text=部署完成');

  await B.click('#pvpBtn');
  await B.fill('#pvpCode', 'ABC');
  await B.click('#pvpJoin');
  await B.waitForTimeout(400);
  await B.evaluate(() => __t.setLast(6));
  await B.click('text=部署完成');
  await A.waitForTimeout(400);

  // A 專打 B 的核子潛艇、B 只打空格，確保第 1 局分出勝負，
  // 第 2 局才會走「輸方先攻 + 敗者福利」路徑（平手不會觸發）。
  const [g1a, g1b] = await playGame('game1', { A: 'sub', B: 'empty' });
  if (g1a.res !== 'win' || g1b.res !== 'lose') throw new Error(`expected A win / B lose, got ${g1a.res}/${g1b.res}`);

  // 再戰：A 連按兩次「下一局」也不應送出重複 rematch 污染第 2 局。
  for (const p of [A, B]) { const t = await p.$('#tClose'); if (t) await t.click().catch(() => {}); }
  await A.waitForTimeout(300);
  const clickNext = async p => {
    const btn = await p.$('#dialog #rAgain') || await p.$('#controls button.btn.primary');
    if (!btn) throw new Error('rematch button not found');
    await btn.click();
  };
  await clickNext(A);
  await A.waitForTimeout(300);
  await clickNext(A).catch(() => {});
  await clickNext(B);
  await Promise.all([
    A.waitForFunction(() => __t.getS().phase === 'setup' && __t.getS().pvp.match.game === 2, null, { timeout: 10000 }),
    B.waitForFunction(() => __t.getS().phase === 'setup' && __t.getS().pvp.match.game === 2, null, { timeout: 10000 }),
  ]);
  for (const p of [A, B]) await p.evaluate(() => __t.setLast(6));
  await A.click('text=部署完成');
  await B.click('text=部署完成');
  await A.waitForTimeout(400);

  await playGame('game2');

  console.log('errors', errs);
  if (errs.length) process.exitCode = 1;
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
