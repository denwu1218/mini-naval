/* data/upgrades.js — 戰役之間的升級（R7.3／R7.4；只有單人戰役，連線與多方模式不受影響）
   過關得點數：每一關第一次獲勝得 win 點；加成 bonus 點（每關各只領一次，重打不會再給）：
     有回合上限的關卡＝在上限的 fast 比例內獲勝；沒有回合上限的關卡（戰役 5 起）＝獲勝且我方沒有艦艇被擊沉。
   items：每個細項 { id, cat, cost, name, req, gate, soon, 效果… }
     cat   分頁：armor 裝甲／atk 攻擊／radar 雷達／skill 必殺技／phantom 幻影
     req   要先買的項目 id 陣列
     gate  解鎖條件（要玩到哪一關才能買）：gates 裡的數字＝戰役編號（0 起算）
     soon  true＝效果還沒做，畫面上顯示「尚未開放」
     效果 hp（艦艇每格耐久）max（技能次數＋）cd（冷卻回合＋）blocks（雷達多看幾塊）sonar（潛艇提示回合＋，負＝提早）
          power（普通攻擊變成 2 下傷害的機率）airPlus／hammerPlus（範圍擴大）icptAir／icptNormal（攔截率增加）see（看破）phantom（我方幻影艦數＋）
   name：語系檔的鍵（名稱與效果說明寫在同一句）。數字都能改。 */
NV.data = NV.data || {};
NV.data.upgrades = {
  on: true,
  win: 2, bonus: 1, fast: 2 / 3,
  cats: [['armor', 'up.001'], ['atk', 'up.002'], ['radar', 'up.003'], ['skill', 'up.026'], ['phantom', 'up.027']],
  gates: { armorFoe: 5, scout: 5, phantomFoe: 6, phantomMine: 7 },   // 戰役編號（0 起算）：玩到這一關才能買

  items: [
    { id: 'arm1', cat: 'armor', cost: 3, name: 'up.030', hp: { carrier: 2, battleship: 2, interceptor: 2, hunter: 2, repair: 2, scout: 2 } },   // 潛艇除外（潛航機制）
    { id: 'arm2', cat: 'armor', cost: 3, name: 'up.031', req: ['arm1'], hp: { carrier: 3, battleship: 3 } },
    { id: 'atk1', cat: 'atk', cost: 2, name: 'up.032', max: { air: 1, hammer: 1 } },
    { id: 'atk2', cat: 'atk', cost: 2, name: 'up.033', req: ['atk1'], max: { air: 1, hammer: 1 } },
    { id: 'cd', cat: 'atk', cost: 3, name: 'up.034', cd: -1 },
    { id: 'power', cat: 'atk', cost: 3, name: 'up.035', gate: 'armorFoe', power: 1 / 5 },
    { id: 'rad1', cat: 'radar', cost: 2, name: 'up.036', gate: 'scout', blocks: 1 },
    { id: 'rad2', cat: 'radar', cost: 2, name: 'up.037', gate: 'scout', req: ['rad1'], blocks: 1 },
    { id: 'son1', cat: 'radar', cost: 2, name: 'up.038', gate: 'scout', sonar: -2 },
    { id: 'son2', cat: 'radar', cost: 2, name: 'up.039', gate: 'scout', req: ['son1'], sonar: -2 },
    { id: 'see', cat: 'radar', cost: 4, name: 'up.040', gate: 'phantomFoe', soon: true, see: true },
    { id: 'airx', cat: 'skill', cost: 2, name: 'up.041', airPlus: true },
    { id: 'hamx', cat: 'skill', cost: 3, name: 'up.042', hammerPlus: true },
    { id: 'fighter', cat: 'skill', cost: 2, name: 'up.043', icptAir: 1 / 12 },
    { id: 'aim', cat: 'skill', cost: 2, name: 'up.044', icptNormal: 1 / 24 },
    { id: 'ph1', cat: 'phantom', cost: 2, name: 'up.045', gate: 'phantomMine', soon: true, phantom: 1 },
    { id: 'ph2', cat: 'phantom', cost: 2, name: 'up.046', gate: 'phantomMine', soon: true, req: ['ph1'], phantom: 1 },
  ],
};
