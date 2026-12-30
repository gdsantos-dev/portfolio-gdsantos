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
 let w=0,h=0,a,b,pose,lastFrame=0,slowFrames=0,fastFrames=0,scale=1,resized=true;
 function frameTexture(tex,data,previous){if(data&&data!==previous){tex.image.data.set(data);tex.needsUpdate=true;return data}return previous}
 return {
  render(view){
   const {width,height,time,depth,approach,fields,blend}=view;
   const now=performance.now(),interval=now-lastFrame;lastFrame=now;
   // Keep geometry and textures intact; adjust only the pixel workload on sustained slow frames.
   if(interval>65&&interval<300){slowFrames++;fastFrames=0;}
   else if(interval>0&&interval<=45){fastFrames++;slowFrames=Math.max(0,slowFrames-1);}
   else {slowFrames=fastFrames=0;}
   if(slowFrames>=10&&scale>.83){scale=.83;slowFrames=0;resized=true;}
   if(fastFrames>=60&&scale<1){scale=1;fastFrames=0;resized=true;}
   if(w!==width||h!==height){w=width;h=height;
    pose=positionCamera(cam,w/h,'enseada');bed.place(cam);resized=true;
   }
   if(resized){
    const ratio=scale*Math.min(devicePixelRatio||1,lite?1.65:1.5,Math.sqrt((lite?850000:1250000)/(w*h)));
    r.setSize(Math.round(w*ratio),Math.round(h*ratio),false);u.resolution.value.set(canvas.width,canvas.height);resized=false;
   }
   u.t.value=time;u.d.value=depth;u.density.value=pose.density;
   if(fields){a=frameTexture(current,fields[0],a);b=frameTexture(next,fields[1],b);u.blend.value=blend}
   r.render(scene,cam);
  },
  dispose(){asset.dispose();bed.dispose();grain.dispose();current.dispose();next.dispose();r.dispose()},
 };
}
