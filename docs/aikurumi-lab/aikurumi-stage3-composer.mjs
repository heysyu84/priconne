// Solve 5-stage-3-boss deck allocation from original prefab IDs, never
// from translated names. A character used by one boss cannot be reused.
// Read-only: no registration, site data writes, or fabricated substitute units.
import {classifySourceTactic,sourceDamage} from './aikurumi-operation-types.mjs';
import {parseStage3CarryTime} from './aikurumi-stage3-carry.mjs';

export function findNonOverlappingStage3(snapshot,{operation='full-auto',limit=5}={}){
  if(Number(snapshot?.stage)!==3||!Array.isArray(snapshot?.bosses)||snapshot.bosses.length!==5)
    return {status:'invalid-stage',solutions:[],eligiblePerBoss:[]};
  const permitted=['full-auto','semi-auto','easy-manual','manual','all'];
  if(!permitted.includes(operation))throw Error('Unsupported operation filter');
  const bosses=snapshot.bosses.toSorted((a,b)=>Number(a.index)-Number(b.index));
  const groups=bosses.map(b=>{
    const candidates=[];
    for(const task of b.tasks||[]){
      const ids=(task.charas||[]).map(c=>Number(c.prefabId));
      if(ids.length!==5||new Set(ids).size!==5||ids.some(id=>!Number.isSafeInteger(id)||id<=0))continue;
      if(Number(task.type)===1)continue; // carry tactics not interchangeable with initial hits
      const links=task.links?.length?task.links:[null];
      const eligible=links.map(link=>({link,kind:classifySourceTactic(task,link),
        carry:parseStage3CarryTime(link?.name)}))
        .filter(row=>operation==='all'?row.kind.operation!=='unknown':row.kind.operation===operation);
      if(!eligible.length)continue;
      // Per-source carry time is significant even for two links sharing
      // the same five-character team and the same recorded damage.
      eligible.sort((x,y)=>sourceDamage(task,y.kind.operation,y.link)-sourceDamage(task,x.kind.operation,x.link)
        ||Number(y.carry.seconds!==null)-Number(x.carry.seconds!==null)
        ||(y.carry.seconds??-1)-(x.carry.seconds??-1));
      const best=eligible[0];
      candidates.push({
        boss:Number(b.index),bossName:String(b.unitName??''),
        taskId:task.id,
        characterIds:ids,
        characterNames:(task.charas||[]).map(c=>snapshot.characterData?.names?.[String(c.prefabId)]?.[0]||String(c.unitName||'')),
        operation:best.kind.operation,
        score:sourceDamage(task,best.kind.operation,best.link),
        carry:best.carry,
        carrySeconds:best.carry.seconds,
        sourceLink:best.link?.link||'',
        sourceTitle:best.link?.name||'',
        sourceLinkIndex:best.link?.index??null
      });
    }
    candidates.sort((a,b)=>b.score-a.score||
      Number(b.carrySeconds!==null)-Number(a.carrySeconds!==null)||
      (b.carrySeconds??-1)-(a.carrySeconds??-1)||Number(a.taskId)-Number(b.taskId));
    return {boss:Number(b.index),candidates};
  });
  const eligiblePerBoss=groups.map(g=>({boss:g.boss,count:g.candidates.length}));
  if(groups.some(g=>!g.candidates.length))
    return {status:'missing-boss',solutions:[],eligiblePerBoss};
  // Identity is the five actual units, not the source task/video or alias.
  const partyKey=row=>row.characterIds.toSorted((a,b)=>a-b).join(',');
  const sortedGroups=groups.map(g=>{
    const unique=new Map();
    // Candidates are already ordered by damage, then known/longer carry.
    for(const row of g.candidates){
      const key=partyKey(row);
      if(!unique.has(key))unique.set(key,{row,key});
    }
    return {boss:g.boss,candidates:[...unique.values()]};
  }).toSorted((a,b)=>a.candidates.length-b.candidates.length||a.boss-b.boss);
  const seenByBoss=new Map(groups.map(g=>[g.boss,new Set()]));
  const results=[];
  let inspected=0;
  const maxResults=Math.max(1,Math.min(20,Math.floor(Number(limit)||5)));
  const compareRank=(a,b)=>{
    for(let n=0;n<a.length;n++)if(a[n]!==b[n])return a[n]-b[n];
    return 0;
  };
  const plus=(a,b)=>a.map((value,n)=>value+b[n]);
  // Keep the first recommendation at the best damage/carry score. Every
  // subsequent recommendation still prioritizes damage, but maximizes new
  // formations before any carry-time tie-break. With equal novelty, give the
  // less-covered boss the new deck, so alternatives do not cluster on one boss.
  function nextSolution(){
    const maxCovered=Math.max(...[...seenByBoss.values()].map(set=>set.size));
    const choices=sortedGroups.map(g=>{
      const seen=seenByBoss.get(g.boss),weight=1+maxCovered-seen.size;
      return g.candidates.map(option=>{
        const row=option.row,novel=Number(!seen.has(option.key));
        return {...option,rank:[row.score,novel,novel*weight,
          Number(row.carrySeconds!==null),row.carrySeconds??0]};
      }).sort((a,b)=>compareRank(b.rank,a.rank)||Number(a.row.taskId)-Number(b.row.taskId));
    });
    // Independent component maxima provide a safe optimistic bound even
    // when the same candidate cannot attain all five maxima at once.
    const remaining=Array.from({length:6},()=>[0,0,0,0,0]);
    for(let i=4;i>=0;i--){
      remaining[i]=plus(remaining[i+1],remaining[i].map((_,n)=>Math.max(...choices[i].map(o=>o.rank[n]))));
    }
    const used=new Set(),chosen=[];
    let best=null;
    function visit(depth,rank){
      if(best&&compareRank(plus(rank,remaining[depth]),best.rank)<0)return;
      if(depth===5){
        // A repeated set of previously offered boss parties is not a useful
        // alternative, even when it has different video IDs or link metadata.
        if(!rank[1])return;
        const ordered=chosen.toSorted((a,b)=>a.row.boss-b.row.boss);
        const tie=ordered.map(x=>x.row.taskId).join(',');
        if(!best||compareRank(rank,best.rank)>0||(compareRank(rank,best.rank)===0&&tie.localeCompare(best.tie)<0))
          best={ordered,rank,tie};
        return;
      }
      for(const option of choices[depth]){
        inspected++;
        if(best&&rank[0]+option.rank[0]+remaining[depth+1][0]<best.rank[0])break;
        if(option.row.characterIds.some(id=>used.has(id)))continue;
        const score=plus(rank,option.rank);
        if(best&&compareRank(plus(score,remaining[depth+1]),best.rank)<0)continue;
        option.row.characterIds.forEach(id=>used.add(id));
        chosen.push(option);
        visit(depth+1,score);
        chosen.pop();
        option.row.characterIds.forEach(id=>used.delete(id));
      }
    }
    visit(0,[0,0,0,0,0]);
    return best;
  }
  for(let n=0;n<maxResults;n++){
    const best=nextSolution();
    if(!best)break;
    const lineup=best.ordered.map(option=>option.row);
    const [totalDamage,newPartyCount,,knownCarryCount,totalCarrySeconds]=best.rank;
    results.push({totalDamage,lineup,uniqueCharacters:25,totalCarrySeconds,knownCarryCount,
      unknownCarryCount:5-knownCarryCount,newPartyCount});
    for(const option of best.ordered)seenByBoss.get(option.row.boss).add(option.key);
  }
  return {status:results.length?'solved':'no-zero-overlap',solutions:results,
    eligiblePerBoss,inspected,operation};
}
