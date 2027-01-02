import {createWaterRenderer} from './water-renderer.js?v=76';
import {rise,drawLenses} from './bubbles.js?v=75';
import {spectrum} from './spectrum.js';
import {project,cameraDepth} from './marine.js?v=82';
import {spectralRay} from './spectral-optics.js';
import {drawMarineSnow} from './marine-snow.js?v=75';
import {drawAbyssalPulse} from './pulso-abissal.js?v=82';
import {createWake} from './cursor-wake.js?v=82';
import {createContentRefraction} from './content-refraction.js?v=91';
import {createSeabedLayer,seabedPreload} from './seabed.js?v=87';
const $ = id => document.getElementById(id);
let ocean=$('ocean');
const fallback=$('fallback'),life=$('life');
const ctx = life.getContext('2d'), cpu = fallback.getContext('2d',{willReadFrequently:new URLSearchParams(location.search).get('rastro')!=='0'});
const mode=new URLSearchParams(location.search).get('motor');
const legacy=mode==='v1', forceLight=mode==='leve';
const experiment=!legacy&&new URLSearchParams(location.search).get('rastro')!=='0';
let wake,wakeActive=false,drop;
const refractContent=experiment?createContentRefraction():null;
const drawSeabed=legacy?()=>{}:createSeabedLayer();
const fieldFrames=[null,null];
const image=new Image(), surfaceImage=new Image(), palette=new Image();
let shaderSource,waves,step=-1;
let remote=null,pixelWidth=1,pixelHeight=1;
const fps=20;
let worker, nextRequest=0;
const buffer=new Map();
function stopWorker(){
 worker?.terminate();worker=null;
 buffer.clear();nextRequest=0;
}
function prepareWaves(){
 stopWorker();
 if(!window.Worker)return;
 try {
  worker=new Worker(new URL('./wave-worker.js',import.meta.url),{type:'module'});
  worker.onmessage=({data})=>{
   if(data.index>step && data.index<=step+6)buffer.set(data.index,data.pixels);
  };
  worker.onerror=stopWorker;
 }catch{stopWorker();}
}
function prefetch(n){
 if(!worker)return;
 for(const i of buffer.keys())if(i<n)buffer.delete(i);
 nextRequest=Math.max(nextRequest,n);
 while(nextRequest<=n+5){
  worker.postMessage({index:nextRequest,seconds:nextRequest/fps});
  nextRequest++;
 }
}

let lightReady=false, lightStart=0, held;
if(legacy){
 document.querySelector('.water').style.backgroundImage='url(water.webp)';
}
// Janela de quadros vizinhos para não manter o filme inteiro decodificado.
const cache=new Map();
function lightFrame(i){
 i=(i+144)%144;
 if(!cache.has(i)){
  const im=new Image();
  cache.set(i,im);
  im.decoding="async";
  im.src='frames/water-'+String(i).padStart(2,'0')+'.webp';
 }
 return cache.get(i);
}
function exposureAt(seconds){const x=clamp(seconds/1.45);return x*x*(3-2*x)}
function drawLight(){
 const scale=Math.max(width/surfaceImage.width,height/surfaceImage.height);
 const iw=surfaceImage.width*scale,ih=surfaceImage.height*scale;
 const x=(width-iw)*.5,y=(height-ih)*.5-depth*.46*ih;
 const paint=im=>cpu.drawImage(im,x,y,iw,ih);
 const pos=lightReady?((time-lightStart)*18)%144:0, i=Math.floor(pos);
 const a=lightFrame(i), b=lightFrame(i+1);
 for(let k=2;k<=5;k++)lightFrame(i+k);
 for(const key of cache.keys())if((key-i+144)%144>5)cache.delete(key);
 if(!lightReady&&a.complete&&a.naturalWidth&&b.complete&&b.naturalWidth){lightStart=time;lightReady=true}
 if(a.complete&&a.naturalWidth)held=a;

 cpu.clearRect(0,0,width,height);
 if(!lightReady || !held)paint(surfaceImage);
 else {
  paint(held);
  if(a.complete&&a.naturalWidth&&b.complete&&b.naturalWidth){cpu.globalAlpha=pos-i;paint(b);}
  cpu.globalAlpha=1;
 }
 if(depth>0){
  const h=Math.max(0,y+ih);
  const fade=cpu.createLinearGradient(0,h-ih*.17,0,h);
  fade.addColorStop(0,'rgba(26,3,13,0)');fade.addColorStop(1,'#1b030e');
  cpu.globalAlpha=clamp(depth*9);
  cpu.fillStyle=fade;cpu.fillRect(0,h-ih*.17,width,height);
  cpu.globalAlpha=1;
  cpu.fillStyle='#1b030e';cpu.fillRect(0,h,width,height-h+1);
  const shade=cpu.createLinearGradient(0,0,0,height);
  shade.addColorStop(0,'#15020b');shade.addColorStop(1,'#070106');
  cpu.globalAlpha=1-Math.exp(-3.5*depth*depth-.55*depth);
  cpu.fillStyle=shade;cpu.fillRect(0,0,width,height);cpu.globalAlpha=1;
 }
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduced.matches, width = 1, height = 1, ratio = 1;
const regionDepth=Math.max(0,Math.min(.98,Number(document.body.dataset.oceanDepth)||0));
const regionEnd=Math.max(regionDepth,Math.min(1,Number(document.body.dataset.oceanEnd)||regionDepth+.25));
let depth = regionDepth, desiredDepth = regionDepth, time = 0, last = performance.now();
let pointerX = 0, pointerY = 0, cameraX = 0, cameraY = 0;
let frame = 0, gpu = null, ready = false;
let quality=1, slowFrames=0;
const particles = [], bubbles = [];
let seed = 174;
function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
const range = (a,b) => a+(b-a)*random();
const clamp = (v,a=0,b=1) => Math.max(a,Math.min(b,v));
const legacyFragment = `
precision mediump float;
varying vec2 uv;
uniform sampler2D tex;
uniform vec2 size, par;
uniform float t, d;
float wave(vec2 p) {
 return sin(p.x*13.+p.y*8.+t*.79)*.50 +
 sin(p.x*27.-p.y*19.-t*1.02)*.26 +
 sin(p.x*41.+p.y*33.+t*1.23)*.15 +
 sin(p.x*77.-p.y*21.-t*.94)*.09;
}
void main(){
 vec2 p=vec2(uv.x,1.-uv.y);
 float aspect=size.x/size.y;
 vec2 cover=vec2(min(1.,aspect/1.5),min(1.,1.5/aspect));
 vec2 q=(p-.5)*cover+.5;
 q=(q-.5)*.955+.5;
 q.y+=d*.33;
 q.x+=par.x*.014; q.y+=par.y*.008;
 float surface=exp(-p.y*4.8);
 float a=wave(q+vec2(.013,.003)), b=wave(q+vec2(-.006,.016));
 q+=vec2(a,b)*(.003+surface*.017);
 q+=vec2(sin(p.y*11.+t*.52),cos(p.x*14.-t*.33))*.0025;
 vec3 water=texture2D(tex,clamp(q,.001,.999)).rgb;
 vec3 deep=mix(vec3(.087,.009,.031),vec3(.022,.002,.009),d);
 water=mix(water,deep,smoothstep(.02,1.,d)*.94);
 float beamX=(p.x-.34-.10*p.y)*12.;
 float beam=pow(max(0.,.5+.5*sin(beamX*2.1+wave(p*.32)*.7+t*.13)),5.);
 beam*=exp(-pow((p.x-.38-.05*p.y)*2.7,2.))*exp(-p.y*1.9)*(1.-d);
 water+=vec3(.084,.031,.016)*beam;
 float pulse=wave(p*vec2(1.4,.8)+.13);
 water+=vec3(.034,.014,.010)*pulse*surface*(1.-d);
 water*=1.-.24*pow(length((p-.5)*vec2(1.,.72)),1.5);
 gl_FragColor=vec4(max(water,0.),1.);
}`;
function startGL(){
 try {
  waves=legacy?null:spectrum();step=-1;
  gpu=createWaterRenderer(ocean,legacy?legacyFragment:shaderSource,legacy?image:palette,waves?.size||0,experiment);
  if(waves)prepareWaves();
  ocean.hidden=false;fallback.hidden=true;document.documentElement.dataset.oceanEngine=legacy?'legacy-gpu':'ruby-gpu';
  document.documentElement.dataset.waterThread='main';
  return true;
 }catch(err){console.warn('Renderização Canvas 2D:',err.message);gpu=null;return false}
}
function useFallback(){
 stopWorker();gpu=null;ocean.hidden=true;fallback.hidden=false;
 document.documentElement.dataset.oceanEngine=legacy?'legacy-light':'ruby-light';
 document.documentElement.dataset.waterThread='fallback';lightReady=false;lightStart=time;held=null;
}
function bindContext(){
 ocean.addEventListener('webglcontextlost',e=>{e.preventDefault();useFallback();draw()});
 ocean.addEventListener('webglcontextrestored',()=>{if(ready&&!startGL())useFallback();resize();draw()});
}
bindContext();
function replaceOcean(){
 const copy=ocean.cloneNode(false);ocean.replaceWith(copy);ocean=copy;bindContext();
}
function remoteFailed(state){
 if(remote!==state)return;
 state.failed=true;clearTimeout(state.timeout);state.worker.terminate();remote=null;drop?.failed();replaceOcean();
 if(!startGL())useFallback();resize();draw();
}
// Boot the worker while the plate and palette decode. It owns both contexts.
function prepareRemote(){
 if(legacy||forceLight||new URLSearchParams(location.search).get('thread')==='main'||!window.Worker||!ocean.transferControlToOffscreen||!window.createImageBitmap)return null;
 try{
  const worker=new Worker(new URL('./surface-worker.js?v=90',import.meta.url),{type:'module'});
  const state={worker,busy:true,fields:null,blend:0,last:0,timeout:null};
  worker.onerror=()=>{state.failed=true;if(remote===state)remoteFailed(state)};
  worker.onmessage=({data})=>{
   if(data.type==='ivory-failed')drop?.failed();
   else if(data.type==='ivory-loaded')drop?.loaded();
   else if(data.type==='ivory-ready')drop.receive(data.stone)
  };
  return state
 }catch{return null}
}
async function startRemote(state){
 if(!state||state.failed)return false;
 let transferred=false;
 try{
  const bitmap=await createImageBitmap(palette);
  const w=state.worker,stoneMessage=w.onmessage;
  if(state.failed){bitmap.close();return false}
  const canvas=ocean.transferControlToOffscreen();transferred=true;remote=state;ocean.hidden=true;
  fallback.hidden=true;
  w.onmessage=({data})=>{
   if(remote!==state){data.stone?.image.close();return}
   if(data.type?.startsWith('ivory-')){stoneMessage({data});return}
   clearTimeout(state.timeout);
   if(data.type==='failed'){remoteFailed(state);return}
   if(data.type==='ready'){state.busy=false;draw();return}
   if(data.type!=='rendered')return;
   state.busy=false;if(data.fields)state.fields=data.fields;
   state.blend=data.blend;state.step=data.step;
   if(data.stone)drop?.receive(data.stone);
   slowFrames=performance.now()-state.last>40?slowFrames+1:Math.max(0,slowFrames-2);
   ocean.hidden=false;
   document.documentElement.dataset.oceanEngine='ruby-gpu';
   document.documentElement.dataset.waterThread='worker';
  };
  state.timeout=setTimeout(()=>remoteFailed(state),5000);
  w.postMessage({type:'init',canvas,palette:bitmap,shader:shaderSource,wake:experiment},[canvas,bitmap]);
  return true;
 }catch{
  state?.worker.terminate();remote=null;if(transferred)replaceOcean();return false;
 }
}
let deepWater=false;
function waterPixels(){
 const pixelBudget=width<700?740000:1720000;
 const scale=legacy?1:deepWater?Math.min(quality,.64):quality;
 const waterRatio=legacy?ratio:scale*Math.min(1.5,devicePixelRatio||1,Math.sqrt(pixelBudget/(width*height)));
 pixelWidth=Math.max(1,Math.round(width*waterRatio));pixelHeight=Math.max(1,Math.round(height*waterRatio));
 if(gpu)gpu.resize(pixelWidth,pixelHeight);
}
function resize(){
 width=innerWidth;height=innerHeight;
 if(!ready)return;
 if(experiment){wake=createWake(width,height);wakeActive=false;}
 ratio=Math.min(devicePixelRatio||1,1.6,Math.sqrt(1800000/(width*height)));
 ratio=Math.max(.7,ratio);
 for(const c of [fallback,life]) {c.width=Math.round(width*ratio);c.height=Math.round(height*ratio);}
 waterPixels();
 ctx.setTransform(ratio,0,0,ratio,0,0);cpu.setTransform(ratio,0,0,ratio,0,0);
 desiredDepth=readDepth();draw();
}
function readDepth(){const progress=clamp(scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight));return regionDepth ? regionDepth+(regionEnd-regionDepth)*progress : progress;}
function updateField(){
 const n=Math.floor(time*fps);
 if(n!==step){
  prefetch(n);
  for(let j=n===step+1&&step>=0?1:0;j<2;j++){
   const slot=(n+j)%2;
   const pixels=buffer.get(n+j) || new Uint8Array(waves.field((n+j)/fps));
   fieldFrames[slot]=pixels;
   gpu.setField(slot,pixels);
  }
  step=n;
 }

}
function renderWater(){
 if(!ready || (!legacy&&!surfaceImage.naturalWidth))return;
 // Below the illuminated surface the water is diffuse; only its low-frequency light is rendered at a smaller size.
 const nextDeep=!legacy&&(deepWater?depth>.62:depth>.72);
 if(nextDeep!==deepWater){deepWater=nextDeep;waterPixels();}
 const view=viewState(),cursor=experiment&&wakeActive?{W:wake.W,H:wake.H,tex:wake.tex}:null;
 if(remote?.busy)return;
 const wakeField=drop?drop.field(wake,cursor,width,height):cursor;
 if(remote){
  remote.busy=true;remote.last=performance.now();
  const seabed=!!$('wreck')&&document.documentElement.scrollHeight-height-scrollY<height*(seabedPreload(width)+.3);
  remote.worker.postMessage({type:'render',...view,pixelWidth,pixelHeight,wakeField,seabed:seabed||drop?.needsLight(),...drop?.packet(wake)});
  const state=remote;state.timeout=setTimeout(()=>remoteFailed(state),5000);
  return;
 }
 if(gpu){
  gpu.draw({...view,step,blend:time*fps-step,transmission:legacy?null:spectralRay(52*depth*depth),wakeField});
  return;
 }
 if(!legacy){drawLight();if(experiment&&wakeActive)wake.canvas(cpu,depth);return;}
 // Deslocamento de faixas com sobreposição, para preservar a textura no fallback.
 cpu.fillStyle='#250611';cpu.fillRect(0,0,width,height);
 const scale=Math.max(width/image.width,height/image.height)*1.06;
 const iw=image.width*scale,ih=image.height*scale;
 const x=(width-iw)/2+cameraX*width*.012,y=(height-ih)/2-depth*height*.31;
 const scanStep=Math.max(3,Math.round(height/110));
 for(let py=0;py<height;py+=scanStep){
  const sampleY=clamp((py-y)/scale,0,image.height-1);
  const available=Math.max(1,Math.min((scanStep+1.25)/scale,image.height-sampleY));
  const sway=Math.sin(py*.035+time*1.1)*width*.009*Math.exp(-py/height*4.8)+Math.sin(py*.017-time*.7)*width*.002;
  cpu.drawImage(image,0,sampleY,image.width,available,x+sway,py,iw,scanStep+1.25);
 }
 const dark=cpu.createLinearGradient(0,0,0,height);
 dark.addColorStop(0,'rgba(23,3,12,'+(depth*.9)+')');
 dark.addColorStop(1,'rgba(12,1,7,'+(depth*.96)+')');
 cpu.fillStyle=dark;cpu.fillRect(0,0,width,height);
 cpu.globalCompositeOperation='screen';
 for(let i=0;i<5;i++){
  const bx=width*(.2+i*.055)+Math.sin(time*.25+i)*width*.022;
  const light=cpu.createLinearGradient(bx-width*.1,0,bx+width*.15,0);
  light.addColorStop(0,'transparent');light.addColorStop(.45,'rgba(221,100,68,'+(.035*(1-depth))+')');light.addColorStop(1,'transparent');
  cpu.fillStyle=light;cpu.beginPath();cpu.moveTo(bx-width*.016,0);cpu.lineTo(bx+width*.05,0);cpu.lineTo(bx+width*.23,height*.76);cpu.lineTo(bx-width*.12,height*.76);cpu.closePath();cpu.fill();
 }
 cpu.globalCompositeOperation='source-over';
}
for(let i=0;i<118;i++) particles.push({x:random(),y:random(),z:range(.1,1),phase:range(0,6.28),v:range(.002,.012)});
function addBubble(x,y,r,burst=false){
 bubbles.push({x,y,r,phase:range(0,6.28),v:range(.022,.058),age:0,burst});
}
for(let i=0;i<(legacy?36:15);i++)addBubble(range(.04,.96),range(.38,1.15),range(.0018,.0072));
// Preserva a sequência original das partículas e bolhas após retirar a fauna desligada.
seed=legacy?219821628:3266205673;
function renderParticles(){
 for(const p of particles){
  const x=((p.x+Math.sin(time*.21+p.phase)*.025*p.z+cameraX*.018*p.z+1)%1)*width;
  const y=((p.y-time*p.v*.4+2*Math.ceil(time*.01))%1+1)%1*height;
  const r=Math.max(.28,p.z*1.4);
  ctx.fillStyle=depth>.62?'rgba(124,196,207,'+(.12+p.z*.27)+')':'rgba(184,230,223,'+(.045+p.z*.20)+')';
  ctx.beginPath();ctx.ellipse(x,y,r,r*.74,0,0,Math.PI*2);ctx.fill();
 }
}
function renderBubbles(dt){
 for(let i=bubbles.length-1;i>=0;i--){
  const b=bubbles[i];b.age+=dt;b.y-=b.v*dt*(.9+depth*.24);
  b.x+=Math.sin(time*1.8+b.phase)*dt*.008;
  if(b.y<-.05){if(b.burst){bubbles.splice(i,1);continue;}b.y=range(1.03,1.3);b.x=range(.05,.95);}
  const x=(b.x+.008*Math.sin(time*1.25+b.phase))*width,y=b.y*height;
  const r=b.r*Math.min(width,height)*(1+clamp(1-b.y)*.3);
  if(y<0||y>height||r<.5)continue;
  const a=clamp((1-b.y)*5)*(.84-depth*.31);
  const g=ctx.createRadialGradient(x-r*.43,y-r*.52,r*.04,x,y,r);
  g.addColorStop(0,'rgba(239,255,249,'+(a*.87)+')');g.addColorStop(.22,'rgba(174,230,226,'+(a*.13)+')');
  g.addColorStop(.71,'rgba(17,70,79,.03)');g.addColorStop(.94,'rgba(182,233,231,'+(a*.32)+')');g.addColorStop(1,'rgba(61,125,134,'+(a*.16)+')');
  ctx.save();ctx.translate(x,y);ctx.scale(1+.1*Math.sin(time*2+b.phase),.83+.08*Math.sin(time*2.4+b.phase));ctx.translate(-x,-y);
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='rgba(223,255,246,'+(a*.52)+')';ctx.lineWidth=Math.max(.5,r*.12);
  ctx.beginPath();ctx.arc(x,y,r*.86,Math.PI*1.00,Math.PI*1.46);ctx.stroke();ctx.restore();
 }
}

const plankton=Array.from({length:112},()=>({x:range(-12,12),y:range(-13,-1.2),z:range(1.3,26),p:range(0,6.28),s:range(.004,.018)}));
function drawPlankton(dt){
 const view=particleView(),cam=cameraDepth(depth,time);
 for(const p of plankton){
  p.x+=Math.sin(time*.35+p.p)*dt*.055;p.y+=dt*.022*Math.sin(time*.22+p.p);
  if(Math.abs(p.y+cam)>15){p.y=Math.min(-.95,-cam+range(-12,8));p.x=range(-12,12);p.z=range(1.3,26);}
  const q=project(p.x,p.y,p.z,view);
  if(!q||q.x<0||q.x>width||q.y<0||q.y>height)continue;
  const r=clamp(p.s*q.unit,.25,1.7),alpha=Math.exp(-q.distance*.047)*clamp((q.y/height-.32)*5)*(.17+.15*Math.sin(time*.6+p.p)**2);
  if(depth>0.055 && q.distance<11 && r>.7){
   const spread=r*(1.25+Math.max(0,8-q.distance)*.19),g=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,spread);
   const a=alpha*(1+depth*.65);
   g.addColorStop(0,'rgba(226,108,113,'+(a*.86)+')');
   g.addColorStop(.38,'rgba(167,65,72,'+(a*.26)+')');
   g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(q.x-spread,q.y-spread,2*spread,2*spread);
  }else{ctx.fillStyle='rgba(231,127,131,'+alpha+')';ctx.beginPath();ctx.ellipse(q.x,q.y,r,r*.72,0,0,Math.PI*2);ctx.fill();}
 }
}
const worldBubbles=Array.from({length:13},(_,i)=>({
 x:range(-5.5,5.5),y:range(-12,-5.4),z:range(3.5,15),r:range(.012,.052),
 speed:range(.19,.38),phase:range(0,6.28),burst:false
}));
function viewState(){return {width,height,depth,time,cameraX,cameraY};}
function particleView(){
 const view=viewState();
 if(wakeActive||drop)view.refract=point=>{
  if(wakeActive)wake.refract(point,width,height,depth);
  return drop?drop.displace(point):point
 };
 return view
}
function drawWorldBubbles(dt){
 const view=particleView(),cam=cameraDepth(depth,time),visible=[];
 for(let i=worldBubbles.length-1;i>=0;i--){
  const b=worldBubbles[i],shape=rise(b,dt,time);
  const ceiling=Math.min(-.85,-cam+1.1);
  if(b.y>=ceiling){
   if(b.burst){worldBubbles.splice(i,1);continue;}
   b.y=-cam-range(3.5,8);b.x=range(-5.5,5.5);b.z=range(3,15);
   continue;
  }
  const p=project(b.x,b.y,b.z,view);
  if(!p||p.y<0||p.y>height||p.x<0||p.x>width)continue;
  const r=clamp(shape.radius*p.unit,.48,8.6);
  const alpha=Math.exp(-p.distance*.048)*clamp((p.y/height-.38)*8)
             *clamp((ceiling-b.y)*3.6)*clamp((height-p.y)/24)*clamp(r*.68);
  if(alpha>.018)visible.push({...p,...shape,r,alpha});
 }
 drawLenses(ctx,visible,view,surfaceImage);
}

function redrawPaused(){if(paused)draw()}
function draw(dt=0){
 if(!ready)return;
 if(experiment&&wake)wakeActive=wake.step(dt);
 if(gpu&&!legacy)updateField();
 const fields=remote?remote.fields:gpu&&!legacy&&fieldFrames.every(Boolean)?[fieldFrames[step%2],fieldFrames[1-step%2]]:null;
 const light={...viewState(),fields,step:remote?.step,blend:remote?remote.blend:time*fps-step};
 const lighting=drawSeabed({...light,wakeField:experiment&&wakeActive?{W:wake.W,H:wake.H,tex:wake.tex}:null});
 drop?.update(width,height,lighting||light);
 renderWater();
 ctx.clearRect(0,0,width,height);
 if(legacy){renderParticles();renderBubbles(dt);}
 else {const view=particleView();drop?.paint(ctx,view,surfaceImage);ctx.save();ctx.globalAlpha=depth>0?1:exposureAt(time);drawPlankton(dt);drawMarineSnow(ctx,view,dt,redrawPaused);drawAbyssalPulse(ctx,view,dt);drawWorldBubbles(dt);ctx.restore();}
 if(experiment&&wake)refractContent(wakeActive?wake:null,width,height,depth);
}
function tick(now){
 const elapsed=Math.max(0,(now-last)/1000),dt=Math.min(.08,elapsed);last=now;
 if((gpu||remote)&&!legacy&&!paused){if(gpu)slowFrames=elapsed>.04?slowFrames+1:Math.max(0,slowFrames-2);
  if(slowFrames>35&&quality>.73){quality*=.83;slowFrames=0;resize();}
 }
 if(!ready){frame=requestAnimationFrame(tick);return;}
 if(!paused){time+=dt;depth+=(desiredDepth-depth)*Math.min(1,dt*4);cameraX+=(pointerX-cameraX)*dt*.8;cameraY+=(pointerY-cameraY)*dt*.8;draw(dt);}
 else if(Math.abs(depth-desiredDepth)>.001){depth=desiredDepth;draw();}
 frame=requestAnimationFrame(tick);
}
reduced.addEventListener('change',e=>{paused=e.matches});
addEventListener('scroll',()=>{desiredDepth=readDepth();},{passive:true});
addEventListener('resize',resize,{passive:true});
addEventListener('pointermove',e=>{pointerX=e.clientX/width-.5;pointerY=e.clientY/height-.5;if(experiment&&wake&&!paused&&e.pointerType==='mouse')wake.move(e.clientX/width,e.clientY/height,e.timeStamp);},{passive:true});
if(experiment){addEventListener('pointerleave',()=>wake?.leave(),{passive:true});addEventListener('blur',()=>wake?.leave());}
addEventListener('pointerdown',e=>{
 if(paused||e.target.closest('button,a')||bubbles.length>65)return;
 if(legacy){for(let i=0;i<8;i++)addBubble(clamp(e.clientX/width+range(-.023,.023)),clamp(e.clientY/height+range(-.025,.025)),range(.004,.011),true);}
 else if(worldBubbles.length<55&&e.clientY>height*.4){
  const z=4.6,cam=cameraDepth(depth,time);
  for(let i=0;i<6;i++){
   const x=(e.clientX/width-.5)*1.7*(width/height)*z+cameraX*.65+range(-.17,.17);
   const y=Math.min(-.95,(.5-e.clientY/height)*1.56*z+.015*z-cam+range(-.16,.16));
   worldBubbles.push({x,y,z,r:range(.022,.059),speed:range(.24,.42),phase:range(0,6.28),burst:true});
  }
 }
},{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else if(!frame){last=performance.now();frame=requestAnimationFrame(tick);}});
async function init(){
 const home=!legacy&&document.body.classList.contains('seabed-home');
 // Fetch alongside the water, without putting the model on its critical path.
 const state=prepareRemote();
 const dropModule=home&&import('./bottom/drop.js?v=90');
 const assets=home&&state&&!paused&&window.OffscreenCanvas&&OffscreenCanvas.prototype.transferToImageBitmap
   ?Promise.all(['orbita.bin','marfim.jpg','mineral.jpg'].map(async file=>{
     const r=await fetch(new URL('./bottom/'+file,import.meta.url));
     if(!r.ok)throw Error('Ivory');
     return r.blob()
   })).catch(()=>null):null;
 if(assets){
  state.worker.postMessage({type:'prepare',width:innerWidth});
  dropModule.then(({createDrop})=>{
   drop=createDrop(redrawPaused,false,state.failed?null:state.worker,assets)
  })
 }
 try {
  if(legacy)await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src='water.webp';});
  else {
   surfaceImage.src='open-water.webp?v=1fbfc81efa8f';
   if(forceLight)await surfaceImage.decode();
   else {
    palette.src='irradiance.png?v=28be2322fbcd';
    const [res]=await Promise.all([fetch('water.frag?v=87'),palette.decode(),surfaceImage.decode()]);
    if(!res.ok)throw new Error('Shader não carregado');
    shaderSource=(experiment?'#define CURSOR_WAKE\n':'')+await res.text();
   }
  }
  time=0;depth=readDepth();
  if(forceLight||!(await startRemote(state))&&!startGL())useFallback();
  ready=true;
 } catch(err){console.warn(err.message);ready=true;useFallback();}
 resize();last=performance.now();
 if(state&&!remote){state.failed=true;state.worker.terminate();drop?.failed()}
 if(home&&!assets){
  dropModule.then(({createDrop})=>{
   drop=createDrop(redrawPaused,forceLight||(!remote&&!gpu),remote?.worker,assets)
  })
 }
}
init();
resize();frame=requestAnimationFrame(tick);
