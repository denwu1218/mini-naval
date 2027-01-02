/* R7.3：升級畫面——過關得點數（每關只領一次）、買升級、部署時立刻生效、歸零。 用法：node tests/upgrade_ui.js */
const { chromium } = require('playwright');
let bad = 0; const ok = (n, c, x) => { console.log(c ? 'ok  ' : 'FAIL', n, c || x === undefined ? '' : x); if (!c) bad++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1100, height: 800 } }), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(() => { localStorage.setItem('mnb-lite', '1'); localStorage.setItem('mnb-anim', '0'); localStorage.setItem('mnb-sfx', '0'); localStorage.setItem('mnb-music', '0'); localStorage.setItem('mnb-reduce', '1'); });
  await p.goto('http://localhost:8769/index.html?test=1'); await p.waitForTimeout(800);
  await p.click('#upBtn'); let d = await p.$eval('#dialog', e => e.textContent);
  ok('升級畫面：點數 0、三類升級', /升級點數：0/.test(d) && /裝甲/.test(d) && /攻擊強化/.test(d) && /雷達強化/.test(d), d.slice(0, 80));
  ok('點數不足時按鈕不能按', (await p.$$eval('#dialog [data-up]', e => e.length)) === 0);
  ok('有五個分頁', (await p.$$eval('#dialog [data-tab]', e => e.length)) === 5);
  await p.click('#upClose');
  // 快贏：回合 3 ≤ 上限的 2/3 → 2＋1 點
  await p.evaluate(() => __t.newGame(0)); await p.click('text=開始戰鬥'); await p.waitForTimeout(200);
  await p.evaluate(() => { __t.getS().turn = 3; __t.finish('win', '測試'); }); await p.waitForTimeout(300);
  ok('過關：獲得 3 點（含快贏）', (await p.evaluate(() => UPS.pts)) === 3 && /本關獲得 3 點/.test(await p.$eval('#dialog', e => e.textContent)), await p.$eval('#dialog', e => e.textContent));
  // 同一關再贏不重複給
  await p.evaluate(() => { closeModal(); __t.newGame(0); }); await p.click('text=開始戰鬥'); await p.waitForTimeout(200);
  await p.evaluate(() => { __t.getS().turn = 3; __t.finish('win', '測試'); }); await p.waitForTimeout(300);
  ok('同一關重贏不再給點', (await p.evaluate(() => UPS.pts)) === 3 && /已領過/.test(await p.$eval('#dialog', e => e.textContent)));
  // 慢贏：下一關（戰役 2）只給 2 點
  await p.evaluate(() => { closeModal(); __t.newGame(1); }); await p.click('text=開始戰鬥'); await p.waitForTimeout(200);
  await p.evaluate(() => { const S = __t.getS(); S.turn = S.last; __t.finish('win', '測試'); }); await p.waitForTimeout(300);
  ok('慢贏只得基本 2 點（共 5）', (await p.evaluate(() => UPS.pts)) === 5);
  // 從過關畫面進升級
  await p.click('#dialog .btn:has-text("升級")'); await p.waitForTimeout(200);
  ok('過關畫面可開升級畫面', /戰役升級/.test(await p.$eval('#dialog', e => e.textContent)));
  await p.evaluate(() => { closeModal(); __t.newGame(3); }); await p.waitForTimeout(200);   // 部署階段
  await p.click('#upBtn'); await p.click('[data-up="arm1"]'); await p.waitForTimeout(150);
  ok('買全艦強化：扣 3 點並立刻套用到部署中的艦隊', await p.evaluate(() => UPS.pts === 2 && UPS.own.arm1 && __t.getS().sides[0].mod.hp.carrier === 2));
  ok('重裝甲要先買全艦強化（已買，解鎖）', await p.evaluate(() => !upLock(upItem('arm2'))));
  await p.click('[data-tab="atk"]'); await p.click('[data-up="atk1"]'); await p.waitForTimeout(150);
  ok('買加裝彈藥（2 點）：空襲 2 次', await p.evaluate(() => UPS.pts === 0 && NV.core.rules.skMax(__t.getS().sides[0], 'air') === 2));
  ok('加裝彈藥二要先買一（已買，解鎖）', await p.evaluate(() => !upLock(upItem('atk2'))));
  await p.click('[data-tab="radar"]'); ok('雷達項目：戰役 6 起才解鎖（鎖定、不能買）', (await p.$$eval('#dialog [data-up]', e => e.length)) === 0 && /戰役 6 起解鎖/.test(await p.$eval('#dialog', e => e.textContent)));
  await p.click('[data-tab="phantom"]'); ok('幻影項目：尚未開放', /戰役 8 起解鎖|尚未開放/.test(await p.$eval('#dialog', e => e.textContent)));
  await p.evaluate(() => { UPS.pts = 3; }); await p.click('[data-tab="armor"]'); await p.click('[data-up="arm2"]'); await p.waitForTimeout(150);
  ok('買重裝甲（3 點）：航母 3 下、點數 0', await p.evaluate(() => UPS.pts === 0 && __t.getS().sides[0].mod.hp.carrier === 3 && __t.getS().sides[0].mod.hp.interceptor === 2));
  await p.click('#upClose');
  ok('存檔：重新載入後保留', await (async () => { await p.reload(); await p.waitForTimeout(800); return p.evaluate(() => UPS.pts === 0 && UPS.own.arm1 && UPS.own.arm2 && UPS.own.atk1); })());
  await p.click('#upBtn'); await p.click('#upReset'); await p.waitForTimeout(150);
  ok('重新分配：退還已花點數（3+3+2）、升級清空', await p.evaluate(() => UPS.pts === 8 && Object.keys(UPS.own).length === 0));
  // 重新佈署只留最後一條本局種子訊息
  await p.evaluate(() => { __t.newGame(0); }); await p.waitForTimeout(200);
  for (let i = 0; i < 4; i++) { await p.evaluate(() => redeploy()); await p.waitForTimeout(100); }
  ok('重新佈署 4 次後訊息區只有 1 條種子訊息', (await p.$$eval('#log li', e => e.filter(x => /種子/.test(x.textContent)).length)) === 1, await p.$$eval('#log li', e => e.map(x => x.textContent).join('|')));
  ok('無 JS 錯誤', errs.length === 0, errs.join('|'));
  await b.close(); console.log(bad ? 'FAIL upgrade_ui' : 'OK upgrade_ui'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL upgrade_ui', e.message); process.exit(1); });
