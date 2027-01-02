/* R7.2：隨機事件的畫面：濃霧（格子標記、點了不能攻擊）、徽章、開場提示、風暴偏移紀錄、補給空投紀錄、事件結束。 用法：node tests/event_ui.js */
const { chromium } = require('playwright');
let bad = 0; const ok = (n, c, x) => { console.log(c ? 'ok  ' : 'FAIL', n, c || x === undefined ? '' : x); if (!c) bad++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1100, height: 800 } }), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('mnb-lite', '1'); localStorage.setItem('mnb-anim', '0'); localStorage.setItem('mnb-sfx', '0'); localStorage.setItem('mnb-music', '0'); localStorage.setItem('mnb-reduce', '1'); });
  await p.goto('http://localhost:8769/index.html?test=1&events=1'); await p.waitForTimeout(800);
  // 只留下指定種類、每回合必定發生
  const only = k => p.evaluate(k => { const E = NV.data.events, keep = E.kinds[k]; window.__allKinds = window.__allKinds || E.kinds; E.kinds = { [k]: window.__allKinds[k] }; E.chance = 1; E.start = 1; }, k);
  const attack = async () => { const i = await p.evaluate(() => { const S = __t.getS(), n = S.enemy.map.length, F = NV.core.rules.fogged; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!S.enemy.map[r][c] && !F(S, 1, r, c)) return r * n + c; });
    await p.evaluate(() => { window.lastPointer = 'mouse'; }); await p.hover(`#enemyBoard .cell >> nth=${i}`); await p.click(`#enemyBoard .cell >> nth=${i}`);
    await p.waitForFunction(() => ['player', 'over'].includes(__t.getS().phase) && __t.getS().animOwner !== 'me', null, { timeout: 20000 }); await p.waitForTimeout(250); };
  // 把回合設成 t-1 後打一發：我方行動結束、敵方行動結束，核心開始第 t 回合並抽事件（回合結束時才公布）
  const goTurn = async t => { await p.evaluate(t => { __t.getS().turn = t - 1; }, t); await attack(); };
  const log = () => p.$eval('#log', e => e.textContent).catch(() => '');
  await p.evaluate(() => __t.newGame(3)); await p.click('text=開始戰鬥'); await p.waitForTimeout(300);
  // 濃霧
  await only('fog'); await p.evaluate(() => { NV.data.events.kinds.fog = { ...NV.data.events.kinds.fog, dur: [2, 2] }; });
  await goTurn(5); await p.waitForTimeout(150);
  const ev = await p.evaluate(() => JSON.stringify(__t.getS().event)); ok('濃霧事件已建立', /"kind":"fog"/.test(ev), ev);
  const nfog = await p.$$eval('#enemyBoard .cell.fog', e => e.length), nfogMine = await p.$$eval('#playerBoard .cell.fog', e => e.length);
  ok('敵方與我方棋盤各有 16 格霧', nfog === 16 && nfogMine === 16, nfog + ',' + nfogMine);
  const badge = await p.$eval('#evBadge', e => e.hidden ? '' : e.textContent); ok('徽章顯示名稱與剩餘回合', /濃霧.*剩 2 回合/.test(badge), badge);
  ok('開場有紀錄', /濃霧來襲/.test(await log()), await log());
  const idx = await p.$$eval('#enemyBoard .cell', e => e.findIndex(x => x.classList.contains('fog')));
  const before = await p.evaluate(() => JSON.stringify(__t.getS().enemy.map));
  await p.evaluate(() => { window.lastPointer = 'mouse'; }); await p.click(`#enemyBoard .cell >> nth=${idx}`); await p.waitForTimeout(300);
  ok('點霧中的格子：不會攻擊', (await p.evaluate(() => JSON.stringify(__t.getS().enemy.map))) === before && (await p.evaluate(() => __t.getS().phase)) === 'player');
  await p.evaluate(() => { NV.data.events.chance = 0; });
  await goTurn(6); await p.waitForTimeout(100);
  ok('下一回合霧剩 1 回合', /剩 1 回合/.test(await p.$eval('#evBadge', e => e.textContent)));
  await goTurn(7); await p.waitForTimeout(100);
  ok('事件結束：霧與徽章消失', (await p.$$eval('#enemyBoard .cell.fog', e => e.length)) === 0 && (await p.$eval('#evBadge', e => e.hidden)) && /結束了/.test(await log()), await log());
  // 風暴
  await only('storm'); await p.evaluate(() => { NV.data.events.kinds.storm = { ...NV.data.events.kinds.storm, dur: [3, 3] }; NV.data.events.chance = 1; });
  await goTurn(10); await p.waitForTimeout(150);
  ok('強風徽章', /強風.*剩 3 回合/.test(await p.$eval('#evBadge', e => e.textContent)));
  ok('強風時 html 有 ev-storm', await p.evaluate(() => document.documentElement.classList.contains('ev-storm')));
  let drifted = false;
  for (let k = 0; k < 6 && !drifted; k++) {
    const i = await p.evaluate(() => { const S = __t.getS(), n = S.enemy.map.length; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!S.enemy.map[r][c]) return r * n + c; });
    await p.hover(`#enemyBoard .cell >> nth=${i}`); await p.click(`#enemyBoard .cell >> nth=${i}`);
    await p.waitForFunction(() => ['player', 'over'].includes(__t.getS().phase) && __t.getS().animOwner !== 'me', null, { timeout: 20000 }); await p.waitForTimeout(150);
    drifted = /強風使攻擊|強風吹動/.test(await log());
  }
  ok('強風期間攻擊後有偏移紀錄', drifted, (await log()).slice(-200));
  // 補給空投
  await only('supply'); await p.evaluate(() => { NV.data.events.chance = 1; const S = __t.getS(); S.event = null; S.evLast = null; S.player.sk.hammer = { n: 1, at: 30 }; });
  await goTurn(12); await p.waitForTimeout(150);
  ok('補給空投有紀錄', /補給空投/.test(await log()), (await log()).slice(-200));
  ok('補給空投後事件不殘留', (await p.evaluate(() => __t.getS().event)) === null);
  ok('無 JS 錯誤', errs.length === 0, errs.join('|'));
  await b.close(); console.log(bad ? 'FAIL event_ui' : 'OK event_ui'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL event_ui', e.message); process.exit(1); });
