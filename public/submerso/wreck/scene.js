import * as T from './three.js';
import {hull,makeNoise} from './hull.js?v=78';
import {frame} from './camera.js';

const groundVertex=`
varying vec3 P;
void main(){P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`;
const groundFragment=`
varying vec3 P;
uniform sampler2D grain;
uniform float d,mobileGround;
uniform vec2 resolution;
void main(){
 float range=distance(P,cameraPosition);
 float grainA=texture2D(grain,P.xz*.043).r;
 float grainB=texture2D(grain,P.xz*.117).r;
 float relief=.55+.30*grainA+.15*grainB;
 // Sediment buries the base and supplies a muted contact shadow below the hull.
 vec2 base=(P.xz-vec2(-2.5,-13.5))/vec2(5.8,1.8);
 float shadow=1.-.48*exp(-dot(base,base));
 float transport=exp(-.055*range);
 float fade=1.-smoothstep(27.,39.,range);
 float bank=.44+.56*exp(-dot(base*.45,base*.45));vec3 color=vec3(.22,.073,.067)*relief*shadow*transport*bank;
 float veil=mix(1.,.36*smoothstep(0.,.18,gl_FragCoord.y/resolution.y),mobileGround);
 gl_FragColor=vec4(color,.92*fade*transport*veil);
}`;

function texture(){const field=new T.DataTexture(new Uint8Array(128*128*4).fill(128),128,128);
 field.wrapS=field.wrapT=T.RepeatWrapping;field.magFilter=T.LinearFilter;field.minFilter=T.LinearMipmapLinearFilter;
 field.generateMipmaps=true;field.needsUpdate=true;return field;
}
export function createSeabed(canvas,lite=false,prepared=null){
 const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power',premultipliedAlpha:true});
 if(!context)throw Error('WebGL2 unavailable');
 const r=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true,premultipliedAlpha:true});
 r.setClearColor(0,0);const scene=new T.Scene(),cam=new T.PerspectiveCamera(54,1,.1,90);
 const grain=makeNoise(),current=texture(),next=texture(),sun=new T.Vector3(-.55,1,.36).normalize();
 const u={t:{value:0},grain:{value:grain},sun:{value:sun},currentField:{value:current},nextField:{value:next},blend:{value:0},density:{value:1},resolution:{value:new T.Vector2()},mobileGround:{value:0},d:{value:1}};
 const asset=hull(u,lite,prepared);
 const bedGeometry=new T.PlaneGeometry(80,80).rotateX(-Math.PI/2);
 const bed=new T.Mesh(bedGeometry,new T.ShaderMaterial({uniforms:u,vertexShader:groundVertex,fragmentShader:groundFragment,transparent:true,depthWrite:false,side:T.DoubleSide}));
 bed.position.set(0,-1.35,-19);bed.renderOrder=-1;
 scene.add(asset.depth,bed,asset.mesh);
 let w=0,h=0,a,b;
 function frameTexture(tex,data,previous){if(data&&data!==previous){tex.image.data.set(data);tex.needsUpdate=true;return data}return previous}
 return {
  render(view){
   const {width,height,time,depth,approach,fields,blend}=view;
   if(w!==width||h!==height){w=width;h=height;
    const ratio=Math.min(devicePixelRatio||1,lite?1.65:1.5,Math.sqrt((lite?850000:1250000)/(w*h)));
    r.setSize(Math.round(w*ratio),Math.round(h*ratio),false);u.resolution.value.set(canvas.width,canvas.height);
   }
   const pose=frame(cam,w/h,'perspectiva',9.27,1);
   cam.position.y+=.40;cam.rotation.x=-.145;cam.projectionMatrix.elements[9]+=.075;if(w/h>1.15)cam.projectionMatrix.elements[8]-=.06;
   const portrait=w<781&&w/h<.9;u.mobileGround.value=portrait?1:0;
   if(portrait){cam.projectionMatrix.elements[0]*=.94;cam.projectionMatrix.elements[5]*=.94;cam.projectionMatrix.elements[8]+=.15;cam.projectionMatrix.elements[9]+=.025;}
   cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();cam.updateMatrixWorld();
   u.t.value=time;u.d.value=depth;u.density.value=pose.density;
   if(fields){a=frameTexture(current,fields[0],a);b=frameTexture(next,fields[1],b);u.blend.value=blend}
   r.render(scene,cam);
  },
  dispose(){asset.dispose();bed.geometry.dispose();bed.material.dispose();grain.dispose();current.dispose();next.dispose();r.dispose()},
 };
}
