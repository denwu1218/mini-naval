/* R3.0 黃金測試：用「種子＋固定策略的機器人」打完整局，逐回合記錄狀態雜湊。
   用法：node tests/golden.js record [url]   → 寫入 tests/golden/v22.json（與 v22.full.json.gz）
         node tests/golden.js check  [url]   → 重打一遍，與已錄的逐回合比對（重構前後必須完全相同）
   機器人的決策只看盤面（不用亂數），所以在規則不變時，結果必定相同。
   使用 Playwright 的假時鐘快轉動畫計時器，不必真的等。 */
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),zlib=require('zlib');
const mode=process.argv[2]||'check',url=process.argv[3]||'http://localhost:8769/index.html?test=1';
const DIR=path.join(__dirname,'golden'),F1=path.join(DIR,'v22.json'),F2=path.join(DIR,'v22.full.json.gz');
const STRATS=['scan','sub','ships','empty'];
const CAMPS=[0,1,2,3],SEEDS=[11,12,13,14,15,16,17,18,19,20];
function botStep(cfg){
  const S=getS_();if(!S)return{phase:'none'};
  const snap=()=>{const side=d=>({map:d.map.map(r=>r.join('')).join('/'),shield:!!d.shield,radar:d.radar.map(x=>x.join(',')).join(';'),ghost:(d.ghost||[]).join(','),ships:d.ships.map(s=>({k:s.key,c:s.cells.map(x=>x.join(',')).join(';'),h:s.hits,s:!!s.sunk,d:!!s.dived})).sort((a,b)=>a.k<b.k?-1:1)});
    return JSON.stringify({turn:S.turn,radarUsed:!!S.radarUsed,sonar:S.sonar,player:side(S.player),enemy:side(S.enemy)})};
  const fnv=s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0}return h.toString(16)};
  const out={phase:S.phase,turn:S.turn};
  const n=S.enemy.map.length,occ=new Set(S.enemy.ships.flatMap(s=>s.cells.map(([r,c])=>r*n+c)));
  const enemyShipCells=cfg.strat==='sub'?S.enemy.ships.filter(s=>s.key==='sub'&&!s.sunk).flatMap(s=>s.cells):S.enemy.ships.filter(s=>!s.sunk).flatMap(s=>s.cells);
  const free=(r,c)=>!S.enemy.map[r][c];
  const pickCell=()=>{
    if(cfg.strat==='sub'||cfg.strat==='ships'){for(const [r,c] of enemyShipCells)if(free(r,c))return[r,c]}
    if(cfg.strat==='empty'){for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(free(r,c)&&!occ.has(r*n+c))return[r,c]}
    for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(free(r,c))return[r,c];return null};
  const pickSkill=(mode)=>{let best=null;for(const dir of(mode==='hammer'?['h','v']:['h']))for(let r=0;r<n;r++)for(let c=0;c<n;c++){
      const cells=pattern(mode,dir,r,c),fresh=cells.filter(([a,b])=>free(a,b));if(!fresh.length)continue;
      const sc=cells.reduce((t,[a,b])=>t+(free(a,b)?1:0)+((cfg.strat==='ships'||cfg.strat==='sub')&&free(a,b)&&occ.has(a*n+b)?3:0)-(cfg.strat==='empty'&&free(a,b)&&occ.has(a*n+b)?5:0),0);
      if(!best||sc>best.sc)best={sc,dir,r,c}}return best};
  if(S.phase==='setup'){window.__skillUse=0;startBattle();return{...out,act:'start'}}
  if(S.phase==='menu'||S.phase==='player'){
    const key=S.turn+':'+S.phase;
    if(S.phase==='menu'||!window.__seenTurn||window.__seenTurn!==S.turn){ if(window.__rec!==S.turn+':'+S.phase){window.__rec=S.turn+':'+S.phase;out.rec=fnv(snap());out.full=snap()} }
    if(S.phase==='menu'){
      const P=S.player,avail=[];
      if(!getShip(P,'carrier').sunk)avail.push('air');if(!getShip(P,'battleship').sunk)avail.push('hammer');
      if(okShip(P,'hunter')&&suicideTargets(S.enemy).length)avail.push('hunter');if(okShip(P,'interceptor')&&!P.shield)avail.push('shield');avail.push(null);
      const m=avail[(cfg.k+window.__skillUse++)%avail.length];chooseSkill(m);return{...out,act:'skill:'+m}}
    // player phase
    if(CAMPS[S.camp].radar&&cfg.radar&&!S.radarUsed&&S.turn<=RADAR_UNTIL&&S.turn===cfg.radarTurn){useRadar();return{...out,act:'radar'}}
    if(S.mode&&S.mode!=='hunter'){const b=pickSkill(S.mode);if(b){S.dir=b.dir;void onTarget(b.r,b.c);return{...out,act:'skillshot'}}S.mode=null}
    const t=pickCell();if(!t)return{...out,act:'nocell'};void onTarget(t[0],t[1]);return{...out,act:'shot'};
  }
  if(S.phase==='over'){out.ev=window.__ev;out.final={outcome:S.result&&S.result.outcome,turn:S.turn,h:fnv(snap()),full:snap()}}
  return out;
}
async function playOne(b,camp,seed){
  const cfg={strat:STRATS[seed%4],k:seed%5,radar:seed%2===1,radarTurn:1+seed%4};
  const ctx=await b.newContext({viewport:{width:1100,height:800}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('crash',()=>console.log('PAGE CRASH'));p.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text().slice(0,150))});
  await p.addInitScript("try{localStorage.setItem('mnb-lite','1');localStorage.setItem('mnb-anim','0');localStorage.setItem('mnb-sfx','0');localStorage.setItem('mnb-music','0')}catch(e){}");
  await p.clock.install({time:0});
  await p.goto(url);await p.waitForTimeout(300);await p.evaluate(()=>{NV.data.rules.intercept.normal=1/12;NV.data.rules.intercept.normalAI=1/12});
  await p.evaluate(([c,s])=>{window.getS_=()=>__t.getS();window.__ev={intercepted:0,dive:0,hunter:0,hammer:0,air:0,radar:0,sunk:0};const oa=window.addLog;window.addLog=function(k,t){const ev=window.__ev;if(/攔截(?!網)/.test(t))ev.intercepted++;if(/立即潛航/.test(t))ev.dive++;if(/自殺攻擊|神風潛艇衝撞/.test(t))ev.hunter++;if(/雷神之槌/.test(t))ev.hammer++;if(/空襲/.test(t))ev.air++;if(/雷達掃描/.test(t))ev.radar++;if(/擊沉敵方|被擊沉/.test(t))ev.sunk++;return oa.apply(this,arguments)};__t.newGame(c,String(s))},[camp,seed]);
  const turns=[],fulls=[];let final=null,idle=0,ev=null;
  for(let i=0;i<4000;i++){
    const r=await p.evaluate(botStep,cfg);
    if(r.rec){turns.push({t:r.turn,ph:r.phase,h:r.rec});fulls.push(r.full)}
    if(r.final){final=r.final;ev=r.ev;break}
    await p.clock.runFor(r.act?300:500);
  }
  await ctx.close();
  if(!final)throw new Error(`game camp${camp} seed${seed} did not finish`);
  const full=final.full;delete final.full;
  return{camp,seed,strat:cfg.strat,turns,final,ev,errs,fulls:[...fulls,full]};
}
(async()=>{
  const b=await chromium.launch();const games=[];const t0=Date.now();
  const LIM=+process.env.LIMIT||1e9;let cnt=0;for(const camp of CAMPS)for(const seed of SEEDS){if(cnt++>=LIM)break;const g=await playOne(b,camp,seed);games.push(g);process.stdout.write(`camp${camp} seed${seed} ${g.strat} turns=${g.turns.length} -> ${g.final.outcome}\n`)}
  await b.close();
  const light=games.map(g=>({camp:g.camp,seed:g.seed,strat:g.strat,turns:g.turns,final:g.final,ev:g.ev}));
  const errs=games.flatMap(g=>g.errs);if(errs.length)console.log('page errors',errs.slice(0,3));
  if(mode==='record'){fs.mkdirSync(DIR,{recursive:true});
    fs.writeFileSync(F1,JSON.stringify({recordedWith:'v22 (R2)',count:light.length,games:light}));
    fs.writeFileSync(F2,zlib.gzipSync(JSON.stringify(games.map(g=>({camp:g.camp,seed:g.seed,fulls:g.fulls})))));
    const outs={};light.forEach(g=>outs[g.final.outcome]=(outs[g.final.outcome]||0)+1);
    console.log('recorded',light.length,'games, outcomes',JSON.stringify(outs),'secs',Math.round((Date.now()-t0)/1000));
  }else{
    const gold=JSON.parse(fs.readFileSync(F1,'utf8')).games;let bad=0;
    light.forEach((g,i)=>{const o=gold[i];const same=JSON.stringify(g.turns)===JSON.stringify(o.turns)&&JSON.stringify(g.final)===JSON.stringify(o.final);
      if(!same){bad++;let k=0;while(k<g.turns.length&&k<o.turns.length&&g.turns[k].h===o.turns[k].h)k++;console.log(`DIFF camp${g.camp} seed${g.seed}: first different turn index ${k} (turn ${g.turns[k]&&g.turns[k].t})`)}});
    console.log(bad?`FAILED ${bad}/${light.length}`:`OK all ${light.length} games identical`,'secs',Math.round((Date.now()-t0)/1000));process.exit(bad?1:0)}
})().catch(e=>{console.error(e);process.exit(1)});
