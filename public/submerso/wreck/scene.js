import * as T from './three.js';
import {hull,makeNoise} from './hull.js?v=78';
import {positionCamera} from '../bottom/camera.js';
import {createBottom} from '../bottom/floor.js';

function texture(){const field=new T.DataTexture(new Uint8Array(128*128*4).fill(128),128,128);
 field.wrapS=field.wrapT=T.RepeatWrapping;field.magFilter=T.LinearFilter;field.minFilter=T.LinearMipmapLinearFilter;
 field.generateMipmaps=true;field.needsUpdate=true;return field;
}
export async function createSeabed(canvas,lite=false,prepared=null,aspect=innerWidth/innerHeight){
 const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power',premultipliedAlpha:true});
 if(!context)throw Error('WebGL2 unavailable');
 const r=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true,premultipliedAlpha:true});
 r.setClearColor(0,0);const scene=new T.Scene(),cam=new T.PerspectiveCamera(54,1,.1,90);
 const grain=makeNoise(),current=texture(),next=texture(),sun=new T.Vector3(-.55,1,.36).normalize();
 const u={t:{value:0},grain:{value:grain},sun:{value:sun},currentField:{value:current},nextField:{value:next},blend:{value:0},density:{value:1},resolution:{value:new T.Vector2()},d:{value:1}};
 const [meshData,bed]=await Promise.all([prepared,createBottom(u,lite,aspect)]);
 const asset=hull(u,lite,meshData);
 scene.add(bed.group,asset.depth,asset.mesh);
 const target=new T.WebGLRenderTarget(1,1,{samples:Math.min(4,context.getParameter(context.MAX_SAMPLES))});
 const copy=new T.Scene(),screen=new T.Camera();
 let warp,quad,wakeMap;
 {
  wakeMap=new T.DataTexture(new Uint8Array([128,128,128,255]),1,1);wakeMap.magFilter=wakeMap.minFilter=T.LinearFilter;wakeMap.needsUpdate=true;
  warp=new T.ShaderMaterial({depthTest:false,depthWrite:false,blending:T.NoBlending,
   uniforms:{source:{value:target.texture},wake:{value:wakeMap},grid:{value:new T.Vector2(1,1)},offset:{value:0},amp:{value:new T.Vector2()},wakeActive:{value:0}},
   vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`uniform sampler2D source,wake;uniform vec2 grid,amp;uniform float offset,wakeActive;varying vec2 v;
   void main(){vec2 p=vec2(v.x,1.-v.y+offset),delta=vec2(0.);
   if(wakeActive>0.&&p.y>=0.&&p.y<=1.){vec2 q=(p*(grid-1.)+.5)/grid;
   delta=(texture2D(wake,q).rg*255.-128.)/127.*amp*vec2(1.,-1.);}
   gl_FragColor=texture2D(source,clamp(v+delta,0.,1.));}`});
  quad=new T.Mesh(new T.PlaneGeometry(2,2),warp);quad.frustumCulled=false;copy.add(quad);
 }
 function present(view){
  const {wakeField,width,height,depth,offset=0}=view,u=warp.uniforms;
  u.wakeActive.value=wakeField?1:0;
  if(wakeField){
   const {W,H,tex}=wakeField;
   if(wakeMap.image.width!==W||wakeMap.image.height!==H){
    wakeMap.dispose();wakeMap=new T.DataTexture(tex,W,H);wakeMap.magFilter=wakeMap.minFilter=T.LinearFilter;u.wake.value=wakeMap;
   }else wakeMap.image.data=tex;
   wakeMap.needsUpdate=true;u.grid.value.set(W,H);
  }
  const amp=Math.min(width,height)*.032*(1-.32*depth);
  u.offset.value=offset/height;u.amp.value.set(amp/width,amp/height);
  r.setRenderTarget(null);r.render(copy,screen);
 }
 let w=0,h=0,a,b,pose,resized=true;
 function frameTexture(tex,data,previous){if(data&&data!==previous){tex.image.data.set(data);tex.needsUpdate=true;return data}return previous}
 return {
  render(view){
   const {width,height,time,depth,fields,blend}=view;
   if(w!==width||h!==height){w=width;h=height;
    pose=positionCamera(cam,w/h);bed.place(cam);resized=true;
   }
   if(resized){
    const ratio=Math.min(devicePixelRatio||1,lite?1.65:1.5,Math.sqrt((lite?850000:1250000)/(w*h)));
    r.setSize(Math.round(w*ratio),Math.round(h*ratio),false);u.resolution.value.set(canvas.width,canvas.height);target?.setSize(canvas.width,canvas.height);resized=false;
   }
   u.t.value=time;u.d.value=depth;u.density.value=pose.density;
   if(fields){a=frameTexture(current,fields[0],a);b=frameTexture(next,fields[1],b);}
   u.blend.value=blend;
   if(view.wakeField){r.setRenderTarget(target);r.render(scene,cam);present(view);}
   else{r.setRenderTarget(null);r.render(scene,cam);}
  },
  present,
  dispose(){asset.dispose();bed.dispose();grain.dispose();current.dispose();next.dispose();target?.dispose();quad?.geometry.dispose();warp?.dispose();wakeMap?.dispose();r.dispose()},
 };
}
