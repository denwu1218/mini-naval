/* 資料檢查：現有資料必須零錯誤，並且壞資料必須被抓出來。 */
const fs=require('fs'),path=require('path'),vm=require('vm');const root=path.join(__dirname,'..');
function load(mutate){const ctx={console};ctx.window=ctx;vm.createContext(ctx);
 const run=f=>vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
 run('js/nv.js');fs.readdirSync(path.join(root,'locales')).filter(f=>f.endsWith('.js')).forEach(f=>run('locales/'+f));
 ['ships','skills','campaigns','rules','events','upgrades'].forEach(n=>run('data/'+n+'.js'));run('data/validate.js');
 const NV=ctx.NV;if(mutate)mutate(NV.data);return NV.validate(NV.data,NV.locales)}
let bad=0;const t=(name,ok)=>{console.log(ok?'ok  ':'FAIL',name);if(!ok)bad++};
const base=load();t('現有資料零錯誤 '+JSON.stringify(base.filter(i=>i.level==='error')),!base.some(i=>i.level==='error'));
const has=(mut,re)=>load(mut).some(i=>i.level==='error'&&re.test(i.msg));
t('事件機率超出範圍被抓出',has(d=>{d.events.chance=2},/events\.chance/));
t('事件霧大小錯誤被抓出',has(d=>{d.events.kinds.fog.size=9},/fog\.size/));
t('艦隊塞不下被抓出',has(d=>{d.campaigns[0].n=4;d.campaigns[0].fleet=['carrier','battleship','sub','interceptor','hunter']},/擠|放不下/));
t('不存在的艦艇被抓出',has(d=>{d.campaigns[1].fleet.push('ufo')},/ufo/));
t('技能冷卻數字壞掉被抓出',has(d=>{d.skills.air.cd=-1},/skills\.air.*cd/));
t('技能次數壞掉被抓出',has(d=>{d.skills.hammer.max=0},/skills\.hammer.*max/));
t('技能首次回合壞掉被抓出',has(d=>{d.skills.hunter.first='x'},/skills\.hunter.*first/));
t('語系鍵拼錯被抓出',has(d=>{d.ships.sub.name='config.999'},/config\.999/));
t('機率超出被抓出',has(d=>{d.rules.intercept.normal=1.5},/intercept\.normal/));
t('少了解鎖畫面被抓出',has(d=>{d.unlocks.pop()},/unlocks/));
console.log(bad?'FAILED '+bad:'OK');process.exit(bad?1:0);
