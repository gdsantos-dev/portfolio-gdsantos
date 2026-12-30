import * as T from './three.js';
// Target the stem, retaining the same off-axis projection throughout the dive.
const stem=new T.Vector3(-4.98,3.88,-10.57);
export function frame(cam,aspect,angle,t,d){
 const portrait=T.MathUtils.smoothstep(1.28-aspect,0,.78);
 const side=angle==='lateral',far=angle==='distante';
 const yaw=(side?-.08:far?.19:.328)+.027*Math.sin(t*.23);
 const range=(side?11.9:far?18.7:13.36)+portrait*4.7+(1-d)*9;
 const h=2.12+18*(1-d)+.062*Math.sin(t*.29);
 cam.position.set(stem.x-range*Math.sin(yaw),h,stem.z+range*Math.cos(yaw));
 cam.rotation.set(0,-yaw,0);
 cam.aspect=aspect;cam.fov=52+portrait*13;cam.updateProjectionMatrix();
 cam.projectionMatrix.elements[8]=-(.55-portrait*.128+.014*Math.sin(t*.18));
 cam.projectionMatrix.elements[9]=.445+.04*portrait;
 cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();cam.updateMatrixWorld();
 return {density:far?1.56:side?1.24:1};
}
