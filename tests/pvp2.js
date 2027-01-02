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
const ph=async()=>Promise.all([A,B].map(p=>p.evaluate(()=>__t.getS().phase)));
// game 1: 強制結果 A 敗
await A.evaluate(()=>__t.finish('lose','t'));await B.evaluate(()=>__t.finish('win','t'));await A.waitForTimeout(600);await B.evaluate(()=>document.querySelector('.vid')?.dispatchEvent(new PointerEvent('pointerdown')));await A.waitForTimeout(600);
console.log('B vid',await B.evaluate(()=>{const v=document.querySelector('.vid video');return v?{src:v.src,err:v.error&&v.error.code,rs:v.readyState,paused:v.paused,ns:v.networkState,cpt:v.canPlayType('video/mp4; codecs="avc1.42E01E"')}:'none'}));
for(const p of [A,B]){ console.log('pre',await p.evaluate(()=>({pvp:!!__t.getS().pvp,ph:__t.getS().phase,re:!!document.getElementById('rAgain'),hidden:document.getElementById('modal').hidden}))); await p.evaluate(()=>{document.getElementById('tClose')?.click();document.getElementById('rAgain')?.click()}); console.log('post',await p.evaluate(()=>({pvp:!!__t.getS().pvp,ph:__t.getS().phase}))); }
await A.waitForTimeout(200);
console.log('dbg',await ph(),await A.evaluate(()=>document.getElementById('dialog').innerText.slice(0,80)),await B.evaluate(()=>document.querySelectorAll('#ending').length+' '+document.getElementById('dialog').innerText.slice(0,80)));
for(const p of [A,B]) await p.evaluate(()=>__t.setLast(9));
await A.click('text=部署完成');await B.click('text=部署完成');
const t0=Date.now();
let guard=0,last='';
while(Date.now()-t0<400000){
  const [pa,pb]=await ph();
  const key=pa+'/'+pb;
  if(pa==='over'&&pb==='over')break;
  if(['player'].includes(pa)) await mv(A);
  if(['player'].includes(pb)) await mv(B);
  await A.waitForTimeout(160);
  if(key!==last){last=key;console.log(Math.round((Date.now()-t0)/1000)+'s',key,'turn',await A.evaluate(()=>__t.getS().turn),await B.evaluate(()=>__t.getS().turn))}
}
console.log('final phases',await ph(),'match',await A.evaluate(()=>JSON.stringify(__t.getS().pvp.match)));
console.log('A log',await A.evaluate(()=>__t.getS().log.slice(0,4).map(l=>l.text)));
console.log('B log',await B.evaluate(()=>__t.getS().log.slice(0,4).map(l=>l.text)));
console.log('A q',await A.evaluate(()=>__t.getS().pvp.q.length+' busy '+__t.getS().pvp.busy),'B q',await B.evaluate(()=>__t.getS().pvp.q.length+' busy '+__t.getS().pvp.busy));
console.log(errs);await b.close()})();
