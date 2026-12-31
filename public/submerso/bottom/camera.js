import {frame} from '../wreck/camera.js';

export function positionCamera(camera,aspect){
 const pose=frame(camera,aspect);
 camera.position.y+=.40;
 camera.rotation.x=-.145;
 camera.projectionMatrix.elements[9]+=.075;
 if(aspect>1.15)camera.projectionMatrix.elements[8]-=.06;
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
 camera.updateMatrixWorld();
 return pose
}
