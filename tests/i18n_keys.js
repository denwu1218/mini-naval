/* 鍵檢查：程式與 index.html 用到的每個鍵，zh-TW 都要有；每個語言檔的鍵與 {pN} 必須與 zh-TW 一致；程式裡不可再有寫死的中文字串。 */
const fs=require('fs'),path=require('path');const root=path.join(__dirname,'..');
global.window={};const reg={};global.NV={register:(c,n,d)=>{reg[c]=d}};
for(const f of fs.readdirSync(path.join(root,'locales')).filter(f=>f.endsWith('.js')))require(path.join(root,'locales',f));
const base=reg['zh-TW'];let bad=0;const fail=m=>{bad++;console.log('FAIL',m)};
const used=new Set();
for(const f of fs.readdirSync(path.join(root,'js')).filter(f=>f.endsWith('.js')&&!['bgm.js'].includes(f))){
  const s=fs.readFileSync(path.join(root,'js',f),'utf8');
  for(const m of s.matchAll(/NV\.t\('([^']+)'/g))used.add(m[1]);
  // 寫死中文：去掉註解後，字串內不得含中日韓字元
  const noc=s.replace(/\/\*[\s\S]*?\*\//g,'').replace(/(^|[^:'"`])\/\/.*$/gm,'$1');
  noc.split('\n').forEach((l,i)=>{if(/[\u4e00-\u9fff]/.test(l))fail(`${f}:${i+1} 仍有寫死的中文：${l.trim().slice(0,60)}`)});
}
for(const f of ['ships','skills','campaigns','rules','events','upgrades']){const t=fs.readFileSync(path.join(root,'data',f+'.js'),'utf8');for(const m of t.matchAll(/'([a-z_]+\.\d{3})'/g))used.add(m[1]);}
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
for(const m of html.matchAll(/data-i18n(?:-html|-attr-[\w-]+)?="([^"]+)"/g))used.add(m[1]);
for(const k of used)if(!(k in base))fail('zh-TW 缺鍵 '+k);
for(const k of Object.keys(base))if(!used.has(k))fail('zh-TW 多餘（沒人用）的鍵 '+k);
const ph=s=>(String(s).match(/\{\w+\}/g)||[]).sort().join(',');
for(const [c,d] of Object.entries(reg)){if(c==='zh-TW')continue;
  for(const k of Object.keys(base)){if(!(k in d))fail(c+' 缺鍵 '+k);else if(ph(d[k])!==ph(base[k]))fail(`${c} ${k} 填入值不一致`);else if(/[\u4e00-\u9fff]/.test(d[k]))fail(`${c} ${k} 仍含中文`)}
  for(const k of Object.keys(d))if(!(k in base))fail(c+' 多餘的鍵 '+k)}
console.log('keys used',used.size,'locales',Object.keys(reg).join(','),bad?'FAILED '+bad:'OK');process.exit(bad?1:0);
