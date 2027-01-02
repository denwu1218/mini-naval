/* data/skills.js — 必殺技資料
   ship：哪一種艦艇活著才能用（要對應 data/ships.js 的 key）
   first：第幾回合起第一次可以用（＝開局的冷卻；回合＝自己的第幾次行動）
   cd：用完之後，第 t＋cd 回合起才能再用（第 t 回合用的話）
   max：整場最多用幾次（攔截網：展開一次，之後持續到本艦被擊沉）
   name / desc：語系檔的鍵
   可用時，技能按鈕會一直出現在畫面上方列，直到用完次數或來源艦被擊沉；該回合不用就照常普通攻擊。 */
NV.data = NV.data || {};
NV.data.skills = {
  air:    { ship: 'carrier',     first: 6, cd: 6, max: 1, name: 'config.019', desc: 'config.020' },
  hammer: { ship: 'battleship',  first: 5, cd: 5, max: 2, name: 'config.021', desc: 'config.022' },
  hunter: { ship: 'hunter',      first: 8, cd: 7, max: 1, name: 'config.023', desc: 'config.024' },
  shield: { ship: 'interceptor', first: 8, cd: 0, max: 1, name: 'config.025', desc: 'config.026' },
};
