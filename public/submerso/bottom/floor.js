import * as T from '../wreck/three.js';
import {material} from './material.js';

async function prepare(aspect,lite){
 if(window.Worker){
  try{
   return await new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./worker.js?v=80',import.meta.url),{type:'module'});
    const finish=(data,error)=>{clearTimeout(timer);worker.terminate();error?reject(error):resolve(data)};
    const timer=setTimeout(()=>finish(null,Error('Relief preparation timed out')),25000);
    worker.onmessage=({data})=>finish(data,data.error);
    worker.onerror=()=>finish(null,Error('Relief worker failed'));
    worker.postMessage({aspect,lite});
   });
  }catch{}
 }
 const {layout}=await import('./layout.js');
 return layout(aspect,lite);
}

export async function createBottom(host,lite,aspect){
 const shared={neutral:{value:0},atlas:{value:null},bounds:{value:new T.Vector4()}};
 const [rock,sand,initial]=await Promise.all([material(host,true,shared),material(host,false,shared),prepare(aspect,lite)]);
 const group=new T.Group();
 let currentAspect=aspect,requestedAspect=aspect,disposed=false;
 const clear=()=>{
  for(const mesh of group.children){if(mesh.isInstancedMesh)mesh.dispose();mesh.geometry.dispose()}
  group.clear();shared.atlas.value?.dispose();
 };
 function install(data){
  clear();
  for(const [i,part] of data.meshes.entries()){
   const g=new T.BufferGeometry();
   for(const [name,a] of Object.entries(part.attributes))g.setAttribute(name,new T.BufferAttribute(a.array,a.itemSize,a.normalized));
   g.setIndex(new T.BufferAttribute(part.index,1));
   let mesh;
   if(part.matrices){mesh=new T.InstancedMesh(g,rock,part.matrices.length/16);mesh.instanceMatrix.array.set(part.matrices);mesh.instanceMatrix.needsUpdate=true;}
   else mesh=new T.Mesh(g,sand);
   mesh.renderOrder=-4;group.add(mesh);
  }
  const atlas=new T.DataTexture(data.atlas,data.size,data.size,T.RGFormat);
  atlas.magFilter=atlas.minFilter=T.LinearFilter;atlas.needsUpdate=true;
  shared.atlas.value=atlas;shared.bounds.value.fromArray(data.bounds);
 }
 install(initial);
 return {group,place(cam){
  group.position.copy(cam.position);group.position.y=0;group.rotation.y=cam.rotation.y;
  if(Math.abs(cam.aspect-requestedAspect)<.025)return;
  requestedAspect=cam.aspect;
  const next=requestedAspect;
  if(Math.abs(next-currentAspect)<.025)return;
  prepare(next,lite).then(data=>{
   if(disposed||next!==requestedAspect)return;
   install(data);currentAspect=next;
  }).catch(()=>{if(next===requestedAspect)requestedAspect=currentAspect});
 },dispose(){
  disposed=true;clear();
  rock.uniforms.strata.value.dispose();rock.uniforms.grainMap.value.dispose();
  for(const m of [sand,rock]){
   for(const key of ['pigment','relief','arm'])m.uniforms[key].value.dispose();
   m.dispose();
  }
 }};
}
