const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1100,height:900}});
const A=await ctx.newPage(),B=await ctx.newPage();const errs=[];
for(const [n,p] of [['A',A],['B',B]]) p.on('pageerror',e=>errs.push(n+':'+e.message));
const pages={A,B};
for(const [n,p] of Object.entries(pages)){
  await p.exposeFunction('__relay',async(msg)=>{const o=pages[n==='A'?'B':'A'];await o.evaluate(m=>window.__deliver(m),msg)});
  await p.addInitScript(()=>{try{localStorage.setItem('mnb-reduce','1');localStorage.setItem('mnb-lite','1');localStorage.setItem('mnb-anim','0')}catch(e){}
    window.__deliver=m=>{ if(m.k==='connect'){const c=mk(); window.__peerH.connection&&window.__peerH.connection(c); window.__c=c; setTimeout(()=>{c.h.open&&c.h.open()},5);} else if(m.k==='accept'){setTimeout(()=>{window.__c.h.open&&window.__c.h.open()},5)} else if(m.k==='data'){window.__c.h.data&&window.__c.h.data(JSON.parse(JSON.stringify(m.d)))} };
    function mk(){return {open:true,h:{},on(e,f){this.h[e]=f},off(){},close(){},send(d){window.__relay({k:'data',d})}}}
    window.Peer=function(id){window.__peerH=this.h={};setTimeout(()=>this.h.open&&this.h.open(),5);this.on=(e,f)=>{this.h[e]=f};this.destroy=()=>{};this.connect=()=>{const c=mk();window.__c=c;window.__relay({k:'connect'});setTimeout(()=>{window.__relay({k:'accept'})},10);return c}}
  });
  await p.goto((process.argv[2]||'http://localhost:8767/index.html?test=1'));await p.waitForTimeout(240);
}

await A.click('#pvpBtn');await A.click('#pvpHost');await A.waitForTimeout(200);
await B.click('#pvpBtn');await B.fill('#pvpCode','ABC');await B.click('#pvpJoin');await B.waitForTimeout(320);
await A.click('text=部署完成');await B.click('text=部署完成');for(const p of [A,B]) await p.evaluate(()=>__t.setLast(9));
await A.waitForTimeout(240);
async function mv(p){ await p.waitForFunction(()=>['player','over'].includes(__t.getS().phase),null,{timeout:60000});
  let ph=await p.evaluate(()=>__t.getS().phase); if(ph==='over')return false;
  if(ph==='player'){   // R7.1：技能在上方列，可用就優先用（攔截網 > 獵殺 > 空襲 > 大錘）
    const pick=await p.evaluate(()=>{const S=__t.getS(),o=NV.core.game.skillOptions(S);const m=o.includes('shield')?'shield':(o.includes('hunter')?'hunter':(o.includes('air')?'air':(o.includes('hammer')?'hammer':null)));if(!m||(S.mode&&m!=='shield'))return null;__t.chooseSkill(m);if(m==='hunter')__t.fireHunter();return m});
    if(pick){ await p.waitForTimeout(150); ph=await p.evaluate(()=>__t.getS().phase); if(ph==='anim'||ph==='enemy')return true; await p.waitForTimeout(600); }
  }
  if(await p.evaluate(()=>__t.getS().phase)!=='player') {return true}
  const i=await p.evaluate(()=>{const S=__t.getS(),n=S.enemy.map.length;if(S.turn===1&&!window.__sunkTry){window.__sunkTry=1;const sb=S.enemy.ships.find(x=>x.key==='sub');return sb.cells[0][0]*n+sb.cells[0][1]}for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(!S.enemy.map[r][c])return r*n+c;return -1});
  await p.hover(`#enemyBoard .cell >> nth=${i}`); await p.click(`#enemyBoard .cell >> nth=${i}`); await p.waitForTimeout(200);
  return true;}
let guard=0;
await A.evaluate(()=>{window.__nocut=1});
// disable animations for speed
for(const p of [A,B]) await p.click('#animBtn');
while(guard++<200){
  const [pa,pb]=await Promise.all([A.evaluate(()=>__t.getS().phase),B.evaluate(()=>__t.getS().phase)]);
  if(pa==='over'&&pb==='over')break;
  if(['player'].includes(pa)) await mv(A);
  if(['player'].includes(pb)) await mv(B);
  await A.waitForTimeout(200);
}
await A.waitForTimeout(1000);
const st=async p=>p.evaluate(()=>{const S=__t.getS();return {turn:S.turn,ph:S.phase,res:S.result&&S.result.outcome,mine:S.player.map.flat().join(''),foe:S.enemy.map.flat().join(''),sunk:S.player.ships.map(s=>s.key+s.sunk).join()}});
const a=await st(A),bb=await st(B);console.log(a.turn,bb.turn,a.ph,bb.ph,a.res,bb.res,'sync',a.mine===bb.foe&&a.foe===bb.mine);
console.log(a.sunk,'|',bb.sunk);
console.log(await A.evaluate(()=>__t.getS().log.slice(0,6).map(l=>l.text)));
console.log('subs mirrored', await A.evaluate(()=>JSON.stringify(__t.getS().enemy.ships.find(x=>x.key==='sub').cells)), await B.evaluate(()=>JSON.stringify(__t.getS().player.ships.find(x=>x.key==='sub').cells)),
 await A.evaluate(()=>__t.getS().enemy.ships.find(x=>x.key==='sub').dived), await B.evaluate(()=>__t.getS().player.ships.find(x=>x.key==='sub').dived));
console.log('score', await A.evaluate(()=>JSON.stringify(__t.getS().pvp.match)), await B.evaluate(()=>JSON.stringify(__t.getS().pvp.match)));
// 比分流程：強制結果
for(const [ao,bo] of [['win','lose'],['lose','win'],['win','lose']]){
  for(const p of [A,B]){ await p.click('#tClose',{timeout:1500}).catch(()=>{}); await p.click('#rAgain').catch(()=>{}); }
  await A.waitForTimeout(160);
  const info=await Promise.all([A,B].map(p=>p.evaluate(()=>{const S=__t.getS();return {ph:S.phase,game:S.pvp.match.game,first:S.pvp.match.first,role:S.pvp.role}})));
  console.log('next game',JSON.stringify(info));
  for(const p of [A,B]) await p.evaluate(()=>__t.setLast(9));
  await A.click('text=部署完成');await B.click('text=部署完成');await A.waitForTimeout(280);
  await A.waitForTimeout(1400);
  console.log('phases after start',await A.evaluate(()=>__t.getS().phase),await B.evaluate(()=>__t.getS().phase));
  const mp=await Promise.all([A,B].map(p=>p.evaluate(()=>{const S=__t.getS();return {bonus:S.pvp.match.bonus,e:S.enemy.map.flat().join(''),m:S.player.map.flat().join(''),eMiss:S.enemy.map.flat().filter(v=>v!==0).length,mMiss:S.player.map.flat().filter(v=>v!==0).length,log:S.log.map(l=>l.text).find(t=>/敗者福利/.test(t))}})));
  console.log('bonus',JSON.stringify(mp.map(x=>({b:x.bonus,eMiss:x.eMiss,mMiss:x.mMiss,log:x.log}))),'mirrored',mp[0].e===mp[1].m&&mp[0].m===mp[1].e);
  await A.evaluate(o=>__t.finish(o,'測試'),ao);await B.evaluate(o=>__t.finish(o,'測試'),bo);await A.waitForTimeout(160);
  console.log('match',await A.evaluate(()=>JSON.stringify(__t.getS().pvp.match)),await B.evaluate(()=>JSON.stringify(__t.getS().pvp.match)));
  if(await A.evaluate(()=>!!__t.getS().pvp.match.over))break;
}
console.log('dialog A:',(await A.innerText('#dialog')).replace(/\n+/g,' | '));
console.log(errs);await b.close()})();
