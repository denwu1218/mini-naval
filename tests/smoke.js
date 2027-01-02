const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1100,height:900}});
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|ERR_|Failed to load resource/.test(m.text()))errs.push('c:'+m.text())});
await p.goto(process.argv[2]||'http://localhost:8769/index.html?test=1');await p.waitForTimeout(1200);
console.log('midi',await p.evaluate(()=>{const m=__t.getMIDI();return m&&m.notes.length}));
for(const i of [0,1,2,3]){await p.evaluate(i=>__t.newGame(i),i);await p.waitForTimeout(150);console.log(i,await p.evaluate(()=>document.querySelectorAll('#enemyBoard .cell').length+' '+document.getElementById('brandSub').textContent));}
await p.evaluate(()=>__t.newGame(2));await p.click('text=開始戰鬥');
await p.evaluate(()=>{__t.getS().turn=8});await p.evaluate(()=>__t.startTurn());await p.waitForTimeout(200);
console.log(await p.$$eval('#controls .btn.skill',e=>e.map(x=>x.textContent)));
await p.evaluate(()=>{__t.A.animOn=false});await p.click('#controls .btn.skill:has-text("自殺攻擊")');await p.click('#controls .btn:has-text("確認發動")');await p.waitForTimeout(2500);
console.log(await p.evaluate(()=>__t.getS().log.slice(0,2).map(l=>l.text)));
await p.evaluate(()=>{__t.newGame(1);__t.finish('win','x')});await p.waitForTimeout(400);console.log(await p.$$eval('#dialog h2',e=>e.map(x=>x.textContent)));
await p.evaluate(()=>{__t.newGame(3);__t.finish('win','x')});await p.waitForTimeout(600);console.log('trophy',await p.$$eval('.ending .big',e=>e.map(x=>x.textContent)));
await p.click('#assetBtn').catch(()=>{});
console.log(errs);await b.close()})();
