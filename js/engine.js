/* engine.js — 畫面層用的「規則函式」薄包裝。
   規則本身都在 js/core/rules.js（純函式、不碰畫面）；這裡只是把目前這一局 S 傳進去，讓畫面和測試不必每次帶 G。
   （R3.6 之前這裡有一份重複的規則與 AI，已刪除。） */
const R = NV.core.rules;
const alive = side => R.alive(side);
const getShip = (side, key) => R.getShip(side, key);
const okShip = (side, key) => R.okShip(side, key);
const suicideTargets = side => R.suicideTargets(side);
const shipAt = (side, r, c) => R.shipAt(side, r, c);
const pattern = (mode, dir, r, c) => R.pattern(S, mode, dir, r, c, S.pvp || S.multi ? null : S.me);
const radarBlocks = side => R.radarBlocks(S, side);
const playerShieldRate = () => R.playerShieldRate(S);
const shieldBlocks = (def, mode) => R.shieldBlocks(S, S.sides.indexOf(def), mode);
const diveSpot = (def, seed) => R.diveSpot(S, S.sides.indexOf(def), seed);
const bonusLine = (def, game) => R.bonusLine(S, def, game);
const fire = (side, cells) => R.fire(S, side, cells);   // sunk 回傳艦艇 key
