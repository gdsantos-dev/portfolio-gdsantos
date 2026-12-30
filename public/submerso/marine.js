// Coordenadas compartilhadas com a câmera do shader. Y=0 é o nível do mar.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const fade=(a,b,v)=>{const x=clamp((v-a)/(b-a));return x*x*(3-2*x);};
export function cameraDepth(d,t=0){return 3.5+52*d*d-Math.sin(t*.52)*.09;}
export function project(x,y,z,view){
 const {width:w,height:h,depth:d,time:t,cameraX:cx,cameraY:cy}=view;
 const dz=z-cy*.45;
 if(dz<.55 || y>=-.8)return null;
 const aspect=w/h;
 return {x:w*(.5+(x-cx*.65)/(dz*1.7*aspect)),
         y:h*(.5-((y+cameraDepth(d,t))/dz-.015-cy*.05)/1.56),
         unit:h/(dz*1.56),distance:Math.hypot(x-cx*.65,y+cameraDepth(d,t),dz)};
}
const fishImage=new Image();
fishImage.src='creatures/fish.webp';
const loaded=im=>im.complete&&im.naturalWidth>0;
let seed=195;
const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const rnd=(a,b)=>a+(b-a)*random();
const schools=[{z:8.5,y:-7.1,dir:1,phase:0},{z:13.3,y:-8.8,dir:-1,phase:14.0}];
const shoals=schools.map(s=>({ ...s, members:Array.from({length:5},(_,i)=>({
 x:rnd(-2.1,2.1),y:rnd(-.74,.74),z:rnd(-1.5,1.8),length:rnd(.24,.41),phase:rnd(0,Math.PI*2),i
}))}));

function drawFish(ctx,im,p,length,t,phase,dir,alpha){
 const hh=length*im.naturalHeight/im.naturalWidth;
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(dir,1);ctx.globalAlpha*=alpha;
 ctx.rotate(.035*Math.sin(t*.8+phase));
 const count=12, unit=im.naturalWidth/count, dx=length/count;
 // A cabeça permanece estável; a deformação cresce em direção à cauda.
 const tailBeat=Math.sin(t*5.1+phase);
 for(let k=0;k<count;k++){
  const u=(k+.5)/count, bend=Math.pow(1-u,2);
  const dy=Math.sin(t*4.8+phase-u*3.2)*bend*hh*.18;
  const shift=tailBeat*bend*length*.04;
  const sw=Math.min(unit+1,im.naturalWidth-k*unit);
  ctx.drawImage(im,k*unit,0,sw,im.naturalHeight,-length/2+k*dx+shift,-hh/2+dy,dx+1,hh);
 }
 ctx.restore();
}
export function drawMarine(ctx,view){
 const {width:w,height:h,depth:d,time:t}=view;
 const cam=cameraDepth(d,t);
 if(loaded(fishImage)){
  const visible=[];
  for(const school of shoals){
   const u=((t*.035+school.phase*.012)%1.32)-.16;
   const center=(u*2-1)*13*school.dir+school.dir*9.8;
   for(const f of school.members){
    const wx=center+f.x+.15*Math.sin(t*.8+f.phase),wy=school.y+f.y+.1*Math.sin(t*.6+f.phase);
    const z=school.z+f.z+.22*Math.sin(t*.13+f.phase);
    const p=project(wx,wy,z,view);
    if(!p||p.x< -100||p.x>w+100||p.y<0||p.y>h+30)continue;
    // Restringe o cardume ao volume visível, nunca à faixa da superfície.
    const belowSurface=fade(h*.43,h*.55,p.y);
    const alpha=belowSurface*fade(17,7,cam)*Math.exp(-p.distance*.055)*.43;
    if(alpha>.025)visible.push({p,f,dir:school.dir,alpha});
   }
  }
  visible.sort((a,b)=>b.p.distance-a.p.distance);
  for(const {p,f,dir,alpha} of visible)drawFish(ctx,fishImage,p,f.length*p.unit,t,f.phase,dir,alpha);
 }
}
