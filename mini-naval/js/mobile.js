/* mobile.js — 手機橫式（Android）精簡版面：整個畫面不用捲動，棋盤放大，工具列收進「選單」。
   版面本身由 css/style.css 最後面的 @media 決定；這裡只做三件事：
   1. 精簡版面時，把次要的東西（戰役選擇、音樂音效開關、規則）搬進「選單」抽屜；回到大螢幕時搬回原位。
   2. 全螢幕按鈕（瀏覽器網址列會佔掉很多高度）；全螢幕時嘗試鎖定橫式。
   3. 直式手機顯示「請橫放」提示。 */
const COMPACT = matchMedia('(orientation: landscape) and (max-height: 540px)');
(function () {
  const drawer = document.createElement('div');
  drawer.id = 'drawer'; drawer.hidden = true;
  drawer.innerHTML = '<div class="drawer-box"><div class="drawer-head"><b></b><button type="button" class="btn" id="drawerClose"></button></div><div class="drawer-body" id="drawerBody"></div></div>';
  document.body.appendChild(drawer);
  const body = drawer.querySelector('#drawerBody');
  const menuBtn = document.createElement('button');
  menuBtn.type = 'button'; menuBtn.className = 'chip only-compact'; menuBtn.id = 'menuBtn';
  document.querySelector('.hright').appendChild(menuBtn);
  const fsBtn = document.createElement('button');
  fsBtn.type = 'button'; fsBtn.className = 'chip'; fsBtn.id = 'fsBtn';
  const canFs = !!(document.documentElement.requestFullscreen);
  fsBtn.hidden = !canFs;
  // 要搬動的區塊（原位置用註解節點記住）
  const picks = ['.camps', '.hright > div:first-child', 'details.rules'].map(sel => {
    const el = document.querySelector(sel), ph = document.createComment(sel);
    el.parentNode.insertBefore(ph, el); return { el, ph };
  });
  const audio = picks[1].el.querySelector('.audio'); if (audio) audio.appendChild(fsBtn);
  function labels() {
    menuBtn.textContent = NV.t('mobile.001'); drawer.querySelector('b').textContent = NV.t('mobile.002');
    drawer.querySelector('#drawerClose').textContent = NV.t('mobile.003');
    fsBtn.textContent = document.fullscreenElement ? NV.t('mobile.005') : NV.t('mobile.004');
    document.body.dataset.rotateHint = NV.t('mobile.006');
  }
  function layout() {
    if (COMPACT.matches) picks.forEach(p => body.appendChild(p.el));
    else { picks.forEach(p => p.ph.parentNode.insertBefore(p.el, p.ph.nextSibling)); drawer.hidden = true; }
    document.documentElement.classList.toggle('compact', COMPACT.matches);
  }
  menuBtn.addEventListener('click', () => { drawer.hidden = false; });
  drawer.addEventListener('click', e => { if (e.target === drawer || e.target.id === 'drawerClose') drawer.hidden = true; });
  // 手機（觸控）第一次點擊時自動進入全螢幕，網址列就會隱藏；可在選單關掉。只在第一次嘗試，之後使用者自己滑出全螢幕就不再強制。
  const afs = document.createElement('button'); afs.type = 'button'; afs.className = 'chip'; afs.id = 'afsBtn'; afs.hidden = !canFs || !matchMedia('(pointer: coarse)').matches;
  let autoFs = true; try { autoFs = localStorage.getItem('mnb-autofs') !== '0'; } catch (e) {}
  if (audio) audio.appendChild(afs);
  const afsLabel = () => { afs.setAttribute('aria-pressed', autoFs); afs.textContent = NV.t('mobile.007') + (autoFs ? NV.t('mobile.008') : NV.t('mobile.009')); };
  afs.addEventListener('click', () => { autoFs = !autoFs; try { localStorage.setItem('mnb-autofs', autoFs ? '1' : '0'); } catch (e) {} afsLabel(); });
  let triedFs = false;
  document.addEventListener('click', async () => {
    if (triedFs || !autoFs || !canFs || !matchMedia('(pointer: coarse)').matches || document.fullscreenElement) return;
    triedFs = true;
    try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { /* 不允許就算了 */ }
    labels();
  }, true);
  document.addEventListener('fullscreenchange', labels);
  afsLabel();
  fsBtn.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else { await document.documentElement.requestFullscreen(); if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); }
    } catch (e) { /* 部分瀏覽器不允許 */ }
    labels();
  });
  document.addEventListener('fullscreenchange', labels);
  COMPACT.addEventListener('change', layout);
  labels(); layout();
})();
