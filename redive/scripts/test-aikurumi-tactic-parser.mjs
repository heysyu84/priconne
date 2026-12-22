import test from 'node:test';
import assert from 'node:assert/strict';
test('mixed mask and command lines preserve initial SET and standalone UB names without duplicated-name warnings',()=>{
 const names=['피오','수리아','와카나','수레시아','성치카'];
 const value=convertForeignTactic('1:30 全SET AUTO ON\n1:12 피오\n0:30 〇〇〇〇〇',names);
 assert.deepEqual(value.rows[0].checked,[true,true,true,true,true,true]);
 assert.ok(value.rows.some(row=>/1:12 피오 UB/.test(row.text)));assert.equal(value.warnings.length,0);
});
import {convertForeignTactic,foreignSuggestions} from '../public/tactic-parser.mjs';

// Grounded in a public Aikurumi JP 2025-10 stage=6 link remark.
const names=['란파','수에키드나','프캬루','호마레','바이올렛'];
const aliases=['兰法龙','','黑猫','','紫罗兰'];
const sample='全SET 自动ON\n1:11 黑猫　〇〇－〇〇\n1:06 黑猫　自动 OFF\n0:59 紫罗兰　〇〇〇〇〇\n0:45 黑猫　－－－〇－\n0:35 兰法龙　〇〇－〇－ / 自动 ON\n0:34 黑猫　〇〇〇〇－';
test('a trigger followed by another character firing and turning OFF at the same time becomes once-only',()=>{
 const r=convertForeignTactic('1:30 ○○✕○○ AUTO OFF\n0:59 スミレ ○○○○○\n프캬루 ○○✕○○\n0:50 BOSS ○○○○○\n프캬루 ○○✕○○',names);
 assert.equal(r.rows.length,3);assert.equal(r.rows[1].text,'0:59 바이올렛 후 프캬루 한번만');
 assert.equal(r.rows[2].text,'0:50 보스 후 프캬루 한번만');
 assert.deepEqual(r.rows[1].checked,[true,true,false,true,true,false]);assert.equal(r.warnings.length,0);
 assert.match(r.rows[1].source,/スミレ[\s\S]*프캬루/);
});
test('once-only comes before remaining ON commands and retains all unrelated SET changes',()=>{
 const r=convertForeignTactic('1:30 ○○✕✕○ AUTO OFF\n0:59 바이올렛 ✕○○✕○\n프캬루 ✕○✕○○',names);
 assert.equal(r.rows[1].text,'0:59 바이올렛 후 프캬루 한번만, 호마레 ON, 란파 OFF');
 assert.deepEqual(r.rows[1].checked,[false,true,false,true,true,false]);
});
test('explicit ON and OFF commands share the same once-only rule as OX masks',()=>{
 const r=convertForeignTactic('1:30 전부 OFF AUTO ON\n0:59 바이올렛 후 프캬루 ON\n0:59 프캬루 후 프캬루 OFF',names);
 assert.equal(r.rows[1].text,'0:59 바이올렛 후 프캬루 한번만');assert.equal(r.rows[1].checked[2],false);assert.equal(r.rows[1].checked[5],true);
});
test('different times and conditional later triggers cannot be collapsed into once-only',()=>{
 for(const source of ['1:30 ○○✕○○ AUTO OFF\n0:59 바이올렛 ○○○○○\n0:58 프캬루 ○○✕○○',
  '1:30 ○○✕○○ AUTO OFF\n0:59 바이올렛 ○○○○○\n프캬루 1스킬 시작 후 ○○✕○○']){
  const r=convertForeignTactic(source,names);assert.equal(r.rows.length,3);assert.doesNotMatch(r.text,/한번만/);
 }
});
test('compaction does not reorder a second character OFF then ON at the same time',()=>{
 const r=convertForeignTactic('1:30 ○○✕○○ AUTO OFF\n0:59 바이올렛 ✕○○○○\n프캬루 ○○✕○○',names);
 assert.equal(r.rows.length,3);assert.equal(r.rows[1].checked[0],false);assert.equal(r.rows[2].checked[0],true);
});

test('real source: 全SET and Chinese AUTO establish all five SET states',()=>{
  const r=convertForeignTactic(sample,names,aliases);
  assert.equal(r.rows.length,7);
  assert.deepEqual(r.rows[0].checked,[true,true,true,true,true,true]);
  assert.match(r.rows[0].text,/전부 SET/);
  assert.doesNotMatch(r.rows[0].text,/全 SET|원문 확인/);
  assert.equal(r.unmappedActors.includes('全'),false);
});

test('real source: dango symbols compare against previous state, not all-OFF',()=>{
  const r=convertForeignTactic(sample,names,aliases);
  assert.deepEqual(r.rows[1].checked,[true,true,false,true,true,true]);
  assert.deepEqual(r.rows[2].checked,[true,true,false,true,true,false]);
  assert.deepEqual(r.rows[3].checked,[true,true,true,true,true,false]);
  assert.match(r.rows[1].text,/프캬루 OFF/);
});

test('real source: slash between 5-cell mask and AUTO is punctuation',()=>{
  const r=convertForeignTactic(sample,names,aliases);
  assert.deepEqual(r.rows[5].checked,[true,true,false,true,false,true]);
  assert.equal(r.warnings.some(w=>w.includes('원문')&&w.includes('/')),false);
  assert.match(r.rows[5].text,/AUTO 온/);
});

test('all-party SET dialect variants are recognized without introducing a sixth unit',()=>{
  for(const command of ['全SET','全部SET','全員SET','全キャラSET','전부 SET','全员SET']){
    const r=convertForeignTactic(command,names,aliases);
    assert.equal(r.rows.length,1,command);
    assert.deepEqual(r.rows[0].checked.slice(0,5),[true,true,true,true,true],command);
    assert.match(r.rows[0].text,/전부 SET/,command);
    assert.equal(r.unmappedActors.length,0,command);
  }
});

test('explicit sequential ON with Japanese 順に retains source ordering',()=>{
  const r=convertForeignTactic('1:09 キャラ1、キャラ2 順にON',['A','B','C','D','E']);
  assert.match(r.text,/A, B 순으로 ON/);
});

test('four simultaneous SET changes become an exclusion without changing the excluded slot or AUTO',()=>{
 for(let excluded=0;excluded<5;excluded++){
  const mask=Array.from({length:5},(_,i)=>i===excluded?'○':'✕').join('');
  const off=convertForeignTactic('1:30 ○○○○○ AUTO ON\n0:30 '+mask,names);
  assert.equal(off.rows[1].instruction,names[excluded]+' 제외 OFF');
  assert.deepEqual(off.rows[1].checked,[...names.map((_,i)=>i===excluded),true]);
  const onMask=Array.from({length:5},(_,i)=>i===excluded?'✕':'○').join('');
  const on=convertForeignTactic('1:30 ✕✕✕✕✕ AUTO OFF\n0:30 '+onMask,names);
  assert.equal(on.rows[1].instruction,names[excluded]+' 제외 ON');
  assert.deepEqual(on.rows[1].checked,[...names.map((_,i)=>i!==excluded),false]);
  const initial=convertForeignTactic('1:30 '+onMask+' AUTO ON',names);
  assert.equal(initial.rows[0].instruction,'AUTO 온, '+names[excluded]+' 제외 SET');
 }
});

test('explicit four-member commands and arrow masks share exclusion formatting',()=>{
 const party=['A','B','C','D','E'];
 for(const [source,expected]of [
  ['1:30 全SET AUTO ON\n0:30 A、B、D、E OFF','C 제외 OFF'],
  ['1:30 全OFF AUTO OFF\n0:30 A、B、D、E ON','C 제외 ON'],
  ['1:30 全SET AUTO ON\n0:30 キャラ5 ○○○○○ → ✕✕○✕✕','C 제외 OFF']
 ]){
  const result=convertForeignTactic(source,party);
  assert.equal(result.rows[1].instruction,expected,source);assert.equal(result.warnings.length,0);
 }
});

test('four-member changes retain explicit names when the excluded state is not the opposite flag',()=>{
 const party=['A','B','C','D','E'];
 for(const [start,command,expected]of [
  ['○○✕○○','OFF',[false,false,false,false,false,true]],
  ['✕✕○✕✕','ON',[true,true,true,true,true,true]]
 ]){
  const result=convertForeignTactic('1:30 '+start+' AUTO ON\n0:30 A、B、D、E '+command,party);
  assert.doesNotMatch(result.rows[1].instruction,/제외/);
  assert.deepEqual(result.rows[1].checked,expected);
 }
});

test('AUTO ON precedes OFF by default while an explicit source sequence keeps its order',()=>{
 const party=['A','B','C','D','E'];
 const normal=convertForeignTactic('1:30 全SET AUTO OFF\n0:30 A OFF AUTO ON',party);
 assert.equal(normal.rows[1].instruction,'AUTO 온, A OFF');
 const ordered=convertForeignTactic('1:30 全SET AUTO OFF\n0:30 A OFF → AUTO ON',party);
 assert.equal(ordered.rows[1].instruction,'A OFF, AUTO 온');
 assert.deepEqual(ordered.rows[1].checked,normal.rows[1].checked);
});

test('exclusion formatting preserves once-only precedence, explicit order and actual changed targets',()=>{
 const party=['A','B','C','D','E'];
 const once=convertForeignTactic('1:30 全OFF AUTO OFF\n0:59 E ○○○○○\nC ○○✕○○',party);
 assert.equal(once.rows[1].instruction,'C 한번만, C 제외 ON');
 assert.deepEqual(once.rows[1].checked,[true,true,false,true,true,false]);
 const ordered=convertForeignTactic('1:30 全OFF AUTO OFF\n0:30 キャラ1、キャラ2、キャラ4、キャラ5 順にON',party);
 assert.equal(ordered.rows[1].instruction,'A, B, D, E 순으로 ON');
 const steps=convertForeignTactic('1:30 全OFF AUTO OFF\n0:30 キャラ5 ○○✕✕✕ → ○○✕○○',party);
 assert.equal(steps.rows[1].instruction,'B, A, E, D 순으로 ON');
 const unchanged=convertForeignTactic('1:30 ○✕○○○ AUTO ON\n0:30 ✕✕○✕✕',party);
 assert.equal(unchanged.rows[1].instruction,'E, D, A OFF');
});

test('unrecognized instructions raise a warning instead of disappearing',()=>{
  const r=convertForeignTactic('全SET 自动ON\n0:30 触发未知機制',names,aliases);
  assert.ok(r.warnings.length>0);
});

const jpCatalog=[
 {name:'수사렌',unitId:110301,aliases:['サレン（サマー）','수영복사렌']},
 {name:'수리코',unitId:117001,aliases:['エリコ（サマー）']},
 {name:'수미미',unitId:122901,aliases:['ミミ（サマー）']},
 {name:'수페코',unitId:107501,aliases:['ペコリーヌ（サマー）']},
 {name:'사루카',unitId:127601,aliases:['ルカ（サラサリア）']},
 {name:'사렌',unitId:102801,aliases:['サレン']}
];
const jpParty=jpCatalog.slice(0,5).map(c=>c.name);
test('JP names, costume names and half-width kana are resolved from the selected catalog without manual aliases',()=>{
 assert.equal(foreignSuggestions('수사렌',jpCatalog),'サレン（サマー）');
 const raw='1:30 全SET AUTO OFF\n1:12 ｻﾚﾝ（ｻﾏｰ） OFF\n1:10 水エリコ OFF\n1:00 ミミ(サマー) OFF\n0:45 ペコリーヌ OFF\n0:30 ルカ（サラサリア） OFF';
 const r=convertForeignTactic(raw,jpParty,[],[],jpCatalog);
 assert.deepEqual(r.rows.slice(1).map(row=>row.instruction),jpParty.map(name=>name+' OFF'));
 assert.deepEqual(r.rows.at(-1).checked,Array(6).fill(false));
 assert.deepEqual(r.warnings,[]);assert.deepEqual(r.unmappedActors,[]);
});
test('dango actors retain the full Japanese costume identifier',()=>{
 const r=convertForeignTactic('1:30 全SET AUTO OFF\n1:12 サレン（サマー） ✕○○○○\n1:10 エリコ(サマー) ✕✕○○○',jpParty,[],[],jpCatalog);
 assert.match(r.text,/수사렌 후 수사렌 OFF/);assert.match(r.text,/수리코 후 수리코 OFF/);
 assert.deepEqual(r.rows.at(-1).checked,[false,false,true,true,true,false]);
});
test('ambiguous base names never change the wrong costume slot',()=>{
 const party=['수사렌','사렌','수미미','수페코','사루카'];
 const raw='1:30 全SET AUTO OFF\n1:12 サレン OFF';
 const r=convertForeignTactic(raw,party,[],[],jpCatalog);
 assert.deepEqual(r.rows.at(-1).checked,[true,true,true,true,true,false]);
 assert.deepEqual(r.unmappedActors,['サレン']);
 const exact=convertForeignTactic('1:30 全SET AUTO OFF\n1:12 サレン（サマー） OFF',party,[],[],jpCatalog);
 assert.deepEqual(exact.rows.at(-1).checked,[false,true,true,true,true,false]);
 const manual=convertForeignTactic(raw,party,['','サレン'],[],jpCatalog);
 assert.deepEqual(manual.rows.at(-1).checked,[true,false,true,true,true,false]);
});
