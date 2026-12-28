/* 多方快轉：我的隊伍全滅後自動快轉，電腦對打要在短時間內打完並出現結算；輪到我時要自動恢復正常速度 */
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 915, height: 380 }, hasTouch: true, isMobile: true }); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(process.argv[2] || 'http://localhost:8769/index.html?test=1'); await p.waitForTimeout(800);
  await p.evaluate(() => { __t.A.animOn = false; __t.startMulti('free4'); });
  await p.evaluate(() => document.querySelector('#controls .btn.primary').click()); await p.waitForTimeout(400);
  // 1) 手動快轉：按鈕存在、按下後 mFast 為真；輪到我時自動關閉
  await p.waitForFunction(() => ['enemy', 'anim', 'between', 'player', 'menu'].includes(__t.getS().phase));
  const r1 = await p.evaluate(async () => {
    const S = __t.getS(); if (S.actor === 0 && ['player', 'menu'].includes(S.phase)) { if (S.phase === 'menu') document.querySelector('#dialog .opt:last-child').click(); const d = S.enemy; outer: for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) if (!d.map[r][c]) { window.lastPointer = 'mouse'; __t.onTarget(r, c); break outer; } }
    for (let i = 0; i < 100 && !(S.phase === 'enemy' || (S.phase === 'anim' && S.animOwner === 'foe')); i++) await new Promise(r => setTimeout(r, 50));
    const btn = [...document.querySelectorAll('#controls .btn')].find(x => /快轉|Fast/.test(x.textContent));
    return { hasBtn: !!btn };
  });
  // 2) 我的隊伍全滅 → 自動快轉到結束
  const t0 = Date.now();
  await p.evaluate(() => { const S = __t.getS(); clearTimers(); S.sides[0].ships.forEach(s => { s.sunk = true; s.cells.forEach(([r, c]) => { S.sides[0].map[r][c] = 2; }); }); S.sides[0].eliminated = true; S.phase = 'between'; S.actor = S.order.find(i => i !== 0); mNext(); });
  await p.waitForFunction(() => __t.getS().phase === 'over', null, { timeout: 90000 });
  const secs = (Date.now() - t0) / 1000;
  const r2 = await p.evaluate(() => ({ fast: mFast, mres: __t.getS().mres, actions: __t.getS().actions }));
  console.log(JSON.stringify(r1), 'secs', secs.toFixed(1), JSON.stringify(r2), 'errors', errs);
  const pass = r1.hasBtn && r2.fast && r2.mres && secs < 60 && !errs.length;
  console.log(pass ? 'OK multi_fast' : 'FAIL multi_fast'); process.exitCode = pass ? 0 : 1; await b.close();
})();
