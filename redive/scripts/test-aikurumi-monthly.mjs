import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {classifySourceTactic} from '../public/aikurumi-operation-types.mjs';
import {buildReviewItems} from '../public/aikurumi-review-model.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=rel=>JSON.parse(fs.readFileSync(path.join(root,'public',rel),'utf8'));
const index=read('aikurumi-months/index.json');
assert.equal(index.schema,'nyang-external-months-v1');
assert(index.months.some(m=>m.month==='2026-11'),'Old monthly data must stay accessible');
for(const m of index.months){
 assert(/^20\d{2}-(0[1-9]|1[0-2])$/.test(m.month));
 const three=read(m.stage3),four=read(m.stage4),youtube=read(m.youtube);
 assert.equal(three.krMonth,m.month);
 assert.equal(four.krMonth,m.month);
 assert.equal(three.stage,3);
 assert.equal(four.stage,6);
 assert.equal(youtube.schema,'nyang-youtube-tactic-candidates-v1');
 const items=[...buildReviewItems(three,youtube),...buildReviewItems(four,youtube)];
 assert(items.every(t=>t.month===m.month),'Tactics may not leak across months');
 assert(items.every(t=>['full-auto','semi-auto'].includes(t.operation)),'Manual tactics must never enter the review UI');
 if(m.source!=='legacy'){
  for(const snapshot of [three,four])
   for(const boss of snapshot.bosses)
    for(const task of boss.tasks||[])
     for(const link of task.links||[])
      assert(['full-auto','semi-auto'].includes(classifySourceTactic(task,link).operation),'Manual link must never enter monthly JSON');
 }
}
const source=fs.readFileSync(path.join(root,'scripts/collect-aikurumi-snapshot.mjs'),'utf8');
assert(source.includes("const monthly=process.argv.includes('--monthly')"));
assert(source.includes(".filter(l=>!monthly||['full-auto','semi-auto'].includes("));
const ui=fs.readFileSync(path.join(root,'public/aikurumi-review-ui.mjs'),'utf8');
assert(ui.includes("data-review-filter"),'Month chooser must be displayed');
assert(ui.includes("target.dataset.reviewFilter==='month'"));
assert(ui.includes("this.availableMonths"));
const entry=fs.readFileSync(path.join(root,'src/external-review.js'),'utf8');
assert(entry.includes('손컨·간단손컨은 외부 택틱 적용 대상이 아닙니다.'));
console.log('PASS month selector, legacy retention, per-month import guard and manual exclusion');
