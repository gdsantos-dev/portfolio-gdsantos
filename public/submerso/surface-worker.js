import {createWaterRenderer} from './water-renderer.js?v=76';
import {spectrum} from './spectrum.js';
import {spectralRay} from './spectral-optics.js';

const fps=20;
let gpu,waves,step=-1,fields=[null,null],sentStep=-1;
self.onmessage=({data:m})=>{
 try{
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
  gpu.draw({...m,step,blend,transmission:spectralRay(52*m.depth*m.depth)});
  const reply={type:'rendered',blend};
  if(m.seabed&&sentStep!==step){
   reply.fields=[fields[n%2].slice(),fields[1-n%2].slice()];sentStep=step;
   self.postMessage(reply,reply.fields.map(a=>a.buffer));
  }else{if(!m.seabed)sentStep=-1;self.postMessage(reply)}
 }catch(err){self.postMessage({type:'failed',message:err.message})}
};
