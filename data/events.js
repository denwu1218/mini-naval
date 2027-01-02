/* data/events.js — 隨機事件（R7.2）
   on      總開關（false＝完全沒有事件；測試舊基準時會關掉）
   start   第幾回合起才可能發生（單機／連線＝回合數；多方＝輪數）
   chance  沒有事件進行中時，每回合發生一個事件的機率
   kinds   事件種類（同時最多 1 個、結束後才會有下一個、不會連續兩次同一種）
     dur   [最短, 最長] 持續回合數（含發生的那一回合）；補給空投是瞬間事件，填 [0, 0]
     size  濃霧的邊長（雙方各有一塊 size×size，落在自己的棋盤上）
     trim  補給空投：雙方各隨機一項冷卻中的技能，冷卻縮短幾回合
   name / desc：語系檔的鍵。結果由種子與回合決定，連線時雙方看到完全一樣的事件，且對雙方對稱。 */
NV.data = NV.data || {};
NV.data.events = {
  on: true, start: 4, chance: 1 / 6,
  kinds: {
    fog:    { dur: [1, 3], size: 4, name: 'event.001', desc: 'event.004' },
    supply: { dur: [0, 0], trim: 1, name: 'event.002', desc: 'event.005' },
    storm:  { dur: [1, 4],          name: 'event.003', desc: 'event.006' },
    rain:   { dur: [1, 3], only: true, name: 'event.027', desc: 'event.028' },   // 暴風雨（R7.6，只有戰役 6 的事件池有）：必殺技與核彈不能用、普通攻擊無效
  },
};
