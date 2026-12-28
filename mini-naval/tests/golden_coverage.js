/* 黃金測試涵蓋範圍報告：從完整快照統計各種情況出現幾次。用法：node tests/golden_coverage.js */
const fs=require('fs'),zlib=require('zlib'),path=require('path');
const g=JSON.parse(fs.readFileSync(path.join(__dirname,'golden/v22.json'),'utf8')).games;
const full=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'golden/v22.full.json.gz'))));
const cnt={};const add=(k,n=1)=>cnt[k]=(cnt[k]||0)+n;g.forEach(x=>{if(x.ev)for(const [k,v] of Object.entries(x.ev)){add('事件·'+k+'（次數）',v);if(v)add('事件·'+k+'（出現的局數）')}});
full.forEach((G,gi)=>{const snaps=G.fulls.map(s=>JSON.parse(s));const last=snaps[snaps.length-1];
 add('局數');add('戰役'+(G.camp+1));
 const sunk=side=>side.ships.filter(s=>s.s).length;
 for(const who of ['player','enemy']){const sd=last[who];
   if(sd.ships.some(s=>s.d))add('有核潛艇潛航（結束時）');
   sunk(sd)&&add(who+'有艦沉沒（局數）');}
 snaps.forEach(s=>{for(const who of ['player','enemy']){if(s[who].shield)add('攔截網曾展開（回合數）');if(s[who].ships.some(x=>x.d))add('潛航中（回合數）');if(s[who].ghost)add('殘影格（回合數）')}
   if(s.sonar)add('聲納提示');if(s.radarUsed)add('雷達已用（回合數）')});
 const prev=snaps.length;add('回合快照',prev);
 add('結果:'+g[gi].final.outcome);
 const t=g[gi].final.turn;add(t<(Object.values({0:14,1:20,2:28,3:28})[G.camp])?'提前結束':'打到結算');
 if(last.player.ships.some(s=>s.k==='sub'&&!s.s)&&last.enemy.ships.some(s=>s.k==='sub'&&!s.s))add('結算：雙潛艇存活');
 else if(last.player.ships.some(s=>s.k==='sub'&&!s.s))add('結算：只有我方潛艇存活');else if(last.enemy.ships.some(s=>s.k==='sub'&&!s.s))add('結算：只有敵方潛艇存活');else add('結算：雙潛艇皆沉');
 const hunterSunkSelf=last.player.ships.some(s=>s.k==='hunter'&&s.s)||last.enemy.ships.some(s=>s.k==='hunter'&&s.s);if(hunterSunkSelf)add('神風潛艇已沉（局數）');
});
console.log(JSON.stringify(cnt,null,1));
