/* 普通攻擊被攔截的機率（只要攔截艦存活）：單機電腦被攻擊 = 1/16，玩家被攻擊 = 1/12；連線／多方雙方 1/12。用核心跑 20 萬次實測。 */
const vm = require('vm'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), ctx = { console, Math }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext('var NV={data:{}};', ctx);
['data/ships.js', 'data/skills.js', 'data/campaigns.js', 'data/rules.js', 'data/events.js', 'js/core/rng.js', 'js/core/rules.js', 'js/core/game.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
const NV = vm.runInContext('NV', ctx), R = NV.core.rules, GM = NV.core.game, N = 200000;
let ok = true;
const chk = (n, v, w) => { console.log(n, '=', v, '應為', w); if (v !== w) ok = false; };
chk('intercept.normal', NV.data.rules.intercept.normal, 1 / 12); chk('intercept.normalAI', NV.data.rules.intercept.normalAI, 1 / 16);
function rate(G, def) { let b = 0; for (let i = 0; i < N; i++) if (R.shieldBlocks(G, def, null)) b++; return b / N; }
function test(label, G, def, want) {
  if (!R.okShip(G.sides[def], 'interceptor')) throw new Error('沒有攔截艦');
  const r = rate(G, def), within = Math.abs(r - want) < 0.003;
  console.log(label, '實測', (r * 100).toFixed(2) + '%', '目標', (want * 100).toFixed(2) + '%', within ? 'OK' : 'FAIL'); ok = ok && within;
}
const mk = () => GM.newGame({ camp: 3, seed: 7, layoutN: 0 });
test('單機：玩家被攻擊', mk(), 0, 1 / 12);
test('單機：電腦被攻擊', mk(), 1, 1 / 16);
{ const G = mk(); G.pvp = true; test('連線：玩家方', G, 0, 1 / 12); test('連線：對手方', G, 1, 1 / 12); }
{ const G = mk(); G.multi = true; test('多方：side0', G, 0, 1 / 12); test('多方：side1', G, 1, 1 / 12); }
console.log(ok ? 'OK intercept_rate' : 'FAIL intercept_rate'); process.exit(ok ? 0 : 1);
