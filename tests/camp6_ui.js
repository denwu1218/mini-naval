/* R7.6：戰役 6 畫面測試：12×12、洋流提示、修理艦／偵查艦、暴風雨、解鎖畫面。 用法：node tests/camp6_ui.js */
const { chromium } = require('playwright');
let bad = 0; const ok = (n, c, x) => { console.log(c ? 'ok  ' : 'FAIL', n, c || x === undefined ? '' : x); if (!c) bad++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 780, height: 360 } }), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('mnb-anim', '0'); localStorage.setItem('mnb-sfx', '0'); localStorage.setItem('mnb-music', '0'); });
  await p.goto('http://localhost:8769/index.html?test=1'); await p.waitForTimeout(800);
  await p.evaluate(() => __t.newGame(5)); await p.waitForTimeout(300);
  ok('12 欄座標 A～L', await p.evaluate(() => [...document.querySelectorAll('#enemyBoard .axis')].map(x => x.textContent).filter(t => /^[A-Z]$/.test(t)).join('') === 'ABCDEFGHIJKL'));
  await p.click('text=開始戰鬥'); await p.waitForTimeout(800);
  const log = () => p.$eval('#log', e => e.textContent);
  ok('開戰有洋流紀錄（我方位置）', /洋流推動了我方艦隊|洋流來襲，但我方艦隊沒有被推動/.test(await log()) && /洋流也推動了敵方艦隊/.test(await log()));
  ok('名單有修理艦、偵查艦', await p.evaluate(() => document.body.textContent.includes('修理艦') && document.body.textContent.includes('偵查艦')));
  // 修理艦：我方有一格受損 → 下回合開始會修
  await p.evaluate(() => { const S = __t.getS(), me = S.sides[0], bs = me.ships.find(s => s.key === 'battleship'); me.map[bs.cells[0][0]][bs.cells[0][1]] = 2; bs.hits = 1; });
  await p.evaluate(() => { const S = __t.getS(); let c = null; for (let r = 0; r < S.n && !c; r++) for (let k = 0; k < S.n && !c; k++) if (!S.enemy.map[r][k]) c = [r, k]; __t.onTarget(c[0], c[1]); });
  await p.waitForFunction(() => __t.getS().phase === 'player' && __t.getS().turn === 2, null, { timeout: 20000 });
  ok('修理艦紀錄（我方）', /我方修理艦修復了/.test(await log()), (await log()).slice(0, 200));
  // 暴風雨
  await p.evaluate(() => { const S = __t.getS(); S.event = { kind: 'rain', left: 2, dur: 2 }; S.turn = 30; render(); });
  ok('暴風雨：沒有必殺技與核彈按鈕', await p.evaluate(() => !document.querySelector('#controls .btn.skill') && ![...document.querySelectorAll('#controls button')].some(x => /核彈/.test(x.textContent))));
  ok('暴風雨：頁面標記 ev-rain 與標籤', await p.evaluate(() => document.documentElement.classList.contains('ev-rain') && /暴風雨/.test(document.getElementById('evBadge').textContent)));
  await p.evaluate(() => { const S = __t.getS(); let c = null; for (let r = 0; r < S.n && !c; r++) for (let k = 0; k < S.n && !c; k++) if (!S.enemy.map[r][k]) c = [r, k]; window.__c = c; window.__m = JSON.stringify(S.enemy.map); __t.onTarget(c[0], c[1]); });
  await p.waitForFunction(() => __t.getS().phase === 'player' || __t.getS().phase === 'over', null, { timeout: 20000 });
  ok('暴風雨：攻擊落空、敵方地圖沒變', /暴風雨中，砲彈全部落空/.test(await log()) && await p.evaluate(() => JSON.stringify(__t.getS().enemy.map) === window.__m));
  // 解鎖畫面
  const un = await p.evaluate(() => typeof UNLOCKS !== 'undefined' ? UNLOCKS[4].head + '|' + UNLOCKS[4].desc : '');
  ok('通關戰役 5 的解鎖畫面介紹風暴戰役', /風暴戰役/.test(un) && /修理艦/.test(un) && /偵查艦/.test(un), un);
  ok('無 JS 錯誤', errs.length === 0, errs.join('|'));
  await b.close(); console.log(bad ? 'FAIL camp6_ui' : 'OK camp6_ui'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL camp6_ui', e.message); process.exit(1); });
