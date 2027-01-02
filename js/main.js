/* main.js — 啟動：載入存檔、初始化、熱重載掛鉤 */

/* 開場量 1.5 秒的畫面更新率；太慢就自動開省電模式（玩家可再手動關掉） */
function fpsProbe() {
  let seen; try { seen = localStorage.getItem('mnb-lite'); } catch (e) {}
  if (seen !== null || !window.requestAnimationFrame) return;
  let n = 0, t0 = 0;
  const f = t => { if (!t0) t0 = t; n++; if (t - t0 < 1500) return requestAnimationFrame(f);
    const fps = n / ((t - t0) / 1000);
    if (fps < 28) { LITE = true; setFlag('mnb-lite', true); document.documentElement.classList.add('lite'); syncAudioButtons(); apply3D(); toast(NV.t('main.001') + Math.round(fps) + NV.t('main.002'), 'info'); }
    else setFlag('mnb-lite', false); };
  requestAnimationFrame(f);
}

/* Boot */
function initLangBtn() {
  const b = $('langBtn'), L = NV.list();
  if (!b || L.length < 2) return;
  b.hidden = false; b.textContent = '🌐 ' + NV.names[NV.lang];
  b.addEventListener('click', () => NV.setLang(L[(L.indexOf(NV.lang) + 1) % L.length]));
}
function start(data) {
  NV.apply(); initLangBtn();
  syncAudioButtons();
  if (SYS_REDUCE) toast(NV.t('main.003'), 'info');
  setTimeout(fpsProbe, 2500);
  loadUnl();
  loadCustomAssets().then(loadBgm, loadBgm);
  $('camps').addEventListener('click', e => {
    const b = e.target.closest('.camp');
    if (b && !b.disabled && S && (S.phase === 'setup' || S.phase === 'over')) newGame(+b.dataset.i);
  });
  if (data && data.S && data.S.player && data.S.enemy && typeof data.S.camp === 'number' && !data.S.pvp) {
    S = data.S;
    applyCamp(S.camp);
    [S.player, S.enemy].forEach(x => { x.radar = x.radar || []; });
    setupBoards();
    if (S.phase === 'anim') S.phase = S.animOwner === 'foe' ? 'enemy' : 'player';
    render();
    if (S.phase === 'enemy') later(enemyTurn, 600);
    else if (S.phase === 'between') later(startTurn, 400);
    else if (S.phase === 'settle') later(S.turn >= LAST && alive(S.player).length && alive(S.enemy).length ? settle : () => finish(alive(S.enemy).length ? 'lose' : 'win', alive(S.enemy).length ? NV.t('main.004') : NV.t('main.005')), 400);
    else if (S.phase === 'over') showResult(false);
  } else newGame(UNL);
}
/* 熱重載不保留對局（狀態裡有亂數產生器，無法序列化）；重載後開新局 */
window.claude?.hot?.snapshot?.(() => ({ S: null }));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});

// 自動化測試掛鉤：網址加 ?test=1 才會暴露（見 tests/）
if (/[?&]test=1/.test(location.search) && !/[?&]events=1/.test(location.search)) NV.data.events.on = false;
if (/[?&]test=1/.test(location.search) && /[?&]events=1/.test(location.search)) NV.data.campaigns.forEach(c => { c.events = true; });   // 測試：events=1 時每一關都有事件
if (/[?&]test=1/.test(location.search)) window.__t = { getS: () => S, A, onTarget, useRadar, finish, newGame, startTurn, chooseSkill, fireHunter, mPick, mFireHunter, settle, getMIDI: () => MIDI, setLast: n => { LAST = n; S.last = n; }, finish, cutscene, resolveAttack, shieldBlocks, diveSpot, pattern, getShip, playerShieldRate, radarBlocks, bonusLine, useRadar, fire, startMulti, mSelect, CV };
