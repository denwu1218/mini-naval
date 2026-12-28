/* 多方對戰畫面：隨機操作若干次行動，檢查沒有錯誤；（手動跑完整局：node tests/multi_ui.js free3 400） */
const { chromium } = require('playwright');
const key = process.argv[2] || 'duo', MAXACT = +(process.argv[3] || 45);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 915, height: 380 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:8769/index.html?test=1'); await p.waitForTimeout(800);
  await p.evaluate(() => { __t.A.animOn = false; document.getElementById('reduceBtn').click(); });
  await p.evaluate(k => __t.startMulti(k), key);
  await p.waitForTimeout(300);
  await p.screenshot({ path: `/tmp/m_${key}_setup.png` });
  await p.evaluate(() => { const bs = [...document.querySelectorAll('#controls .btn.primary')]; bs[0].click(); });
  await p.waitForTimeout(400);
  let shot = 0, steps = 0, last = '';
  while (steps++ < 9000) {
    const st = await p.evaluate(() => { const S = __t.getS(); return { ph: S.phase, act: S.actor, over: !!S.mres, actions: S.actions, nukeOk: NV.core.multi.nukeReady(S, 0) }; });
    if (st.over || st.ph === 'over' || st.actions >= MAXACT) break;
    if (st.ph === 'menu') {
      const opts = await p.$$('#dialog .opt:not([disabled])');
      if (!opts.length) { await p.waitForTimeout(100); continue; }
      const pick = opts[Math.floor(Math.random() * opts.length)]; await pick.click(); await p.waitForTimeout(100); continue;
    }
    if (st.ph === 'player') {
      if (shot === 0 && st.actions > 0) { await p.screenshot({ path: `/tmp/m_${key}_play.png` }); shot = 1; }
      await p.evaluate(() => {
        const S = __t.getS();
        if (NV.core.multi.nukeReady(S, 0) && !S.mode && Math.random() < .5) S.mode = 'nuke';
        const en = document.querySelectorAll('#thumbs .thumb:not(.ally):not(.dead)');
        if (en.length && Math.random() < .3) en[Math.floor(Math.random() * en.length)].click();
        const S2 = __t.getS(); const d = S2.enemy;
        const cands = []; for (let r = 0; r < d.map.length; r++) for (let c = 0; c < d.map.length; c++) if (!d.map[r][c] || d.map[r][c] === 3) cands.push([r, c]);
        const [r, c] = cands[Math.floor(Math.random() * cands.length)];
        window.lastPointer = 'mouse'; S2.mode === 'hunter' ? 0 : 0; __t.onTarget(r, c);
      });
    }
    await p.waitForTimeout(20);
  }
  const fin = await p.evaluate(() => { const S = __t.getS(); return { ph: S.phase, mres: S.mres, actions: S.actions, alive: S.sides.map(s => s.ships.filter(x => !x.sunk).length), elim: S.sides.map(s => s.eliminated), nuke: S.sides.map(s => s.nukeUsed), log: S.log.slice(0, 6).map(l => l.text.replace(/<[^>]+>/g, '')) }; });
  console.log(key, 'steps', steps, JSON.stringify(fin));
  await p.screenshot({ path: `/tmp/m_${key}_end.png` });
  console.log('errors', errs.length, errs.slice(0, 5)); if (errs.length || !(fin.actions >= 1)) { console.log('FAIL multi_ui'); process.exitCode = 1; } else console.log('multi_ui OK');
  await b.close();
})();
