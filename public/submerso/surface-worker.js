import {createWaterRenderer} from './water-renderer.js?v=76';
import {spectrum} from './spectrum.js';
import {spectralRay} from './spectral-optics.js';

const fps=20;
let gpu,waves,step=-1,fields=[null,null],sentStep=-1;
// The surface owns the wave arrays. Pin a pair for the bed without copying it.
let prepared,stone,wakeOfStone,bedPair,previousPair;
function stoneFailed(){
 stone=null;self.postMessage({type:'ivory-failed'})
}
function prepare(width){
 const size=width<700?176:224;
 // Start network and WebGL setup together, before the first full water draw.
 const modules=Promise.all([import('./bottom/ivory.js?v=89'),import('./bottom/descent.js'),import('./bottom/flow.js')]);
 const canvas=new OffscreenCanvas(size,size);
 canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
 return modules.then(([module,fall,flow])=>({
  build:module.prepareIvory(canvas),projectFall:fall.projectFall,flow
 })).catch(()=>null)
}
async function initStone(m){
 try{
  const {build,projectFall,flow}=await (prepared||prepare(m.width));
  prepared=null;
  wakeOfStone=flow.wakeOfStone;
  stone=await build(stoneFailed,()=>self.postMessage({type:'ivory-loaded'}),m.files);
  const b=projectFall(0,m.width,m.height,m.length);
  const frame=stone.draw(b,0,{...m,screenY:b.y,depth:0});
  self.postMessage({type:'ivory-ready',stone:{...frame,t:0}},[frame.image])
 }catch{stoneFailed()}
}
function shade(m,pair){
 const {b,t,screenY,depth,blend,step,bed}=m.pose;
 if(bed&&bedPair?.step!==step)bedPair=previousPair?.step===step?previousPair:pair;
 const fields=bed?bedPair.fields:(previousPair||pair).fields;
 const frame=stone.draw(b,t,{screenY,depth,blend,fields,width:m.width,height:m.height});
 if(!frame)throw Error('Ivory');
 return {...frame,t}
}
self.onmessage=({data:m})=>{
 try{
  if(m.type==='prepare'){
   try{prepared=prepare(m.width)}catch{stoneFailed()}
   return
  }
  if(m.type==='ivory'){initStone(m);return}
  if(m.type==='init'){
   waves=spectrum();
   gpu=createWaterRenderer(m.canvas,m.shader,m.palette,waves.size,m.wake);
   m.palette.close();
   m.canvas.addEventListener('webglcontextlost',()=>self.postMessage({type:'failed'}));
   self.postMessage({type:'ready'});return;
  }
  if(m.type!=='render'||!gpu)return;
  gpu.resize(m.pixelWidth,m.pixelHeight);
  const n=Math.floor(m.time*fps);
  if(n!==step){
   for(let j=n===step+1&&step>=0?1:0;j<2;j++){
    const slot=(n+j)%2;
    const pixels=waves.field((n+j)/fps).slice();
    fields[slot]=pixels;gpu.setField(slot,pixels);
   }
   step=n;
  }
  const blend=m.time*fps-n;
  if(m.trail&&wakeOfStone)m.wakeField=wakeOfStone(m.trail,m.trail,m.wakeField,m.width,m.height);

  const reply={type:'rendered',blend,step},transfers=[];
  const pair={step,fields:[fields[n%2],fields[1-n%2]]};
  if(stone&&m.pose){
   try{reply.stone=shade(m,pair);transfers.push(reply.stone.image)}
   catch{stoneFailed()}
  }
  // Resolve the small pass before submitting the full-screen pass.
  gpu.draw({...m,step,blend,transmission:spectralRay(52*m.depth*m.depth)});
  previousPair=pair;
  if(m.seabed&&sentStep!==step){
   reply.fields=[fields[n%2].slice(),fields[1-n%2].slice()];sentStep=step;
   transfers.push(...reply.fields.map(a=>a.buffer));
  }else if(!m.seabed)sentStep=-1;
  self.postMessage(reply,transfers)
 }catch(err){self.postMessage({type:'failed',message:err.message})}
};
