NV.lang = NV.pick();   /* 選定語言（?lang=…、上次的選擇，或預設繁體中文） */
/* config.js — 全域設定與狀態：戰役表(CAMPS)、艦種(SHIPS)、必殺技(SKILLS)、解鎖(UNLOCKS)、全域狀態 S、計時器 */

const RULES = NV.data.rules;
const RADAR_UNTIL = RULES.radarUntil, SONAR_TURN = RULES.sonarTurn;
const PVP_MAX_CAMP = RULES.pvpMaxCamp;
const PVP_MIN_CAMP = RULES.pvpMinCamp;   // 連線對戰只能使用此戰役（含）之後的戰場
const PVP_WINS = RULES.pvpWins;          // 連線對戰：先贏幾局
let N = 6, LAST = 14, SKILL_TURNS = [5, 10], CAMP = 0, FLEET = [];
const COLS = 'ABCDEFGHIJKL';
/* 關卡、艦艇、技能的數字都在 data/*.js（給同學改）；這裡只把資料組成遊戲用的物件，名稱經語系檔取字。 */
const SHIPS = {};
Object.entries(NV.data.ships).forEach(([key, d]) => { SHIPS[key] = { key, name: NV.t(d.name), size: d.size }; });
const CAMPS = NV.data.campaigns.map(c => ({ ...c, fleet: [...c.fleet], title: NV.t(c.title) }));
const UNLOCKS = NV.data.unlocks.map(u => ({ ...u, head: NV.t(u.head), desc: NV.t(u.desc), next: NV.t(u.next) }));
const SKILLS = {};
Object.entries(NV.data.skills).forEach(([key, d]) => { SKILLS[key] = { ship: d.ship, name: NV.t(d.name), desc: NV.t(d.desc) }; });
let UNL = 0;
function loadUnl() { try { UNL = Math.min(CAMPS.length - 1, Math.max(0, parseInt(localStorage.getItem('mnb-unl') || '0', 10) || 0)); } catch (e) {} }
function saveUnl() { try { localStorage.setItem('mnb-unl', String(UNL)); } catch (e) {} }
/* 這一關各技能「第一次可用」的回合（只算艦隊裡有來源艦的技能），給進度條標記用 */
function skillFirstTurns(c) { return [...new Set(Object.values(NV.data.skills).filter(d => c.fleet.includes(d.ship) && d.first < (c.turns || Infinity)).map(d => d.first))].sort((a, b) => a - b); }
function applyCamp(i) { CAMP = i; const c = CAMPS[i]; N = c.n; LAST = c.turns || Infinity; /* turns: 0＝沒有回合限制 */ SKILL_TURNS = skillFirstTurns(c); FLEET = c.fleet.map(k => SHIPS[k]); }
applyCamp(0);
const $ = id => document.getElementById(id);
/* 亂數：遊戲規則用的亂數（部署、AI、攔截、雷達、潛航…）都在規則核心（js/core）裡，走同一條「種子亂數」：同樣的種子＋同樣的操作會打出同樣的戰局。
   特效、音效、紙花這類只影響畫面的亂數仍用 Math.random，不會動到那條，所以開關動畫不會改變戰局。 */
const newSeed = () => 100000 + Math.floor(Math.random() * 900000);
const coord = (r, c) => COLS[c] + (r + 1);
// 是否「減少動畫」：只看玩家自己在遊戲內的選擇（預設關）。
// 不再自動跟隨系統的「減少動態效果」——學校電腦常把它設成開，會讓所有特效、影片一閃而過。
const SYS_REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
let REDUCE = false, LITE = false;
try { REDUCE = localStorage.getItem('mnb-reduce') === '1'; LITE = localStorage.getItem('mnb-lite') === '1'; } catch (e) {}
document.documentElement.classList.toggle('reduce', REDUCE); document.documentElement.classList.toggle('lite', LITE);

NV.urlSeed = (/[?&]seed=([\d-]+)/.exec(location.search) || [])[1] || null;
let S = null;
let lastPointer = 'mouse';
let previewAt = null;
let timers = [];

/* Timers */
function later(fn, ms) { const id = setTimeout(() => { timers = timers.filter(x => x !== id); fn(); }, ms); timers.push(id); }
function clearTimers() { timers.forEach(clearTimeout); timers = []; }
