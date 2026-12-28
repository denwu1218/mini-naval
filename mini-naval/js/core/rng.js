/* core/rng.js — 種子亂數（純函式，不碰畫面／全域）。與 js/config.js 的 mulberry / hashSeed 完全相同。 */
NV.core = NV.core || {};
NV.core.mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
NV.core.hashSeed = (a, b) => (Math.imul((a | 0) ^ 0x9E3779B9, 2654435761) ^ Math.imul((b | 0) + 0x7F4A7C15, 40503)) >>> 0;
/* 亂數產生器：狀態公開（a＝目前狀態、count＝已抽幾次），連線對戰用來比對雙方是否同步、以及重新同步。
   演算法與 mulberry 完全相同（黃金測試會檢查）。 */
NV.core.makeRng = () => {
  const o = {
    a: 1, count: 0,
    seed(n) { o.a = n >>> 0; o.count = 0; },
    next() { let a = o.a | 0; a = a + 0x6D2B79F5 | 0; o.a = a; o.count++; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; },
    int: n => Math.floor(o.next() * n),
  };
  return o;
};
