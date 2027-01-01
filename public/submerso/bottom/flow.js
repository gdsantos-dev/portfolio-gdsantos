import {smooth} from './descent.js';
const {sin,cos,exp}=Math;
let tex;
const eddies=Array.from({length:6},(_,i)=>({side:i%2?1:-1,lag:.19+i*.31}));
let phase;
export function current(x,y,age){
 let u=.34*x*exp(-2.3*(x*x+y*y)),v=.21*exp(-3*(x*x+y*y));
 if(y>=0)return [u,v];
 if(age!==phase){
  phase=age;
  for(const e of eddies){
   e.x=e.side*(.39+.11*e.lag+.08*sin(age*2-e.lag));
   e.y=e.lag+.08*cos(age-e.lag*3)
  }
 }
 for(const e of eddies){
  const dx=x-e.x,dy=y+e.y;
  const k=smooth(0,.24,-y)*e.side*.7*exp(-.91*e.lag-(dx*dx+dy*dy)*5);
  u-=dy*k;v+=dx*k
 }
 return [u,v]
}
export function wakeOfStone(active,wake,cursor,width,height){
  if(!active||!active.force||!wake||active.p>.58)return cursor;
  const {x,y,t,size,force}=active,{W,H}=wake;
  if(!tex||tex.length!==W*H*4)tex=new Uint8Array(W*H*4);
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
