import assert from 'node:assert/strict';
import { createWake } from '../public/submerso/cursor-wake.js';
import { project } from '../public/submerso/marine.js';
import { spawn } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
const port=3197;
const origin='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','inherit']});
let checks=0;
const check=(value,message)=>{assert.ok(value,message);checks++};
const get=async(path,opts)=>fetch(new URL(path,origin),opts);
try{
 const wake=createWake(1280,720),point={x:640,y:360};
 check(wake.refract({...point},1280,720,0).x===point.x,'neutral cursor field');
 wake.move(.4,.5,0);wake.move(.6,.5,20);wake.step(1/60);
 check(!!wake.bounds,'cursor generates a field');
 let displaced=0;
 for(let y=310;y<=410;y+=5)for(let x=500;x<=780;x+=5){const q=wake.refract({x,y},1280,720,.2);assert.ok(Number.isFinite(q.x)&&Number.isFinite(q.y));if(Math.abs(q.x-x)+Math.abs(q.y-y)>.1)displaced++;}
 check(displaced>0,'particle refraction follows the same wake');
 const far=wake.refract({x:0,y:0},1280,720,0);check(far.x===0&&far.y===0,'outside wake remains still');
 const view={width:1280,height:720,depth:.2,time:0,cameraX:0,cameraY:0};const q=project(0,-5,4,view),r=project(0,-5,4,{...view,refract:p=>({...p,x:p.x+1})});check(r.x===q.x+1&&r.y===q.y&&r.distance===q.distance,'projection only bends rendered position');
 for(let i=0;i<40;i++)wake.step(.08);check(wake.bounds===null&&wake.refract({...point},1280,720,0).x===point.x,'wave clears completely');
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server exited')})]);
 const health=await get('/health');check(health.ok,'health');
 const root=await get('/',{redirect:'manual'});check(root.status===302&&root.headers.get('location')==='/pt/','root');
 const shelves=Buffer.from(await (await get('/pt/bottom/shelves.bin')).arrayBuffer());
 let offset=0;
 for(let i=0;i<6;i++){
  check(offset+8<=shelves.length,'packed mesh header '+i);
  const vertices=shelves.readUInt32LE(offset),indices=shelves.readUInt32LE(offset+4);
  check(vertices>0&&vertices<=65535&&indices>0&&indices%3===0,'packed mesh dimensions '+i);
  offset+=8+vertices*16+2*(indices+indices%2);
  check(offset<=shelves.length,'packed mesh extent '+i);
 }
 check(offset===shelves.length,'packed shelf archive complete');
 const frames=(await readdir('public/submerso/frames')).filter(name=>/^water-\d{2,3}\.webp$/.test(name));
 check(frames.length===144,'all fallback animation frames');
 for(let i=0;i<144;i++)check(frames.includes('water-'+String(i).padStart(2,'0')+'.webp'),'fallback frame '+i);
 const routes=['','projetos.html','orliqme.html','cuthub.html','dashliq.html'];
 const labels={pt:'Sobre mim',en:'About me',es:'Sobre mí'};
 for(const lang of ['pt','en','es']){
  for(const route of routes){
   const path='/'+lang+'/'+route;
   const response=await get(path);check(response.ok,path);
   const html=await response.text();check(html.includes('rel="canonical"')&&html.includes('hreflang="en-US"'),path+' SEO');
   check(html.includes('id="ocean"')&&html.includes('content.css'),path+' ocean');
   check(!html.includes('id="hud"')&&!html.includes('id="pause"'),path+' no test HUD');
   if(!route)check(html.includes(labels[lang])&&html.includes('id="contato"')&&html.includes('locale-links'),path+' localized home');
   if(route==='projetos.html')check(['ORLIQ.me','CutHub','DashLIQ'].every(x=>html.includes(x)),path+' three projects');
   const caseDepths={'orliqme.html':'.15','cuthub.html':'.52','dashliq.html':'.93'};
   if(caseDepths[route]){
    check(html.includes('data-ocean-depth="'+caseDepths[route]+'"'),path+' case depth');
    const next={'orliqme.html':'cuthub.html','cuthub.html':'dashliq.html'}[route];
    check(next?html.includes('class="case-next" href="'+next+'"'):!html.includes('class="case-next"'),path+' sequential navigation');
    check((html.match(/href="projetos.html"/g)||[]).length===1,path+' single gallery navigation');
    if(route==='orliqme.html')check(html.includes('data-src="projects/orliq-live/index.html"')&&!html.includes('projects/orliq-me.jpg'),path+' live only');
    if(route==='dashliq.html')check(html.includes('data-src="projects/dashliq-live/index.html"'),path+' animated demo');
    check(html.includes('id="shot-viewer"')&&html.includes('id="zoom-shot"'),path+' unified viewer');
    const viewerMarkup=html.indexOf('id="shot-viewer"'),viewerScript=html.indexOf('<script src="content.js?v=87"></script>'),caseContent=html.indexOf('<main class="case-page"');
    check(viewerMarkup>=0&&viewerMarkup<viewerScript&&viewerScript<caseContent,path+' viewer initialized before any trigger is parsed');
    if(route==='cuthub.html'){check(html.includes('data-large="projects/cuthub-overview-3x.png"'),path+' native high-resolution capture');check(html.includes('src="projects/cuthub-overview.png" width="1440" height="950"'),path+' stable capture dimensions');}
    else check(html.includes('data-live-expand'),path+' live enlargement');

   }
   const links=[...html.matchAll(/(?:href|src|data-src|data-large|srcset)="([^"]+)"/g)].map(m=>m[1]).filter(s=>s&&!s.startsWith('#')&&!s.startsWith('?')&&!/^(https?:|mailto:|tel:)/.test(s));
   for(const href of new Set(links)){
    const url=new URL(href,origin+path);
    const res=await fetch(url,{method:'HEAD'});check(res.ok,url.pathname);
   }
  }
  const oldDash=await get('/'+lang+'/projeto/?id=dashliq',{redirect:'manual'});check(oldDash.status===302&&oldDash.headers.get('location')==='/'+lang+'/dashliq.html','old Dash');
  const scout=await get('/'+lang+'/projeto/?id=scoutliq');check(scout.ok&&(await scout.text()).includes('<title>ScoutLIQ | Guilherme Santos</title>'),'legacy Scout');
  const shortLocale=await get('/'+lang,{redirect:'manual'});check(shortLocale.status===308&&shortLocale.headers.get('location')==='/'+lang+'/','locale redirect');
  for(const asset of ['ocean.js','surface-worker.js','water-renderer.js','content.js','content-refraction.js','cursor-wake.js','live-preview.js','bubbles.js','marine.js','marine-snow.js','pulso-abissal.js','spectral-optics.js','seabed.js','water.webp','open-water.webp','water.frag','wave-worker.js','spectrum.js','marine-snow-atlas.webp','irradiance.png','frames/water-00.webp','fonts/carta-nautica-completa.woff','fonts/carta-nautica-completa.woff2','fonts/technical.woff2','fonts/bodoni-display.woff2','wreck/scene.js','wreck/assets-worker.js','bottom/landscape.png','bottom/portrait.png','bottom/landscape.webp','bottom/portrait.webp','bottom/floor.js','bottom/camera.js','bottom/layout.js','bottom/worker.js','bottom/relief.js','bottom/material.js','bottom/shelves.bin','bottom/stone-base.jpg','bottom/stone-surface.jpg','bottom/joints.jpg','bottom/silt-base.jpg','bottom/silt-surface.jpg']){
   const res=await get('/'+lang+'/'+asset,{method:'HEAD'});check(res.ok,asset);
  }
  const scan=await get('/'+lang+'/bottom/shelves.bin',{method:'HEAD'});check(scan.headers.get('content-type')==='application/octet-stream','packed shelves MIME');
  for(const frame of frames){const res=await get('/'+lang+'/frames/'+frame,{method:'HEAD'});check(res.ok,lang+' '+frame);}
  for(const demo of ['orliq-live','dashliq-live']){
   const res=await get('/'+lang+'/projects/'+demo+'/index.html');
   check(res.ok&&res.headers.get('x-frame-options')==='SAMEORIGIN'&&res.headers.get('content-security-policy').includes("frame-ancestors 'self'"),demo+' same-origin only');
   const html=await res.text();
   const paths=[...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(m=>m[1]).filter(s=>s&&!s.startsWith('#')&&!/^(https?:|mailto:|tel:)/.test(s));
   for(const href of new Set(paths)){const res=await fetch(new URL(href,origin+'/'+lang+'/projects/'+demo+'/index.html'),{method:'HEAD'});check(res.ok,demo+' '+href);}
  }
 }
 for(const lang of ['pt','en','es']){
  const pdf=await get('/data/curriculos/guilherme-dos-santos-curriculo-'+lang+'.pdf');check(pdf.ok&&pdf.headers.get('content-type')==='application/pdf','pdf '+lang);
 }
 const namedPdf=await get('/data/curriculos/Guilherme%20Dos%20Santos%20curriculo.pdf');check(namedPdf.ok,'named PDF');
 for(const asset of ['/main.js','/project-case.js','/project-case.css','/style.css','/data/projects.json'])check((await get(asset,{method:'HEAD'})).ok,'legacy '+asset);
 const homepage=await get('/pt/');check(homepage.headers.get('x-frame-options')==='DENY','home framing denied');
 const policy=homepage.headers.get('content-security-policy');
 check(policy.includes("manifest-src 'self'")&&policy.includes("script-src 'self'")&&policy.includes("default-src 'none'"),'manifest restricted to same origin');
 const manifest=await get('/manifest.webmanifest');check(manifest.ok&&manifest.headers.get('content-type').startsWith('application/manifest+json'),'manifest MIME');await manifest.json();
 const image=await get('/pt/open-water.webp');const hash=createHash('sha256').update(Buffer.from(await image.arrayBuffer())).digest('hex').slice(0,12);
 const cached=await get('/pt/open-water.webp?v='+hash,{method:'HEAD'});check(cached.headers.get('cache-control')==='public, max-age=31536000, immutable','content fingerprint cache');
 const invalidCache=await get('/pt/open-water.webp?v=000000000000',{method:'HEAD'});check(!invalidCache.headers.get('cache-control').includes('immutable'),'wrong fingerprint must not cache');
 check(homepage.headers.get('cache-control')==='no-cache','HTML always revalidates');
 const missing=await get('/pt/nonexistent.txt');check(missing.status===404,'404');
 const dotfile=await get('/.env');check(dotfile.status===400,'dotfile denied');
 const post=await get('/pt/',{method:'POST'});check(post.status===405,'method denied');
 const sitemap=await get('/sitemap.xml');check(sitemap.ok&&(await sitemap.text()).includes('/es/cuthub.html'),'sitemap');
 console.log(checks+' checks passed.');
}finally{server.kill();}
