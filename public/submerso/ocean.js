import {rise,drawLenses} from './bubbles.js';
import {spectrum} from './spectrum.js';
import {project,cameraDepth} from './marine.js';
import {spectralRay} from './spectral-optics.js';
import {drawMarineSnow} from './marine-snow.js';
import {drawAbyssalPulse} from './pulso-abissal.js';
import {createWake} from './cursor-wake.js';
import {createContentRefraction} from './content-refraction.js?v=64';
import {createSeabedLayer} from './seabed.js';
const $ = id => document.getElementById(id);
const locale=document.documentElement.lang.slice(0,2);
const ui=({en:{resume:'Resume movement',pause:'Pause movement',show:'Show HUD',hide:'Hide HUD',ruby:'Back to ruby'},es:{resume:'Reanudar movimiento',pause:'Pausar movimiento',show:'Mostrar HUD',hide:'Ocultar HUD',ruby:'Volver al rubí'}})[locale]||{resume:'Retomar movimento',pause:'Pausar movimento',show:'Mostrar HUD',hide:'Ocultar HUD',ruby:'Voltar ao rubi'};
const ocean = $('ocean'), fallback = $('fallback'), life = $('life');
const ctx = life.getContext('2d'), cpu = fallback.getContext('2d',{willReadFrequently:new URLSearchParams(location.search).get('rastro')!=='0'});
const mode=new URLSearchParams(location.search).get('motor');
const legacy=mode==='v1', forceLight=mode==='leve';
const experiment=!legacy&&new URLSearchParams(location.search).get('rastro')!=='0';
let wake,wakeTexture,wakeActive=false;
const refractContent=experiment?createContentRefraction():null;
const drawSeabed=legacy?()=>{}:createSeabedLayer();
const fieldFrames=[null,null];
const image=new Image(), surfaceImage=new Image(), palette=new Image();
let shaderSource, waves, pair, step=-1, period=0;
const fps=20;
let worker, nextRequest=0;
const buffer=new Map();
function stopWorker(){
 worker?.terminate();worker=null;
 buffer.clear();nextRequest=0;
}
function prepareWaves(){
 stopWorker();
 if(period || !window.Worker)return;
 try {
  worker=new Worker(new URL('./wave-worker.js',import.meta.url),{type:'module'});
  worker.onmessage=({data})=>{
   if(data.index>step && data.index<=step+6)buffer.set(data.index,data.pixels);
  };
  worker.onerror=stopWorker;
 }catch{stopWorker();}
}
function prefetch(n){
 if(!worker || period)return;
 for(const i of buffer.keys())if(i<n)buffer.delete(i);
 nextRequest=Math.max(nextRequest,n);
 while(nextRequest<=n+5){
  worker.postMessage({index:nextRequest,seconds:nextRequest/fps});
  nextRequest++;
 }
}

let lightReady=false, lightStart=0, held;
if(legacy){
 $('motor').href=location.pathname;$('motor').textContent=ui.ruby;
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
let frame = 0, gl = null, gpu = null, ready = false;
let quality=1, slowFrames=0;
const particles = [], bubbles = [], blades = [], fish = [];
let seed = 174;
function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
const range = (a,b) => a+(b-a)*random();
const clamp = (v,a=0,b=1) => Math.max(a,Math.min(b,v));
const vertex = 'attribute vec2 a; varying vec2 uv; void main(){ uv=a*.5+.5; gl_Position=vec4(a,0.,1.); }';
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
function shader(type,source) {
 const sh=gl.createShader(type); gl.shaderSource(sh,source); gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh;
}
function startGL(){
 try {
  gl=ocean.getContext('webgl',{alpha:false,antialias:false,powerPreference:'low-power'});
  if(!gl) return false;
  const program=gl.createProgram(), vs=shader(gl.VERTEX_SHADER,vertex), fs=shader(gl.FRAGMENT_SHADER,legacy?legacyFragment:shaderSource);
  gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
  gl.deleteShader(vs);gl.deleteShader(fs);gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(program,'a');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  {
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,legacy?image:palette);
  if(!legacy){
   gl.uniform1i(gl.getUniformLocation(program,'lightMap'),0);
   waves=spectrum(period);step=-1;prepareWaves();
   pair=[2,3].map(unit=>{
    gl.activeTexture(gl.TEXTURE0+unit);
    const field=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,field);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,waves.size,waves.size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    return field;
   });
   gl.activeTexture(gl.TEXTURE0);
  }
  }
  if(experiment){
   gl.activeTexture(gl.TEXTURE4);wakeTexture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,wakeTexture);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,128,128,255]));
   gl.uniform1i(gl.getUniformLocation(program,'wakeField'),4);
  }
  gpu=Object.fromEntries(['size','par','t','d','blend','currentField','nextField','rayTransmission','wakeGain'].map(n=>[n,gl.getUniformLocation(program,n)]));
  ocean.hidden=false;fallback.hidden=true;$('engine').textContent=legacy?'V1 · GPU':'Rubi · GPU';
  return true;
 } catch(err){ console.warn('Renderização Canvas 2D:',err.message);gpu=null;return false; }
}
function useFallback(){ stopWorker();gpu=null;ocean.hidden=true;fallback.hidden=false;$('engine').textContent=legacy?'V1 · leve':'Rubi · leve';lightReady=false;lightStart=time;held=null; }
ocean.addEventListener('webglcontextlost',e=>{e.preventDefault();useFallback();draw();});
ocean.addEventListener('webglcontextrestored',()=>{if(ready&&!startGL())useFallback();resize();draw();});
function resize(){
 width=innerWidth;height=innerHeight;
 if(experiment){wake=createWake(width,height);wakeActive=false;}
 ratio=Math.min(devicePixelRatio||1,1.6,Math.sqrt(1800000/(width*height)));
 ratio=Math.max(.7,ratio);
 for(const c of [fallback,life]) {c.width=Math.round(width*ratio);c.height=Math.round(height*ratio);}
 const pixelBudget=width<700?740000:1720000;
 const waterRatio=legacy?ratio:quality*Math.min(1.5,devicePixelRatio||1,Math.sqrt(pixelBudget/(width*height)));
 ocean.width=Math.max(1,Math.round(width*waterRatio));
 ocean.height=Math.max(1,Math.round(height*waterRatio));
 ctx.setTransform(ratio,0,0,ratio,0,0);cpu.setTransform(ratio,0,0,ratio,0,0);
 if(gpu)gl.viewport(0,0,ocean.width,ocean.height);
 desiredDepth=readDepth();draw();
}
function readDepth(){const progress=clamp(scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight));return regionDepth ? regionDepth+(regionEnd-regionDepth)*progress : progress;}
function updateField(){
 const n=Math.floor(time*fps);
 if(n!==step){
  prefetch(n);
  for(let j=n===step+1&&step>=0?1:0;j<2;j++){
   const slot=(n+j)%2;
   gl.activeTexture(gl.TEXTURE2+slot);
   gl.bindTexture(gl.TEXTURE_2D,pair[slot]);
   const pixels=(period?null:buffer.get(n+j)) || new Uint8Array(waves.field((n+j)/fps));
   fieldFrames[slot]=pixels;
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,waves.size,waves.size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   gl.generateMipmap(gl.TEXTURE_2D);
  }
  gl.uniform1i(gpu.currentField,2+n%2);
  gl.uniform1i(gpu.nextField,3-n%2);
  step=n;
 }
 gl.uniform1f(gpu.blend,time*fps-n);

}
function renderWater(){
 if(!ready || (!legacy&&!surfaceImage.naturalWidth))return;
 if(gpu){
  if(!legacy){
   updateField();
   gl.uniform3fv(gpu.rayTransmission,spectralRay(52*depth*depth));
   if(experiment){
    gl.uniform1f(gpu.wakeGain,wakeActive?1:0);
    if(wakeActive){gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,wakeTexture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,wake.W,wake.H,0,gl.RGBA,gl.UNSIGNED_BYTE,wake.tex);}
   }
  }
  gl.uniform2f(gpu.size,width,height);gl.uniform2f(gpu.par,cameraX,cameraY);
  gl.uniform1f(gpu.t,time);gl.uniform1f(gpu.d,depth);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return;
 }
 if(!legacy){drawLight();if(experiment&&wakeActive)wake.canvas(cpu,depth);return;}
 // Deslocamento de faixas com sobreposição, para preservar a textura no fallback.
 cpu.fillStyle='#250611';cpu.fillRect(0,0,width,height);
 const scale=Math.max(width/image.width,height/image.height)*1.06;
 const iw=image.width*scale,ih=image.height*scale;
 const x=(width-iw)/2+cameraX*width*.012,y=(height-ih)/2-depth*height*.31;
 const step=Math.max(3,Math.round(height/110));
 for(let py=0;py<height;py+=step){
  const sampleY=clamp((py-y)/scale,0,image.height-1);
  const available=Math.max(1,Math.min((step+1.25)/scale,image.height-sampleY));
  const sway=Math.sin(py*.035+time*1.1)*width*.009*Math.exp(-py/height*4.8)+Math.sin(py*.017-time*.7)*width*.002;
  cpu.drawImage(image,0,sampleY,image.width,available,x+sway,py,iw,step+1.25);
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
for(const center of [.025,.115,.89,.975]) for(let i=0;i<12;i++){
 blades.push({x:center+range(-.035,.035),h:range(.08,.31),w:range(.003,.011),lean:range(-.11,.11),phase:range(0,6.28),color:random(),base:range(.97,1.05)});
}
for(let i=0;i<19;i++)fish.push({x:range(-.12,.13),y:range(-.12,.12),s:range(.008,.018),p:range(0,6.28)});
function renderParticles(){
 for(const p of particles){
  const x=((p.x+Math.sin(time*.21+p.phase)*.025*p.z+cameraX*.018*p.z+1)%1)*width;
  const y=((p.y-time*p.v*.4+2*Math.ceil(time*.01))%1+1)%1*height;
  const r=Math.max(.28,p.z*1.4);
  ctx.fillStyle=depth>.62?'rgba(124,196,207,'+(.12+p.z*.27)+')':'rgba(184,230,223,'+(.045+p.z*.20)+')';
  ctx.beginPath();ctx.ellipse(x,y,r,r*.74,0,0,Math.PI*2);ctx.fill();
 }
}
function renderFish(){
 const track=(time*.017+.18)%1.38-.19;
 const schoolY=.40+.06*Math.sin(time*.15);
 const alpha=.21*(1-depth*.96);
 for(const f of fish){
  const x=(track+f.x+.012*Math.sin(time*.65+f.p))*width;
  const y=(schoolY+f.y*.45+.018*Math.sin(time*.42+f.p))*height;
  const s=f.s*Math.min(width,height);
  ctx.save();ctx.translate(x,y);ctx.rotate(.035*Math.sin(time*.55+f.p));
  ctx.fillStyle='rgba(0,13,23,'+alpha+')';
  ctx.beginPath();ctx.moveTo(s,0);ctx.bezierCurveTo(s*.42,-s*.37,-s*.52,-s*.31,-s*.76,0);
  ctx.bezierCurveTo(-s*.46,s*.26,s*.46,s*.32,s,0);ctx.fill();
  const tail=Math.sin(time*5.5+f.p)*s*.13;
  ctx.beginPath();ctx.moveTo(-s*.66,0);ctx.lineTo(-s*1.25,-s*.32+tail);ctx.lineTo(-s*1.11,0);ctx.lineTo(-s*1.25,s*.32+tail);ctx.closePath();ctx.fill();ctx.restore();
 }
}
function renderPlants(){
 const vis=Math.pow(1-depth,1.7);
 for(const b of blades){
  const x=b.x*width,y=b.base*height,h=b.h*height,w=b.w*Math.min(width,height);
  const sway=(b.lean+Math.sin(time*.65+b.phase)*.034+Math.sin(time*.31+b.phase)*.022+cameraX*.008)*width;
  const tx=x+sway,ty=y-h;
  const g=ctx.createLinearGradient(x,y,tx,ty);
  g.addColorStop(0,'rgba(1,12,16,'+(.89*vis)+')');
  g.addColorStop(.6,'rgba(3,'+Math.round(31+b.color*16)+',33,'+(.88*vis)+')');
  g.addColorStop(1,'rgba(8,'+Math.round(60+b.color*15)+',51,'+(.75*vis)+')');
  ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x-w*.46,y);
  ctx.bezierCurveTo(x-w+sway*.41,y-h*.34,tx-w*1.05,ty+h*.24,tx,ty);
  ctx.bezierCurveTo(tx+w*.64,ty+h*.35,x+w+sway*.34,y-h*.33,x+w*.46,y);
  ctx.closePath();ctx.fill();
  ctx.strokeStyle='rgba(47,110,95,'+(.15*vis)+')';ctx.lineWidth=.65;
  ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+sway*.35,y-h*.31,tx,ty+h*.28,tx,ty);ctx.stroke();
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
 const view=viewState(),cam=cameraDepth(depth,time);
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
function drawWorldBubbles(dt){
 const view=viewState(),cam=cameraDepth(depth,time),visible=[];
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

function draw(dt=0){
 if(!ready)return;
 if(experiment&&wake){wakeActive=wake.step(dt);refractContent(wakeActive?wake:null,width,height,depth);}
 renderWater();
 drawSeabed({width,height,time,depth,fields:gpu&&!legacy&&fieldFrames.every(Boolean)?[fieldFrames[step%2],fieldFrames[1-step%2]]:null,blend:time*fps-step});
 ctx.clearRect(0,0,width,height);
 if(legacy){renderParticles();renderBubbles(dt);}
 else {ctx.save();ctx.globalAlpha=depth>0?1:exposureAt(time);const view=viewState();drawPlankton(dt);drawMarineSnow(ctx,view,dt);drawAbyssalPulse(ctx,view,dt);drawWorldBubbles(dt);ctx.restore();}
 $('depth').textContent=Math.round(5+depth*195)+' m';
}
function tick(now){
 const elapsed=Math.max(0,(now-last)/1000),dt=Math.min(.08,elapsed);last=now;
 if(gpu&&!legacy&&!paused){slowFrames=elapsed>.04?slowFrames+1:Math.max(0,slowFrames-2);
  if(slowFrames>35&&quality>.73){quality*=.83;slowFrames=0;resize();}
 }
 if(!ready){frame=requestAnimationFrame(tick);return;}
 if(!paused){time+=dt;depth+=(desiredDepth-depth)*Math.min(1,dt*4);cameraX+=(pointerX-cameraX)*dt*.8;cameraY+=(pointerY-cameraY)*dt*.8;draw(dt);}
 else if(Math.abs(depth-desiredDepth)>.001){depth=desiredDepth;draw();}
 frame=requestAnimationFrame(tick);
}
function syncPause(value){
 paused=value;$('pause').textContent=paused?ui.resume:ui.pause;$('pause').setAttribute('aria-pressed',String(paused));
}
$('pause').addEventListener('click',()=>syncPause(!paused));
$('hud').addEventListener('click',()=>{
 const hidden=document.body.classList.toggle('hud-hidden');
 $('hud').setAttribute('aria-pressed',String(hidden));
 $('hud').textContent=hidden?ui.show:ui.hide;
});
$('surface').addEventListener('click',()=>scrollTo({top:0,behavior:paused?'instant':'smooth'}));
reduced.addEventListener('change',e=>syncPause(e.matches));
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
 try {
  if(legacy)await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src='water.webp';});
  else {
   surfaceImage.src='open-water.webp';
   await surfaceImage.decode();
   if(!forceLight){
    palette.src='irradiance.png';
    const [res]=await Promise.all([fetch('water.frag'),palette.decode()]);
    if(!res.ok)throw new Error('Shader não carregado');
    shaderSource=(experiment?'#define CURSOR_WAKE\n':'')+await res.text();
   }
  }
  ready=true;time=0;depth=readDepth();
  if(forceLight||!startGL())useFallback();
 } catch(err){console.warn(err.message);ready=true;useFallback();}
 resize();last=performance.now();
}
init();
syncPause(paused);resize();frame=requestAnimationFrame(tick);
