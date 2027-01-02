/* 迷你海戰 Service Worker（由 tools/make_pwa.py 產生，請改 tools/sw.template.js 再重跑，不要直接改 sw.js）
   策略：第一次連網時把全部檔案存起來；之後一律先用存好的（離線可玩）。
   有新版本時（VERSION 不同）：背景下載新檔，下次開啟遊戲就換新。
   影片需要支援 Range 請求（拖曳／播放），所以這裡自己切片回應 206。 */
const VERSION = '3927b2a60c87';
const CACHE = 'mini-naval-' + VERSION;
const FILES = [
 "./",
 "LICENSE",
 "index.html",
 "manifest.webmanifest",
 "assets/air.jpg",
 "assets/air.mp4",
 "assets/bgm.js",
 "assets/cannon.mp4",
 "assets/dive.mp4",
 "assets/fleet.mp4",
 "assets/hammer.jpg",
 "assets/hammer.mp4",
 "assets/intercept.mp4",
 "assets/nuke.mp4",
 "assets/peerjs.min.js",
 "assets/radar.mp4",
 "assets/recon.mp4",
 "assets/win.mp4",
 "css/style.css",
 "data/campaigns.js",
 "data/events.js",
 "data/rules.js",
 "data/ships.js",
 "data/skills.js",
 "data/upgrades.js",
 "data/validate.js",
 "icons/apple-touch-icon.png",
 "icons/icon-192.png",
 "icons/icon-512.png",
 "icons/icon-maskable-512.png",
 "js/assets.js",
 "js/audio.js",
 "js/board-canvas.js",
 "js/config.js",
 "js/dialogs.js",
 "js/engine.js",
 "js/fx.js",
 "js/game.js",
 "js/main.js",
 "js/mobile.js",
 "js/multiui.js",
 "js/music.js",
 "js/nv.js",
 "js/pvp.js",
 "js/pwa.js",
 "js/render.js",
 "js/ships-art.js",
 "js/ui-settings.js",
 "js/upgrades.js",
 "js/core/game.js",
 "js/core/multi.js",
 "js/core/rng.js",
 "js/core/rules.js",
 "locales/en.js",
 "locales/zh-TW.js"
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(new Request(f, { cache: 'reload' }))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mini-naval-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function ranged(req, res) {
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  if (!m || !res || res.status !== 200) return res;
  const buf = await res.arrayBuffer(), len = buf.byteLength;
  let s = m[1] === '' ? Math.max(0, len - Number(m[2])) : Number(m[1]);
  let e = m[1] === '' || m[2] === '' ? len - 1 : Math.min(Number(m[2]), len - 1);
  if (s > e || s >= len) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + len } });
  return new Response(buf.slice(s, e + 1), { status: 206, statusText: 'Partial Content', headers: {
    'Content-Type': res.headers.get('Content-Type') || 'application/octet-stream',
    'Content-Length': String(e - s + 1), 'Content-Range': 'bytes ' + s + '-' + e + '/' + len, 'Accept-Ranges': 'bytes' } });
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;   // 連線對戰的 PeerJS 雲端服務等外部請求不攔
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    let res = await c.match(req, { ignoreSearch: true });
    if (!res && req.mode === 'navigate') res = await c.match('./index.html');
    if (res) return req.headers.get('range') ? ranged(req, res) : res;
    try { return await fetch(req); } catch (err) { return new Response('離線中，這個檔案還沒存下來', { status: 503 }); }
  })());
});
