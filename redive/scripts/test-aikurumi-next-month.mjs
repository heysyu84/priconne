import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createExternalReview} from '../public/aikurumi-review-ui.mjs';

const manifest=JSON.parse(readFileSync(new URL('../public/aikurumi-months/index.json',import.meta.url),'utf8'));
const throughDecember=()=>({...manifest,months:manifest.months.filter(m=>m.month<='2026-12')});
function fixture({currentMonth='2026-11',index=()=>manifest,fail=()=>false}={}){
 const requests=[],writes=[],seasons={[currentMonth]:{tactics:[],recommendations:[]}};
 const root={isConnected:true,innerHTML:'',addEventListener(){},querySelector(){return null;}};
 const workspace=createExternalReview({getContext:()=>({currentMonth,canEdit:true,seasons}),
  onApply:async entries=>{writes.push(entries);},
  fetcher:async(uri,options)=>{
   const url=new URL(uri);requests.push({path:url.pathname,cache:options.cache});
   if(fail(url.pathname))return {ok:false};
   const value=url.pathname.endsWith('/index.json')?index():JSON.parse(readFileSync(url,'utf8'));
   return {ok:true,json:async()=>structuredClone(value)};
  }});
 workspace.mount(root);
 return {workspace,root,requests,writes,seasons};
}
function click(workspace,action){
 workspace.event({type:'click',target:{closest:()=>({dataset:{reviewAction:action}})},preventDefault(){}});
 return workspace.loading;
}

test('the operating month opens first and the next-month button reads December without creating a season',async()=>{
 const {workspace,root,requests,writes,seasons}=fixture();await workspace.load();
 assert.equal(workspace.month,'2026-11');assert.equal(workspace.nextMonth(),'2026-12');
 assert.match(root.innerHTML,/data-review-action="next-month"[^>]*aria-label="다음 달 2026\.12 자료 불러오기"/);
 const before=JSON.stringify(seasons),count=requests.length;
 await click(workspace,'next-month');
 assert.equal(workspace.month,'2026-12');assert.equal(workspace.ready,true);
 assert.ok(workspace.items.length);assert.ok(workspace.items.every(item=>item.month==='2026-12'));
 assert.deepEqual(workspace.snapshots.map(s=>s.stage),[3,6]);
 assert.ok(requests.slice(count).some(r=>r.path.endsWith('/index.json')));
 assert.ok(requests.slice(count).filter(r=>!r.path.endsWith('/index.json')).every(r=>r.path.includes('/2026-12/')));
 assert.ok(requests.every(r=>r.cache==='no-store'));
 assert.equal(JSON.stringify(seasons),before);assert.equal(writes.length,0);
});

test('next month refreshes the manifest so newly published data can be loaded immediately',async()=>{
 let reads=0;
 const {workspace,writes}=fixture({index:()=>++reads===1?{...manifest,months:manifest.months.filter(m=>m.month==='2026-11')}:manifest});
 await workspace.load();assert.deepEqual(workspace.availableMonths,['2026-11']);
 await workspace.loadNextMonth();assert.equal(reads,2);assert.equal(workspace.month,'2026-12');
 assert.equal(writes.length,0);
});

test('December rolls to January and unavailable months retain the current data and manual draft',async()=>{
 const {workspace,root,writes,requests}=fixture({currentMonth:'2026-12',index:throughDecember});await workspace.load();
 assert.equal(workspace.month,'2026-12');assert.equal(workspace.nextMonth(),'2027-01');
 const item=workspace.current(),draft=workspace.draft(item),items=workspace.items,snapshots=workspace.snapshots,selected=workspace.selected;
 draft.note='다음 달 확인 중 직접 작성';draft.edited=true;draft.confirmed=true;
 const count=requests.length;await workspace.loadNextMonth();
 assert.equal(workspace.month,'2026-12');assert.equal(workspace.ready,true);
 assert.equal(workspace.items,items);assert.equal(workspace.snapshots,snapshots);assert.equal(workspace.selected,selected);
 assert.equal(workspace.draft(item),draft);assert.equal(draft.note,'다음 달 확인 중 직접 작성');assert.equal(draft.confirmed,true);
 assert.match(root.innerHTML,/2027\.01 자료가 아직 준비되지 않았습니다/);
 assert.equal(requests.length,count+1);assert.equal(writes.length,0);
});

test('an explicit missing month never silently falls back to the latest published month',async()=>{
 const {workspace,writes}=fixture({index:throughDecember});await workspace.load();const items=workspace.items;
 await workspace.load('2027-02',{refreshIndex:true});
 assert.equal(workspace.month,'2026-11');assert.equal(workspace.items,items);assert.equal(workspace.ready,true);
 assert.match(workspace.error,/2027\.02/);assert.equal(writes.length,0);
});

test('partial downloads cannot replace the current month or erase its edits',async()=>{
 const {workspace,writes}=fixture({fail:path=>path.includes('/2026-12/')&&path.endsWith('/stage4.json')});
 await workspace.load();const items=workspace.items,item=workspace.current(),draft=workspace.draft(item);
 draft.note='보존할 메모';draft.edited=true;
 await workspace.loadNextMonth();
 assert.equal(workspace.month,'2026-11');assert.equal(workspace.items,items);assert.equal(workspace.ready,true);
 assert.equal(workspace.draft(item),draft);assert.equal(draft.note,'보존할 메모');
 assert.match(workspace.error,/2026\.12 자료가 아직 배포되지 않았습니다/);assert.equal(writes.length,0);
});

test('saving disables month changes and loading never invokes the application writer',async()=>{
 const {workspace,root,requests,writes}=fixture();await workspace.load();
 workspace.pending=true;workspace.draw();const count=requests.length;
 assert.match(root.innerHTML,/data-review-action="next-month" disabled/);
 assert.match(root.innerHTML,/data-review-filter="month"[^>]* disabled/);
 await workspace.loadNextMonth();await workspace.load('2026-12');
 workspace.event({type:'change',target:{dataset:{reviewFilter:'month'},value:'2026-12'}});
 assert.equal(requests.length,count);assert.equal(workspace.month,'2026-11');assert.equal(writes.length,0);
});

test('a conversion failure leaves the old month, snapshots and edited draft together',async()=>{
 const {workspace,writes}=fixture();await workspace.load();
 const items=workspace.items,snapshots=workspace.snapshots,item=workspace.current(),draft=workspace.draft(item);
 draft.note='해석 실패 전의 메모';draft.edited=true;
 const fetcher=workspace.fetcher;
 workspace.fetcher=async(uri,options)=>{
  const response=await fetcher(uri,options);
  if(new URL(uri).pathname.endsWith('/2026-12/stage4.json'))return {ok:true,json:async()=>({...await response.json(),bosses:[null]})};
  return response;
 };
 await workspace.loadNextMonth();
 assert.equal(workspace.month,'2026-11');assert.equal(workspace.ready,true);assert.ok(workspace.error);
 assert.equal(workspace.items,items);assert.equal(workspace.snapshots,snapshots);assert.equal(workspace.draft(item),draft);
 assert.equal(draft.note,'해석 실패 전의 메모');assert.equal(writes.length,0);
});
