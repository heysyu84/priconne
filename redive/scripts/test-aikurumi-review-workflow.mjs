import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as model from '../public/aikurumi-review-model.mjs';
import {decodeLegacy,encodeLegacy} from '../public/legacy-codec.mjs';
import {runtimeFixture} from './runtime-fixture.mjs';
const load=n=>JSON.parse(readFileSync(new URL('../public/'+n,import.meta.url),'utf8'));
const snapshots=[load('aikurumi-snapshot-stage3.json'),load('aikurumi-snapshot.json')],youtube=load('aikurumi-youtube-candidates.json');
const items=snapshots.flatMap(s=>model.buildReviewItems(s,youtube));
function reviewed(item){const d=model.reviewDraft(item);d.confirmed=true;d.rows=[{text:'1:30 전부 SET, AUTO 온',checked:[true,true,true,true,true,true]}];if(item.damage.ambiguous)d.damage=item.damage.options[0];return d;}
function fixture(){const f=runtimeFixture(),context=f.evaluate('this');context.model=model;f.evaluate('externalReviewModule=this.model; data.settings.editable=true;');return f;}
test('list and workspace render saved SET flags even when a local interpretation would differ',()=>{
 const f=runtimeFixture(),doc=structuredClone(f.sharedDocument()),season=doc.seasons[doc.activeMonth];
 const rows=[
  {id:'start',text:'AUTO 온, 전부 SET',checked:[true,true,true,true,true,true],manualChecks:false},
  {id:'off',text:'1:09 호마레 후 호마레 OFF',checked:[true,true,true,false,true,true],manualChecks:false},
  {id:'homare',text:'0:56 미소라 후 호마레 제외 OFF',checked:[false,false,false,true,false,true],manualChecks:false},
  {id:'next',text:'0:52 와이번 후 란파 ON',checked:[false,true,false,true,false,true],manualChecks:false}
 ];
 const tactic={...season.tactics[0],id:'boss5',stage:4,boss:5,category:'main',hidden:false,deletedAt:null,
  party:['에리스','란파','미소라','호마레','바이올렛'],rows,text:rows.map(r=>r.text).join('\n')};
 season.tactics=[tactic];season.result.sealed=false;
 Object.assign(f.sync,{started:true,ready:true,status:'saved'});
 Object.assign(f.ui,{section:'tactics',selectedTactic:tactic.id,boss:5});
 f.ext.workGroup='main';
 f.evaluate('fixture.saves=0;persist=()=>fixture.saves++;fixture.tasks=[];globalThis.queueMicrotask=fn=>fixture.tasks.push(fn)');
 // The second response deliberately disagrees with the parser. A refresh must
 // replace the previous flags with exactly what the server sent, even for automatic rows.
 for(const homare of [true,false]){
  rows[2].checked[3]=homare;
  f.applySharedDocument(doc);
  for(const editable of [false,true]){
   f.sync.canEdit=editable;f.get().settings.editable=editable;
   for(const tab of ['accordion','workspace']){
    f.ui.tabs.tactics=tab;f.ext.accordionOpen=true;f.evaluate('render()');
    const inputs=[...f.elements.app.innerHTML.matchAll(/<input [^>]*data-input="v2-row-check"[^>]*>/g)];
    assert.deepEqual(inputs.map(([tag])=>/\bchecked\b/.test(tag)),rows.flatMap(r=>r.checked),tab);
    assert.deepEqual(f.get().tactics[0].rows,rows);
    assert.deepEqual(f.get().seasons[doc.activeMonth].tactics[0].rows,rows);
   }
  }
 }
 assert.equal(f.evaluate('fixture.saves'),0);
 assert.equal(f.evaluate('fixture.tasks.length'),0);
});
test('video damage labels and initial imports floor to one decimal while retaining precise source matching values',()=>{
 for(const [value,label]of [[3.24,'3.2억'],[3.29,'3.2억'],[3.3,'3.3억'],[4.5172,'4.5억'],[4,'4.0억']])assert.equal(model.damageLabel(value),label);
 const item=items.find(i=>i.stage===4&&!i.damage.ambiguous&&i.damage.value!=null),copy={...item,damage:{...item.damage,value:3.29}};
 assert.equal(model.reviewDraft(copy).damage,3.2);assert.equal(copy.damage.value,3.29);
 const f=runtimeFixture(),t=f.get().tactics[0];t.damage=3.29;assert.equal(f.evaluate('tacticDamageLabel(data.tactics[0])'),'3.2');assert.equal(t.damage,3.29);
});

test('expected damage belongs to the selected video, with variant choices kept separate',()=>{
 const task={damage:45000,autoDamage:31100};
 assert.equal(model.sourceDamage(task,{name:'全set 33065\n油管 A',type:20}).value,3.3065);
 assert.equal(model.sourceDamage(task,{name:'36290/41740\n油管 B',type:10}).value,null);
 assert.deepEqual(model.sourceDamage(task,{name:'36290/41740\n油管 B',type:10}).options,[3.629,4.174]);
 assert.equal(model.sourceDamage(task,{name:'余52+20s\n油管 C',type:20}).value,3.11);
 assert.equal(model.sourceDamage(task,{name:'39000',damage:40500,type:10}).value,4.05);
});
test('TP and training conditions are extracted independently of the timeline and damage',()=>{
 const c=model.extractTacticConditions({}, {},{notes:'属性等级:暗Lv953\n属性技能强化:6页目全\n大师技能:99个(物理造成伤害+1%)\n职阶强化:【增幅者】初动TPLv4☆3\nLv358',originalLineup:[]});
 assert.equal(c.tp,'4.3');assert.ok(c.fields.some(f=>f.label==='속성 레벨'&&f.value==='어둠 Lv953'));
 assert.ok(c.fields.some(f=>f.label==='마스터 스킬'&&f.value.includes('99개')));
});
test('YouTube is authoritative while missing, expired and ambiguous matches never turn into Chinese defaults',()=>{
 const matched=items.find(i=>i.stage===4&&i.candidate?.youtubeHasTactic===true&&i.preview.rows.length);assert.ok(matched);
 assert.equal(matched.source,'youtube');assert.deepEqual(matched.rows,matched.candidate.rows);
 const missing=model.buildReviewItems(snapshots[1],{...youtube,references:[]}).find(i=>i.key===matched.key);
 assert.equal(missing.source,'youtube');assert.equal(missing.rows.length,0);
 const expired=model.buildReviewItems(snapshots[1],youtube,{now:Date.parse(youtube.expiresAt)+1}).find(i=>i.key===matched.key);
 assert.equal(expired.source,'youtube');assert.equal(expired.rows.length,0);
 const noTL=items.find(i=>i.candidate?.youtubeHasTactic===false&&i.candidate.status==='no-youtube-tl');assert.equal(noTL.source,'aikurumi');
});
test('an unreviewed, empty or unresolved timeline cannot be registered',()=>{
 const item=items.find(i=>i.stage===4&&i.preview.matchedKoreanNames),draft=reviewed(item);
 draft.confirmed=false;assert.throws(()=>model.buildReviewedTactic(item,draft,{id:'x'}),/확인/);
 draft.confirmed=true;draft.rows=[];assert.throws(()=>model.buildReviewedTactic(item,draft,{id:'x'}),/조작문/);
 draft.rows=[{text:'[원문 확인: 未翻訳]',checked:Array(6).fill(false)}];assert.throws(()=>model.buildReviewedTactic(item,draft,{id:'x'}),/미해석/);
});
test('full carry and remaining-plus-bonus preserve different timing semantics',()=>{
 const full=items.find(i=>i.stage===3&&i.carryDetail.status==='full');assert.ok(full);
 const a=model.buildReviewedTactic(full,reviewed(full),{id:'full'});assert.equal(a.remainingSeconds,90);assert.equal(a.requiredSeconds,null);
 const partial=items.find(i=>i.stage===3&&i.carryDetail.status==='remaining-plus-bonus');assert.ok(partial);
 const b=model.buildReviewedTactic(partial,reviewed(partial),{id:'partial'});
 assert.equal(b.requiredSeconds,90-partial.carryDetail.remainingSeconds);assert.equal(b.remainingSeconds,partial.carry);
});
test('administrator menu is hidden from viewers including direct review hashes',()=>{
 const f=fixture();f.get().settings.editable=false;f.ui.tabs.tactics='review';
 assert.doesNotMatch(f.fullTactics(),/data-value="review"|external-tactic-review/);
 assert.equal(f.ui.tabs.tactics,'workspace');f.get().settings.editable=true;
 assert.match(f.fullTactics(),/data-value="review"/);
});
test('reviewed stage 3 goes to recommendations and stage 4 goes to tactics, with repeat imports updating by source',async()=>{
 const f=fixture(),data=f.get(),sourceMonth='2026-11',beforeLogs=JSON.stringify(data.logs),beforeSeasons=JSON.stringify(data.seasons['2026-10']);
 const stage3=items.find(i=>i.stage===3&&i.preview.matchedKoreanNames&&i.carry!==null),stage4=items.find(i=>i.stage===4&&i.preview.matchedKoreanNames);
 const a=reviewed(stage3),b=reviewed(stage4);a.createMonth=true;b.createMonth=true;
 const apply=f.evaluate('applyExternalReviewedTactics');
 await apply([{item:stage3,draft:a},{item:stage4,draft:b}]);
 assert.equal(data.seasons[sourceMonth].recommendations.length,1);assert.equal(data.seasons[sourceMonth].tactics.length,1);
 const id=data.seasons[sourceMonth].tactics[0].id;b.damage=4.25;
 await apply([{item:stage4,draft:b}]);assert.equal(data.seasons[sourceMonth].tactics.length,1);
 assert.equal(data.seasons[sourceMonth].tactics[0].id,id);assert.equal(data.seasons[sourceMonth].tactics[0].damage,4.25);
 assert.equal(JSON.stringify(data.logs),beforeLogs);assert.equal(JSON.stringify(data.seasons['2026-10']),beforeSeasons);
 assert.equal(data.seasons[sourceMonth].bossSettings[0].name,'와이번');assert.equal(data.seasons[sourceMonth].logs.length,0);
});
test('locked or unauthorized application cannot create months or change tactics',async()=>{
 const f=fixture(),item=items.find(i=>i.stage===4&&i.preview.matchedKoreanNames),draft=reviewed(item);draft.createMonth=true;
 f.get().settings.editable=false;const before=JSON.stringify(f.get().seasons);
 await assert.rejects(f.evaluate('applyExternalReviewedTactics')([{item,draft}]),/관리자/);
 assert.equal(JSON.stringify(f.get().seasons),before);
});
test('source identity, exact damage, SET flags and conditions survive the production legacy codec',()=>{
 const f=fixture(),reference=f.sharedDocument(),item=items.find(i=>i.stage===4&&i.preview.matchedKoreanNames);
 const month='2026-11',season=structuredClone(reference.seasons['2026-10']);season.logs=[];season.tactics=[];season.recommendations=[];
 const root={months:{[month]:{month,options:{days:5,dailyAttacks:3,startStage:2},bosses:season.bossSettings,levels:season.rules.levels,events:[],tactics:[],recommendations:[],memberIds:[],membership:{}}},roster:[],clanHistory:[],hallOfFame:[]};
 const base=decodeLegacy(root,{},reference),draft=reviewed(item);draft.damage=3.3065;draft.tp='4.3+';draft.note='초동 TP 조건';
 const tactic=model.buildReviewedTactic(item,draft,{id:'import-exact'});base.seasons[month].tactics.push(tactic);
 const output=encodeLegacy(base,root,{},reference),decoded=decodeLegacy(output.data,{},reference);
 const actual=decoded.seasons[month].tactics[0];assert.equal(actual.externalSource.key,item.sourceKey);
 assert.equal(actual.damage,3.3065);assert.equal(actual.tp,'4.3+');assert.equal(actual.note,'초동 TP 조건');
 assert.deepEqual(actual.rows[0].checked,tactic.rows[0].checked);assert.equal(model.findImportedTactic(decoded.seasons[month],item).id,tactic.id);
});
test('lineup-only registration is limited to full-auto stage 3 and survives storage without a fabricated TL',()=>{
 const item=items.find(i=>i.stage===3&&i.operation==='full-auto'&&!i.damage.ambiguous),draft=model.stage3LineupDraft(item,model.reviewDraft(item),{confirmed:true});
 assert.equal(model.validateReviewDraft(item,draft).length,0);assert.equal(draft.rows.length,0);
 const tactic=model.buildReviewedTactic(item,draft,{id:'lineup'});assert.equal(tactic.externalSource.reviewScope,'lineup');assert.equal(tactic.text,'');
 const f=fixture(),ref=f.sharedDocument(),month='2026-11',season=ref.seasons['2026-10'];
 const root={months:{[month]:{month,options:{days:5,dailyAttacks:3,startStage:2},bosses:season.bossSettings,levels:season.rules.levels,events:[],tactics:[],recommendations:[],memberIds:[],membership:{}}},roster:[],clanHistory:[],hallOfFame:[]};
 const base=decodeLegacy(root,{},ref);base.seasons[month].recommendations.push(tactic);
 const decoded=decodeLegacy(encodeLegacy(base,root,{},ref).data,{},ref).seasons[month].recommendations[0];
 assert.equal(decoded.externalSource.reviewScope,'lineup');assert.equal(decoded.remainingSeconds,tactic.remainingSeconds);assert.equal(decoded.rows.length,0);assert.equal(decoded.text,'');
 const stage4=items.find(i=>i.stage===4);assert.throws(()=>model.stage3LineupDraft(stage4,model.reviewDraft(stage4),{confirmed:true}),/3단계 풀오토/);
});
test('re-registering only a party cannot erase an already reviewed TL or duplicate its source',async()=>{
 const f=fixture(),item=items.find(i=>i.stage===3&&i.operation==='full-auto'&&!i.damage.ambiguous),draft=reviewed(item);draft.createMonth=true;
 const apply=f.evaluate('applyExternalReviewedTactics');await apply([{item,draft}]);
 const season=f.get().seasons[item.month],previous=JSON.stringify(season.recommendations[0].rows),id=season.recommendations[0].id;
 const lineup=model.stage3LineupDraft(item,draft,{confirmed:true});await apply([{item,draft:lineup}]);
 assert.equal(season.recommendations.length,1);assert.equal(season.recommendations[0].id,id);assert.equal(JSON.stringify(season.recommendations[0].rows),previous);assert.equal(season.recommendations[0].externalSource.reviewScope,'timeline');
});
