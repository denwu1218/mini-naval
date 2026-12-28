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
  await p.goto((process.argv[2]||'http://localhost:8767/index.html?test=1'));await p.waitForTimeout(600);
}

const URL=(process.argv[2]||'http://localhost:8767/index.html?test=1');
const st=p=>p.evaluate(()=>{const S=__t.getS();return {ph:S.phase,started:!!(S.pvp&&S.pvp.started),ready:!!(S.pvp&&S.pvp.ready),opReady:!!(S.pvp&&S.pvp.opReady)}});
await A.click('#pvpBtn');await A.click('#pvpHost');await A.waitForTimeout(500);
await B.click('#pvpBtn');await B.fill('#pvpCode','ABC');await B.click('#pvpJoin');await B.waitForTimeout(800);
await A.click('text=部署完成');await B.click('text=部署完成');await A.waitForTimeout(1500);
console.log('局1',JSON.stringify(await st(A)),JSON.stringify(await st(B)));
// B 重新整理頁面，房主的舊連線還「開著」（尚未偵測到斷線）就用同一代碼重新加入
await B.goto(URL);await B.waitForTimeout(600);
await B.click('#pvpBtn');await B.fill('#pvpCode','ABC');await B.click('#pvpJoin');await B.waitForTimeout(1500);
const a1=await st(A),b1=await st(B);console.log('重新加入後',JSON.stringify(a1),JSON.stringify(b1));
let ok=!a1.started&&!b1.started&&a1.ph==='setup'&&b1.ph==='setup';
await A.click('text=部署完成');await B.click('text=部署完成');await A.waitForTimeout(2000);
const a2=await st(A),b2=await st(B);console.log('雙方就緒後',JSON.stringify(a2),JSON.stringify(b2));
ok=ok&&a2.started&&b2.started;
console.log('errors',errs);
console.log(ok&&!errs.length?'OK pvp_rejoin':'FAIL pvp_rejoin');process.exitCode=ok&&!errs.length?0:1;
await b.close();})();
