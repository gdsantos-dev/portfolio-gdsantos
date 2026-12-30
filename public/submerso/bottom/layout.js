import * as T from '../wreck/three.js';
import {positionCamera} from './camera.js';
import {scan,buildRelief,bake} from './relief.js';

export async function layout(aspect,lite){
 const cam=new T.PerspectiveCamera();
 positionCamera(cam,aspect,'enseada');
 const scans=await Promise.all(Array.from({length:6},(_,i)=>scan(i)));
 const group=new T.Group();
 buildRelief(group,scans,{},cam,lite,'enseada');
 const {atlas,bounds}=bake(group,lite);
 const meshes=group.children.map(mesh=>({
   attributes:Object.fromEntries(Object.entries(mesh.geometry.attributes).map(([name,a])=>[name,{array:a.array,itemSize:a.itemSize,normalized:a.normalized}])),
   index:mesh.geometry.index.array,
   matrices:mesh.isInstancedMesh?mesh.instanceMatrix.array:null
 }));
 return {meshes,atlas:atlas.image.data,size:atlas.image.width,bounds:bounds.toArray()};
}
