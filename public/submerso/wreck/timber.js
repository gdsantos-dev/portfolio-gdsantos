import * as T from './three.js';
import {noise} from './geometry.js';
// Tileable grain with anisotropic checking. R albedo, G roughness, BA tangent slope.
export function timber(lite=false){
 const w=lite?512:1024,h=w/2,data=new Uint8Array(4*w*h),height=new Float32Array(w*h);
 const sat=x=>Math.min(1,Math.max(0,x));
 function tile(x,y,a,b){
   x-=Math.floor(x);y-=Math.floor(y);
   return noise(x*a,y*b)*(1-x)*(1-y)+noise((x-1)*a,y*b)*x*(1-y)
        +noise(x*a,(y-1)*b)*(1-x)*y+noise((x-1)*a,(y-1)*b)*x*y
 }
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*w+x,u=x/w,v=y/h;
   const knot=Math.exp(-((u-.37)**2*155+(v-.44)**2*284));
   const warp=v+.024*tile(u,v,7,4)+.002*tile(u,v,55,18)+.045*knot;
   const streak=tile(u,warp,9,lite?80:139),pore=noise(x*.68,y*.83);
   const dark=sat((.82-Math.abs(tile(u,warp,4,63)))*1.54);
   const groove=sat((tile(u,warp,11,lite?104:224)-.42)*4);
   const ring=Math.sin(396*warp+streak+6*knot);
   const stain=tile(u,v,9,15);
   height[i]=.15*ring+.23*streak-.45*groove+.12*pore+.18*dark;
   data[i*4]=255*sat(.41+.15*stain+.09*ring+.14*streak+.088*pore-.24*groove+.13*dark-.31*knot);
   data[i*4+1]=255*sat(.49-.11*stain+.16*pore+.22*groove);
 }
 for(let j=0;j<w*h;j++){
   const i=j%w;
   data[j*4+2]=255*sat(.5+.31*(height[i?j-1:j+w-1]-height[i===w-1?j-w+1:j+1]));
   data[j*4+3]=255*sat(.5+.32*(height[(j+w*h-w)%(w*h)]-height[(j+w)%(w*h)]));
 }
 return timberTexture(data);
}

export function timberTexture(data){
 const w=data.length===524288?512:1024;
 const tex=new T.DataTexture(data,w,w/2);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;
 tex.minFilter=T.LinearMipMapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
 return tex;
}
