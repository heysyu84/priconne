import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {preservePublishedReferences} from './published-records.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
export const API_ORIGIN='https://nyang-clan-manager.heysyu457310.chatgpt.site';
export const PUBLIC_ORIGIN='https://priconne.pages.dev';
export const RELEASE='20261224-tactic-portrait-align01';
export function canonicalHead(legacy=false){
  const page=legacy?'/legacy.html':'/';
  return `<link rel="canonical" href="${PUBLIC_ORIGIN}${page}"><script>if(location.hostname==='heysyu84.github.io'&&!new URLSearchParams(location.search).has('github-preview')){location.replace('${PUBLIC_ORIGIN}'+(location.pathname.replace(/^\\/priconne(?=\\/|$)/,'')||'/')+location.search+location.hash)}</script>`;
}
export function activateVersionLink(html){
  return html.replace(/<a class="btn sm version-link"[^>]*>신버전 열기<\/a>/g,`<a class="btn sm version-link" href="${PUBLIC_ORIGIN}/" aria-label="냥냥클랜 새 화면 열기">간편 버전</a>`).replace(/<button[^>]*class="btn sm version-pending"[^>]*>간편 버전[\s\S]*?<\/button>/g,`<a class="btn sm version-link" href="${PUBLIC_ORIGIN}/">간편 버전</a>`);
}
export function buildRedivePages(output,{legacyHtml}={}){
  const publishedFile=path.join(root,'../docs/compact/app.js');
  const published=fs.existsSync(publishedFile)?fs.readFileSync(publishedFile,'utf8'):null;
  fs.mkdirSync(output,{recursive:true});
  const compact=path.join(output,'compact');
  fs.rmSync(compact,{recursive:true,force:true});
  fs.cpSync(path.join(root,'public'),compact,{recursive:true,filter:source=>!path.basename(source).startsWith('__qa')});
  let app=fs.readFileSync(path.join(compact,'app.js'),'utf8');
  // HTML image URLs resolve against the root page; JS imports and CSS URLs
  // already resolve against their own compact module/style URL.
  app=app.replaceAll('./assets/','./compact/assets/');
  app=preservePublishedReferences(app,published);
  fs.writeFileSync(path.join(compact,'app.js'),app);
  let html=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
  html=html.replace('<head>',`<head><meta name="nyang-legacy-api-origin" content="${API_ORIGIN}">${canonicalHead()}`);
  html=html.replace(/((?:src|href)=")\.\/([^"?#]+)(?:\?[^"#]*)?"/g,(_,prefix,file)=>{
    const branding=file.startsWith('images/branding/')||['apple-touch-icon.png','site.webmanifest'].includes(file);
    return `${prefix}./${branding?'':'compact/'}${file}?v=${branding?'20261026-nyang-pink02':RELEASE}"`;
  });
  fs.writeFileSync(path.join(output,'index.html'),html);
  // Keep the original review link on the same reusable workspace as the admin tab.
  const lab=path.join(output,'aikurumi-lab');
  fs.rmSync(lab,{recursive:true,force:true});
  fs.mkdirSync(lab,{recursive:true});
  const reviewFiles=fs.readdirSync(path.join(root,'public'),{withFileTypes:true}).filter(item=>item.isFile()&&item.name.startsWith('aikurumi-')&&item.name!=='aikurumi-lab.html').map(item=>item.name);
  for(const name of [...reviewFiles,'tactic-parser.mjs','tactic-set-state.mjs'])fs.copyFileSync(path.join(root,'public',name),path.join(lab,name));
  fs.copyFileSync(path.join(root,'public/aikurumi-lab.html'),path.join(lab,'index.html'));
  fs.cpSync(path.join(root,'public/aikurumi-months'),path.join(lab,'aikurumi-months'),{recursive:true});
  // This is an asset directory, not a second application entry point.
  fs.rmSync(path.join(compact,'index.html'),{force:true});
  if(legacyHtml){
    const api='<meta name="nyang-api-origin" content="'+API_ORIGIN+'">';
    let legacy=activateVersionLink(legacyHtml);
    if(!legacy.includes('name="nyang-api-origin"'))legacy=legacy.replace('<head>','<head>'+api);
    legacy=legacy.replace('<head>','<head>'+canonicalHead(true));
    fs.writeFileSync(path.join(output,'legacy.html'),legacy);
  }
  fs.writeFileSync(path.join(output,'.nojekyll'),'');
  return output;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const output=path.resolve(process.argv[2]||path.join(root,'out/pages'));
  const legacy=process.argv[3]?fs.readFileSync(path.resolve(process.argv[3]),'utf8'):undefined;
  console.log('New interface static files: '+buildRedivePages(output,{legacyHtml:legacy}));
}
