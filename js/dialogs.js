/* dialogs.js — 對話框、結算畫面、獎盃、toast */

/* Modal / toast */
function shapeHTML(mode, dir) {
  const on = new Set(pattern(mode, dir, 2, 2).map(([a, b]) => a * 5 + b));
  let h = '<span class="shape" aria-hidden="true">';
  for (let i = 0; i < 25; i++) h += `<i class="${on.has(i) ? 'on' : ''}"></i>`;
  return h + '</span>';
}
function openSkillMenu() {
  const d = $('dialog'), opts = [];
  const P = S.player, pc = getShip(P, 'carrier'), pb = getShip(P, 'battleship'), ps = getShip(P, 'sub');
  if (!pc.sunk) opts.push(NV.t('dialogs.001', { p0: SKILLS.air.desc, p1: shapeHTML('air') }));
  if (!pb.sunk) opts.push(NV.t('dialogs.002', { p0: SKILLS.hammer.desc, p1: shapeHTML('hammer', 'h') }));
  if (okShip(P, 'hunter') && suicideTargets(S.enemy).length) opts.push(NV.t('dialogs.003', { p0: SKILLS.hunter.desc }));
  if (okShip(P, 'interceptor')) {
    if (P.shield) opts.push(NV.t('dialogs.004', { p0: S.pvp ? '1/6' : playerShieldRate() === 1 / 5 ? '1/5' : '1/6' }));
    else opts.push(NV.t('dialogs.005', { p0: SKILLS.shield.desc }));
  }
  if (!ps.sunk) opts.push(NV.t('dialogs.006', { p0: LAST }));
  opts.push(NV.t('dialogs.007'));
  const none = !opts.some(o => o.includes('skill"'));
  d.innerHTML = NV.t('dialogs.010', { p0: S.turn, p1: none ? NV.t('dialogs.008') : NV.t('dialogs.009'), p2: opts.join('') });
  d.querySelectorAll('.opt:not([disabled])').forEach(b => b.addEventListener('click', () => chooseSkill(b.dataset.m || null)));
  $('modal').hidden = false;
  const first = d.querySelector('.opt:not([disabled])'); first && first.focus();
}
function showAdvance() {
  const u = UNLOCKS[S.camp];
  const art = u.kind === 'ship'
    ? `<div class="unlock-art"><div class="shipimg">${shipSVG({ key: u.key, size: SHIPS[u.key].size, h: true }, false)}</div></div>`
    : `<div class="unlock-art radar"><div class="sweep"></div></div>`;
  const nm = u.kind === 'ship' ? NV.t('dialogs.011', { p0: SHIPS[u.key].name, p1: SHIPS[u.key].size }) : NV.t('dialogs.012');
  $('dialog').innerHTML = NV.t('dialogs.013', { p0: S.camp + 1, p1: u.head, p2: art, p3: nm, p4: u.desc, p5: u.next, p6: S.result.reason });
  $('dialog').classList.add('unlock');
  $('rClose').addEventListener('click', closeModal);
  $('rNext').addEventListener('click', () => newGame(S.camp + 1));
  $('modal').hidden = false;
  SFX.fanfare();
  $('rNext').focus();
}
/* 結果畫面：通關／連線勝利先播慶祝影片，戰役 1～3 過關先播過場影片（「必殺技動畫」關閉時略過影片） */
function showResult(first) {
  if (!S.result) return;
  const outcome = S.result.outcome;
  let vid = null;
  if (first && outcome === 'win') vid = (S.pvp || S.camp === CAMPS.length - 1) ? 'winVid' : (UNLOCKS[S.camp].kind === 'ship' ? 'fleetVid' : 'radarVid');
  if (vid && vidOK()) {
    const tok = S; closeModal();
    playVideo(assetURL(vid)).then(() => { if (S === tok && S.phase === 'over') showResultNow(first); });
    return;
  }
  showResultNow(first);
}
function showResultNow(first) {
  if (!S.result) return;
  const { outcome, reason } = S.result;
  closeModal();
  if (S.pvp) {
    const t = { win: NV.t('dialogs.014'), lose: NV.t('dialogs.015'), draw: NV.t('dialogs.016') }[outcome];
    const m = S.pvp.match, rr = S.pvp.role, mine = m ? m.wins[rr] : 0, theirs = m ? m.wins[rr === 'host' ? 'guest' : 'host'] : 0;
    const over = m && m.over, champ = over ? (over === rr ? NV.t('dialogs.017') : NV.t('dialogs.018')) : '';
    const nextNote = !m ? '' : over ? '' : outcome === 'draw' ? NV.t('dialogs.019') : (outcome === 'lose' ? NV.t('dialogs.020') : NV.t('dialogs.021'));
    $('dialog').innerHTML = NV.t('dialogs.025', { p0: m ? m.game : 1, p1: outcome === 'draw' ? 'draw' : '', p2: t, p3: reason, p4: m ? NV.t('dialogs.022', { p0: mine, p1: theirs, p2: champ ? '<br><b>' + champ + '</b>' : '', p3: nextNote ? '<br>' + nextNote : '' }) : '', p5: over ? NV.t('dialogs.023') : NV.t('dialogs.024') });
    $('rClose').addEventListener('click', closeModal); $('rLeave').addEventListener('click', pvpLeave); $('rAgain').addEventListener('click', pvpRematch);
    $('modal').hidden = false; if (first && outcome === 'win') SFX.fanfare();
    if (outcome === 'win') {   // 勝利者：慶祝影片之後出現獎盃
      const el = document.createElement('div'); el.id = 'ending'; el.className = 'ending win';
      const colors = ['#ffd36b', '#ff6a50', '#6cc0ff', '#8fd3ae', '#fff']; let conf = '';
      for (let i = 0; i < 28; i++) conf += `<i class="conf" style="left:${Math.random() * 100}%;background:${colors[i % 5]};animation-duration:${2.5 + Math.random() * 3}s;animation-delay:${-Math.random() * 5}s"></i>`;
      el.innerHTML = NV.t('dialogs.028', { p0: conf, p1: TROPHY, p2: over ? NV.t('dialogs.026') : NV.t('dialogs.027'), p3: reason, p4: mine, p5: theirs });
      document.body.appendChild(el); $('tClose').addEventListener('click', () => el.remove()); $('tClose').focus();
    }
    return;
  }
  if (outcome === 'draw') return showDraw();
  const lastCamp = S.camp === CAMPS.length - 1;
  if (outcome === 'win' && !lastCamp) return showAdvance();
  const el = document.createElement('div'); el.id = 'ending'; el.className = 'ending ' + outcome;
  const againText = outcome === 'win' ? NV.t('dialogs.029') : NV.t('dialogs.030');
  const btns = NV.t('dialogs.031', { p0: againText });
  if (outcome === 'win') {
    const colors = ['#ffd36b', '#ff6a50', '#6cc0ff', '#8fd3ae', '#fff'];
    let conf = '';
    for (let i = 0; i < 28; i++) conf += `<i class="conf" style="left:${Math.random() * 100}%;background:${colors[i % 5]};animation-duration:${2.5 + Math.random() * 3}s;animation-delay:${-Math.random() * 5}s"></i>`;
    el.innerHTML = NV.t('dialogs.032', { p0: conf, p1: TROPHY, p2: reason, p3: btns });
    if (first) SFX.fanfare();
  } else {
    el.innerHTML = NV.t('dialogs.033', { p0: reason, p1: btns });
    if (!first) el.style.animation = 'none', el.style.background = '#000', el.querySelector('.after').style.animation = 'fadein .3s forwards';
    if (first) sadMode(true); else if (!A.sad) sadMode(true);
  }
  document.body.appendChild(el);
  $('rClose').addEventListener('click', () => el.remove());
  $('rAgain').addEventListener('click', () => newGame(outcome === 'win' ? 0 : S.camp));
  $('rAgain').focus();
}
const TROPHY = `<svg viewBox="0 0 240 300" aria-hidden="true">
  <defs>
    <linearGradient id="gB" x1="0" x2="1"><stop offset="0" stop-color="#5a3a05"/><stop offset=".12" stop-color="#b57d14"/><stop offset=".3" stop-color="#fff2b8"/><stop offset=".45" stop-color="#f3c84a"/><stop offset=".7" stop-color="#b9831a"/><stop offset=".88" stop-color="#7c5309"/><stop offset="1" stop-color="#4c3004"/></linearGradient>
    <linearGradient id="gV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b0"/><stop offset=".5" stop-color="#d9a52c"/><stop offset="1" stop-color="#8a5c0d"/></linearGradient>
    <linearGradient id="gH" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2b8"/><stop offset=".5" stop-color="#d4a02a"/><stop offset="1" stop-color="#7a4f08"/></linearGradient>
    <linearGradient id="mB" x1="0" x2="1"><stop offset="0" stop-color="#0b0b10"/><stop offset=".25" stop-color="#34343f"/><stop offset=".5" stop-color="#1b1b23"/><stop offset="1" stop-color="#07070a"/></linearGradient>
    <radialGradient id="inner" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="#ffe9a0"/><stop offset="1" stop-color="#6e4709"/></radialGradient>
    <radialGradient id="shadow"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
    <g id="leaf"><path d="M0,0 C6,-5 16,-5 24,0 C16,5 6,5 0,0 Z" fill="url(#gH)" stroke="#6b4508" stroke-width=".8"/><path d="M2,0 H22" stroke="#6b4508" stroke-width=".7"/></g>
    <g id="spark"><path d="M0,-11 L2,-2 L11,0 L2,2 L0,11 L-2,2 L-11,0 L-2,-2 Z" fill="#fff"/></g>
  </defs>
  <ellipse cx="120" cy="280" rx="96" ry="12" fill="url(#shadow)"/>
  <!-- handles -->
  <g fill="none" stroke-linecap="round">
    <path d="M66,50 C18,40 6,98 46,118 C58,124 66,118 70,110" stroke="#4a2f04" stroke-width="12"/>
    <path d="M66,50 C18,40 6,98 46,118 C58,124 66,118 70,110" stroke="url(#gH)" stroke-width="9"/>
    <path d="M64,56 C28,50 20,92 48,110" stroke="#fff6c8" stroke-width="2" opacity=".75"/>
    <path d="M174,50 C222,40 234,98 194,118 C182,124 174,118 170,110" stroke="#4a2f04" stroke-width="12"/>
    <path d="M174,50 C222,40 234,98 194,118 C182,124 174,118 170,110" stroke="url(#gH)" stroke-width="9"/>
    <path d="M176,56 C212,50 220,92 192,110" stroke="#fff6c8" stroke-width="2" opacity=".6"/>
  </g>
  <!-- cup body -->
  <path d="M60,42 C60,112 80,152 120,162 C160,152 180,112 180,42 Z" fill="url(#gB)" stroke="#5a3a05" stroke-width="2"/>
  <ellipse cx="120" cy="42" rx="60" ry="11" fill="url(#inner)" stroke="#6b4508" stroke-width="2"/>
  <ellipse cx="120" cy="44" rx="50" ry="7" fill="#3d2503" opacity=".55"/>
  <path d="M60,42 Q120,60 180,42" fill="none" stroke="#fff2b8" stroke-width="2.5" opacity=".7"/>
  <path d="M63,62 Q120,80 177,62 L176,70 Q120,88 64,70 Z" fill="url(#gV)" stroke="#6b4508" stroke-width="1.2"/>
  <!-- laurel wreath -->
  <g transform="translate(120,150)">
    <use href="#leaf" transform="rotate(-165) translate(14,0) rotate(-20)"/><use href="#leaf" transform="rotate(-150) translate(30,0) rotate(-10)"/><use href="#leaf" transform="rotate(-135) translate(46,0)"/>
    <use href="#leaf" transform="scale(-1,1) rotate(-165) translate(14,0) rotate(-20)"/><use href="#leaf" transform="scale(-1,1) rotate(-150) translate(30,0) rotate(-10)"/><use href="#leaf" transform="scale(-1,1) rotate(-135) translate(46,0)"/>
  </g>
  <!-- medallion -->
  <circle cx="120" cy="108" r="27" fill="url(#gV)" stroke="#5a3a05" stroke-width="2.5"/>
  <circle cx="120" cy="108" r="21" fill="url(#inner)" stroke="#fff2b8" stroke-width="1.5"/>
  <polygon points="120,92 125,104 138,104 128,112 132,125 120,117 108,125 112,112 102,104 115,104" fill="url(#gH)" stroke="#6b4508" stroke-width="1"/>
  <!-- gloss -->
  <path d="M72,56 C70,98 84,134 106,152" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".38"/>
  <path d="M164,60 C166,92 158,120 148,138" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".28"/>
  <!-- stem -->
  <ellipse cx="120" cy="164" rx="24" ry="8" fill="url(#gB)" stroke="#5a3a05" stroke-width="1.5"/>
  <path d="M108,168 C110,184 112,192 106,204 H134 C128,192 130,184 132,168 Z" fill="url(#gB)" stroke="#5a3a05" stroke-width="1.5"/>
  <ellipse cx="120" cy="186" rx="17" ry="6.5" fill="url(#gB)" stroke="#5a3a05" stroke-width="1.5"/>
  <path d="M96,206 Q120,196 144,206 L156,224 H84 Z" fill="url(#gB)" stroke="#5a3a05" stroke-width="2"/>
  <ellipse cx="120" cy="224" rx="36" ry="6" fill="url(#gV)" stroke="#5a3a05" stroke-width="1.5"/>
  <!-- marble plinth -->
  <path d="M62,230 H178 L188,270 H52 Z" fill="url(#mB)" stroke="#000" stroke-width="1.5"/>
  <path d="M62,230 H178" stroke="#fff2b8" stroke-width="2.5"/>
  <path d="M70,238 L84,266 M100,236 L92,268 M154,236 L170,266" stroke="#fff" stroke-width=".8" opacity=".16"/>
  <rect x="94" y="240" width="52" height="20" rx="2" fill="url(#gH)" stroke="#5a3a05" stroke-width="1.2"/>
  <path d="M101,247 H139 M105,253 H135" stroke="#6b4508" stroke-width="2" stroke-linecap="round"/>
  <rect x="48" y="270" width="144" height="12" rx="2" fill="url(#gB)" stroke="#5a3a05" stroke-width="1.5"/>
  <!-- sparkles -->
  <use class="tw" href="#spark" transform="translate(82,62) scale(.8)"/>
  <use class="tw tw2" href="#spark" transform="translate(160,92) scale(.55)"/>
  <use class="tw tw3" href="#spark" transform="translate(104,24) scale(.7)"/>
  <use class="tw tw2" href="#spark" transform="translate(30,100) scale(.6)"/>
</svg>`;
function showDraw() {
  const { reason } = S.result;
  $('dialog').innerHTML = NV.t('dialogs.034', { p0: reason, p1: alive(S.player).length, p2: alive(S.enemy).length, p3: S.turn });
  $('rClose').addEventListener('click', closeModal);
  $('rAgain').addEventListener('click', () => newGame(S.camp));
  $('modal').hidden = false;
  $('rAgain').focus();
}
function closeModal() { $('modal').hidden = true; $('dialog').classList.remove('unlock', 'assets'); const e = $('ending'); if (e) e.remove(); }
let toastTimer;
function toast(text, kind) {
  const t = $('toast');
  t.textContent = text; t.className = 'toast' + (kind ? ' ' + kind : ''); t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 1800);
}
