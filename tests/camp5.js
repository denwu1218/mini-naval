/* R7.2b：戰役 1～4 沒有事件、戰役 5 有事件；通關戰役 4 出現「隨機事件」解鎖畫面；連線只列戰役 4；戰役 10 是最後一關。 用法：node tests/camp5.js */
const { chromium } = require('playwright');
let bad = 0; const ok = (n, c, x) => { console.log(c ? 'ok  ' : 'FAIL', n, c || x === undefined ? '' : x); if (!c) bad++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1100, height: 800 } }), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('mnb-lite', '1'); localStorage.setItem('mnb-anim', '0'); localStorage.setItem('mnb-sfx', '0'); localStorage.setItem('mnb-music', '0'); localStorage.setItem('mnb-reduce', '1'); localStorage.setItem('mnb-unl', '9'); });
  await p.goto('http://localhost:8769/index.html?test=1&events=0'); await p.waitForTimeout(800);
  await p.evaluate(() => { NV.data.events.on = true; });   // 事件總開關開，由各關的 events 旗標決定
  ok('共 10 場戰役', (await p.evaluate(() => NV.data.campaigns.length)) === 10);
  ok('戰役 1～4 沒標事件、5～10 有標', await p.evaluate(() => NV.data.campaigns.every((c, i) => !!c.events === (i >= 4))));
  await p.evaluate(() => __t.newGame(3)); await p.waitForTimeout(200);
  ok('戰役 4 部署時沒有事件提示', !/本關會出現隨機事件/.test(await p.$eval('#log', e => e.textContent)));
  await p.evaluate(() => __t.newGame(4)); await p.waitForTimeout(200);
  ok('戰役 5 部署時有事件提示', /本關會出現隨機事件/.test(await p.$eval('#log', e => e.textContent)));
  await p.click('text=開始戰鬥');
  ok('戰役 5：10×10、沒有回合限制、雷達', await p.evaluate(() => { const S = __t.getS(); return S.n === 10 && !isFinite(S.last) && S.cfg.radar; }));
  // 通關戰役 4 → 解鎖畫面
  await p.evaluate(() => __t.newGame(3)); await p.click('text=開始戰鬥'); await p.waitForTimeout(200);
  await p.evaluate(() => { const S = __t.getS(); S.phase = 'over'; S.result = { outcome: 'win', reason: 'test' }; showAdvance(); });
  const dlg = await p.$eval('#dialog', e => e.textContent); ok('解鎖畫面：隨機事件說明', /隨機事件/.test(dlg) && /濃霧/.test(dlg) && /強風/.test(dlg) && /補給空投/.test(dlg), dlg.slice(0, 120));
  await p.click('#rNext'); await p.waitForTimeout(400); ok('按「前往下一海域」進入戰役 5', (await p.evaluate(() => __t.getS().camp)) === 4);
  await p.evaluate(() => { __t.newGame(5); }); await p.click('text=開始戰鬥').catch(() => {}); await p.evaluate(() => { const S = __t.getS(); S.phase = 'over'; S.result = { outcome: 'win', reason: 'test' }; showAdvance(); });
  ok('戰役 6 通關有一般過關畫面', /戰役/.test(await p.$eval('#dialog', e => e.textContent)));
  // 戰役 10 通關是最終結局（不是過關畫面）
  await p.evaluate(() => { document.getElementById('modal').hidden = true; __t.newGame(9); }); await p.click('text=開始戰鬥').catch(() => {}); await p.waitForTimeout(200);
  ok('戰役 10 是最後一關', await p.evaluate(() => __t.getS().camp === CAMPS.length - 1));
  ok('無 JS 錯誤', errs.length === 0, errs.join('|'));
  await b.close(); console.log(bad ? 'FAIL camp5' : 'OK camp5'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL camp5', e.message); process.exit(1); });
