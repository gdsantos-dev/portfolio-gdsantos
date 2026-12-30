import {frame} from '../wreck/camera.js';

export function positionCamera(camera,aspect,name){
 const pose=frame(camera,aspect,'perspectiva',0,1);
 camera.position.y+=name==='laje'?.70:name==='canal'?.10:.40;
 camera.rotation.x=name==='laje'?-.248:name==='canal'?-.106:-.145;
 camera.projectionMatrix.elements[9]+=.075;
 if(aspect>1.15)camera.projectionMatrix.elements[8]-=.06;
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
 camera.updateMatrixWorld();
 return pose
}
