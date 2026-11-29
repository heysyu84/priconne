const SEASON_KEYS=['logs','tactics','rules','bossSettings','dayClosures','memberships','notices','result','recommendations'];
const numberValue=v=>Number(String(v??'').replace(/[,\s]/g,''));
const decimal=v=>Number(v).toLocaleString('ko-KR',{maximumFractionDigits:4});
const contributionText=v=>Number.isFinite(v)?(v/10000).toLocaleString('ko-KR',{maximumFractionDigits:1}):'—';
const subpageNames={overview:{bosses:'상황판',members:'대시보드'},tactics:{combos:'추천 조합',workspace:'택틱 작업실',planner:'3타 편성',tools:'이월 계산',external:'외부 택틱',converter:'택틱 변환기',trash:'삭제함'},records:{ranking:'월간 순위',profile:'개인 이력',archive:'과거 기록',history:'과거 이력',hall:'명예의 전당'},clan:{members:'클랜원',alumni:'역대 클랜원',rates:'기여도',characters:'캐릭터·초상화',settings:'설정'}};
const ext={stage:4,recommendationOpen:false,overviewFlowOpen:true,details:false,sequence:false,logOrder:'desc',showClosed:false,profileStage:0,profileMetric:'damage',selectedRows:[],workGroup:'main',carryTimeRange:'all',workEditing:false,rowUndo:[],rowRedo:[],rowSelection:null,settingsPage:'display',configStage:4,archiveView:'summary',archiveMonth:'2026-09',rosterQuery:'',converterRaw:'',converterNames:[],converterAliases:[],converterResult:null,importRows:[],images:[],characterQuery:'',noticeOpen:false,allDays:false,rosterStatus:'active'};
// A deliberately selected month is only a local view preference, not a shared record change.
let selectedViewMonth=null;
let originalRender=render,originalOpenDrawer=openDrawer,originalMemberForm=openMemberForm,originalTacticForm=openTacticForm;
function defaultRules(){return {days:5,daily:3,startStage:2,levels:[{stage:1,count:0},{stage:2,count:3},{stage:3,count:6},{stage:4,count:9999}],autoContribution:true,factor:.95,samples:10,baseline:30000000,stage3Mode:'auto',carryVisible:true,startDate:'2026-10-22'};}
function seasonLevels(rules){let next=1;return rules.levels.map(l=>{const count=Number(l.count)||0;const entry={stage:Number(l.stage),count,start:next,end:count?next+count-1:next-1};next+=count;return entry;});}
function stageFor(lap,rules){return seasonLevels(rules).find(l=>l.count&&lap>=l.start&&lap<=l.end)?.stage||seasonLevels(rules).filter(l=>l.count>0).at(-1)?.stage||rules.startStage;}
function makeBossSettings(){return Array.from({length:5},(_,i)=>({id:i+1,name:GAME_ASSETS.bosses[i+1].name,portraitKey:String(i+1),icon:['leaf','diamond','flame','shield','moon'][i],hp:{1:12000000,2:30000000+i*2000000,3:55000000+i*3000000,4:1350000000+i*40000000,5:1700000000+i*50000000,6:2000000000+i*60000000},game:{1:1.2,2:2,3:2.8,4:4.5,5:5,6:6},contribution:{1:.1,2:.5,3:.3,4:.1,5:.1,6:.1}}));}
function sampleTactics(){const base=seed().tactics;const result=base.map((t,i)=>({...t,title:t.party.join(' '),note:'',video:'',links:[],duration:90,stage:4,category:i%3===2?'tabi':'main',rows:null}));for(let i=1;i<=5;i++){const t=structuredClone(base[(i-1)*3]);t.id='early-'+i;t.boss=i;t.stage=3;t.damage=.5;t.hidden=false;t.title=t.party.join(' ');t.note='';t.video='';t.duration=90;t.category='main';result.push(t);const carry=structuredClone(t);carry.id='carry-'+i;carry.stage=4;carry.category='carry';carry.duration=60;carry.damage=1.8;carry.text='1:00 AUTO ON\n0:43 '+carry.party[4]+' SET\n0:20 '+carry.party[1]+' 한번만\n0:05 전원 SET';result.push(carry);}return result;}
function fixtureSeason(key,memberIds,currentDay=3){const rules=defaultRules();rules.startDate=key+'-22';const settings=makeBossSettings(),states=settings.map(b=>({id:b.id,lap:1,hp:b.hp[2]})),logs=[];let seq=0;const sampleOffset=Number(key.slice(-2))*7;
 const choose=(n)=>{const min=Math.min(...states.map(b=>b.lap+(b.hp===0?1:0)));const slowStage=stageFor(min,rules);const allowed=states.filter(b=>{const next=b.lap+(b.hp===0?1:0);return next<=min+1&&stageFor(next,rules)<=slowStage;});return allowed[n%allowed.length];};
 const attack=(memberId,day,b,damage,carry=false)=>{if(!b.hp){b.lap++;b.hp=settings[b.id-1].hp[stageFor(b.lap,rules)];}const actual=Math.min(b.hp,damage);b.hp-=actual;logs.push({id:uid(),seq:++seq,memberId,day,boss:b.id,damage,actual,carry,usesCarry:carry,type:!b.hp?'kill':carry?'carry':'normal',note:'',bonus:0,gameAt:key+'-'+String(21+day).padStart(2,'0')+'T'+String(18+Math.floor(seq/120)).padStart(2,'0')+':'+String(seq%60).padStart(2,'0'),created:seq});return b.hp===0;};
 for(let day=1;day<=currentDay;day++)memberIds.forEach((id,i)=>{const count=day<currentDay||currentDay===5?3:i<14?3:i<22?2:i<27?1:0;for(let n=0;n<count;n++){let b=choose(i+n+day+sampleOffset);const nextStage=stageFor(b.lap+(b.hp===0?1:0),rules),hp=b.hp||settings[b.id-1].hp[nextStage];let damage=nextStage<4?hp:(245+(i*31+n*27+day*11+sampleOffset)%130)*1000000;if((i+n)%17===0)damage=hp+10000000;const killed=attack(id,day,b,damage);if(killed&&(day<currentDay||i%4!==0)){b=choose(i+n+day+sampleOffset+1);const stage=stageFor(b.lap+(b.hp===0?1:0),rules);attack(id,day,b,stage<4?(b.hp||settings[b.id-1].hp[stage]):185000000,true);}}});
 return {logs,tactics:sampleTactics(),recommendations:[],rules,bossSettings:settings,dayClosures:[],memberships:Object.fromEntries(memberIds.map(id=>[id,{from:1,to:5}])),notices:{3:'',4:''},result:{rank:null,sealed:false,confirmedAt:null,winners:null}};
}
function snapshotSeason(){if(!data.seasons||!ui.month)return;data.seasons[ui.month]=Object.fromEntries(SEASON_KEYS.map(k=>[k,structuredClone(data[k])]));}
function activateSeason(key,{save=true}={}){if(!data.seasons[key])return false;snapshotSeason();for(const k of SEASON_KEYS)data[k]=structuredClone(data.seasons[key][k]);ui.month=key;data.activeMonth=key;data.settings.days=data.rules.days;data.settings.daily=data.rules.daily;ui.day=defaultBattleDay();ui.page=1;ui.boss=0;ui.query='';ext.allDays=false;ui.selectedTactic=data.tactics.find(t=>!t.deletedAt&&!t.hidden)?.id;recalculateSeason();if(save)persist();return true;}
function engineMonth(){return {events:data.logs,bosses:data.bossSettings,levels:seasonLevels(data.rules),options:{days:data.rules.days,dailyAttacks:data.rules.daily,startStage:data.rules.startStage,autoContribution:data.rules.autoContribution,preserveContributionCoefficients:data.rules.preserveContributionCoefficients,contributionFactor:data.rules.factor,contributionSamples:data.rules.samples,contributionBaseline:data.rules.baseline}};}
// A transcend carry has a stored bonus adjustment; the contribution formula is unchanged.
// Keep the original bonus to restore it if reordering removes the transcend condition.
const TRANSCEND_CARRY_BONUS=-1350; // bonus is stored in units of 10,000 points
function applyTranscendCarryBonuses(logs){
  let changes=0;
  for(const log of logs){
    const current=Number(log.bonus)||0;
    const marked=log.autoTranscendBonus===TRANSCEND_CARRY_BONUS;
    if(log.role==='초월'&&!marked){
      const base=current===TRANSCEND_CARRY_BONUS?0:current;
      log.transcendBaseBonus=base;
      log.autoTranscendBonus=TRANSCEND_CARRY_BONUS;
      log.bonus=base+TRANSCEND_CARRY_BONUS;
      changes++;
    }else if(log.role!=='초월'&&marked){
      const base=Number(log.transcendBaseBonus);
      if(Number.isFinite(base)&&current===base+TRANSCEND_CARRY_BONUS)log.bonus=base;
      delete log.autoTranscendBonus;
      delete log.transcendBaseBonus;
      changes++;
    }
  }
  return changes;
}
function recalculateSeason(){const month=engineMonth();for(const e of data.logs){e.carry=e.usesCarry!==undefined?!!e.usesCarry:e.type==='carry';e.usesCarry=e.carry;e.bonus=Number(e.bonus)||0;}data.replayWarnings=engineReplay(month);if(ui.month>='2026-11'&&ui.month===Object.keys(data.seasons||{}).sort().at(-1))applyTranscendCarryBonuses(data.logs);for(const e of data.logs){e.type=e.kill?'kill':e.carry?'carry':'normal';e.game=e.actual*Number(data.bossSettings.find(b=>b.id===e.boss)?.game[e.stage]||1);e.contribution=engineContribution(e,month);}data.bosses=engineProgress(month);data.rates=[2,3,4].map(stage=>data.bossSettings.map(b=>b.contribution[stage]??0));data.settings.days=data.rules.days;data.settings.daily=data.rules.daily;return month;}
function memberSeasonActive(m,day=ui.day){const p=data.memberships[m.id];return p&&day>=p.from&&day<=p.to;}
function statsFor(m,day=ui.day){const logs=data.logs.filter(e=>e.memberId===m.id&&e.day<=day),daily=logs.filter(e=>e.day===day),basics=daily.filter(e=>!e.carry),sources=new Set(daily.filter(e=>e.carry).map(e=>e.carryFrom));const active=memberSeasonActive(m,day);const allowedDays=Array.from({length:day},(_,i)=>i+1).filter(d=>memberSeasonActive(m,d)).length;const contribution=logs.reduce((s,e)=>s+(Number.isFinite(e.contribution)?e.contribution:0),0);return {member:m,logs,damage:logs.reduce((s,e)=>s+e.actual,0),dayDamage:daily.reduce((s,e)=>s+e.actual,0),game:logs.reduce((s,e)=>s+e.game,0),contribution,dayContribution:daily.reduce((s,e)=>s+(e.contribution||0),0),average:logs.length?contribution/logs.length:0,used:basics.length,remaining:active?Math.max(0,data.rules.daily-basics.length):0,carry:basics.filter(e=>e.kill&&!sources.has(e.id)).length,shots:logs.length,basicShots:logs.filter(e=>!e.carry).length,missing:Math.max(0,allowedDays*data.rules.daily-logs.filter(e=>!e.carry).length),active,slots:basics.map(e=>({basic:e,carry:daily.find(c=>c.carry&&c.carryFrom===e.id),pending:e.kill&&!sources.has(e.id)}))};}
function allSeasonStats(day=ui.day){const ids=new Set([...Object.keys(data.memberships),...data.logs.map(e=>e.memberId)]);return data.members.filter(m=>ids.has(m.id)).map(m=>statsFor(m,day));}
function points(v){return Number.isFinite(v)?contributionText(v):'—';}
function seasonSummary(key){
 const season=key===ui.month?Object.fromEntries(SEASON_KEYS.map(k=>[k,data[k]])):data.seasons[key];if(!season)return null;
 const gameScore=e=>{
  if(Number.isFinite(e.game))return e.game;
  const boss=season.bossSettings.find(b=>b.id===e.boss);
  return (Number(e.actual)||0)*Number(boss?.game?.[e.stage]??1);
 };
 const stats=data.members.map(m=>{const logs=season.logs.filter(e=>e.memberId===m.id);return {id:m.id,name:m.name,damage:logs.reduce((s,e)=>s+e.actual,0),contribution:logs.reduce((s,e)=>s+(e.contribution||0),0),game:logs.reduce((s,e)=>s+gameScore(e),0)};}).filter(m=>m.damage);
 const winners={};for(const metric of ['damage','contribution','game'])winners[metric]=[...stats].sort((a,b)=>b[metric]-a[metric]).slice(0,2).map(x=>({id:x.id,name:x.name,value:x[metric]}));
 return {stats,winners,total:stats.reduce((s,m)=>s+m.damage,0),gameTotal:season.logs.reduce((s,e)=>s+gameScore(e),0),count:stats.length,attacks:season.logs.length,rank:season.result.rank,sealed:season.result.sealed};
}
function initializeSeasons(){if(data.schema!==2){const display={...data.settings};data=seed();data.members=data.members.map((m,i)=>({...m,name:'클랜원 '+String(i+1).padStart(2,'0'),note:'',periods:[{from:'2026-06',to:null}]}));data.members.push({id:'alumni-1',name:'이전 클랜원',uid:'DEMO-9001',status:'graduated',joined:'2026-03-01',left:'2026-08-31',periods:[{from:'2026-03',to:'2026-08'}],note:''});data.schema=2;data.settings={...data.settings,theme:display.theme||'light',large:!!display.large,compact:!!display.compact};data.characters=CHARACTERS.map((name,i)=>({id:'c'+i,name,aliases:[],booster:i%7===0,images:{}}));data.communityLinks=[];data.pinHash=null;data.seasons={};data.activeMonth='2026-10';for(const key of ['2026-08','2026-09','2026-10'])data.seasons[key]=fixtureSeason(key,data.members.filter(m=>m.status==='active').map(m=>m.id),key==='2026-10'?3:5);ui.month='2026-10';for(const k of SEASON_KEYS)data[k]=structuredClone(data.seasons[ui.month][k]);for(const key of ['2026-08','2026-09']){const active=Object.fromEntries(SEASON_KEYS.map(k=>[k,data[k]]));for(const k of SEASON_KEYS)data[k]=structuredClone(data.seasons[key][k]);recalculateSeason();data.result.rank=key==='2026-08'?136:128;data.result.sealed=true;data.seasons[key]=Object.fromEntries(SEASON_KEYS.map(k=>[k,structuredClone(data[k])]));for(const k of SEASON_KEYS)data[k]=active[k];}}else{ui.month=data.activeMonth||'2026-10';for(const k of SEASON_KEYS)if(data.seasons[ui.month]?.[k])data[k]=structuredClone(data.seasons[ui.month][k]);}recalculateSeason();ui.day=defaultBattleDay();ui.selectedTactic=data.tactics.find(t=>!t.deletedAt&&!t.hidden)?.id;ui.profile='__clan__';}
function saveComplete(){snapshotSeason();if(syncState.started){persistShared();}else if(typeof fetch!=='function'){try{localStorage.setItem(KEY,JSON.stringify(data));}catch{toast('저장 공간이 부족합니다. 초상화 크기를 줄이거나 백업을 저장하세요.');}}applyAppearance();}
function rowTable(headers,rows,cls=''){
 const labels=headers.map(h=>typeof h==='object'?String(h.label):String(h).replace(/<[^>]+>/g,'').trim());
 const cells=[...(rows[0]||'').matchAll(/<(?:td|th)([^>]*)>/g)];
 const align=headers.map((h,i)=>/class="[^"]*\bright\b/.test(cells[i]?.[1]||'')?'right':/class="[^"]*\bcenter\b/.test(cells[i]?.[1]||'')?'center':'');
 rows=rows.map(row=>{let index=0;return row.replace(/<(td|th)(\s[^>]*)?>/g,(full,tag,attrs='')=>{const label=labels[index++]||'';return attrs.includes('data-label=')?full:`<${tag}${attrs} data-label="${X(label)}">`;});});
 return `<div class="table-wrap"><table class="data-table ${cls}"><thead><tr>${headers.map((h,i)=>`<th class="${align[i]}" data-label="${X(labels[i])}"${typeof h==='object'&&h.sort?` aria-sort="${X(h.sort)}"`:''}>${typeof h==='object'?h.html??X(h.label):h}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.join(''):`<tr><td colspan="${headers.length}" class="no-rows">기록 없음</td></tr>`}</tbody></table></div>`;
}

function simpleButton(text,action,id='',cls=''){if(/csv/i.test(action))return '';if(/print/i.test(action)&&!adminMode())return '';if(syncState.started&&writerActions.has(action)&&!data.settings.editable)return '';return `<button type="button" class="button ${cls}" data-action="${action}" ${id?`data-id="${X(id)}"`:''}>${text}</button>`;}
function boardSection(title,body,actions=''){return `<section class="sheet"><div class="sheet-heading"><h2>${title}</h2><div class="sheet-actions">${actions}</div></div>${body}</section>`;}
function titleBar(title,action='',{showDay=['overview','battle'].includes(ui.section)}={}){
 return `<div class="page-heading workspace-heading"><div class="page-heading-title"><h1>${title}</h1></div><div class="heading-actions">${showDay?dayButtons():''}${action}</div></div>`;
}
function portraitHtml(name,star){const c=data.characters.find(c=>c.name===name),base=GAME_ASSETS.characters[name],url=c?.images?.[star]||c?.images?.default||base?.[star]||base?.default;return url?`<img src="${X(url)}" alt="${X(name)}" width="128" height="128" loading="lazy">`:`<span aria-hidden="true">${X(name.slice(0,1))}</span>`;}
function partyNameClasses(t,name,index){
 const character=characterReference(name),identity=character?.unitId||character?.name||name;
 const overlapping=t.stage===3&&stage3RecommendationRecords().some(other=>other.id!==t.id&&other.boss!==t.boss&&!other.hidden&&!other.deletedAt
  &&other.party.some(value=>{const entry=characterReference(value);return (entry?.unitId||entry?.name||value)===identity;}));
 return [character?.booster?'booster':'',index===t.support||overlapping?'borrowed':''].filter(Boolean).join(' ');
}
function rarityClass(value){return [1,2,3,4].includes(Number(value))?'danger':'';}
function newParty(t,numberedStars=false){return `<div class="party">${t.party.map((name,i)=>`<div class="unit ${i===t.support?'support':''}"><span class="unit-face star-${t.stars[i]}">${portraitHtml(name,t.stars[i])}</span><strong class="${partyNameClasses(t,name,i)}">${X(name)}</strong><small class="${rarityClass(t.stars[i])}"><span class="unit-rarity ${rarityClass(t.stars[i])}">${numberedStars?'★'+t.stars[i]:t.stars[i]+'성'}</span>${i===t.support?'<span class="unit-support-label"> · 서포트</span>':''}</small></div>`).join('')}</div>`;}
function compactNavigation(mobile=false){
  const names={overview:'클랜전',records:'기록·통계',clan:'클랜 DB'};
  return `<nav class="${mobile?'mobile-nav':'section-nav'} workspace-nav" aria-label="${mobile?'하단 주 메뉴':'주 메뉴'}">${NAV.map(([key,name,ico])=>`<button type="button" data-action="nav" data-value="${key}" class="${ui.section===key?'active':''}" ${ui.section===key?'aria-current="page"':''}>${icon(ico)}<span>${names[key]||name}</span></button>`).join('')}</nav>`;
}
function headerResourceButtons(){
 const links=data.communityLinks.map(link=>({...link,label:/망령/.test(link.label)?'망령':/세미|semi/i.test(link.label)?'세미':/이월/.test(link.label)?'이월':link.label}));
 return '<nav class="header-resource-links" aria-label="클랜전 자료 링크">'+links.map(link=>{
  const resource=link.label==='망령'?'ghost':link.label==='세미'?'semi':link.label==='이월'?'carry':'other';
  const label=X(link.label),url=String(link.url||'').trim();
  return /^https?:\/\//i.test(url)
   ? '<a class="button header-resource-button" data-resource="'+resource+'" href="'+X(url)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>'
   : '<span class="button header-resource-button header-resource-disabled" data-resource="'+resource+'" aria-disabled="true" title="링크 미등록">'+label+'</span>';
 }).join('')+'</nav>';
}
function clanWordmark(){return `<a href="#overview/bosses" class="wordmark clan-wordmark" aria-label="냥냥클랜 Re²:다이브 · 상황판"><img class="clan-logo clan-logo-light" src="./assets/branding/nyang-re2-dive-light.png?v=20261027-brand01" alt="" aria-hidden="true" width="1920" height="819" decoding="async" fetchpriority="high"><img class="clan-logo clan-logo-dark" src="./assets/branding/nyang-re2-dive-dark.png?v=20261027-brand01" alt="" aria-hidden="true" width="1920" height="819" decoding="async"></a>`;}
function settingsVersionLink(){return `<div class="setting-row version-setting"><h3>기존 버전</h3><a class="button" href="https://priconne.pages.dev/legacy.html" target="_blank" rel="noopener noreferrer">기존 버전 열기 <span aria-hidden="true">↗</span></a></div>`;}
let onlinePresenceCount=null;
function onlinePresenceBadge(){
 if(!pagesApiOrigin)return '';
 return `<span class="online-presence" id="online-presence" data-connected="${onlinePresenceCount!==null}" role="status" aria-live="polite" aria-atomic="true" title="최근 1분 내 접속한 브라우저 수입니다. 같은 브라우저의 여러 탭은 1명으로 집계합니다."><i aria-hidden="true"></i><span>접속</span><strong id="online-count">${onlinePresenceCount===null?'—':onlinePresenceCount}</strong><span>명</span></span>`;
}
function refreshOnlinePresence(){
 const value=document.getElementById('online-count'),badge=document.getElementById('online-presence');if(!value||!badge)return;
 const text=onlinePresenceCount===null?'—':String(onlinePresenceCount);if(value.textContent!==text)value.textContent=text;badge.dataset.connected=String(onlinePresenceCount!==null);
}
function newRender(){applyAppearance();const subName=subpageNames[ui.section]?.[ui.tabs[ui.section]]||'배틀로그';document.title=`${subName} · 냥냥클랜 Re²:Dive`;app.innerHTML=`<header class="site-header branding-header workspace-masthead"><div class="header-brand">${clanWordmark()}</div><div class="header-controls">${importedSourceLabel()}${headerResourceButtons()}${onlinePresenceBadge()}<span aria-label="조회 중인 클랜전 월" class="month-select current-month-label">${ui.month.replace('-','.')}${selectedViewMonth?' · 과거 조회':''}</span>${selectedViewMonth?simpleButton('최신 월 보기','v2-latest-month','','quiet'):''}${sharedWriterControl()}<button class="header-settings" data-action="v2-settings" aria-label="설정 열기" title="설정">${icon('gear')}<span>설정</span></button></div></header>${sharedFeedback()}${compactNavigation()}<main id="main" class="content">${renderPage()}</main>${compactNavigation(true)}`;if(ui.section==='tactics'&&ui.tabs.tactics==='tools')updateEstimator();if(ui.section==='tactics'&&ui.tabs.tactics==='external')updateExternal();if(ui.section==='tactics'&&ui.tabs.tactics==='converter')refreshConverter();}
function newPageTabs(items,group=ui.section){return `<div class="page-tabs" role="tablist" aria-label="${group==='tactics'?'택틱':group==='records'?'기록':group==='clan'?'클랜 DB':'클랜전'} 메뉴">${items.map(([key,name,count])=>`<button role="tab" aria-selected="${ui.tabs[group]===key}" class="${ui.tabs[group]===key?'active':''}" data-action="tab" data-group="${group}" data-value="${key}">${name}${count==null?'':` <small>${count}</small>`}</button>`).join('')}</div>`;}
function initializeCompletePrototype(){initializeSeasons();applyImportedSnapshot();initializeVisuals();applyGameScope();recalculateSeason();data.settings.editable=false;ext.workEditing=false;ui.day=defaultBattleDay();persist=saveComplete;render=newRender;pageTabs=newPageTabs;party=newParty;bossFilter=completeBossFilter;memberStats=statsFor;allStats=allSeasonStats;rebuildBosses=recalculateSeason;isLocked=b=>!!b.locked;openDrawer=(title,body,footer='',subtitle='',wide=false,form='')=>originalOpenDrawer(X(title),body,footer,'',wide,form);openSettings=tab=>{ext.settingsPage=tab||'display';nav('clan','settings');};openMemberForm=editCompleteMember;openTacticForm=editCompleteTactic;openLog=openCompleteLog;saveLog=saveCompleteLog;removeLog=deleteCompleteLog;saveMember=saveCompleteMember;saveTactic=saveCompleteTactic;overviewPage=fullOverview;battlePage=fullBattle;tacticsPage=fullTactics;recordsPage=fullRecords;clanPage=fullClan;openTacticDetail=fullTacticDetail;updateLogPreview=completeLogPreview;exportCSV=exportCurrentTable;parseHash();if(ui.section==='tactics'&&ui.tabs.tactics==='planner')ui.tabs.tactics='combos';persist();render();}


