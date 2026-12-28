/* pwa.js — 「加到主畫面」安裝與離線快取（只在 http(s) 網址有效；file:// 與單檔版會自動略過）
   - 註冊 sw.js：第一次連網時把整個遊戲存到手機，之後離線也能玩
   - 瀏覽器允許安裝時，在選單顯示「安裝成 App」按鈕
   - 有新版本時提醒「重新開啟遊戲即可更新」
   自動測試（Playwright／webdriver）預設不註冊，避免快取干擾；測試要用時先設 localStorage['mnb-sw']='1'。 */
(function () {
  const audio = document.querySelector('.audio');
  let deferred = null;
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'chip'; btn.id = 'installBtn'; btn.hidden = true;
  btn.textContent = NV.t('pwa.001');
  if (audio) audio.appendChild(btn);
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; btn.hidden = false; });
  window.addEventListener('appinstalled', () => { deferred = null; btn.hidden = true; toast(NV.t('pwa.003'), 'info'); });
  btn.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt(); try { await deferred.userChoice; } catch (e) {}
    deferred = null; btn.hidden = true;
  });
  const web = location.protocol === 'http:' || location.protocol === 'https:';
  let force = false; try { force = localStorage.getItem('mnb-sw') === '1'; } catch (e) {}
  if (!web || !('serviceWorker' in navigator) || (navigator.webdriver && !force)) return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing; if (!w) return;
      w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast(NV.t('pwa.002'), 'info'); });
    });
  }).catch(() => { /* 不支援就當作沒有離線功能 */ });
})();
