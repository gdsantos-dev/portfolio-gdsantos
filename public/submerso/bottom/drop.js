import {projectFall,impact,settled,end,smooth} from './descent.js';
import {current,wakeOfStone} from './flow.js';
import {drawLenses} from '../bubbles.js?v=75';

const {sin,cos,exp}=Math;

function shadow(ctx,x,y,w,h,a){
 ctx.save();ctx.translate(x,y);ctx.scale(w,h);
 const g=ctx.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,'rgba(13,3,6,'+a+')');g.addColorStop(.49,'rgba(12,2,4,'+a*.73+')');g.addColorStop(1,'rgba(15,2,5,0)');
 ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore()
}
// Settle coarse grains first. Fines entrain in the displaced water and
// advect a short distance before returning to the same inclined bed.
function silt(ctx,size,t,energy){
 if(t<=0||t>=4)return;
 let seed=7289;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<93;i++){
  const q=rand(),fine=rand(),side=rand()<.5?-1:1;
  const age=t-.21*rand()-(i%6===0?.26:0),duration=.55+2.92*fine+.28*q;
  const drift=rand(),lift=rand(),plane=rand()-.5;
  if(age<=0||age>=duration)continue;
  const rise=1-exp(-age*(5.8-2*fine)),u=age/duration;
  const h=(.024+.28*fine+.16*lift)*rise*(1-u*u);
  const x=side*(.12+.19*q+rise*(.16+.64*drift))+.066*age*fine+.028*sin(6*age+i);
  ctx.globalAlpha=energy*(.51-.24*fine)*smooth(0,.069,age)*(1-smooth(.53,1,u));
  ctx.fillStyle=i%4?'#ad7864':'#754638';
  const r=size*(.003+.008*(1-fine)+.003*q);
  ctx.beginPath();ctx.ellipse(x*size,(.092*plane-h)*size,1.24*r,.83*r,side*.32,0,6.284);ctx.fill()
 }

}

// Keep this small canvas inside the same scrolling box as the bed.
// Clipping prevents its transparent margins from extending the document.
function layer(){
 const clip=document.createElement('div'),tile=document.createElement('canvas');
 clip.setAttribute('aria-hidden','true');
 Object.assign(clip.style,{position:'absolute',inset:'0',overflow:'hidden',pointerEvents:'none'});
 tile.id='orbita';
 Object.assign(tile.style,{position:'absolute',inset:'0 auto auto 0',filter:'brightness(.86)',willChange:'transform'});
 clip.append(tile);document.getElementById('life').before(clip);
 const ctx=tile.getContext('2d');
 return (x,y,w,h)=>{
  const d=Math.ceil(1.65*Math.min(123,.179*w,w/h<.85?.177*w:h*.142)),scale=Math.min(1.6,devicePixelRatio||1);
  const pixels=Math.round(2*d*scale);
  if(tile.width!==pixels||tile.height!==pixels){
   tile.width=tile.height=pixels;
   tile.style.width=tile.style.height=2*d+'px'
  }
  tile.style.transform='translate3d('+(x-d)+'px,'+(y-d)+'px,0)';
  ctx.setTransform(pixels/(2*d),0,0,pixels/(2*d),pixels/2,pixels/2);
  ctx.clearRect(-d,-d,d*2,d*2);
  return ctx
 }
}

// Sample the two existing wave maps at the footprint. No readback.
function flux(b,light){
 const {fields,blend,width:w,height:h}=light;
 if(!fields?.[0]||!fields[1])return .82;
 const aspect=w/h,u=Math.min(1,aspect/1.5),v=Math.min(1,1.5/aspect);
 const y=.96+(.5-(aspect<.85?.095:.075))*v;
 const x=((b.x/w-.5)*u+.21)/(y+.27);
 const col=((x-.36)*.41-.095)*128-.5,row=(.187+y*.029)*128-.5;
 const slope=a=>{
  let sum=0;
  for(let j=-1;j<=2;j++)for(let i=-1;i<=2;i++){
   const k=4*(((Math.floor(col)+i)&127)+128*((Math.floor(row)+j)&127));
   sum+=a[k]-128+.65*(a[k+1]-128)
  }
  return sum*.00404/16
 };
 return Math.max(.42,Math.min(1.42,.83+3.3*((1-blend)*slope(fields[0])+blend*slope(fields[1]))))
}

// Lowest opaque texels of the last five atlas poses on either slope.
function atlasSupport(t,slope){
 if(t<30)return .43;
 const points=slope===.05?[.43,.4077,.3889,.3492,.3136,.2905]:[.43,.4177,.4019,.3639,.3284,.2858];
 const phase=t<34?t-30:4+smooth(34,35.45,t),k=Math.min(4,Math.floor(phase));
 return points[k]+(points[k+1]-points[k])*(phase-k)
}

export function createDrop(redraw,lite,worker,assets){
 let mesh,lastFrame,atlas,active,clock=0,start,hiddenAt,timer;
 let remote=false,requested,request,local=false;
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const poster=new Image(),place=layer();
 let previousWidth,previousHeight,previousLength,painted;
 // The first complete renderer owns this take. No mid-fall upgrade.
 function prepareAtlas(){
  if(poster.src)return;
  poster.onload=()=>{
   if(mesh||atlas||remote&&lastFrame)return;
   remote=false;request=null;
   const c=document.createElement('canvas');c.width=c.height=224;
   atlas=c.getContext('2d');lastFrame?.image.close?.();lastFrame=null;redraw()
  };
  poster.src=new URL('mineral.webp',import.meta.url)
 }
 function lost(){
  remote=false;mesh=null;request=null;prepareAtlas();
  if(poster.complete&&poster.naturalWidth&&!atlas)poster.onload()
 }
 // Use the original main-thread renderer where OffscreenCanvas isn't usable.
 function localMesh(){
  remote=false;request=null;
  if(local||atlas)return;
  local=true;
  import('./ivory.js?v=90').then(({ivory})=>ivory(lost)).then(m=>{
   clearTimeout(timer);
   if(atlas||m.canvas.getContext('webgl2').isContextLost()){prepareAtlas();return}
   mesh=m;redraw()
  }).catch(()=>{clearTimeout(timer);prepareAtlas()})
 }
 function loaded(){
  // The model has arrived. Allow the GPU the same watchdog as the surface.
  if(!remote||lastFrame)return;
  clearTimeout(timer);
  timer=setTimeout(prepareAtlas,5000)
 }
 function receive(frame){
  if(!remote||atlas){frame.image.close();return}
  clearTimeout(timer);
  lastFrame?.image.close?.();
  lastFrame=frame;
  redraw()
 }
 function failed(){
  if(!remote)return;
  if(lastFrame)lost();else localMesh()
 }
 if(lite||motion.matches)prepareAtlas();
 else {
  timer=setTimeout(prepareAtlas,worker?5000:2500);
  if(worker&&typeof OffscreenCanvas==='function'&&OffscreenCanvas.prototype.transferToImageBitmap){
   remote=true;
   Promise.resolve(assets).then(files=>{
    if(!remote)return;
    if(!files){localMesh();return}
    worker.postMessage({type:'ivory',files,width:innerWidth,height:innerHeight,length:document.documentElement.scrollHeight})
   }).catch(failed)
  }else localMesh()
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
  active=null;request=null;
  if(document.hidden||(!mesh&&!atlas&&!lastFrame))return;
  const now=performance.now();
  // Prime the first offscreen pose before timing the visible descent.
  const elapsed=start==null?0:(now-start)*.001;
  clock=motion.matches?end:Math.min(end,Math.max(clock,elapsed));
  const t=Math.min(clock,settled),length=document.documentElement.scrollHeight;
  const b=projectFall(t,w,h,length),sy=scrollY;
  if(start==null)start=now;
  const visible=b.y>=sy-b.size&&b.y<=sy+h+b.size*3;
  const resized=w!==previousWidth||h!==previousHeight||length!==previousLength;
  previousLength=length;previousWidth=w;previousHeight=h;
  // A fixed virtual tracking path for the light. Scroll only crops the scene.
  const extent=Math.max(1,length-h),track=Math.min(extent,Math.max(0,b.y-.48*h));
  const screenY=b.y-track,depth=track/extent;
  if(remote&&!atlas){
   // Keep a low-rate pose outside the viewport for instant reversals.
   if(resized||(t!==lastFrame.t&&(visible||t-lastFrame.t>=.12||t===settled))||
      visible&&requested!==light&&!motion.matches){
    request={b,t,light,screenY,depth}
   }
  }
  if(mesh&&(visible||resized||!lastFrame||t-lastFrame.t>=.12||t===settled&&lastFrame.t!==t)){
   lastFrame=mesh.draw(b,t,{...light,screenY,depth})||lastFrame;
   if(lastFrame)lastFrame.t=t
  }
  const image=lastFrame;
  if(!image&&!atlas)return;
  const support=image?.low??atlasSupport(t,b.slope);
  const y=b.y-b.size*(support+b.lift);
  active={...b,clock,t,image:image?.image||poster,y:y-sy,worldY:y,contact:image?.contact||0,
   gap:b.bed-b.y+b.size*b.lift,ground:b.bed-sy,force:1-smooth(impact-.3,impact+.3,clock),
   visible,resized,energy:b.bed-b.y<b.size*1.5?flux(b,light):0};
 }
 function displace(point){
  if(!active?.visible||!active.force)return point;
  const {x,y,size,t,force}=active;
  const u=(point.x-x)/size,v=(point.y-y)/size;
  if(Math.abs(u)>1.7||v>1.3||v< -3)return point;
  const [a,b]=current(u,v,t);
  point.x+=size*a*force;point.y+=size*b*force;
  return point
 }
 function field(wake,cursor,width,height){
  return mesh&&active?.visible?wakeOfStone(active,wake,cursor,width,height):cursor
 }
 function packet(wake){
  const m={};
  if(request){
   const {b,t,light,screenY,depth}=request;
   m.pose={b,t,screenY,depth,blend:light.blend,step:light.step,bed:light.offset!=null};
   requested=light
  }
  if(remote&&active?.visible&&active.force&&active.p<=.58&&wake){
   const {x,y,t,size,force,p}=active;
   m.trail={x,y,t,size,force,p,W:wake.W,H:wake.H}
  }
  return m
 }
 function paint(life,view,surface){
  if(!active)return;
  const {t,size,image,gap,contact,clock,energy}=active;
  if(clock===end&&painted===image&&!active.resized&&!mesh)return;
  painted=clock===end?image:null;
  const ground=active.bed-active.worldY;
  const ctx=place(active.x,active.worldY,view.width,view.height);
  if(gap<size*1.5){
   const a=1-smooth(0,1.5,gap/size),near=1-smooth(0,.46,gap/size);
   ctx.save();ctx.translate(0,ground);ctx.transform(1,active.slope,0,1,0,0);
   shadow(ctx,size*(.15+.36*(1-a)),-size*.045,size*(.55+.23*(1-a)),size*.149,.64*a);
   shadow(ctx,contact*size*.64,0,size*.38,size*.058,.91*near);
   // Short diffuse return along the lit lip, clipped to the projected footprint.
   ctx.save();ctx.translate(-size*.14,size*.048);ctx.scale(size*.49,size*.087);
   const g=ctx.createRadialGradient(0,0,0,0,0,1);
   g.addColorStop(0,'rgba(206,147,110,.34)');g.addColorStop(1,'rgba(149,96,79,0)');
   ctx.globalAlpha=near*energy;ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
   ctx.restore()
  }
  const air=[];
  if(clock<impact&&surface.naturalWidth){
   for(let i=0;i<13;i++){
    const birth=.47+i*.41+(i%3)*.103,age=t-birth;
    if(age<=0||age>2.25)continue;
    const phase=i*7.69+age*3;
    const a=projectFall(birth,view.width,view.height,document.documentElement.scrollHeight);
    const bubbleY=a.y-scrollY-size*(.64+age*(.26+.045*cos(i)));
    if(bubbleY < -size*.12 || bubbleY>view.height+size*.12)continue;
    air.push({x:a.x+size*(.39*sin(i*13.4)+.068*sin(phase)+age*.046),
     y:bubbleY,tilt:.19*sin(phase),
     phase,r:size*(.016+.019*(.5+.5*sin(i*8.3))),flat:.93+.057*cos(phase),
     alpha:.96*smooth(0,.17,age)*(1-smooth(.77,2.25,age)),distance:i})
   }
   if(air.length)drawLenses(life,air,view,surface)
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
   ctx.drawImage(atlas.canvas,-size*.7,-size*.7,size*1.4,size*1.4);
  }else ctx.drawImage(image,-size*.7,-size*.7,size*1.4,size*1.4);
  ctx.save();ctx.translate(0,ground);ctx.transform(1,active.slope,0,1,0,0);
  silt(ctx,size,clock-impact,energy);
  ctx.restore()
 }
 return {update,displace,field,paint,packet,failed,loaded,receive,needsLight:()=>!!(active?.visible&&mesh)}
}
