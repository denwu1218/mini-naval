/* ui-settings.js — 上方工具列按鈕：音樂/音效/動畫/3D/自訂素材面板 */

function syncAudioButtons() {
  const m = $('musicBtn'), s = $('sfxBtn');
  m.setAttribute('aria-pressed', A.musicOn); m.textContent = NV.t('ui_settings.001') + (A.musicOn ? NV.t('ui_settings.002') : NV.t('ui_settings.003'));
  s.setAttribute('aria-pressed', A.sfxOn); s.textContent = NV.t('ui_settings.004') + (A.sfxOn ? NV.t('ui_settings.002') : NV.t('ui_settings.003'));
  const rb = $('reduceBtn'); rb.setAttribute('aria-pressed', REDUCE); rb.textContent = NV.t('ui_settings.005') + (REDUCE ? NV.t('ui_settings.002') : NV.t('ui_settings.003'));
  const lb = $('liteBtn'); lb.setAttribute('aria-pressed', LITE); lb.textContent = NV.t('ui_settings.006') + (LITE ? NV.t('ui_settings.002') : NV.t('ui_settings.003'));
  CV.sync();
  const an = $('animBtn'); an.setAttribute('aria-pressed', A.animOn); an.textContent = NV.t('ui_settings.007') + (A.animOn ? NV.t('ui_settings.002') : NV.t('ui_settings.003'));
}
function apply3D() {
  const on = !!S && S.camp >= 3, d = on && A.d3 && !LITE;
  const b = $('d3Btn'); b.hidden = !on; b.setAttribute('aria-pressed', d); b.textContent = NV.t('ui_settings.008') + (d ? '3D' : NV.t('ui_settings.009'));
  document.querySelectorAll('.board-wrap').forEach(w => w.classList.toggle('d3', d));
}
$('d3Btn').addEventListener('click', () => {
  A.d3 = !A.d3;
  try { localStorage.setItem('mnb-3d', A.d3 ? '1' : '0'); } catch (e) {}
  apply3D();
});
function openAssets() {
  if (!S || !['setup', 'player', 'over'].includes(S.phase)) { toast(NV.t('ui_settings.010'), 'info'); return; }
  const d = $('dialog'); d.classList.add('assets');
  d.innerHTML = NV.t('ui_settings.015', { p0: ASSET_INFO.map(it => { const c = A.custom[it.k]; return NV.t('ui_settings.014', { p0: it.label, p1: c ? NV.t('ui_settings.011') + c.name : NV.t('ui_settings.012'), p2: it.accept, p3: it.k, p4: c ? NV.t('ui_settings.013', { p0: it.k }) : '' }); }).join('') });
  d.querySelectorAll('input[type=file]').forEach(inp => inp.addEventListener('change', async () => {
    const f = inp.files[0]; if (!f) return;
    if (f.size > 60 * 1024 * 1024) { toast(NV.t('ui_settings.016'), 'info'); return; }
    const ok = await setCustomAsset(inp.dataset.k, f); if (!ok) toast(NV.t('ui_settings.017'), 'info'); openAssets();
  }));
  d.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', async () => { await setCustomAsset(b.dataset.r, null); openAssets(); }));
  $('aClose').addEventListener('click', closeModal);
  $('modal').hidden = false;
}
$('assetBtn').addEventListener('click', openAssets);
function setFlag(k, v) { try { localStorage.setItem(k, v ? '1' : '0'); } catch (e) {} }
$('reduceBtn').addEventListener('click', () => {
  REDUCE = !REDUCE; setFlag('mnb-reduce', REDUCE); document.documentElement.classList.toggle('reduce', REDUCE); syncAudioButtons();
});
$('liteBtn').addEventListener('click', () => {
  LITE = !LITE; setFlag('mnb-lite', LITE); document.documentElement.classList.toggle('lite', LITE); syncAudioButtons(); apply3D();
});
$('animBtn').addEventListener('click', () => {
  A.animOn = !A.animOn;
  try { localStorage.setItem('mnb-anim', A.animOn ? '1' : '0'); } catch (e) {}
  syncAudioButtons();
});
$('musicBtn').addEventListener('click', () => {
  A.musicOn = !A.musicOn;
  try { localStorage.setItem('sgn-music', A.musicOn ? '1' : '0'); } catch (e) {}
  ensureAudio();
  if (A.musicOn) playBgm(); else { stopMusic(); stopSad(); }
  syncAudioButtons();
});
$('sfxBtn').addEventListener('click', () => {
  A.sfxOn = !A.sfxOn;
  try { localStorage.setItem('sgn-sfx', A.sfxOn ? '1' : '0'); } catch (e) {}
  ensureAudio();
  if (A.sfx) A.sfx.gain.value = A.sfxOn ? 0.8 : 0;
  syncAudioButtons();
});
