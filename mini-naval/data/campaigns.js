/* data/campaigns.js — 戰役表與解鎖畫面（要新增關卡，在 campaigns 陣列最後加一組）
   n       棋盤邊長（n×n，最大 10，因為座標用 A～J）
   turns   回合上限（最後一回合結算）
   skills  哪幾回合可以用必殺技（1～turns 之間的整數，小到大）
   fleet   這一關的艦艇（填 data/ships.js 的 key）
   title   戰役名稱（語系檔的鍵）
   radar   true＝這一關有雷達（只有單人模式）
   unlocks 通關第 i 關後出現的解鎖畫面（第 1 項＝通關第 1 關…），鍵都在語系檔裡 */
NV.data = NV.data || {};
const _BASE3 = ['carrier', 'battleship', 'sub'];
NV.data.campaigns = [
  { n: 6,  turns: 14, skills: [5, 10],              fleet: _BASE3,                                         title: 'config.006' },
  { n: 8,  turns: 20, skills: [5, 10, 15],          fleet: [..._BASE3, 'interceptor'],                     title: 'config.007' },
  { n: 10, turns: 28, skills: [5, 10, 15, 20, 25],  fleet: [..._BASE3, 'interceptor', 'hunter'],           title: 'config.008' },
  { n: 10, turns: 28, skills: [5, 10, 15, 20, 25],  fleet: [..._BASE3, 'interceptor', 'hunter'],           title: 'config.009', radar: true },
];
NV.data.unlocks = [
  { kind: 'ship',  key: 'interceptor', head: 'config.010', desc: 'config.011', next: 'config.012' },
  { kind: 'ship',  key: 'hunter',      head: 'config.013', desc: 'config.014', next: 'config.015' },
  { kind: 'radar',                      head: 'config.016', desc: 'config.017', next: 'config.018' },
];
