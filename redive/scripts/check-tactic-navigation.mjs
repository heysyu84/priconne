import assert from 'node:assert/strict';
import {runtimeFixture} from './runtime-fixture.mjs';
import {decodeLegacy,encodeLegacy} from '../public/legacy-codec.mjs';

let checks=0;
const check=(name,run)=>{run();checks++;console.log('PASS '+name);};

function setup(){
 const app=runtimeFixture(),data=app.get(),base=structuredClone(data.tactics[0]);
 const tactic=(id,category='main',extra={})=>({...structuredClone(base),id,boss:1,stage:4,category,
  hidden:false,deletedAt:null,rows:[{id:id+'-row',text:'AUTO 온, 전부 SET',checked:Array(6).fill(true)}],...extra});
 data.tactics=[tactic('main'),tactic('tabi','tabi'),tactic('carry','carry',{requiredCarrySeconds:35}),
  tactic('hidden','main',{hidden:true}),tactic('deleted','main',{deletedAt:1})];
 data.rules.stage3Mode='show';data.rules.carryVisible=true;data.rules.tabiVisible=true;
 app.ui.section='tactics';app.ui.tabs.tactics='accordion';app.ui.selectedTactic='main';
 app.ext.workGroup='main';app.ui.boss=0;
 return {app,data};
}

check('returning through the main menu restores each last tactic page',()=>{
 for(const tab of ['accordion','workspace','external','stage3']){
  const {app}=setup();app.ui.tabs.tactics=tab;
  const before=JSON.stringify(app.sharedDocument());
  app.evaluate("nav('overview','members')");
  app.evaluate("nav('tactics')");
  assert.equal(app.ui.section,'tactics');assert.equal(app.ui.tabs.tactics,tab);
  assert.equal(JSON.stringify(app.sharedDocument()),before,tab);
 }
});

check('the last classification, carry range and selected tactic survive a menu round trip',()=>{
 const {app}=setup();app.ext.workGroup='carry';app.ext.carryTimeRange='30';app.ui.selectedTactic='carry';
 app.evaluate("nav('clan','members')");app.evaluate("nav('tactics')");
 assert.equal(app.ui.tabs.tactics,'accordion');assert.equal(app.ext.workGroup,'carry');
 assert.equal(app.ext.carryTimeRange,'30');assert.equal(app.ui.selectedTactic,'carry');
 assert.match(app.fullTactics(),/data-id="carry"/);
});

check('a bare tactic hash restores the last page, and old explicit links still resolve',()=>{
 const {app}=setup();app.ui.tabs.tactics='external';app.ui.section='clan';
 app.location.hash='#tactics';app.evaluate('parseHash()');
 assert.equal(app.ui.tabs.tactics,'external');
 for(const [hash,expected]of [['#tactics/accordion','accordion'],['#tactics/tools','external'],['#tactics/planner','workspace']]){
  app.location.hash=hash;app.evaluate('parseHash()');assert.equal(app.ui.tabs.tactics,expected);
 }
});

check('inaccessible administrator pages and hidden stage 3 still choose a usable page',()=>{
 const {app,data}=setup();data.settings.editable=true;
 app.ui.tabs.tactics='converter';app.evaluate("nav('overview','members')");app.evaluate("nav('tactics')");
 assert.equal(app.ui.tabs.tactics,'converter');
 data.settings.editable=false;app.evaluate("nav('clan','members')");app.evaluate("nav('tactics')");
 assert.equal(app.ui.tabs.tactics,'workspace');
 data.rules.stage3Mode='hide';app.ui.tabs.tactics='stage3';
 app.evaluate("nav('overview','members')");app.evaluate("nav('tactics')");
 assert.equal(app.ui.tabs.tactics,'workspace');
});

check('only the list menu carries the visible tactic count',()=>{
 const {app,data}=setup();let html=app.fullTactics();
 assert.match(html,/data-value="accordion">택틱 목록 <small>3<\/small><\/button>/);
 assert.match(html,/data-value="workspace">택틱 작업실<\/button>/);
 assert.match(html,/data-value="stage3">3단계 분배<\/button>/);
 data.rules.tabiVisible=false;html=app.fullTactics();
 assert.match(html,/data-value="accordion">택틱 목록 <small>2<\/small><\/button>/);
});

check('hiding and showing Tabibito changes both views without changing any tactics',()=>{
 const {app,data}=setup(),before=JSON.stringify(data.tactics);
 for(const editable of [false,true])for(const tab of ['accordion','workspace']){
  data.settings.editable=editable;app.ui.tabs.tactics=tab;data.rules.tabiVisible=true;app.ext.workGroup='tabi';
  assert.match(app.fullTactics(),/data-value="tabi"/);
  data.rules.tabiVisible=false;const html=app.fullTactics();
  assert.doesNotMatch(html,/data-value="tabi"/);assert.equal(app.ext.workGroup,'main');
  assert.equal(app.workspaceList().some(t=>t.category==='tabi'),false);
  data.rules.tabiVisible=true;app.ext.workGroup='tabi';
  assert.equal(app.workspaceList()[0].id,'tabi');
 }
 assert.equal(JSON.stringify(data.tactics),before);
});

check('the monthly form retains its visibility choice when changing boss stages',()=>{
 const {app,data}=setup();data.settings.editable=true;
 let html=app.settingsRules();assert.match(html,/name="tabiVisible" type="checkbox" checked/);
 const values={startDate:'2026-12-22',days:5,daily:3,startStage:2,samples:10,factor:95,baseline:30000000,
  stage3Mode:'show',autoContribution:'on',carryVisible:'on','count-1':0,'count-2':6,'count-3':16,'count-4':9999};
 for(const boss of data.bossSettings){
  values['boss-name-'+boss.id]=boss.name;values['boss-art-'+boss.id]=boss.portraitKey||'none';
  values['boss-hp-'+boss.id]=boss.hp[4];values['boss-game-'+boss.id]=boss.game[4];
  values['boss-contribution-'+boss.id]=boss.contribution[4]||0;
 }
 app.ext.configStage=4;
 // The fixture FormData reads the plain values object, like the existing rule tests.
 app.evaluate('this.ruleValues='+JSON.stringify(values));
 app.evaluate('collectRulesDraft(ruleValues)');
 assert.equal(app.ext.bossDraft.rules.tabiVisible,false);
 app.ext.configStage=3;html=app.settingsRules();
 assert.match(html,/name="tabiVisible" type="checkbox" >타비비토 메뉴 표시/);
});

check('the shared codec preserves old records and stores visibility only for the changed month',()=>{
 const month='2026-12',oldMonth='2026-11';
 const makeMonth=key=>({month:key,tactics:[],recommendations:[],events:[],members:[],memberIds:[],membership:{},
  options:{days:5,dailyAttacks:3,startStage:2,unownedOption:'keep'},levels:[],bosses:[],customField:'keep'});
 const root={active:month,months:{[month]:makeMonth(month)},roster:[],customRoot:{keep:true}};
 const archives={[oldMonth]:makeMonth(oldMonth)},reference={seasons:{},characters:[]};
 const document=decodeLegacy(root,archives,reference);
 assert.equal(document.seasons[month].rules.tabiVisible,true);
 assert.deepEqual(encodeLegacy(document,root,archives,reference).data,root);
 document.seasons[month].rules.tabiVisible=false;
 const payload=encodeLegacy(document,root,archives,reference),expected=structuredClone(root);
 expected.months[month].options.showTabiTactics=false;
 assert.deepEqual(payload.data,expected);assert.equal(payload.restoreArchives,undefined);
 const restored=decodeLegacy(payload.data,archives,reference);
 assert.equal(restored.seasons[month].rules.tabiVisible,false);
 assert.equal(restored.seasons[oldMonth].rules.tabiVisible,true);
});

console.log(`${checks} tactic navigation checks passed`);
