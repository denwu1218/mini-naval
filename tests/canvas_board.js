/* 畫布棋盤：格子狀態有畫出來、特效粒子能跑完、切換「經典」會回到 DOM 版、再切回來正常 */
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1100, height: 900 } }); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(process.argv[2] || 'http://localhost:8769/index.html?test=1'); await p.waitForTimeout(800);
  await p.evaluate(() => { __t.A.animOn = false; __t.newGame(3); });
  await p.evaluate(() => document.querySelector('#controls .btn.primary').click()); await p.waitForTimeout(300);
  const ok = {};
  ok.canvasMode = await p.evaluate(() => __t.CV.on() && document.getElementById('enemyBoard').classList.contains('cv') && !!document.querySelector('#playerBoard canvas.bcv'));
  // 我方艦艇有畫：我方畫布不是全空，而且沒有 DOM 艦艇圖
  await p.waitForTimeout(400);
  ok.shipsDrawn = await p.evaluate(() => {
    const S = __t.getS(), el = document.getElementById('playerBoard'), cv = el._cvc, c = cv.getContext('2d'), s = S.player.ships[0], [r, q] = s.cells[0], b = el._cells[r][q], d = cv.width / el.clientWidth;
    const px = c.getImageData(Math.round((b.offsetLeft + b.offsetWidth / 2) * d), Math.round((b.offsetTop + b.offsetHeight / 2) * d), 1, 1).data;
    return { alpha: px[3], domShips: document.querySelectorAll('#playerBoard .shipimg').length };
  });
  // 連按「重新配置」幾次：每艘我方艦艇的中心格都要看得到艦艇圖，不能只剩黑影（圖載入完成後要重畫）
  for (let i = 0; i < 6; i++) { await p.evaluate(() => { const b = [...document.querySelectorAll('#controls .btn')].find(x => !x.classList.contains('primary')); b && b.click(); }); await p.waitForTimeout(40); }
  await p.waitForTimeout(1500);
  ok.noBlackShips = await p.evaluate(() => {
    const S = __t.getS(), el = document.getElementById('playerBoard'), c = el._cvc.getContext('2d'), d = el._cvc.width / el.clientWidth;
    const px = (r, q) => { const b = el._cells[r][q]; return c.getImageData(Math.round((b.offsetLeft + b.offsetWidth / 2) * d), Math.round((b.offsetTop + b.offsetHeight / 2) * d), 1, 1).data; };
    const occ = new Set(S.player.ships.flatMap(s => s.cells.map(([r, q]) => r * 100 + q))); let water = null;
    for (let r = 0; r < S.n && !water; r++) for (let q = 0; q < S.n; q++) if (!occ.has(r * 100 + q)) { water = px(r, q); break; }
    let blank = 0;   // 艦艇中心格的顏色和空水面幾乎一樣 = 艦艇圖沒畫出來（只剩影子）
    S.player.ships.forEach(s => { const [r, q] = s.cells[Math.floor(s.cells.length / 2)], p = px(r, q); if (Math.abs(p[0] - water[0]) + Math.abs(p[1] - water[1]) + Math.abs(p[2] - water[2]) < 40) blank++; });
    return blank;
  });
  // 打一發並檢查標記（命中：格子中心要有暖色）
  const hitCell = await p.evaluate(() => { const S = __t.getS(), sh = S.enemy.ships[0]; return sh.cells[0]; });
  await p.evaluate(([r, c]) => { window.lastPointer = 'mouse'; __t.onTarget(r, c); }, hitCell);
  await p.waitForFunction(() => ['player', 'menu', 'over'].includes(__t.getS().phase), null, { timeout: 20000 });
  await p.waitForTimeout(300);
  ok.hitDrawn = await p.evaluate(([r, q]) => {
    const el = document.getElementById('enemyBoard'), cv = el._cvc, c = cv.getContext('2d'), b = el._cells[r][q], d = cv.width / el.clientWidth;
    let warm = 0; const im = c.getImageData(Math.round(b.offsetLeft * d), Math.round(b.offsetTop * d), Math.round(b.offsetWidth * d), Math.round(b.offsetHeight * d)).data;
    for (let i = 0; i < im.length; i += 4) if (im[i] > 200 && im[i] > im[i + 2] + 60) warm++;
    return warm;
  }, hitCell);
  // 特效粒子：放一個大爆炸，粒子要在幾秒內清空
  await p.evaluate(() => { __t.CV.mega('enemyBoard', 4, 4, 1); __t.CV.flash('enemyBoard', [[0, 0]], { map: [[1]] }, true); });
  await p.waitForTimeout(300);
  ok.fxStarted = await p.evaluate(() => document.getElementById('enemyBoard').parentElement._fx.list.length);
  await p.waitForTimeout(5000);
  ok.fxCleared = await p.evaluate(() => document.getElementById('enemyBoard').parentElement._fx.list.length === 0);
  // 切到經典：畫布隱藏、DOM 艦艇圖出現
  await p.click('#cvBtn'); await p.waitForTimeout(300);
  ok.classic = await p.evaluate(() => ({ cv: __t.CV.on(), shipimg: document.querySelectorAll('#playerBoard .shipimg').length, canvasShown: getComputedStyle(document.querySelector('#playerBoard canvas.bcv')).display }));
  await p.click('#cvBtn'); await p.waitForTimeout(300);
  ok.back = await p.evaluate(() => ({ cv: __t.CV.on(), shipimg: document.querySelectorAll('#playerBoard .shipimg').length, canvasShown: getComputedStyle(document.querySelector('#playerBoard canvas.bcv')).display }));
  console.log(JSON.stringify(ok), 'errors', errs);
  const pass = ok.canvasMode && ok.noBlackShips === 0 && ok.shipsDrawn.alpha > 0 && ok.shipsDrawn.domShips === 0 && ok.hitDrawn > 20 && ok.fxStarted > 0 && ok.fxCleared
    && !ok.classic.cv && ok.classic.shipimg > 0 && ok.classic.canvasShown === 'none' && ok.back.cv && ok.back.shipimg === 0 && ok.back.canvasShown === 'block' && !errs.length;
  console.log(pass ? 'OK canvas_board' : 'FAIL canvas_board'); process.exitCode = pass ? 0 : 1; await b.close();
})();
