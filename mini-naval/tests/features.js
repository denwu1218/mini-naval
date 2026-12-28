// 攔截機率、普通攻擊攔截、影片開關、潛航、核彈影片
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1100,height:900}});const errs=[];
p.on('pageerror',e=>errs.push(e.message));
await p.goto(process.argv[2]||'http://localhost:8769/index.html?test=1');await p.waitForTimeout(700);
const rates=await p.evaluate(()=>{const T=__t,out={};const samp=f=>{let n=0;for(let i=0;i<30000;i++)if(f())n++;return +(n/30000).toFixed(3)};
 for(const camp of [1,3]){T.newGame(camp);const S=T.getS();S.player.shield=true;S.enemy.shield=true;S.pvp=null;S.radarUsed=false;
  out['c'+camp+'_normal_me']=samp(()=>T.shieldBlocks(S.player,null));
  out['c'+camp+'_normal_foe_noshield']=(S.enemy.shield=false,samp(()=>T.shieldBlocks(S.enemy,null)));S.enemy.shield=true;
  out['c'+camp+'_skill_me_radarUnused']=samp(()=>T.shieldBlocks(S.player,'air'));
  S.radarUsed=true;out['c'+camp+'_skill_me_radarUsed']=samp(()=>T.shieldBlocks(S.player,'air'));
  out['c'+camp+'_skill_foe']=samp(()=>T.shieldBlocks(S.enemy,'air'));
  S.player.shield=false;out['c'+camp+'_skill_me_noShieldDeployed']=samp(()=>T.shieldBlocks(S.player,'air'));
  const it=T.getShip(S.player,'interceptor');it.sunk=true;out['c'+camp+'_normal_me_sunk']=samp(()=>T.shieldBlocks(S.player,null));}
 return out});
console.log(JSON.stringify(rates));
// 影片開關
const vids=async(anim,mode,roll)=>p.evaluate(async([anim,mode,roll])=>{const T=__t;T.newGame(3);const S=T.getS();T.A.animOn=anim;window.__calls=[];playVideo=s=>{window.__calls.push(s);return Promise.resolve()};
 S.phase='player';S.turn=1;const cells=mode?T.pattern(mode,'h',5,5):[[5,5]];
 const pr=T.resolveAttack('me',{mode,dir:'h',r:5,c:5,cells,roll});await new Promise(r=>setTimeout(r,200));const txt=[...document.querySelectorAll('.bigtxt')].map(x=>x.textContent);await pr;return {calls:window.__calls,txt}},[anim,mode,roll]);
console.log('intercept normal anim ON ',JSON.stringify(await vids(true,null,{b:true})));
console.log('intercept normal anim OFF',JSON.stringify(await vids(false,null,{b:true})));
console.log('intercept air    anim OFF',JSON.stringify(await vids(false,'air',{b:true})));
// 潛航
const dv=await p.evaluate(async()=>{const T=__t;T.newGame(3);const S=T.getS();T.A.animOn=false;window.__calls=[];
 const E=S.enemy,sub=T.getShip(E,'sub');const old=sub.cells.map(x=>x.slice());S.phase='player';S.turn=1;
 // 先掃雷達標記一塊
 await T.resolveAttack('me',{mode:null,dir:'h',r:old[0][0],c:old[0][1],cells:[old[0]],roll:{b:false,ds:12345}});
 const after=sub.cells.map(x=>x.slice());
 const others=new Set();E.ships.forEach(s=>{if(s!==sub)s.cells.forEach(([a,c])=>others.add(a*10+c))});
 const res={dived:sub.dived,hits:sub.hits,sunk:sub.sunk,moved:JSON.stringify(old)!==JSON.stringify(after),overlap:after.some(([a,c])=>others.has(a*10+c)),onAttacked:after.some(([a,c])=>E.map[a][c]),ghost:E.ghost.length,
   log:S.log[0].text,tag:document.querySelector('#fleetFoe .tag.warn')?.textContent};
 // 在新位置再打一發
 S.phase='player';await T.resolveAttack('me',{mode:null,dir:'h',r:after[1][0],c:after[1][1],cells:[after[1]],roll:{b:false,ds:1}});
 res.sunkAfterSecondHit=sub.sunk;res.bothCellsMarked=after.every(([a,c])=>E.map[a][c]===2);
 return res});
console.log('dive',JSON.stringify(dv));
const two=await p.evaluate(async()=>{const T=__t;T.newGame(3);const S=T.getS();T.A.animOn=false;const sub=T.getShip(S.enemy,'sub');S.phase='player';
 await T.resolveAttack('me',{mode:null,dir:'h',r:sub.cells[0][0],c:sub.cells[0][1],cells:sub.cells.map(x=>x.slice()),roll:{b:false}});return{sunk:sub.sunk,dived:!!sub.dived}});
console.log('two cells at once (via normal cells list)',JSON.stringify(two));
const two2=await p.evaluate(async()=>{const T=__t;T.newGame(3);const S=T.getS();T.A.animOn=false;const sub=T.getShip(S.enemy,'sub');S.phase='player';
 const r=sub.cells[0][0],c=sub.cells[0][1];await T.resolveAttack('me',{mode:'air',dir:'h',r,c,cells:T.pattern('air','h',r,c),roll:{b:false}});return{sunk:sub.sunk,dived:!!sub.dived}});
console.log('air covering both',JSON.stringify(two2));
// 敵方被打的潛航（我方潛艇）
const foe=await p.evaluate(async()=>{const T=__t;T.newGame(3);const S=T.getS();T.A.animOn=false;const sub=T.getShip(S.player,'sub');S.phase='enemy';S.turn=1;
 await T.resolveAttack('foe',{mode:null,dir:'h',r:sub.cells[0][0],c:sub.cells[0][1],cells:[sub.cells[0]],roll:{b:false,ds:7}});return{dived:sub.dived,sunk:sub.sunk,tag:document.querySelector('#fleetMe .tag.warn')?.textContent,pips:document.querySelectorAll('#fleetMe .pips')[2]?.innerHTML}});
console.log('own sub dive',JSON.stringify(foe));
// 核彈影片
const nk=await p.evaluate(async()=>{const T=__t;T.newGame(3);const S=T.getS();T.A.animOn=true;window.__calls=[];playVideo=s=>{window.__calls.push(s);return Promise.resolve()};
 S.phase='settle';T.settle();await new Promise(r=>setTimeout(r,500));return{calls:window.__calls,caps:true}});
console.log('nuke',JSON.stringify(nk));
const seq=async(camp,outcome,pvp)=>p.evaluate(async([camp,outcome,pvp])=>{const T=__t;T.newGame(camp);const S=T.getS();T.A.animOn=true;window.__calls=[];playVideo=s=>{window.__calls.push(s);return Promise.resolve()};
 T.finish(outcome,'x');await new Promise(r=>setTimeout(r,300));return {calls:window.__calls,adv:!!document.querySelector('#dialog .u-name'),ending:!!document.querySelector('#ending .trophy')}},[camp,outcome,pvp]);
console.log('camp1 win',JSON.stringify(await seq(0,'win')));
console.log('camp2 win',JSON.stringify(await seq(1,'win')));
console.log('camp3 win (radar)',JSON.stringify(await seq(2,'win')));
console.log('camp4 win (final)',JSON.stringify(await seq(3,'win')));
console.log('camp4 lose',JSON.stringify(await seq(3,'lose')));
const hv=await p.evaluate(async()=>{window.__calls=[];playVideo=s=>{window.__calls.push(s);return Promise.resolve()};__t.A.animOn=true;await cutscene('hunter','me');return window.__calls});
console.log('hunter cutscene videos',JSON.stringify(hv));
console.log('errs',errs);await b.close()})();
