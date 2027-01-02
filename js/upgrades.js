/* upgrades.js — 戰役間升級的畫面與存檔（R7.3／R7.4）。規則數字在 data/upgrades.js，效果由規則核心（js/core/rules.js 的 modOf）套用。
   存檔：localStorage 'mnb-up' ＝ { pts, own:{項目id:1}, got:{戰役編號: 0|1|2}, reach:玩到的最遠戰役編號 } */
const UPD = NV.data.upgrades;
let UPS = { pts: 0, own: {}, got: {}, reach: 0 }, upTab = 'armor';
try {
  const j = JSON.parse(localStorage.getItem('mnb-up') || 'null');
  if (j) {
    UPS = { pts: j.pts | 0, own: j.own || {}, got: j.got || {}, reach: j.reach | 0 };
    if (j.lv && !j.own) { UPS.pts += 5 * 3; UPS.own = {}; }   // 舊版（3 類各 2 級）存檔：已買的升級全額退回點數，請重新選購
  }
} catch (e) {}
const saveUp = () => { try { localStorage.setItem('mnb-up', JSON.stringify(UPS)); } catch (e) {} };
const upItem = id => UPD.items.find(i => i.id === id);
function upIds() { return UPD && UPD.on ? Object.keys(UPS.own).filter(k => UPS.own[k] && upItem(k)) : null; }
function upReach(camp) { if (camp > UPS.reach) { UPS.reach = camp; saveUp(); } }
/* 這個項目現在能不能買？回傳 null＝可以，否則回傳原因文字 */
function upLock(it) {
  if (UPS.own[it.id]) return NV.t('up.055');
  if (it.soon) return NV.t('up.053');
  if (it.gate && UPS.reach < UPD.gates[it.gate]) return it.gate === 'scout' ? NV.t('up.050') : it.gate === 'phantomFoe' ? NV.t('up.051') : it.gate === 'armorFoe' ? NV.t('up.057') : NV.t('up.052');
  const miss = (it.req || []).find(r => !UPS.own[r]);
  if (miss) return NV.t('up.054', { p0: NV.t(upItem(miss).name).split('：')[0].split(':')[0] });
  return null;
}
/* 單人戰役獲勝：領點數（每關基本點、加成各只領一次）。perfect＝我方沒有艦艇被擊沉（沒有回合上限的關卡用來算加成）。回傳 { gain, fast, dup } */
function upAward(camp, turn, last, perfect) {
  if (!UPD || !UPD.on) return { gain: 0, fast: 0, dup: false };
  const got = UPS.got[camp] | 0, fast = isFinite(last) ? (turn <= Math.floor(last * UPD.fast) ? 1 : 0) : (perfect ? 1 : 0);
  let gain = 0, bonus = 0;
  if (got < 1) gain += UPD.win;
  if (fast && got < 2) { gain += UPD.bonus; bonus = UPD.bonus; }
  UPS.got[camp] = Math.max(got, fast ? 2 : 1); UPS.pts += gain; saveUp();
  return { gain, fast: bonus, dup: gain === 0 };
}
/* 重新分配：已買的升級全部退回點數（不影響已領的過關點數紀錄） */
function upRefund() { UPS.pts += Object.keys(UPS.own).reduce((t, k) => t + (upItem(k) ? upItem(k).cost : 0), 0); UPS.own = {}; saveUp(); }
function upResetAll() { UPS = { pts: 0, own: {}, got: {}, reach: 0 }; saveUp(); }
function upApplyNow() { if (S && !S.pvp && !S.multi && S.phase === 'setup') { CG.setUp(S, upIds()); render(); } }
function upBuy(id) {
  const it = upItem(id); if (!it || upLock(it) || UPS.pts < it.cost) return;
  UPS.pts -= it.cost; UPS.own[id] = 1; saveUp(); upApplyNow();
}
function upGainLine(a) { return a.gain ? NV.t('up.022', { p0: a.gain, p1: UPS.pts, p2: a.fast ? NV.t('up.023', { p0: a.fast }) : '' }) : NV.t('up.024'); }
function openUpgrades(keepScroll) {
  const box = $('dialog'), sc = keepScroll ? (box.querySelector('.up-list') || {}).scrollTop | 0 : 0;
  const tabs = UPD.cats.map(([k, nk]) => {
    const n = UPD.items.filter(i => i.cat === k && UPS.own[i.id]).length, t = UPD.items.filter(i => i.cat === k).length;
    return `<button type="button" class="btn up-tab${k === upTab ? ' primary' : ''}" data-tab="${k}">${NV.t(nk)} ${n}/${t}</button>`;
  }).join('');
  const rows = UPD.items.filter(i => i.cat === upTab).map(it => {
    const lock = upLock(it), own = !!UPS.own[it.id], can = !lock && UPS.pts >= it.cost;
    const act = own ? `<b class="up-own">✔ ${NV.t('up.055')}</b>` : lock ? `<span class="up-lock">🔒 ${lock}</span>` : can ? `<button type="button" class="btn primary" data-up="${it.id}">${NV.t('up.013', { p0: it.cost })}</button>` : `<button type="button" class="btn" disabled>${NV.t('up.013', { p0: it.cost })}・${NV.t('up.015')}</button>`;
    return `<li class="up-item${own ? ' own' : ''}${lock && !own ? ' locked' : ''}"><div class="up-name">${NV.t(it.name)}</div><div class="up-act">${act}</div></li>`;
  }).join('');
  const fromWin = !!(S && S.phase === 'over' && S.result && S.result.outcome === 'win' && !S.pvp && S.camp < CAMPS.length - 1);
  box.classList.remove('unlock'); box.classList.add('upg');
  box.innerHTML = `<h2>${NV.t('up.010')} <small class="up-pts">${NV.t('up.011', { p0: UPS.pts })}</small></h2><div class="up-tabs">${tabs}</div><ul class="up-list">${rows}</ul><p class="u-desc up-note">${NV.t('up.025', { p0: UPD.win, p1: UPD.bonus })}<br>${NV.t('up.017')}</p><div class="controls up-foot"><button type="button" class="btn" id="upReset">${NV.t('up.018')}</button><button type="button" class="btn${fromWin ? '' : ' primary'}" id="upClose">${NV.t('up.020')}</button>${fromWin ? `<button type="button" class="btn primary" id="upNext">${NV.t('up.058')}</button>` : ''}</div>`;
  box.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { upTab = b.dataset.tab; openUpgrades(); }));
  box.querySelectorAll('[data-up]').forEach(b => b.addEventListener('click', () => { upBuy(b.dataset.up); openUpgrades(true); }));
  $('upClose').addEventListener('click', () => { closeModal(); if (fromWin) showAdvance(); });
  if (fromWin) $('upNext').addEventListener('click', () => { closeModal(); newGame(S.camp + 1); });
  $('upReset').addEventListener('click', () => { if (confirm(NV.t('up.019'))) { upRefund(); upApplyNow(); openUpgrades(true); } });
  $('modal').hidden = false; const l = box.querySelector('.up-list'); if (l) l.scrollTop = sc; $('upClose').focus({ preventScroll: true });
}
$('upBtn').addEventListener('click', () => openUpgrades());
