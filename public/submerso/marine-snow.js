import {project,cameraDepth} from './marine.js';

// Atlas e sedimentação adaptados do estudo Neve Marinha do ORLIQ Tech Lab.
const atlas=new Image();

const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const v=clamp((x-a)/(b-a));return v*v*(3-2*v)};
let seed=7;
const rnd=()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296};
const range=(a,b)=>a+(b-a)*rnd();
const TAU=Math.PI*2;
function terminalVelocity(d,drho,shape){
 const mu=1.4e-3,rho=1027,g=9.81;
 let v=drho*g*d*d/(18*mu);
 for(let k=0;k<12;k++)v=.5*v+.5*drho*g*d*d/(18*mu*(1+.15*(rho*v*d/mu)**.687));
 return v/shape;
}
const norm=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n)};
const modes=Array.from({length:7},(_,i)=>{
 const k=norm([range(-1,1),range(-1,1),range(-1,1)]),b=[range(-1,1),range(-1,1),range(-1,1)];
 const a=norm([k[1]*b[2]-k[2]*b[1],k[2]*b[0]-k[0]*b[2],k[0]*b[1]-k[1]*b[0]]);
 const n=.22+i*.135,amp=.0036/(1+i*.55)**.8;
 return {k:k.map(x=>x*n),a:a.map(x=>x*amp),rate:range(.04,.12)*(rnd()<.5?-1:1),phase:range(0,TAU)};
});
let particles=[],aspect=0,limit=0;
function create(cam){
 const u=rnd(),fam=u<.56?0:u<.64?1:u<.71?2:3;
 let d=.0015*(1-rnd()*.985)**(-1/1.85);
 if(fam===1)d*=2.2;else if(fam===2)d=range(.0008,.0028);else if(fam===3)d*=.6;
 d=Math.min(d,.026);
 const drho=fam===2?range(14,34):15*(d/.0002)**(range(1.7,2.1)-3)*range(.7,1.35);
 const shape=fam===2?1.25:fam===1?range(1.5,2.2):range(1,1.4);
 const z=range(1.2,24),xLimit=z*aspect*.94+.4,yLimit=z*.91+.8;
 return {fam,d,z,x:range(-xLimit,xLimit),y:-cam+range(-yLimit,yLimit),w:terminalVelocity(d,drho,shape),
   tile:fam*4+(rnd()*4|0),ang:range(0,TAU),spin:range(-.09,.09),phase:range(0,TAU),shade:range(.72,1.1)};
}
export function drawMarineSnow(ctx,view,dt,onReady){
 const {width,height,depth,time}=view;
 if(depth>.005&&!atlas.src){atlas.onload=onReady;atlas.src='marine-snow-atlas.webp?v=ca2e858d47d9';}
 if(depth<=.065||!atlas.complete||!atlas.naturalWidth)return;
 // O mergulho muda apenas a visibilidade: o campo de partículas tem sua
 // própria referência, para que nenhuma delas seja arrastada pelo scroll.
 const fieldView={...view,depth:.5};
 const cam=cameraDepth(fieldView.depth,time),strength=smooth(.065,.29,depth),ratio=width/height;
 const target=width<700?320:520;
 if(target!==limit||Math.abs(ratio-aspect)>.1){
  aspect=ratio;limit=target;
  particles=Array.from({length:limit},()=>create(cam)).sort((a,b)=>b.z-a.z);
 }
 const step=Math.min(.08,Math.max(0,dt))*6;
 const translate=.006*(1+.35*Math.sin(time*.09)),direction=.25+.55*Math.sin(time*.021);
 const fluxX=Math.cos(direction)*translate,fluxZ=Math.sin(direction)*translate*.45;
 const priorAlpha=ctx.globalAlpha;
 for(const p of particles){
  let vx=0,vy=0,vz=0;
  for(const m of modes){
   const c=Math.cos(m.k[0]*p.x+m.k[1]*p.y+m.k[2]*p.z+m.rate*time+m.phase);
   vx+=m.a[0]*c;vy+=m.a[1]*c;vz+=m.a[2]*c;
  }
  p.x+=(vx+fluxX)*step;p.y+=(vy-p.w)*step;p.z+=(vz+fluxZ)*step;
  p.ang+=(p.spin+vx*4)*step*(p.fam===2?.4:1);
  // Reciclagem além do campo visível, sem nascimento repentino no quadro.
  if(p.z<1.2)p.z+=22.8;else if(p.z>24)p.z-=22.8;
  const xLimit=p.z*aspect*.94+.4,yLimit=p.z*.91+.8;
  if(p.x>xLimit)p.x-=2*xLimit;else if(p.x<-xLimit)p.x+=2*xLimit;
  const y=p.y+cam;
  p.y=-cam+((y+yLimit)%(2*yLimit)+2*yLimit)%(2*yLimit)-yLimit;
  const q=project(p.x,p.y,p.z,fieldView);
  if(!q||q.x<0||q.x>width||q.y<0||q.y>height)continue;
  const edge=smooth(0,22,Math.min(q.x,width-q.x,q.y,height-q.y));
  const below=smooth(.8,2.4,-p.y);
  const shaft=.56+.44*Math.exp(-Math.pow((q.x/width-.31)*2.35,2));
  const alpha=priorAlpha*strength*edge*below*Math.exp(-q.distance*.043)*(.48+.47*shaft)*p.shade*(1-.24*depth);
  if(alpha<.025)continue;
  const size=clamp(p.d*q.unit*4.4,3.8,24);
  const squash=.68+.32*Math.abs(Math.cos(p.phase+p.ang*1.7));
  ctx.save();ctx.globalAlpha=alpha;ctx.translate(q.x,q.y);ctx.rotate(p.ang);
  ctx.drawImage(atlas,(p.tile%4)*128,(p.tile>>2)*128,128,128,-size/2,-size*squash/2,size,size*squash);
  ctx.restore();
 }
}
