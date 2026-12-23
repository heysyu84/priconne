import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {findNonOverlappingStage3} from '../public/aikurumi-stage3-composer.mjs';
import {classifySourceTactic,OPERATION_LABELS,sourceDamage} from '../public/aikurumi-operation-types.mjs';
import {parseStage3CarryTime,carryTimeLabel,formatCarrySeconds} from '../public/aikurumi-stage3-carry.mjs';

const read=name=>JSON.parse(readFileSync(new URL('../public/'+name,import.meta.url),'utf8'));
const s3=read('aikurumi-snapshot-stage3.json'),s6=read('aikurumi-snapshot.json');

test('source stage3 actually provides 95 complete five-character candidate teams',()=>{
 assert.equal(s3.stage,3);
 assert.equal(s3.bosses.length,5);
 assert.equal(s3.bosses.reduce((n,b)=>n+b.tasks.length,0),95);
 assert.equal(s3.bosses.every(b=>b.tasks.every(t=>t.charas.length===5)),true);
});
test('five-boss zero-overlap solutions use only actual source IDs',()=>{
 const result=findNonOverlappingStage3(s3,{operation:'full-auto',limit:5});
 assert.equal(result.status,'solved');
 assert.ok(result.solutions.length>0);
 assert.ok(result.eligiblePerBoss.every(x=>x.count>0));
 const actual=new Map(s3.bosses.flatMap(b=>b.tasks.map(t=>[t.id,t])));
 for(const s of result.solutions){
  assert.equal(s.lineup.length,5);
  assert.deepEqual(s.lineup.map(x=>x.boss),[1,2,3,4,5]);
  const units=s.lineup.flatMap(x=>x.characterIds);
  assert.equal(new Set(units).size,25);
  for(const part of s.lineup)assert.deepEqual(part.characterIds,actual.get(part.taskId)?.charas.map(c=>c.prefabId));
 }
 assert.equal(result.solutions[0].totalDamage,46000);
 assert.ok(result.solutions[0].knownCarryCount>=4);
 assert.equal(result.solutions[0].unknownCarryCount,0);
 assert.ok(result.solutions[0].lineup.every(x=>Number.isInteger(x.carrySeconds)&&x.carrySeconds>=0&&x.carrySeconds<=90));
 assert.equal(result.solutions[0].totalCarrySeconds,
   result.solutions[0].lineup.reduce((n,x)=>n+x.carrySeconds,0));
});
test('classify original source link types and carry separately',()=>{
 const sample={type:1,canAuto:[20,40],autoDamage:12000,halfAutoDamage:14000};
 const full=classifySourceTactic(sample,{type:20,damage:0});
 assert.equal(full.operation,'full-auto');
 assert.equal(full.carry,true);
 assert.deepEqual(full.categories,['full-auto','carry']);
 assert.equal(classifySourceTactic(sample,{type:40}).operation,'semi-auto');
 assert.equal(classifySourceTactic(sample,{type:50}).operation,'easy-manual');
 assert.equal(classifySourceTactic(sample,{type:10}).operation,'manual');
 assert.equal(classifySourceTactic(sample,{type:999}).operation,'unknown');
 assert.equal(OPERATION_LABELS['carry'],'이월용');
 assert.equal(sourceDamage(sample,'semi-auto'),14000);
});
test('cannot compose with source stage6 or missing boss candidates',()=>{
 assert.equal(findNonOverlappingStage3(s6).status,'invalid-stage');
 const result=findNonOverlappingStage3(s3,{operation:'manual'});
 assert.equal(result.status,'missing-boss');
 assert.equal(result.solutions.length,0);
});
test('underlying character reuse is prohibited even across translated alias variants',()=>{
 const copied=JSON.parse(JSON.stringify(s3));
 const fixedId=copied.bosses[0].tasks[0].charas[0].prefabId;
 for(const b of copied.bosses)for(const t of b.tasks)t.charas[0].prefabId=fixedId;
 const result=findNonOverlappingStage3(copied);
 assert.equal(result.status,'no-zero-overlap');
 assert.equal(result.solutions.length,0);
});

test('full supply and remaining+20 seconds exactly follow source carry notation',()=>{
 const full=parseStage3CarryTime('全set 7000\n油管 スギさん\n满补');
 assert.equal(full.status,'full');
 assert.equal(full.seconds,90);
 assert.equal(carryTimeLabel(full),'이월 1:30 (90초)');
 const remaining=parseStage3CarryTime('全set 12000\nWorryChefs C505\n余48+20s');
 assert.deepEqual([remaining.remainingSeconds,remaining.bonusSeconds,remaining.seconds],[48,20,68]);
 assert.equal(formatCarrySeconds(remaining.seconds),'1:08');
 assert.equal(parseStage3CarryTime('全set 7000\n余52+20s').seconds,72);
 assert.equal(parseStage3CarryTime('全set 7000\n余69+20s').seconds,89);
 assert.equal(parseStage3CarryTime('全set 7000\n余89+20s').seconds,90);
 assert.equal(parseStage3CarryTime('全set 7000').seconds,null);
 assert.equal(parseStage3CarryTime('满补\n余52+20s').status,'ambiguous');
 assert.equal(parseStage3CarryTime('余100+20s').status,'invalid');
});

test('two source links for same party prefer longer carry with equal damage',()=>{
 const testData=JSON.parse(JSON.stringify(s3));
 const first=testData.bosses[0].tasks.find(t=>t.id===14253);
 first.links=[{...first.links[0],index:0,name:'全set 7000\n余52+20s'},
              {...first.links[0],index:1,name:'全set 7000\n满补'}];
 for(const b of testData.bosses)if(b.index===1)b.tasks=[first];
 const out=findNonOverlappingStage3(testData,{operation:'full-auto',limit:3});
 assert.ok(out.solutions.length);
 assert.equal(out.solutions[0].lineup[0].carrySeconds,90);
 assert.equal(out.solutions[0].lineup[0].sourceLinkIndex,1);
});

const partyKey=row=>row.characterIds.toSorted((a,b)=>a-b).join(',');
function fixtureStage3(counts){
 return {stage:3,bosses:counts.map((count,i)=>({index:i+1,unitName:'Boss '+(i+1),
   tasks:Array.from({length:count},(_,j)=>({id:(i+1)*100+j,stage:3,type:2,canAuto:[20],autoDamage:7000,
     links:[{index:0,type:20,damage:7000,name:j===0?'满补':'余'+(65-j*5)+'+20s',link:'https://example.com/'+i+'/'+j}],
     charas:Array.from({length:5},(_,k)=>({prefabId:(i+1)*10000+j*100+k+1,unitName:'Unit '+i+'/'+j+'/'+k}))}))}))};
}
test('diversity comes before carry time for alternatives across all five bosses',()=>{
 const snapshot=fixtureStage3([3,3,3,3,3]);
 // Another publication of the exact same party must not inflate diversity.
 const repeated=JSON.parse(JSON.stringify(snapshot.bosses[3].tasks[0]));
 repeated.id=999;repeated.charas.reverse();snapshot.bosses[3].tasks.push(repeated);
 const response=findNonOverlappingStage3(snapshot,{operation:'full-auto',limit:3});
 assert.equal(response.status,'solved');assert.equal(response.solutions.length,3);
 assert.deepEqual(response.solutions.map(s=>s.newPartyCount),[5,5,5]);
 assert.equal(response.solutions[0].totalCarrySeconds,450);
 assert.ok(response.solutions[1].totalCarrySeconds<450);
 for(let b=1;b<=5;b++)assert.equal(new Set(response.solutions.map(s=>partyKey(s.lineup[b-1]))).size,3);
 for(const solution of response.solutions){
   assert.equal(new Set(solution.lineup.flatMap(t=>t.characterIds)).size,25);
   assert.equal(solution.totalDamage,35000);
 }
});
test('when a boss has fewer eligible parties, other bosses still receive new alternatives',()=>{
 const result=findNonOverlappingStage3(fixtureStage3([1,2,3,3,3]),{limit:3});
 assert.equal(result.status,'solved');assert.equal(result.solutions.length,3);
 assert.deepEqual(result.solutions.map(s=>s.newPartyCount),[5,4,3]);
 assert.deepEqual([0,1,2,3,4].map(i=>new Set(result.solutions.map(s=>partyKey(s.lineup[i]))).size),[1,2,3,3,3]);
 assert.ok(result.solutions.every(s=>new Set(s.lineup.flatMap(t=>t.characterIds)).size===25));
});
test('duplicate publications do not create fake alternatives when each boss has one distinct party',()=>{
 const snapshot=fixtureStage3([1,1,1,1,1]);
 for(const boss of snapshot.bosses){
   const repeated=JSON.parse(JSON.stringify(boss.tasks[0]));repeated.id+=900;repeated.charas.reverse();boss.tasks.push(repeated);
 }
 const result=findNonOverlappingStage3(snapshot,{limit:20});
 assert.equal(result.solutions.length,1);assert.equal(result.solutions[0].newPartyCount,5);
});
