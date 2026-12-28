/* 單檔版：建置後單獨放在空資料夾以 file:// 開啟（模擬 Android 以 content:// 只能讀單一檔案），要有樣式、畫布、素材、沒有任何錯誤 */
const { chromium } = require('playwright'); const { execFileSync } = require('child_process'); const fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'single-')), f = path.join(dir, 'game.html');
  execFileSync('python3', [path.join(__dirname, '..', 'tools', 'build_single.py'), f]);
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true })).newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('requestfailed', r => errs.push('reqfail ' + r.url().slice(0, 60))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 100)); });
  await p.goto('file://' + f); await p.waitForTimeout(1500);
  const i = await p.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, cv: document.querySelectorAll('canvas.bcv').length, vid: ASSET_DEFAULT.nukeVid.startsWith('data:video/mp4'), bgm: !!window.BGM_B64, peer: !!window.Peer, cells: document.querySelectorAll('#enemyBoard .cell').length }));
  await p.evaluate(() => document.querySelector('#controls .btn.primary').click()); await p.waitForTimeout(300);
  await p.tap('#enemyBoard .cell >> nth=8'); await p.waitForTimeout(2500);   // 橫放手機：普通攻擊點一下就開火
  const turn = await p.evaluate(() => document.getElementById('turnNum').textContent);
  console.log(JSON.stringify(i), 'turn', turn, 'errors', errs);
  const pass = i.bg === 'rgb(10, 26, 41)' && i.cv === 2 && i.vid && i.bgm && i.peer && i.cells === 36 && turn === '02' && !errs.length;
  console.log(pass ? 'OK single_file' : 'FAIL single_file'); process.exitCode = pass ? 0 : 1; await b.close(); fs.rmSync(dir, { recursive: true, force: true });
})();
