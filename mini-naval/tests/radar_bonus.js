const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1100,height:900}})).newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(process.argv[2]||'http://localhost:8769/index.html?test=1');await p.waitForTimeout(500);
await p.click('#animBtn');
const r=await p.evaluate(()=>{const o={};
 __t.newGame(3);const S=__t.getS();
 // radar: 20 trials, 4 blocks, non-overlap, each block has 4 cells
 let ok=true;for(let i=0;i<20;i++){const bl=__t.radarBlocks(S.enemy);const seen=new Set();if(bl.length!==4)ok=false;bl.forEach(cs=>{if(cs.length!==4)ok=false;cs.forEach(([a,b])=>{const k=a*10+b;if(seen.has(k))ok=false;seen.add(k)});const rs=cs.map(x=>x[0]),cc=cs.map(x=>x[1]);if(Math.max(...rs)-Math.min(...rs)!==1||Math.max(...cc)-Math.min(...cc)!==1)ok=false})}
 o.radarShape=ok;
 // radar use
 S.phase='player';__t.useRadar();o.radarCells=S.enemy.radar.length;o.used=S.radarUsed;
 const before=S.enemy.radar.length;__t.useRadar();o.noSecond=S.enemy.radar.length===before;
 // bonusLine
 const d=S.enemy;const l1=__t.bonusLine(d,2),l2=__t.bonusLine(d,2);
 o.deterministic=JSON.stringify(l1)===JSON.stringify(l2)&&l1.seed===l2.seed;
 o.len=l1.length;
 const straight=l1.every(c=>c[0]===l1[0][0])||l1.every(c=>c[1]===l1[0][1]);o.straight=straight;
 // not edge-limited: collect over games
 let inner=0;for(let g=1;g<=60;g++){const l=__t.bonusLine(d,g);if(l.some(([a,b])=>a>0&&a<9&&b>0&&b<9))inner++;}o.innerSeen=inner>30;
 // clicked cells avoided
 const d2=S.player;for(let c=0;c<10;c++)d2.map[4][c]=1;
 let bad=0;for(let g=1;g<=40;g++){const l=__t.bonusLine(d2,g);if(l.some(([a,b])=>d2.map[a][b]))bad++;}o.avoidsClicked=bad===0;
 // all unclicked impossible -> one clicked in middle allowed
 const d3=S.player;for(let r=0;r<10;r++)for(let c=0;c<10;c++)d3.map[r][c]=1;for(let r=0;r<5;r++)d3.map[r][2]=0;d3.map[2][2]=1;
 const l3=__t.bonusLine(d3,1);o.midClicked=!!l3&&l3.filter(([a,b])=>d3.map[a][b]).length===1;
 // damage: fire on ship cells
 __t.newGame(3);const S2=__t.getS();const ship=S2.enemy.ships[0];const res=__t.fire(S2.enemy,ship.cells.slice(0,1));o.dmg=res.hit===1;
 return o;});
console.log(JSON.stringify(r));console.log('errs',errs);
const bad=Object.entries(r).filter(([k,v])=>v===false);if(bad.length||errs.length){console.log('FAIL',bad);process.exit(1)}
await b.close();})();
