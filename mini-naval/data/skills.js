/* data/skills.js — 必殺技資料
   ship：哪一種艦艇活著才能用（要對應 data/ships.js 的 key）
   name / desc：語系檔的鍵 */
NV.data = NV.data || {};
NV.data.skills = {
  air:    { ship: 'carrier',     name: 'config.019', desc: 'config.020' },
  hammer: { ship: 'battleship',  name: 'config.021', desc: 'config.022' },
  hunter: { ship: 'hunter',      name: 'config.023', desc: 'config.024' },
  shield: { ship: 'interceptor', name: 'config.025', desc: 'config.026' },
};
