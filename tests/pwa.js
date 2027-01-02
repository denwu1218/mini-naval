/* PWA 測試：註冊 Service Worker → 全部檔案存進快取 → 離線重新整理仍能開、影片 Range(206) 可用 → 改版後舊快取被清掉＋提示更新 */
const { chromium } = require('playwright'), fs = require('fs'), cp = require('child_process'), http = require('http'), path = require('path');
const SRC = path.join(__dirname, '..'), TMP = '/tmp/pwa_site';
cp.execSync(`rm -rf ${TMP} && mkdir -p ${TMP} && cd ${SRC} && cp -r index.html manifest.webmanifest sw.js assets css data icons js locales tools ${TMP}/`);
fs.writeFileSync(TMP + '/.gitignore', 'x');   // 模擬 repo 裡有 dotfile：不可進快取清單
cp.execSync(`python3 ${TMP}/tools/make_pwa.py`);
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', mp4: 'video/mp4', webmanifest: 'application/manifest+json' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(TMP, u);
  if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', mime[f.split('.').pop()] || 'application/octet-stream'); r.end(fs.readFileSync(f)); });
let bad = 0; const ok = (n, c, x) => { console.log(c ? 'ok  ' : 'FAIL', n, x === undefined ? '' : x); if (!c) bad++; };
(async () => {
  await new Promise(r => srv.listen(8771, r)); const base = 'http://localhost:8771/';
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 900, height: 420 }, hasTouch: true });
  await ctx.addInitScript(() => { localStorage.setItem('mnb-sw', '1'); localStorage.setItem('mnb-lite', '1'); localStorage.setItem('mnb-reduce', '1'); localStorage.setItem('mnb-anim', '0'); });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  const m = await (await ctx.request.get(base + 'manifest.webmanifest')).json();
  ok('manifest 欄位', m.name === '迷你海戰' && m.start_url && m.icons.length >= 3 && m.display === 'fullscreen');
  for (const i of m.icons) ok('圖示可取得 ' + i.src, (await ctx.request.get(base + i.src)).ok());
  await p.goto(base); await p.evaluate(() => navigator.serviceWorker.ready);
  await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 });
  const want = JSON.parse(fs.readFileSync(TMP + '/sw.js', 'utf8').match(/const FILES = (\[[\s\S]*?\]);/)[1]).length;
  const info = await p.evaluate(async () => { const ks = await caches.keys(); const c = await caches.open(ks[0]); return { ks, n: (await c.keys()).length }; });
  const lst = JSON.parse(fs.readFileSync(TMP + '/sw.js', 'utf8').match(/const FILES = (\[[\s\S]*?\]);/)[1]);
  ok('預快取清單不含 dotfile（GitHub Pages 會 404）', !lst.some(f => f.split('/').some(x => x.startsWith('.') && x !== '.')));
  ok('快取檔案數 = 清單數', info.n === want, info.n + '/' + want);
  await ctx.setOffline(true); await p.reload(); await p.waitForFunction(() => window.NV && document.querySelector('.cell'), null, { timeout: 15000 });
  ok('離線重新整理後遊戲畫面出現', true);
  const rg = await p.evaluate(async () => { const r = await fetch('assets/nuke.mp4', { headers: { Range: 'bytes=0-99' } }); const t = await r.arrayBuffer(); return { s: r.status, n: t.byteLength, cr: r.headers.get('Content-Range') }; });
  ok('離線影片 Range 回 206', rg.s === 206 && rg.n === 100 && /^bytes 0-99\//.test(rg.cr), JSON.stringify(rg));
  const vd = await p.evaluate(() => new Promise(res => { const v = document.createElement('video'); v.muted = true; v.src = 'assets/nuke.mp4'; v.onloadedmetadata = () => res({ d: v.duration, w: v.videoWidth }); v.onerror = () => res({ err: v.error && v.error.code }); setTimeout(() => res({ timeout: 1 }), 8000); }));
  ok('離線影片可載入', vd.d > 0 && vd.w > 0, JSON.stringify(vd));
  await p.click('.cell').catch(() => {});   // 開始畫面或配置畫面點一下不應出錯
  await ctx.setOffline(false);
  // 改版：改一個檔案、重新產生 sw.js
  const old = info.ks[0]; fs.appendFileSync(TMP + '/js/main.js', '\n/* v2 */\n'); cp.execSync(`python3 ${TMP}/tools/make_pwa.py`);
  await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
  await p.waitForFunction(async o => { const ks = await caches.keys(); return ks.length === 1 && ks[0] !== o; }, old, { timeout: 20000 });
  ok('改版後只剩新版快取', true);
  await p.waitForFunction(() => [...document.querySelectorAll('.toast, [class*=toast]')].some(e => /新版本/.test(e.textContent)), null, { timeout: 5000 }).then(() => ok('顯示更新提示', true), () => ok('顯示更新提示', false));
  ok('無 JS 錯誤', errs.length === 0, errs.join('|'));
  await b.close(); srv.close(); console.log(bad ? 'FAIL pwa' : 'OK pwa'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL pwa', e.message); process.exit(1); });
