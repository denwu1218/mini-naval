/* R7.1：單機「上方列技能按鈕」的畫面行為：冷卻中顯示第幾回合可用、冷卻完畢出現按鈕（含剩餘次數）、
   選取／取消、用完進入冷卻、獵殺要按確認、攔截網展開後消失、用完次數後不再出現、普通攻擊不受影響。 用法：node tests/skill_bar.js */
const { chromium } = require('playwright');
let bad = 0; const ok = (n, c, x) => { console.log(c ? 'ok  ' : 'FAIL', n, c || x === undefined ? '' : x); if (!c) bad++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1100, height: 800 } }), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('mnb-lite', '1'); localStorage.setItem('mnb-anim', '0'); localStorage.setItem('mnb-sfx', '0'); localStorage.setItem('mnb-music', '0'); localStorage.setItem('mnb-reduce', '1'); });
  await p.goto('http://localhost:8769/index.html?test=1'); await p.waitForTimeout(800);
  await p.evaluate(() => __t.newGame(3)); await p.click('text=開始戰鬥'); await p.waitForTimeout(300);
  const bar = () => p.$$eval('#controls .btn.skill', e => e.map(x => x.textContent + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')));
  const pills = () => p.$$eval('#controls .weapon', e => e.map(x => x.textContent));
  const goTurn = t => p.evaluate(t => { const S = __t.getS(); S.turn = t; __t.startTurn(); }, t);
  const attackFirstFree = async () => { const i = await p.evaluate(() => { const S = __t.getS(), n = S.enemy.map.length; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!S.enemy.map[r][c]) return r * n + c; }); await p.evaluate(() => { window.lastPointer = 'mouse'; }); await p.hover(`#enemyBoard .cell >> nth=${i}`); await p.click(`#enemyBoard .cell >> nth=${i}`); await p.waitForFunction(() => ['player', 'over'].includes(__t.getS().phase) && __t.getS().animOwner !== 'me', null, { timeout: 20000 }); await p.waitForTimeout(100); };
  // 第 1 回合：沒有技能按鈕；冷卻中的顯示在狀態列
  ok('第 1 回合沒有技能按鈕', (await bar()).length === 0, await bar());
  const pl = (await pills()).join('|');
  ok('冷卻中顯示首次可用回合（雷神之槌第 5、空襲第 6）', /雷神之槌：第 5 回合可用/.test(pl) && /空襲：第 6 回合可用/.test(pl), pl);
  // 第 5 回合：只有雷神之槌 ×2
  await goTurn(5); await p.waitForTimeout(100);
  ok('第 5 回合出現雷神之槌 ×2', (await bar()).join() === '雷神之槌剩 2/2 次', await bar());
  await p.click('#controls .btn.skill'); ok('按下後選取（標亮）', (await bar()).join() === '雷神之槌剩 2/2 次*' && (await p.evaluate(() => __t.getS().mode)) === 'hammer', await bar());
  await p.click('#controls .btn.skill'); ok('再按一次取消，回到普通攻擊', (await p.evaluate(() => __t.getS().mode)) === null);
  await p.click('#controls .btn.skill'); await attackFirstFree();
  const st = await p.evaluate(() => { const S = __t.getS(); return { n: S.player.sk.hammer.n, at: S.player.sk.hammer.at, turn: S.turn }; });
  ok('用過一次：次數 1、下次第 10 回合', st.n === 1 && st.at === 10, JSON.stringify(st));
  await goTurn(6); await p.waitForTimeout(100);
  ok('第 6 回合：大錘冷卻中（只剩空襲按鈕）、顯示第 10 回合可用', (await bar()).join() === '空襲剩 1/1 次' && /雷神之槌：第 10 回合可用/.test((await pills()).join('|')), (await bar()).join() + (await pills()).join('|'));
  // 第 8 回合：獵殺要先選取再按確認；攔截網立刻展開
  await goTurn(8); await p.waitForTimeout(100);
  const b8 = (await bar()).join(); ok('第 8 回合：空襲、獵殺、攔截網都可用', /空襲/.test(b8) && /自殺攻擊/.test(b8) && /攔截網/.test(b8), b8);
  await p.click('#controls .btn.skill:has-text("攔截網")'); await p.waitForTimeout(1500);
  ok('攔截網展開後按鈕消失、技能記為用過', !/攔截網/.test((await bar()).join()) && (await p.evaluate(() => __t.getS().player.shield && __t.getS().player.sk.shield.n === 1)));
  await p.click('#controls .btn.skill:has-text("自殺攻擊")');
  ok('獵殺只是選取，還沒發動', (await p.evaluate(() => __t.getS().mode)) === 'hunter' && (await p.$('#controls .btn:has-text("確認發動")')) !== null);
  await p.evaluate(() => { window.lastPointer = 'mouse'; }); await p.click('#enemyBoard .cell >> nth=3'); ok('選取獵殺時點棋盤不會誤發動', (await p.evaluate(() => __t.getS().phase)) === 'player');
  await p.click('#controls .btn.skill:has-text("自殺攻擊")'); ok('再按一次可取消獵殺', (await p.evaluate(() => __t.getS().mode)) === null);
  await p.click('#controls .btn.skill:has-text("自殺攻擊")'); await p.click('#controls .btn:has-text("確認發動")');
  await p.waitForFunction(() => ['player', 'over'].includes(__t.getS().phase) && __t.getS().animOwner !== 'me', null, { timeout: 20000 }).catch(() => {});
  ok('確認後獵殺發動並記為用過', (await p.evaluate(() => __t.getS().player.sk.hunter.n)) === 1);
  // 次數用完後不再出現
  await p.evaluate(() => { const S = __t.getS(); S.phase === 'player' || (S.phase = 'player'); S.player.sk.air.n = 1; S.player.sk.hammer.n = 2; });
  await goTurn(30); await p.waitForTimeout(100);
  ok('空襲、大錘次數用完後不再顯示按鈕或冷卻', !/空襲|雷神之槌/.test((await bar()).join() + (await pills()).join()), (await bar()).join() + (await pills()).join('|'));
  ok('無 JS 錯誤', errs.length === 0, errs.join('|'));
  await b.close(); console.log(bad ? 'FAIL skill_bar' : 'OK skill_bar'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL skill_bar', e.message); process.exit(1); });
