import {cameraDepth,project} from './marine.js';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ease=(a,b,x)=>{const n=clamp((x-a)/(b-a));return n*n*(3-2*n)};
const TAU=2*Math.PI;
let seed=8157;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const rand=(a,b)=>a+(b-a)*random();
const fish=new Image();fish.src='creatures/fish.webp';
const schools=[
 {direction:1,y:-7.65,z:9.2,phase:.16,span:3.4,count:28},
 {direction:-1,y:-8.7,z:15.8,phase:.72,span:5.7,count:30},
 {direction:1,y:-12.4,z:23,phase:.42,span:5.5,count:23}
].map(s=>({...s,members:Array.from({length:s.count},(_,i)=>{
 const theta=rand(0,TAU),r=Math.sqrt(random());
 return {x:Math.cos(theta)*r*s.span,y:Math.sin(theta)*r*.72,z:rand(-2.4,2.3),length:rand(.24,.44),phase:rand(0,TAU)};
})}));
function renderFish(ctx,p,l,t,f,dir,alpha){
 const h=l*fish.naturalHeight/fish.naturalWidth;
 if(l<1.4)return;
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(dir,1);ctx.rotate(.045*Math.sin(t*.72+f.phase));ctx.globalAlpha*=alpha;
 const count=12,dx=l/count,sw=fish.naturalWidth/count;
 for(let i=0;i<count;i++){
  const u=(i+.5)/count,tail=(1-u)**2,dy=Math.sin(t*5.2+f.phase-u*4.8)*h*.18*tail;
  ctx.drawImage(fish,i*sw,0,Math.min(sw+1,fish.naturalWidth-i*sw),fish.naturalHeight,-l/2+i*dx,-h/2+dy,dx+.65,h);
 }
 ctx.restore();
}
function drawSchool(ctx,v,density=1){
 if(!fish.complete||!fish.naturalWidth)return;
 const {time:t,width:w,height:h,depth:d}=v,cam=cameraDepth(d,t),visible=[];
 for(let j=0;j<schools.length;j++){
  const s=schools[j],p0=((t*.021+s.phase)%1.36)-.18;
  const center=(p0*2-1)*s.z*1.35*s.direction;
  for(const f of s.members.slice(0,Math.floor(s.count*density))){
   const x=center+f.x+.25*Math.sin(t*.55+f.phase),
     y=s.y+f.y+.14*Math.sin(t*.46+f.phase),
     z=s.z+f.z+.34*Math.sin(t*.26+f.phase);
   const p=project(x,y,z,v);
   if(!p||p.x<-30||p.x>w+30||p.y<0||p.y>h+30)continue;
   const alpha=ease(h*.44,h*.59,p.y)*(1-ease(9,17,cam))*Math.exp(-p.distance*.036)*.72;
   if(alpha>.025)visible.push({p,f,direction:s.direction,alpha});
  }
 }
 visible.sort((a,b)=>b.p.distance-a.p.distance);
 for(const {p,f,direction,alpha} of visible)renderFish(ctx,p,f.length*p.unit,t,f,direction,alpha);
}
function drawRay(ctx,v){
 const {width:w,height:h,time:t,depth:d}=v;
 const cam=cameraDepth(d,t),z=12.2+1.5*Math.sin(t*.08);
 const x0=w*(.5+.42*Math.sin(t*.07-.74));
 const x=(x0/w-.5)*z*1.7*w/h;
 const y=-7.7+.3*Math.sin(t*.31);
 const p=project(x,y,z,v);
 if(!p)return;
 const a=ease(h*.45,h*.58,p.y)*(1-ease(9,17,cam))*Math.exp(-p.distance*.037)*(.48+.14*Math.sin(t*.08));
 if(a<.014)return;
 const r=clamp(p.unit*1.1,19,94),flap=Math.sin(t*1.05)*.34,bend=Math.cos(t*.54)*.11;
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-.18+bend);ctx.scale(r,r*.62);ctx.globalAlpha*=a;
 const g=ctx.createLinearGradient(-1,-.5,1,.66);
 g.addColorStop(0,'#743039');g.addColorStop(.27,'#421522');g.addColorStop(.61,'#260916');g.addColorStop(1,'#14040d');
 ctx.fillStyle=g;
 ctx.beginPath();ctx.moveTo(.1,-.15);
 ctx.bezierCurveTo(.48,-.39,.96,-.6-flap,1.48,-.43-flap*1.3);
 ctx.bezierCurveTo(1.08,-.13,.77,.34,.3,.48);
 ctx.bezierCurveTo(.14,.59,.03,.58,-.04,.5);
 ctx.bezierCurveTo(-.34,.41,-1.01,.08,-1.48,-.43+flap*1.3);
 ctx.bezierCurveTo(-.94,-.61+flap,-.48,-.37,-.1,-.15);
 ctx.bezierCurveTo(-.13,-.36,-.09,-.47,-.04,-.44);
 ctx.quadraticCurveTo(0,-.28,.04,-.44);ctx.bezierCurveTo(.11,-.48,.15,-.29,.1,-.15);
 ctx.closePath();ctx.fill();
 ctx.strokeStyle='rgba(20,4,13,.86)';ctx.lineWidth=.026;ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(0,.45);ctx.quadraticCurveTo(.12,.98,.23+Math.sin(t*.6)*.15,1.6);ctx.stroke();
 ctx.restore();
}
const jellies=[
 {x:-2.9,y:-22,z:9,r:.39,phase:1.4},{x:4.5,y:-27,z:14,r:.43,phase:3.2},
 {x:-3.5,y:-42,z:11,r:.54,phase:4.8},{x:4.9,y:-45,z:18,r:.7,phase:2.5},
 {x:-2.1,y:-58,z:8,r:.39,phase:6.0},{x:3.8,y:-62,z:15,r:.52,phase:1.6}
];
function drawJelly(ctx,p,r,t,phase,a){
 if(r<5)return;
 const pulse=.5-.5*Math.sin(t*.84+phase),bell=1-pulse*.16;
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(.09*Math.sin(t*.32+phase));ctx.scale(r,r);ctx.globalAlpha*=a;
 const halo=ctx.createRadialGradient(0,-.3,.04,0,-.28,1.45);
 halo.addColorStop(0,'rgba(224,110,106,.12)');halo.addColorStop(.45,'rgba(130,35,58,.07)');halo.addColorStop(1,'rgba(82,12,34,0)');
 ctx.fillStyle=halo;ctx.fillRect(-1.5,-1.8,3,3);
 const body=ctx.createLinearGradient(0,-1,0,.3);
 body.addColorStop(0,'rgba(245,157,125,.44)');body.addColorStop(.26,'rgba(184,70,82,.22)');body.addColorStop(.62,'rgba(125,29,50,.10)');body.addColorStop(1,'rgba(223,94,86,.26)');
 ctx.fillStyle=body;ctx.beginPath();ctx.moveTo(-bell,.02);
 ctx.bezierCurveTo(-bell*.88,-.5,-.69,-.94-pulse*.09,0,-.97-pulse*.09);
 ctx.bezierCurveTo(.66,-.94-pulse*.09,bell*.89,-.48,bell,.02);
 ctx.bezierCurveTo(bell*.5,.22,-bell*.51,.22,-bell,.02);ctx.fill();
 ctx.strokeStyle='rgba(221,116,98,.21)';ctx.lineWidth=.045;
 ctx.beginPath();ctx.moveTo(-bell,.02);ctx.quadraticCurveTo(0,.27,bell,.02);ctx.stroke();
 for(let i=0;i<9;i++){
  const u=(i-4)/4,b=.24+Math.abs(u)*.62,len=1.03+(.48+.45*Math.sin(i*2.2))+pulse*.21;
  ctx.beginPath();ctx.moveTo(u*b,.1);
  for(let k=1;k<=18;k++){
   const s=k/18,drift=Math.sin(s*6-t*.77+i*.61+phase)*s*.18+Math.sin(t*.38+phase)*s*.26;
   ctx.lineTo(u*b*(1-s*.4)+drift,.1+s*len);
  }
  ctx.strokeStyle='rgba(202,86,85,'+(.15+.08*Math.sin(i*2.7)**2)+')';ctx.lineWidth=.019;ctx.stroke();
 }
 ctx.restore();
}
function drawDeep(ctx,v){
 const {time:t,width:w,height:h,depth:d}=v,cam=cameraDepth(d,t);
 const list=[];
 for(const j of jellies){
  const x=j.x+.42*Math.sin(t*.19+j.phase),y=j.y+.32*Math.sin(t*.24+j.phase),z=j.z+.5*Math.sin(t*.14+j.phase);
  const p=project(x,y,z,v);
  if(!p||p.x<-45||p.x>w+45||p.y<0||p.y>h+25)continue;
  const a=ease(12,23,cam)*ease(h*.18,h*.34,p.y)*Math.exp(-p.distance*.05)*.8;
  if(a>.015)list.push({p,r:clamp(j.r*p.unit,4,41),a,phase:j.phase});
 }
 list.sort((a,b)=>b.p.distance-a.p.distance);
 for(const {p,r,a,phase} of list)drawJelly(ctx,p,r,t,phase,a);
}
export function drawFauna(ctx,view){
 // Todos os organismos pertencem a um único volume. A câmera e a
 // atenuação por distância/profundidade definem o que fica visível.
 drawSchool(ctx,view,.72);
 drawRay(ctx,view);
 drawDeep(ctx,view);
}
