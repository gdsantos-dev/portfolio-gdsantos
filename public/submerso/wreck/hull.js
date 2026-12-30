import * as T from './three.js';
import {wreck} from './wreck.js';
import {timber,timberTexture} from './timber.js?v=78';
import {random} from './geometry.js';
import {surface} from './light.js';
export const vertex=`
attribute vec3 color;
#ifdef HULL
 uniform float t;
 attribute vec3 detail;
 varying vec3 wood;
#endif
varying vec3 pigment,P,N;
void main(){
 #ifdef USE_INSTANCING
 pigment=vec3(1.);
 P=(instanceMatrix*vec4(position,1.)).xyz;
 mat3 m=mat3(instanceMatrix);
 N=m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
 #else
 pigment=color;
 P=(modelMatrix*vec4(position,1.)).xyz;
 N=mat3(modelMatrix)*normal;
 #ifdef HULL
 wood=detail;
 if(detail.z>1.5&&detail.z<2.5){
    float w=wood.y*wood.y;
    float a=t*.49+P.x*1.58-2.3*wood.y;
    P+=w*vec3(.118*sin(a),.047*sin(a+.36),.091*cos(a*.81));
    N.x+=w*.16*cos(a);
 }
 #endif
 #endif
 gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;

export function makeNoise(){
 const rand=random(158),a=Uint8Array.from({length:65536},()=>rand(0,256));
 const tex=new T.DataTexture(a,256,256,T.RedFormat);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
 tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}

// Shared lighting inputs belong to the host. Only dispose the hull's own resources.
export function hull(uniforms,lite=false,prepared=null){
 const oak=prepared?timberTexture(prepared.oak):timber(lite);
 let geometry;
 if(prepared){
  geometry=new T.BufferGeometry();
  for(const [name,array] of Object.entries(prepared.attributes))geometry.setAttribute(name,new T.BufferAttribute(array,3));
  geometry.setIndex(new T.BufferAttribute(prepared.index,1));
 }else geometry=wreck(lite);
 const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    defines:lite?{LOW:1,HULL:1}:{HULL:1},
    uniforms:{...uniforms,oak:{value:oak}},
    vertexShader:vertex,fragmentShader:surface,side:T.DoubleSide,transparent:true,depthWrite:true,forceSinglePass:true
 }));
 mesh.name='Naufragio';
 // Both passes deform the same vertices. Only the nearest plank receives light.
 const depth=new T.Mesh(mesh.geometry,new T.ShaderMaterial({
   defines:{HULL:1},uniforms,vertexShader:vertex,
   fragmentShader:'void main(){gl_FragColor=vec4(0.);}',colorWrite:false,side:T.DoubleSide
 }));
 depth.renderOrder=-2;
 return {depth,mesh,dispose(){depth.material.dispose();oak.dispose();mesh.geometry.dispose();mesh.material.dispose()}};
}
