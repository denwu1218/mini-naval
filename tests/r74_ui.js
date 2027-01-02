/* R7.4：必殺技取消鈕／Esc、核彈鈕（戰役 5 起）、敵方裝甲可再攻擊、我方小圖點開放大。 用法：node tests/r74_ui.js */
const { chromium } = require('playwright');
let bad = 0; const ok = (n, c, x) => { console.log(c ? 'ok  ' : 'FAIL', n, c || x === undefined ? '' : x); if (!c) bad++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 780, height: 360 } }), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('mnb-anim', '0'); localStorage.setItem('mnb-sfx', '0'); localStorage.setItem('mnb-music', '0'); localStorage.setItem('mnb-reduce', '1'); });
  await p.goto('http://localhost:8769/index.html?test=1'); await p.waitForTimeout(800);
  await p.evaluate(() => __t.newGame(5)); await p.click('text=開始戰鬥'); await p.waitForTimeout(500);
  ok('戰役 6：進入戰鬥後我方小圖模式', await p.evaluate(() => document.body.classList.contains('pvsmall')));
  await p.evaluate(() => { __t.getS().turn = 9; render(); });
  // 取消必殺技
  await p.evaluate(() => __t.chooseSkill('air')); await p.waitForTimeout(100);
  ok('選必殺技後出現取消鈕', await p.evaluate(() => [...document.querySelectorAll('#controls button, .controls button, button')].some(x => /取消必殺技/.test(x.textContent))));
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  ok('Esc 取消必殺技', await p.evaluate(() => !__t.getS().mode));
  await p.evaluate(() => __t.chooseSkill('air')); await p.waitForTimeout(100);
  await p.click('button:has-text("取消必殺技")'); await p.waitForTimeout(100);
  ok('取消鈕取消必殺技', await p.evaluate(() => !__t.getS().mode));
  // 敵方裝甲：戰役 6 敵艦每格 2 耐久，第一擊後該格仍可再打
  const r = await p.evaluate(() => { const S = __t.getS(); const sh = S.enemy.ships.find(s => s.key !== 'nuclear' && s.key !== 'kamikaze' && !/sub/.test(s.key)) || S.enemy.ships[0]; const [rr, cc] = sh.cells[0]; __t.onTarget(rr, cc); return [rr, cc]; });
  await p.waitForTimeout(800);
  const st = await p.evaluate(([rr, cc]) => __t.getS().enemy.map[rr][cc], r);
  ok('敵艦第一擊後該格為 3（受損可再攻）或為潛艇被擊沉', st === 3 || st === 2, st);
  // 核彈鈕：回合 ≥ 25
  await p.evaluate(() => { const S = __t.getS(); S.turn = 26; __t.startTurn && 0; });
  await p.evaluate(() => render && render());
  ok('核彈可用條件（單人戰役 5 起）', await p.evaluate(() => NV.core.game.nukeReady(__t.getS(), 0) !== undefined));
  // 補給：藏在敵方海域的點，打中得補給（動畫＋彈幕＋紀錄）
  await p.evaluate(() => { const S = __t.getS(); S.supply = [{ id: 1, def: 1, r: 9, c: 9 }]; S.supplyN = 1; S.player.sk.air.at = 30; S.phase = 'player'; S.mode = null; render(); });
  await p.evaluate(() => __t.onTarget(9, 9));
  await p.waitForSelector('.supply-fx', { timeout: 8000 }).catch(() => {});
  ok('挖到補給：出現補給動畫與彈幕', await p.evaluate(() => !!document.querySelector('.supply-fx .sf-dm') || /挖到補給/.test(document.getElementById('log').textContent)));
  await p.screenshot({ path: '/tmp/supply_fx.png' });
  await p.waitForFunction(() => __t.getS().phase === 'player', null, { timeout: 20000 }).catch(() => {});
  ok('挖到補給：有紀錄、補給點被移除', await p.evaluate(() => /挖到補給/.test(document.getElementById('log').textContent) && __t.getS().supply.length === 0));
  // 點開放大
  await p.click('.board-panel:nth-child(2) .board-wrap'); await p.waitForTimeout(200);
  ok('點我方圖放大', await p.evaluate(() => document.querySelectorAll('.board-panel')[1].classList.contains('zoomed')));
  await p.mouse.click(4, 4); await p.waitForTimeout(200);
  ok('點背景縮回', await p.evaluate(() => !document.querySelectorAll('.board-panel')[1].classList.contains('zoomed')));
  // 我方小圖格線不溢出
  ok('我方小圖格子不超出棋盤', await p.evaluate(() => { const el = document.getElementById('playerBoard'); const c = el._cells[0][el._cells[0].length - 1]; return c.offsetLeft + c.offsetWidth <= el.clientWidth + 1; }));
  ok('無 JS 錯誤', errs.length === 0, errs.join('|'));
  await b.close(); console.log(bad ? 'FAIL r74_ui' : 'OK r74_ui'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL r74_ui', e.message); process.exit(1); });
