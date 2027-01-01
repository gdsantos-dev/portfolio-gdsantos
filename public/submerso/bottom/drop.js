import {projectFall,impact,settled,end,smooth} from './descent.js';
import {ivory} from './ivory.js';
import {drawLenses} from '../bubbles.js?v=75';

const {sin,cos,exp}=Math;

const eddies=Array.from({length:6},(_,i)=>({side:i%2?1:-1,lag:.19+i*.31}));
function current(x,y,age){
 let u=.34*x*exp(-2.3*(x*x+y*y)),v=.21*exp(-3*(x*x+y*y));
 if(y>=0)return [u,v];
 for(const e of eddies){
  const dx=x-e.side*(.39+.11*e.lag+.08*sin(age*2-e.lag));
  const dy=y+e.lag+.08*cos(age-e.lag*3);
  const k=smooth(0,.24,-y)*e.side*.7*exp(-.91*e.lag-(dx*dx+dy*dy)*5);
  u-=dy*k;v+=dx*k
 }
 return [u,v]
}
function shadow(ctx,x,y,w,h,a){
 ctx.save();ctx.translate(x,y);ctx.scale(w,h);
 const g=ctx.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,'rgba(13,3,6,'+a+')');g.addColorStop(.49,'rgba(12,2,4,'+a*.73+')');g.addColorStop(1,'rgba(15,2,5,0)');
 ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore()
}
function silt(ctx,x,y,size,t){
 if(t<=0||t>=4)return;
 const advance=1-exp(-1.8*t);
 ctx.save();
 for(let i=1;i<=74;i++){
  const v=.5+.5*sin(i*37.1),u=sin(i*12.25);
  const life=smooth(0,.17,t)*(1-smooth(.32+v,2.2+v*1.8,t));
  const dx=u*size*(.26+advance*(.41+v))+.06*size*t;
  const dy=size*(.05*cos(4*i)-advance*(.09+.31*v)+.028*t*t);
  ctx.globalAlpha=life*(i<14?.064:.23)*(.62+.38*v);
  ctx.fillStyle=i%3?'#be9279':'#a3796b';
  const r=i<14?size*(.028+.09*advance):.43+v*.69;
  ctx.beginPath();ctx.ellipse(x+dx,y+dy,r*1.36,r*.61,u*.18,0,6.284);ctx.fill()
 }
 ctx.restore()
}

export function createDrop(redraw,lite){
 let mesh,lastFrame,atlas,tex,active,clock=0,start,hiddenAt,timer;
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const poster=new Image();
 // The first complete renderer owns this take. No mid-fall upgrade.
 function prepareAtlas(){
  if(poster.src)return;
  poster.onload=()=>{
   if(mesh||atlas)return;
   const c=document.createElement('canvas');c.width=c.height=224;
   atlas=c.getContext('2d');lastFrame=null;redraw()
  };
  poster.src=new URL('mineral.webp',import.meta.url)
 }
 function lost(){
  mesh=null;prepareAtlas();
  if(poster.complete&&poster.naturalWidth&&!atlas)poster.onload()
 }
 if(lite||motion.matches)prepareAtlas();
 else {
  timer=setTimeout(prepareAtlas,2500);
  ivory(lost).then(m=>{
   clearTimeout(timer);
   if(atlas||m.canvas.getContext('webgl2').isContextLost()){prepareAtlas();return}
   mesh=m;redraw()
  }).catch(()=>{clearTimeout(timer);prepareAtlas()})
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden)hiddenAt=performance.now();
  else if(hiddenAt!=null){
   if(start!=null)start+=performance.now()-hiddenAt;
   hiddenAt=null
  }
 });
 motion.addEventListener('change',()=>{if(motion.matches)clock=end;redraw()});
 function update(w,h,light){
  active=null;
  if(document.hidden||(!mesh&&!atlas&&!lastFrame))return;
  const now=performance.now();
  // Prime the first offscreen pose before timing the visible descent.
  const elapsed=start==null?0:(now-start)*.001;
  clock=motion.matches?end:Math.min(end,Math.max(clock,elapsed));
  const t=Math.min(clock,settled),b=projectFall(t,w,h,document.documentElement.scrollHeight);
  const size=b.size,x=b.x,y=b.y-scrollY;
  if(start==null){
   if(mesh)lastFrame=mesh.draw(b,t,light);
   start=performance.now()
  }
  if(y < -size || y>h+size*3)return;
  if(mesh)lastFrame=mesh.draw(b,t,light)??lastFrame;
  const image=lastFrame;
  if(!image&&!atlas)return;
  const support=image?.low??(.43-.146*smooth(30,35.38,t));
  active={...b,clock,t,image:image?.image||poster,x,y:y-size*(support+b.lift),contact:image?.contact||0,
   gap:b.bed-b.y+size*b.lift,ground:b.bed-scrollY,force:1-smooth(impact-.3,impact+.3,clock)};
 }
 function displace(point){
  if(!active||!active.force)return point;
  const {x,y,size,t,force}=active;
  const u=(point.x-x)/size,v=(point.y-y)/size;
  if(Math.abs(u)>1.7||v>1.3||v< -3)return point;
  const [a,b]=current(u,v,t);
  point.x+=size*a*force;point.y+=size*b*force;
  return point
 }
 function field(wake,cursor,width,height){
  if(!active||!active.force||!mesh||!wake||active.p>.58)return cursor;
  const {x,y,t,size,force}=active,{W,H}=wake;
  if(!tex||tex.length!==wake.tex.length)tex=new Uint8Array(wake.tex.length);
  if(cursor){
   tex.set(cursor.tex);
   for(let i=3;i<tex.length;i+=4)tex[i]=128;
  }else tex.fill(128);
  const k=(1-smooth(.42,.58,active.p))*force*Math.min(160,85000/Math.min(width,height));
  for(let j=Math.max(0,Math.floor((y-3*size)*H/height));j<Math.min(H,(y+size)*H/height);j++)
   for(let i=Math.max(0,Math.floor((x-1.7*size)*W/width));i<Math.min(W,(x+1.7*size)*W/width);i++){
     const [u,v]=current(((i+.5)*width/W-x)/size,((j+.5)*height/H-y)/size,t),p=(j*W+i)*4;
     // B/A carry refraction only. Cursor R/G remain untouched.
     tex[p+2]=128-Math.round(k*u);tex[p+3]=128-Math.round(k*v)
   }
  return {W,H,tex}
 }
 function paint(ctx,view,surface){
  if(!active)return;
  const {x,y,t,size,image,ground,gap,contact,clock}=active;
  ctx.save();
  if(gap<size*1.5){
    const a=1-smooth(0,1.5,gap/size);
    ctx.save();ctx.translate(x,ground);ctx.transform(1,active.slope,0,1,0,0);
    shadow(ctx,size*(.133+.36*(1-a)),-size*.037,size*(.61+.23*(1-a)),size*.163,.72*a);
    shadow(ctx,contact*size,0,size*.40,size*.063,.93*a*a);ctx.restore()
  }
  const air=[];
  if(clock<impact&&surface.naturalWidth){
   for(let i=0;i<13;i++){
    const birth=.47+i*.41+(i%3)*.103,age=t-birth;
    if(age<=0||age>2.25)continue;
    const phase=i*7.69+age*3;
    const a=projectFall(birth,view.width,view.height,document.documentElement.scrollHeight);
    air.push({x:a.x+size*(.39*sin(i*13.4)+.068*sin(phase)+age*.046),
     y:a.y-scrollY-size*(.64+age*(.26+.045*cos(i))),tilt:.19*sin(phase),
     phase,r:size*(.016+.019*(.5+.5*sin(i*8.3))),flat:.93+.057*cos(phase),
     alpha:.96*smooth(0,.17,age)*(1-smooth(.77,2.25,age)),distance:i})
   }
   drawLenses(ctx,air,view,surface)
  }
  if(image===poster){
   // The lightweight atlas contains real views of the same mesh.
   const phase=t<=34?t:34+smooth(34,35.45,t);
   const k=Math.floor(phase),a=phase-k;
   // Blend premultiplied poses on an isolated tile. The opaque core stays solid.
   const tile=(i,weight)=>{
    atlas.globalAlpha=weight;
    atlas.drawImage(image,i%6*224,Math.floor(i/6)*224,224,224,0,0,224,224)
   };
   atlas.clearRect(0,0,224,224);atlas.globalCompositeOperation='lighter';
   tile(k,1-a);if(a>0)tile(k+1,a);
   ctx.drawImage(atlas.canvas,x-size*.7,y-size*.7,size*1.4,size*1.4);
  }else ctx.drawImage(image,x-size*.7,y-size*.7,size*1.4,size*1.4);
  silt(ctx,x,ground,size,clock-impact);
  ctx.restore()
 }
 return {update,displace,field,paint,needsLight:()=>!!(active&&mesh)}
}
