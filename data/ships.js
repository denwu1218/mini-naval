/* data/ships.js — 艦艇資料（可以直接改數字）
   key：程式裡用的代號（不要改，改了技能與戰役要一起改）
   size：佔幾格
   name：顯示名稱，填語系檔 locales/*.js 裡的「鍵」（要改字請去改語系檔） */
NV.data = NV.data || {};
NV.data.ships = {
  carrier:     { size: 4, name: 'config.001' },
  battleship:  { size: 3, name: 'config.002' },
  sub:         { size: 2, name: 'config.003' },
  interceptor: { size: 2, name: 'config.004' },
  hunter:      { size: 3, name: 'config.005' },
  repair:      { size: 2, name: 'config.039' },   // 修理艦（戰役 6 起）：每回合修復己方一格耐久
  scout:       { size: 2, name: 'config.040' },   // 偵查艦（戰役 6 起）：活著，雷達強化才有效
};
