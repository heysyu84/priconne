// Scheduled safe collector: JP(-13 months) -> KR monthly read-only review files.
// No database writes. Never auto-approve or import a tactic into a clan season.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

const here=fileURLToPath(new URL('.',import.meta.url));
const publicRoot=path.resolve(here,'../public');
const shift=(month,delta)=>{
 const [year,m]=month.split('-').map(Number),index=year*12+m-1+delta;
 return Math.floor(index/12)+'-'+String(index%12+1).padStart(2,'0');
};
const now=new Date(Date.now()+9*3600000).toISOString().slice(0,7);
const requested=process.env.REVIEW_MONTH||'';
if(requested&&!/^20\d{2}-(0[1-9]|1[0-2])$/.test(requested))
 throw Error('REVIEW_MONTH must be KR YYYY-MM');
const targets=requested?[requested]:[now,shift(now,1)];
const run=(file,...args)=>execFileSync(process.execPath,[path.join(here,file),...args],{
 stdio:'inherit',timeout:300000,env:process.env});
let successes=0;
for(const month of targets){
 const original=shift(month,-13),folder=path.join(publicRoot,'aikurumi-months',month);
 console.log('COLLECT_MONTH',JSON.stringify({kr:month,jp:original}));
 try{
  run('collect-aikurumi-snapshot.mjs',original,'3','--monthly');
  run('collect-aikurumi-snapshot.mjs',original,'6','--monthly');
  successes++;
 }catch(error){
  console.warn('SKIP_MONTH',month,error.message);
  continue;
 }
 const youtubePath=path.join(folder,'youtube.json');
 if(process.env.YOUTUBE_API_KEY){
  try{run('refresh-aikurumi-youtube-candidates.mjs',month);}
  catch(error){console.warn('YOUTUBE_REFRESH_DEFERRED',month,error.message);}
 }else console.warn('YOUTUBE_API_KEY not configured; collecting Aikurumi auto/semi-auto only for',month);
 if(!fs.existsSync(youtubePath)){
  fs.writeFileSync(youtubePath,JSON.stringify({schema:'nyang-youtube-tactic-candidates-v1',
   readOnly:true,registrationAllowed:false,fetchedAt:'',expiresAt:'1970-01-01T00:00:00Z',
   videoCount:0,requestedVideoCount:0,missingVideoCount:0,totalReferences:0,references:[]},null,2)+'\n');
 }
}
run('publish-aikurumi-monthly.mjs');
if(!successes)throw Error('No months could be refreshed; retained existing published data');
