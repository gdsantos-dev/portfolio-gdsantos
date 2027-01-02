import {spectralRay} from '../spectral-optics.js';
// Isolated, small, transparent WebGL pass. Same indexed positions as marfim.glb.
const vert=`#version 300 es
#define attribute in
#define varying out
attribute vec3 position,normal,tint;
attribute vec2 uv;
uniform mat3 pose;
varying vec3 N,P,C;
varying vec2 st;
void main(){
 P=pose*position;N=pose*normal;C=tint;st=uv;
 gl_Position=vec4(P.xy/.084,-P.z*8.,1.);
}`;
const frag=`#version 300 es
precision highp float;
#define varying in
#define texture2D texture
out vec4 result;
varying vec3 N,P,C;
varying vec2 st;
uniform sampler2D pigment,relief;
uniform sampler2D currentField,nextField;
uniform float depth,blend,range,contactHeight,grade,lateral;
uniform vec4 windowUV,anchor;
uniform vec3 rayTransmission;
const vec3 sun=normalize(vec3(-.55,1.,.36));
// Camera rotation from the V15 relief. Normals on the small mesh start in view space.
const mat3 world=mat3(.946687,.046547,.318774, 0.,.989506,-.144492, -.322154,.136791,.936752);
vec2 field(vec2 s){
 return (mix(textureLod(currentField,s,1.42),textureLod(nextField,s,1.42),blend).rg*255.-128.)*.00404;
}
// Unpolarized Fresnel at the water/mineral boundary, n2/n1 ~ 1.17.
float reflectance(float c){
 float g=sqrt(.3689+c*c);
 float rs=(c-g)/(c+g),rp=(1.3689*c-g)/(1.3689*c+g);
 return .5*(rs*rs+rp*rp);
}
// GGX with correlated Smith visibility. The finite source broadens in deep water.
float solar(vec3 n,vec3 v,vec3 l,float alpha2){
 float nl=max(0.,dot(n,l)),nv=max(.02,dot(n,v));
 vec3 h=normalize(v+l);
 float nh=max(0.,dot(n,h)),d=1.-nh*nh*(1.-alpha2);
 float vis=.5/(nl*sqrt(nv*nv*(1.-alpha2)+alpha2)+nv*sqrt(nl*nl*(1.-alpha2)+alpha2));
 return nl*reflectance(max(0.,dot(v,h)))*vis*alpha2/(d*d);
}
const float capture=1.35;
void main(){
 vec3 albedo=texture2D(pigment,st).rgb*C;
 vec3 detail=texture2D(relief,st).rgb;
 vec3 n=normalize(N);
 {
 vec3 u=dFdx(P),v=dFdy(P);
 vec2 a=dFdx(st),b=dFdy(st);
 vec3 x=cross(v,n),y=cross(n,u);
 vec3 T=x*a.x+y*b.x,B=x*a.y+y*b.y;
 vec2 grad=detail.rg*2.-1.;
 n=normalize(n+1.39*(T*grad.x+B*grad.y)*inversesqrt(max(1.e-19,max(dot(T,T),dot(B,B)))));
 }
 vec3 normal=world*n;
 vec3 l=normalize(sun+smoothstep(.075,.72,depth)*vec3(-.071,-.36,-.61));
 // The sprite projection stays orthographic. Recover the local viewing cone
 // from its footprint in the camera, so even a flat facet spans several rays.
 vec3 v=world*normalize(vec3(-P.xy*windowUV.zw*vec2(1.5,-1.),.96));
 float bed=smoothstep(.66,.997,depth);
 vec2 q=windowUV.xy+P.xy*windowUV.zw;
 float x=(q.x-.29)/(q.y+.27);
 vec2 s=vec2((x-.36)*.41-.095,.187+q.y*.029);
 vec2 shaft=field(s);
 // Project the mesh about the calibrated contact point, retaining the original scale.
 vec3 pos=anchor.xyz+world*(P+vec3(lateral,contactHeight,0.));
 vec2 path=pos.xz-pos.y*sun.xz/sun.y;
 vec2 swell=field(path/24.);
 float slope=swell.x;
 float irradiance=clamp(.83+3.3*(shaft.x+.65*shaft.y)+2.1*slope,.42,1.57);
 vec2 keel=(pos.xz-vec2(-3.6,-11.99))/vec2(2.9,1.92);
 float shelter=1.-.7*exp(-dot(keel,keel));
 float aperture=.49+.58*smoothstep(-.66,.75,sin(dot(path,vec2(.95,.46))*.67+.3*sin(pos.z)));
 float bank=exp(-.085*pow(abs(anchor.w+8.47),2.))+.56*exp(-.49*pow(abs(anchor.w+2.43),2.));
 float groundBeam=irradiance*shelter*(aperture+.92*bank);
 // Near the surface, refracted light only within the solar window.
 float focus=exp(-2.6*(x-.32)*(x-.32))*smoothstep(.05,.32,q.y)*exp(-max(0.,q.y-.34)*4.4);
 float penumbra=clamp(3.8*(shaft.x+.65*shaft.y),-1.,1.3)*focus;
 float beam=mix(.83+.38*penumbra+.12*(irradiance-.83)*(1.-smoothstep(.08,.38,depth)),groundBeam,bed);
 float sky=.28+.72*max(normal.y,0.);
 float key=max(0.,dot(normal,l));
 // Local grain and normal variance spread the highlight over the curved bevel.
 float rough=clamp(.355+.78*(detail.b-.5),.255,.67);
 vec3 ns=normalize(mix(world*normalize(N),normal,.32));
 vec3 dx=dFdx(ns),dy=dFdy(ns);
 float variance=min(.05,.045*(dot(dx,dx)+dot(dy,dy)));
 float alpha2=pow(rough,4.)+variance+.004+.025*depth*depth;
 vec2 bend=mix(shaft,swell,bed);
 vec3 source=normalize(l+vec3(bend.x,0.,bend.y)*(.46-.34*depth));
 float spec=solar(ns,v,source,alpha2);
 // Trace the reflected ray toward the moving sky window. Read only the
 // existing slope pair, prefiltered by the angular width of the reflection.
 vec3 r=reflect(-v,normalize(mix(world*normalize(N),ns,.36)));
 float windowLight=0.;
 if(r.y>.16 && depth<.72){
  vec2 hit=(pos.xz+(2.5+6.*depth)*r.xz/max(.42,r.y))/24.;
  float lod=.96+2.1*rough;
  vec2 wave=(mix(textureLod(currentField,hit,lod),textureLod(nextField,hit,lod),blend).rg*255.-128.)*.00404;
  float facing=dot(r,normalize(vec3(-wave.x,1.,-wave.y)));
  float spread=.021+.26*sqrt(alpha2);
  // Rough reflection of the bright part of the sky through the moving water.
  float glancing=1.-smoothstep(spread*.18,spread*1.8,abs(facing-.66));
  float skyWindow=smoothstep(.66-spread,.66+spread,facing);
  vec2 chopUV=hit*3.7+vec2(.35,.27);
  vec2 chop=(mix(textureLod(currentField,chopUV,lod),textureLod(nextField,chopUV,lod),blend).ba*255.-128.)*.00404;
  float opening=smoothstep(-.06,.08,dot(wave+.7*chop,vec2(.82,-.51)));
  // Rough horizontal expansion of the sun path over tilted wave facets.
  float width=.038+.36*alpha2;
  float delta=facing-.66-.8*dot(chop+wave*.35,r.xz);
  float ribbon=exp(-delta*delta/(width*width))*(.38+1.45*opening);
  float ripple=smoothstep(.012,.085,dot(wave+.86*chop,r.xz));
  float alignment=smoothstep(.18,.95,dot(r,source));
  windowLight=((.055+.64*ripple)*skyWindow+glancing*.2*opening+2.5*ribbon)*(.28+.72*alignment)
             *smoothstep(.16,.54,r.y)*(1.-smoothstep(.14,.72,depth));
 }
 float fresnel=reflectance(clamp(dot(ns,v),.12,1.));
 float facingSky=mix(fresnel,.0062,min(1.,rough*rough*2.));
 vec3 base=pow(max(mix(vec3(.86,.78,.69)*C,albedo,1.54),vec3(.002)),vec3(2.2));
 base=mix(base,vec3(dot(base,vec3(.28,.57,.15))),.55*bed);
 base/=1.+.74*base;
 vec3 direct=mix(vec3(1.48,1.36,1.28),vec3(1.66,1.135,1.046),smoothstep(.03,.26,depth));
 vec3 ambient=vec3(.181,.127,.158)+vec3(.28,.28,.255)*(1.-smoothstep(.06,.66,depth));
 vec3 bounce=vec3(.093,.037,.042)*sky*(1.-abs(dot(normal,v)))+bed*bank*vec3(.51,.362,.334)*sky;
 vec3 attenuation=exp(-vec3(.068,.125,.106)*52.*depth*depth-vec3(.45,1.03,.70)*depth);
 vec3 fromAbove=mix(vec3(1.),rayTransmission,smoothstep(.045,.22,depth))*attenuation;
 vec3 incident=mix(fromAbove,vec3(1.),bed);
 float clearance=(contactHeight+P.y+P.x*grade)/.12;
 float ao=mix(.31,1.,smoothstep(.0,.26,clearance));
 vec3 reflected=direct*beam*incident*(spec/(.26+spec*2.7));
 reflected+=windowLight*facingSky*fromAbove*beam*vec3(24.,23.,21.5);
 // The far side of the channel contributes a broad, diffuse reflection.
 float returnLight=smoothstep(.25,.92,r.y+.28*bend.y)*(.32+.68*smoothstep(-.82,.22,-r.z));
 vec3 indirect=ambient*sky+bounce;
 reflected+=facingSky*returnLight*beam*(1.-rough)*indirect*8.;
 // At grazing incidence the bevel picks up the soft upper hemisphere.
 float border=smoothstep(.06,.5,r.y)*(1.-smoothstep(.23,.8,dot(ns,v)));
 reflected+=indirect*beam*border*facingSky*mix(5.8,2.,rough);
 // Only the local return reaches the silhouette on the floor.
 reflected+=facingSky*(ambient*sky+bounce)*smoothstep(.0,.45,r.y);
 vec3 diffuse=base*(key*direct*beam*incident+ambient*sky+bounce);
 vec3 specular=capture*reflected*(1.-.17*bed);
 // Warm return from the sediment, limited to faces close to the interface.
 float proximity=1.-smoothstep(.015,.33,clearance);
 float facingBed=max(0.,dot(normal,normalize(vec3(-.38,-.75,.51))));
 diffuse+=proximity*base*(ambient+direct*groundBeam*.38)*vec3(.62,.39,.28)*(.16+.84*facingBed);
 vec3 transport=(diffuse*(1.-facingSky)+specular/(1.+specular*2.17))*ao;
 vec3 color=pow(max(transport,vec3(0.)),vec3(.455))*vec3(.94,.85,.87);
 color=mix(color,vec3(.107,.022,.037),.86*smoothstep(6.5,21.,range));
 result=vec4(color,1.);
}`;
export async function ivory(redraw){
 return prepareIvory()(redraw)
}
export function prepareIvory(offscreen=null){
 const canvas=offscreen||document.createElement('canvas');
 if(!offscreen)canvas.width=canvas.height=innerWidth<700?176:224;
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
 if(!gl)throw Error('WebGL2');
 // Enqueue both shader compilations. LINK_STATUS is checked after decode.
 const program=gl.createProgram();
 for(const [type,source] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
  const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
  gl.attachShader(program,shader);gl.deleteShader(shader)
 }
 gl.linkProgram(program);
 return finish;
 async function finish(redraw,onLoaded,files){
  const load=async file=>{
   const image=new Image();image.src=new URL(file,import.meta.url);await image.decode();return image
  };
  const [data,pigment,detail]=await Promise.all(files?
   [files[0].arrayBuffer(),createImageBitmap(files[1]),createImageBitmap(files[2])]:
   [fetch(new URL('./orbita.bin',import.meta.url)).then(r=>r.arrayBuffer()),load('marfim.jpg'),load('mineral.jpg')]);
  const counts=new Uint32Array(data,0,2);
  if(counts[0]!==15026||counts[1]!==82620||data.byteLength!==495820)throw Error('Orbita');
  onLoaded?.();
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Mineral');
  gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
  // Expand the compact stream once for four-byte alignment.
  const array=new Float32Array(counts[0]*11),bytes=new DataView(data);
  for(let i=0;i<counts[0];i++){
   const k=i*11,o=8+i*22;
   for(let j=0;j<3;j++){
    array[k+j]=bytes.getFloat32(o+4*j,true);
    array[k+3+j]=bytes.getInt8(o+12+j)/127;
    array[k+6+j]=bytes.getUint8(o+15+j)/255
   }
   array[k+9]=bytes.getUint16(o+18,true)/65535;array[k+10]=bytes.getUint16(o+20,true)/65535
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,array,gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(data,8+counts[0]*22),gl.STATIC_DRAW);
  ['position','normal','tint','uv'].forEach((name,i)=>{
   const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);
   gl.vertexAttribPointer(loc,i===3?2:3,gl.FLOAT,false,44,i*12)
  });
  const loc=name=>gl.getUniformLocation(program,name);
  [pigment,detail].forEach((img,i)=>{
   gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);gl.generateMipmap(gl.TEXTURE_2D);
   gl.uniform1i(loc(i?'relief':'pigment'),i);img.close?.()
  });
  // The support is the extremum of a linear projection. Skip contiguous
  // blocks only when their entire bounding box lies above the best contact.
  const blocks=[];
  for(let start=0;start<array.length;start+=64*11){
   const end=Math.min(start+64*11,array.length);
   let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
   for(let i=start;i<end;i+=11){
    x0=Math.min(x0,array[i]);x1=Math.max(x1,array[i]);
    y0=Math.min(y0,array[i+1]);y1=Math.max(y1,array[i+1]);
    z0=Math.min(z0,array[i+2]);z1=Math.max(z1,array[i+2])
   }
   blocks.push({start,end,x0,x1,y0,y1,z0,z1})
  }
  const pose=loc('pose'),depth=loc('depth');
  const uniforms=Object.fromEntries(['windowUV','anchor','range','rayTransmission','blend','contactHeight','grade','lateral'].map(k=>[k,loc(k)]));
  const flat=new Uint8Array(128*128*4).fill(128),previous=[];
  const maps=['currentField','nextField'].map((key,i)=>{
   gl.uniform1i(loc(key),2+i);
   const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE2+i);gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.texStorage2D(gl.TEXTURE_2D,8,gl.RGBA8,128,128);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   return tex
  });
  function illuminate(b,light){
    const {width:w=1366,height:h=768,depth:d=b.p,fields,blend=0}=light;
    if(fields && fields[0]===previous[1] && previous[0]!==previous[1]){
     maps.reverse();previous.reverse();
     gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,maps[1]);
     gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,maps[0]);
    }
    for(let i=0;i<2;i++){
     const pixels=fields?.[i]||flat;
     if(previous[i]===pixels)continue;
     gl.activeTexture(gl.TEXTURE2+i);
     gl.bindTexture(gl.TEXTURE_2D,maps[i]);
     gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,128,128,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
     gl.generateMipmap(gl.TEXTURE_2D);previous[i]=pixels
    }
    const aspect=w/h,u=Math.min(1,aspect/1.5),v=Math.min(1,1.5/aspect);
    const y=(light.screenY??(light.offset==null?b.y-scrollY:b.y-document.documentElement.scrollHeight+h))-b.size*(low/.12+b.lift);
    gl.uniform4f(uniforms.windowUV,(b.x/w-.5)*u+.5,(y/h-.5)*v+.5+.46*d,b.size*u/(w*.12),-b.size*v/(h*.12));
    const [x0,y0,z0,l,r]=anchorAt(aspect);
    gl.uniform4f(uniforms.anchor,x0,y0,z0,l);
    gl.uniform1f(uniforms.range,3.5+(r-3.5)*b.p);
    gl.uniform1f(uniforms.blend,blend);
    gl.uniform1f(uniforms.lateral,.12*(b.x-.51*w)/b.size);
    gl.uniform1f(uniforms.grade,b.slope);
    gl.uniform1f(uniforms.contactHeight,low+.12*(b.lift+(b.bed-b.y)/b.size));
    gl.uniform3fv(uniforms.rayTransmission,spectralRay(52*b.p*b.p));
  }
  const cache=offscreen?null:document.createElement('canvas');
  if(cache)cache.width=cache.height=canvas.width;
  const ctx=cache?.getContext('2d');
  let lastLight,last=-1,lastSlope,low=0,contact=0;
  canvas.addEventListener('webglcontextlost',redraw);
  return {canvas,draw(b,t,light={}){
    if(gl.isContextLost())return null;
    const moved=t!==last||lastSlope!==b.slope;
    if(moved){
     const {sin,cos}=Math,X=cos(b.pitch),x=sin(b.pitch),Y=cos(b.yaw),y=sin(b.yaw),Z=cos(b.roll),z=sin(b.roll);
     // Intrinsic XY, then roll in the image plane. The support uses this same transform.
     const m=[Y*Z,Y*z,-y,x*y*Z-X*z,x*y*z+X*Z,x*Y,X*y*Z+x*z,X*y*z-x*Z,X*Y];
     low=0;
     const A=-m[1]-b.slope*m[0],B=-m[4]-b.slope*m[3],C=-m[7]-b.slope*m[6];
     for(const box of blocks){
      const bound=A*(A>0?box.x1:box.x0)+B*(B>0?box.y1:box.y0)+C*(C>0?box.z1:box.z0);
      if(bound+1e-12<low)continue;
      for(let i=box.start;i<box.end;i+=11){
       const a=array[i],c=array[i+1],d=array[i+2],h=-(m[1]*a+m[4]*c+m[7]*d);
       const right=m[0]*a+m[3]*c+m[6]*d;
       if(h-right*b.slope>low){low=h-right*b.slope;contact=right/.12}
      }
     }
     gl.uniformMatrix3fv(pose,false,m);gl.uniform1f(depth,b.p);
    }
    if(moved||light!==lastLight){
     illuminate(b,light);lastLight=light;
     gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.drawElements(gl.TRIANGLES,counts[1],gl.UNSIGNED_SHORT,0);
     if(cache){ctx.clearRect(0,0,cache.width,cache.height);ctx.drawImage(canvas,0,0)}
     last=t;lastSlope=b.slope
    }
    return {image:cache||canvas.transferToImageBitmap(),low:low/.12,contact}
  }}
 }
}

// Ray intersections on the unchanged V15 mesh: aspect, world XYZ, local X, distance.
const anchors=[[0.45,-8.6401,-0.51613,-3.10006,-1.05853,10.323],
 [0.46137,-8.6683,-0.51711,-3.10824,-1.08786,10.325],
 [0.75,-9.02716,-0.53074,-4.48608,-1.87146,10.487],
 [0.8,-9.02483,-0.52357,-4.92509,-2.01069,10.515],
 [0.85,-8.93834,-0.95831,-6.00846,-2.27781,11.272],
 [1,-8.9017,-0.95258,-7.56293,-2.7439,11.516],
 [1.25,-9.49306,-0.91014,-9.17376,-3.82266,11.783],
 [1.33333,-9.73335,-0.91438,-9.25455,-4.07617,11.85],
 [1.6,-10.50882,-0.89955,-9.34214,-4.83851,11.984],
 [1.77778,-11.0179,-0.90044,-9.43445,-5.3502,12.134],
 [2.125,-12.05716,-0.98527,-9.8949,-6.48238,12.78],
 [2.1641,-12.17346,-0.99242,-9.93877,-6.60661,12.848],
 [2.33333,-12.64244,-0.98644,-10.00151,-7.07081,13.019]];
function anchorAt(a){
 let i=1;while(i<anchors.length-1&&a>anchors[i][0])i++;
 const first=anchors[i-1],last=anchors[i];
 const k=Math.min(1,Math.max(0,(a-first[0])/(last[0]-first[0])));
 return first.slice(1).map((x,j)=>x+(last[j+1]-x)*k)
}
