/* 語系抽出等價測試：同一份亂數種子，舊版（原始中文寫死）與新版（NV.t 取字）逐步比對畫面文字，必須完全相同。
   用法：node tests/i18n_equiv.js <舊版網址> <新版網址> */
const {chromium}=require('playwright');
const seed=`try{localStorage.setItem('mnb-lite','false')}catch(e){};(function(){let a=12345;Math.random=function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})();`;
async function run(url){
 const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1100,height:900}})).newPage();
 const snaps=[];const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(seed);await p.goto(url);await p.waitForTimeout(700);
 const snap=async l=>snaps.push([l,await p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ')+'|'+[...document.querySelectorAll('[aria-label],[title],[placeholder]')].map(e=>e.getAttribute('aria-label')+e.title+(e.placeholder||'')).join(',')+'|'+document.title)]);
 await p.click('#animBtn');await snap('init');
 for(const id of ['#assetBtn','#pvpBtn']){await p.click(id);await p.waitForTimeout(200);await snap(id);const c=await p.$('#aClose');if(c)await c.click();else await p.keyboard.press('Escape');await p.waitForTimeout(150);}
 for(const camp of [0,3]){
  await p.evaluate(c=>{__t.newGame(c)},camp);await p.waitForTimeout(150);await snap('camp'+camp);
  await p.click('text=開始戰鬥');await p.waitForTimeout(200);
  for(let i=0;i<14;i++){
   const ph=await p.evaluate(()=>__t.getS().phase);
   if(ph==='menu'){await snap('menu'+i);const o=await p.$$eval('#dialog .opt:not([disabled])',e=>e.map(x=>x.dataset.m));await p.click(`#dialog .opt[data-m="${o.includes('air')?'air':o[0]}"]`);await p.waitForTimeout(150);}
   if((await p.evaluate(()=>__t.getS().phase))==='player'){
    const radar=await p.$('#controls button:has-text("雷達")');if(radar&&i===1){await radar.click();await p.waitForTimeout(200);await snap('radar')}
    const idx=await p.evaluate(()=>{const S=__t.getS(),n=S.enemy.map.length;for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(!S.enemy.map[r][c])return r*n+c;return -1});
    await p.hover(`#enemyBoard .cell >> nth=${idx}`);await p.click(`#enemyBoard .cell >> nth=${idx}`);
   }
   await p.waitForFunction(()=>['player','menu','over'].includes(__t.getS().phase),null,{timeout:20000}).catch(()=>{});
   await snap('t'+i);
  }
 }
 await b.close();return {snaps,errs};
}
(async()=>{
 const [a,b]=[await run(process.argv[2]),await run(process.argv[3])];
 let bad=0;
 for(let i=0;i<Math.max(a.snaps.length,b.snaps.length);i++){
  const x=a.snaps[i],y=b.snaps[i];
  if(!x||!y||x[0]!==y[0]||x[1]!==y[1]){bad++;
   const s1=x&&x[1]||'',s2=y&&y[1]||'';let k=0;while(k<s1.length&&s1[k]===s2[k])k++;
   console.log('DIFF',x&&x[0],y&&y[0],'\n  old:',s1.slice(Math.max(0,k-30),k+60),'\n  new:',s2.slice(Math.max(0,k-30),k+60));}
 }
 console.log('snapshots',a.snaps.length,b.snaps.length,'diffs',bad,'errs',a.errs,b.errs);
 process.exit(bad||a.errs.length||b.errs.length?1:0);
})();
