// Publish month-scoped, read-only external review assets; never touch clan records.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {classifySourceTactic} from '../public/aikurumi-operation-types.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const repo=path.resolve(root,'..');
const dir=path.join(root,'public/aikurumi-months');
const legacy={month:'2026-11',stage3:'aikurumi-snapshot-stage3.json',stage4:'aikurumi-snapshot.json',
 youtube:'aikurumi-youtube-candidates.json',source:'legacy'};
const months=new Map([[legacy.month,legacy]]);
const isMonth=name=>/^20\d{2}-(0[1-9]|1[0-2])$/.test(name);
for(const item of fs.readdirSync(dir,{withFileTypes:true})){
 if(!item.isDirectory()||!isMonth(item.name))continue;
 const folder=path.join(dir,item.name),required=['stage3.json','stage4.json','youtube.json'];
 if(required.some(name=>!fs.existsSync(path.join(folder,name))))continue;
 const [three,four,youtube]=required.map(name=>JSON.parse(fs.readFileSync(path.join(folder,name),'utf8')));
 if(three.readOnly!==true||four.readOnly!==true||three.stage!==3||four.stage!==6||
    three.krMonth!==item.name||four.krMonth!==item.name||
    !Array.isArray(three.bosses)||three.bosses.length!==5||
    !Array.isArray(four.bosses)||four.bosses.length!==5||
    youtube.schema!=='nyang-youtube-tactic-candidates-v1'||!Array.isArray(youtube.references))
    throw Error('Refusing corrupt month snapshot: '+item.name);
 for(const snapshot of [three,four])for(const boss of snapshot.bosses)for(const task of boss.tasks||[])
  for(const link of task.links||[]){
   const kind=classifySourceTactic(task,link).operation;
   if(!['full-auto','semi-auto'].includes(kind))
    throw Error('Manual or unclassified tactic leaked into '+item.name+': '+kind);
  }
 const prefix='aikurumi-months/'+item.name+'/';
 months.set(item.name,{month:item.name,stage3:prefix+'stage3.json',stage4:prefix+'stage4.json',
  youtube:prefix+'youtube.json',source:'aikurumi.cn',
  collectedAt:four.collectedAt});
 for(const target of ['docs/compact/aikurumi-months','docs/aikurumi-lab/aikurumi-months']){
  const destination=path.join(repo,target,item.name);
  fs.mkdirSync(destination,{recursive:true});
  for(const name of required)fs.copyFileSync(path.join(folder,name),path.join(destination,name));
 }
}
const output={schema:'nyang-external-months-v1',source:'aikurumi.cn',offsetMonths:13,
 months:[...months.values()].sort((a,b)=>a.month.localeCompare(b.month))};
for(const target of [
 path.join(dir,'index.json'),
 path.join(repo,'docs/compact/aikurumi-months/index.json'),
 path.join(repo,'docs/aikurumi-lab/aikurumi-months/index.json')
]){
 fs.mkdirSync(path.dirname(target),{recursive:true});
 fs.writeFileSync(target,JSON.stringify(output,null,2)+'\n');
}
console.log('MONTHLY_REVIEW_MANIFEST',JSON.stringify(output.months.map(m=>({month:m.month,source:m.source}))));
