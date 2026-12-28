/* 種子測試：同種子＋同操作＝同結果；不同種子不同；URL 種子可重現；開關動畫不改變戰局。 */
const {chromium}=require('playwright');
const url=process.argv[2]||'http://localhost:8769/index.html?test=1';
async function play(b,q,anim){
 const p=await (await b.newContext({viewport:{width:1100,height:900}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript("try{localStorage.setItem('mnb-lite','false')}catch(e){}");
 await p.goto(url+q);await p.waitForTimeout(500);
 if(!anim)await p.click('#animBtn');
 const info=await p.evaluate(()=>{const S=__t.getS();return{seed:S.seed,k:S.layoutN,P:JSON.stringify(S.player.ships.map(s=>s.cells)),E:JSON.stringify(S.enemy.ships.map(s=>s.cells))}});
 await p.click('text=開始戰鬥');
 for(let i=0;i<12;i++){
  await p.waitForFunction(()=>['player','menu','over'].includes(__t.getS().phase),null,{timeout:30000});
  if((await p.evaluate(()=>__t.getS().phase))==='menu'){await p.click('#dialog .opt:not([disabled])');await p.waitForTimeout(100)}
  if((await p.evaluate(()=>__t.getS().phase))!=='player')continue;
  const idx=await p.evaluate(()=>{const S=__t.getS(),n=S.enemy.map.length;for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(!S.enemy.map[r][c])return r*n+c;return -1});
  await p.hover(`#enemyBoard .cell >> nth=${idx}`);await p.click(`#enemyBoard .cell >> nth=${idx}`);
 }
 await p.waitForFunction(()=>['player','menu','over'].includes(__t.getS().phase),null,{timeout:30000});
 info.me=await p.evaluate(()=>JSON.stringify(__t.getS().player.map));info.foe=await p.evaluate(()=>JSON.stringify(__t.getS().enemy.map));
 info.sunkP=await p.evaluate(()=>__t.getS().player.ships.map(s=>s.hits).join());
 await p.context().close();return{info,errs}}
(async()=>{const b=await chromium.launch();let bad=0;const t=(n,ok)=>{console.log(ok?'ok  ':'FAIL',n);if(!ok)bad++};
 const A=await play(b,'&seed=424242',false),B=await play(b,'&seed=424242',false),C=await play(b,'&seed=424243',false),D=await play(b,'&seed=424242',true);
 t('網址種子被採用 '+A.info.seed,A.info.seed===424242);
 t('同種子：配置相同',A.info.P===B.info.P&&A.info.E===B.info.E);
 t('同種子＋同操作：戰局相同（電腦出招、攔截）',A.info.me===B.info.me&&A.info.foe===B.info.foe&&A.info.sunkP===B.info.sunkP);
 t('不同種子：配置不同',A.info.E!==C.info.E);
 t('開關動畫不改變戰局',A.info.me===D.info.me&&A.info.E===D.info.E);
 const E=await play(b,'&seed=424242-2',false);t('種子-2＝第 2 次重新配置（敵艦相同、我方不同）',E.info.k===2&&E.info.E===A.info.E&&E.info.P!==A.info.P);
 console.log([A,B,C,D,E].flatMap(x=>x.errs));await b.close();console.log(bad?'FAILED':'OK');process.exit(bad?1:0)})();
