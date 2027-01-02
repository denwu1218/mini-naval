/* data/campaigns.js — 戰役表與解鎖畫面（要新增關卡，在 campaigns 陣列最後加一組）
   n       棋盤邊長（n×n，最大 12，座標 A～L）
   turns   回合上限（最後一回合結算）
   （必殺技的回合與冷卻改由 data/skills.js 的 first／cd／max 決定；艦隊裡沒有對應艦艇就沒有該技能）
   fleet   這一關的艦艇（填 data/ships.js 的 key）
   title   戰役名稱（語系檔的鍵）
   radar   true＝這一關有雷達（只有單人模式）
   nuke    true＝這一關有玩家手動發射的核彈（規則同多方模式；戰役 5 起）
   armor   數字＝敵方艦艇（潛艇除外）每格耐久（戰役 6 起是 2）
   events  true＝這一關會出現隨機事件（單人戰役才看這個；連線與多方模式一律有事件，見 data/events.js）；也可以填陣列＝只會出現這幾種事件（例：['supply', 'rain']）
   current true＝洋流：雙方布陣後、第一回合前，每艘船隨機偏移 1～2 格（戰役 6）
   unlocks 通關第 i 關後出現的解鎖畫面（第 1 項＝通關第 1 關…），鍵都在語系檔裡 */
NV.data = NV.data || {};
const _BASE3 = ['carrier', 'battleship', 'sub'];
const _F6 = [..._BASE3, 'interceptor', 'hunter', 'repair', 'scout'];   // 戰役 6 起的艦隊（12×12 地圖）
NV.data.campaigns = [
  { n: 6,  turns: 14, fleet: _BASE3,                                         title: 'config.006' },
  { n: 8,  turns: 20, fleet: [..._BASE3, 'interceptor'],                     title: 'config.007' },
  { n: 10, turns: 28, fleet: [..._BASE3, 'interceptor', 'hunter'],           title: 'config.008' },
  { n: 10, turns: 28, fleet: [..._BASE3, 'interceptor', 'hunter'],           title: 'config.009', radar: true },
  // 戰役 5～10：有隨機事件（events: true；見 data/events.js）；turns: 0＝沒有回合限制（打到一方全滅為止）。目前內容相同，之後再逐關調整
  { n: 10, turns: 0, nuke: true, fleet: [..._BASE3, 'interceptor', 'hunter'],           title: 'config.027', radar: true, events: true },
  { n: 12, turns: 0, nuke: true, fleet: _F6,           title: 'config.028', radar: true, armor: 2, current: true, events: ['supply', 'rain'] },
  { n: 12, turns: 0, nuke: true, fleet: _F6,           title: 'config.029', radar: true, events: true, armor: 2 },
  { n: 12, turns: 0, nuke: true, fleet: _F6,           title: 'config.030', radar: true, events: true, armor: 2 },
  { n: 12, turns: 0, nuke: true, fleet: _F6,           title: 'config.031', radar: true, events: true, armor: 2 },
  { n: 12, turns: 0, nuke: true, fleet: _F6,           title: 'config.032', radar: true, events: true, armor: 2 },
];
NV.data.unlocks = [
  { kind: 'ship',  key: 'interceptor', head: 'config.010', desc: 'config.011', next: 'config.012' },
  { kind: 'ship',  key: 'hunter',      head: 'config.013', desc: 'config.014', next: 'config.015' },
  { kind: 'radar',                      head: 'config.016', desc: 'config.017', next: 'config.018' },
  { kind: 'event',                      head: 'config.033', desc: 'config.034', next: 'config.035' },   // 通關戰役 4：隨機事件
  { kind: 'plain',                      head: 'config.041', desc: 'config.042', next: 'config.043' },   // 通關戰役 5：風暴戰役（R7.6）
  { kind: 'plain',                      head: 'config.036', desc: 'config.037', next: 'config.038' },
  { kind: 'plain',                      head: 'config.036', desc: 'config.037', next: 'config.038' },
  { kind: 'plain',                      head: 'config.036', desc: 'config.037', next: 'config.038' },
  { kind: 'plain',                      head: 'config.036', desc: 'config.037', next: 'config.038' },
];
