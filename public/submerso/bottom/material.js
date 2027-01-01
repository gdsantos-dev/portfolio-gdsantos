import * as T from '../wreck/three.js';

const vertexShader=`
varying vec3 P,N,L;
varying vec2 st;
varying float margin;
void main(){
 st=uv;
 margin=smoothstep(.59,.94,length(position.xz));
 vec3 n=normal;
 vec4 p=vec4(position,1.);
 #ifdef USE_INSTANCING
 mat3 m=mat3(instanceMatrix);
 n=normalize(m*(n/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
 p=instanceMatrix*p;
 #endif
 L=p.xyz;
 N=mat3(modelMatrix)*n;
 P=(modelMatrix*p).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const fragmentShader=`
uniform sampler2D grainMap,pigment,relief,atlas,currentField,nextField;
uniform mat4 modelMatrix;
uniform vec4 bounds;
uniform vec3 sun;
uniform vec2 resolution;
uniform float d,blend,neutral;
varying vec3 P,N,L;
varying vec2 st;
varying float margin;
float ground(vec2 at){
 return dot(texture2D(atlas,(at-bounds.xy)*bounds.zw).rg,vec2(255.,65280.))/6168.-4.;
}
vec2 field(vec2 s){
 return (mix(textureLod(currentField,s,1.42),textureLod(nextField,s,1.42),blend).rg*255.-128.)*.00404;
}
float irradiance(){
 vec2 cover=min(vec2(1.),vec2(resolution.x/resolution.y/1.5,1.5*resolution.y/resolution.x));
 vec2 q=(gl_FragCoord.xy/resolution-.5)*vec2(1.,-1.)*cover+.5;
 q.y+=.46*d;
 float x=(q.x-.29)/(q.y+.27);
 vec2 v=field(vec2((x-.36)*.41-.095,.187+q.y*.029));
 vec2 slope=field((P.xz-P.y*sun.xz/sun.y)/24.);
 return clamp(.83+3.3*(v.x+.65*v.y)+2.1*slope.x,.42,1.57);
}
// Tangent frame from the original glTF UV charts, including mirrored charts.
vec3 normalDetail(vec3 n,vec2 coord,vec3 detail){
 vec3 x=dFdx(P),y=dFdy(P);
 vec2 dx=dFdx(coord),dy=dFdy(coord);
 vec3 a=cross(y,n),b=cross(n,x);
 vec3 T=a*dx.x+b*dy.x,B=a*dx.y+b*dy.y;
 float scale=inversesqrt(max(1.e-16,max(dot(T,T),dot(B,B))));
 return normalize(n*detail.z+scale*(T*detail.x+B*detail.y));
}
void main(){
 vec3 n=normalize(N);
 vec3 v=normalize(cameraPosition-P);
 if(dot(n,v)<0.)n=-n;
 #ifdef STONE
 vec2 coord=st;
 #else
 vec2 coord=P.xz*.93;
 float drift=texture2D(pigment,P.xz*.068).r;
 coord+=vec2(drift*.08,.11*sin(P.x*.77+P.z*.34));
 #endif
 // Linear data textures. The two files contain luminance/AO/roughness
 // and tangent XY/ochre respectively. Restore the third component here.
 vec3 sampleBase=texture2D(pigment,coord).rgb;
 vec3 surface=texture2D(relief,coord).rgb;
 vec2 xy=surface.rg*2.-1.;
 vec3 albedo=sampleBase.r+vec3(.51,.014,-.60)*(surface.b-.5);
 vec2 material=sampleBase.gb;
 vec3 detail=vec3(xy,sqrt(max(.016,1.-dot(xy,xy))));
 #ifndef STONE
 vec2 fineUV=mat2(.8,-.6,.6,.8)*coord*2.73;
 vec3 grit=texture2D(pigment,fineUV).rgb;
 // Sorted silt lies on the lee side. Let coarser grains break up its edge.
 float sand=length(st);
 float crest=st.x*(1.+.56*st.y);
 float lee=st.y+.56*(st.y*st.y-st.x*st.x);
 float sorting=texture2D(pigment,vec2(.21*L.x+.17*drift,.41*L.z+.17*grit.r)).r;
 float gravel=smoothstep(.31,.72,sorting+.13*(grit.r-.5)-.17*crest);
 float depositMix=smoothstep(.10,.67,.42+.106*crest+.16*(drift-grit.r)+.22*sand-.14*gravel);
 float fines=depositMix*(.48+.52*sand);
 detail.xy=detail.xy*(.18-.115*fines+.173*gravel)+.116*(texture2D(relief,fineUV).xy*2.-1.);
 detail.z=1.;
 detail.xy-=vec2(.024,.079)*lee;
 albedo=mix(vec3(.308,.29,.283),albedo,.22-.17*fines)*(.83+.42*grit.r);
 albedo*=mix(vec3(.84,.84,.83),vec3(1.31,1.34,1.39),fines)*(1.+.21*crest-.158*lee)*(1.066-.186*gravel);
 float lag=smoothstep(.45,.87,gravel-.37*crest+.138*lee);
 albedo+=vec3(.24,.21,.174)*lag*smoothstep(.52,.77,grit.r+.18*(1.-grit.g));
 material.r=mix(material.r,.95,fines);
 material.g=.88-.14*lag;
 #endif
 vec3 normal=normalDetail(n,coord,detail);
 #ifdef STONE
 // Map bedding in world space. The normal and the fracture mask share a footprint.
 vec3 weights=n*n;weights*=weights;weights/=dot(weights,vec3(1.));
 vec3 s=P*vec3(.425,.463,.411);
 s.y+=.102*s.x-.041*s.z;
 vec3 x=texture2D(grainMap,s.zy,-.64).rgb;
 vec3 y=texture2D(grainMap,s.xz,-.64).rgb;
 vec3 z=texture2D(grainMap,s.xy,-.64).rgb;
 float plate=dot(vec3(x.b,y.b,z.b),weights);
 vec3 bump=vec3(0.,x.g-.5,x.r-.5)*weights.x
          +vec3(y.r-.5,0.,y.g-.5)*weights.y
          +vec3(z.r-.5,z.g-.5,0.)*weights.z;
 // Reuse the same axes, with a different offset and scale on each face.
 vec3 f=s*vec3(2.25,2.86,2.17)+vec3(.16,.57,.31);
 vec3 fineX=texture2D(grainMap,f.zy,-.56).rgb;
 vec3 fineY=texture2D(grainMap,f.xz,-.56).rgb;
 vec3 fineZ=texture2D(grainMap,f.xy,-.56).rgb;
 float chips=dot(vec3(fineX.b,fineY.b,fineZ.b),weights);
 vec3 grit=vec3(0.,fineX.g-.5,fineX.r-.5)*weights.x
          +vec3(fineY.r-.5,0.,fineY.g-.5)*weights.y
          +vec3(fineZ.r-.5,fineZ.g-.5,0.)*weights.z;
 float vein=plate+.44*(chips-.56);
 float crack=1.-smoothstep(.26,.512,vein);
 float fleck=smoothstep(.62,.82,vein);
 float mantle=smoothstep(.46,.95,n.y)*(.34+.52*chips);
 vec3 rock=mix(vec3(.222,.241,.26),vec3(.411,.397,.371),smoothstep(.37,.73,plate));
 albedo=mix(albedo,rock,.51+.46*margin)*clamp(1.+1.25*(chips-.56)+.23*fleck,.57,1.45);
 albedo=mix(albedo,vec3(.37,.339,.318),.29*mantle);
 material.r*=1.-.68*crack;
 material.g=clamp(material.g+.14*crack+.15*mantle+.03-.13*fleck,.69,.98);
 // Apply the bedding slope to the gradients before tangent projection.
 vec3 gradient=(bump*3.26+grit*1.34)*(1.-.38*mantle);
 gradient.xz+=gradient.y*vec2(.102,-.041);
 normal=normalize(mix(normal,n,.29+.61*margin)+gradient-n*dot(gradient,n));
 #endif
 float cavity=0.;
 for(int i=0;i<4;i++){
    float a=float(i)*1.5707963+.31;
    vec2 dir=vec2(cos(a),sin(a));
    float nearH=ground(L.xz+.081*dir)-L.y;
    float farH=ground(L.xz+.366*dir)-L.y;
    cavity+=max(smoothstep(.026,.14,nearH),.78*smoothstep(.083,.41,farH));
 }
 cavity*=1.5;
 // A thin deposit settles in upward-facing pockets, away from exposed faces.
 #ifdef STONE
 float fill=smoothstep(.47,3.45,cavity)*smoothstep(.07,.78,n.y)*(.43+.54*chips);
 albedo=mix(albedo,vec3(.339,.322,.309)*(.74+.43*chips),fill);
 normal=normalize(mix(normal,n,.62*fill));
 #else
 // A high adjacent lip shelters small drift pockets. Avoid a continuous edge outline.
 float exposure=smoothstep(.08,1.66,cavity);
 albedo=mix(albedo,vec3(.357,.347,.332)*(.58+1.12*grit.r),exposure*(.32+.51*depositMix));
 #endif
 float ao=exp(-.293*cavity)*(.23+.77*material.r);
 vec3 l=normalize(sun+vec3(-.071,-.36,-.61));
 // The same incoming direction as the key, in the rotated relief frame.
 vec2 ray=(l*mat3(modelMatrix)).xz/l.y;
 float shadow=0.;
 for(int i=1;i<=6;i++){
   float l=float(i)*float(i)*.069;
   shadow=max(shadow,smoothstep(.025,.075+l*.19,ground(L.xz+ray*l)-L.y-l));
 }

 float key=max(.0,dot(normal,l))*(1.-.89*shadow);
 vec3 H=normalize(v+l);
 float ndh=max(0.,dot(normal,H));
 float rough=clamp(material.g,.42,.97);
 float a=rough*rough;
 float spec=.005*a*a/pow(1.+ndh*ndh*(a*a-1.),2.);
 vec2 keel=(P.xz-vec2(-3.6,-11.99))/vec2(2.9,1.92);
 float shelter=1.-.7*exp(-dot(keel,keel));
 float range=distance(P,cameraPosition);
 float pathAlong=dot(P.xz-P.y*sun.xz/sun.y,vec2(.95,.46));
 float aperture=.49+.58*smoothstep(-.66,.75,sin(pathAlong*.67+.3*sin(P.z)));
 // A wide, filtered return illuminates the ridge opposite the wreck.
 float bank=exp(-.085*pow(abs(L.x+8.47),2.))+.56*exp(-.49*pow(abs(L.x+2.43),2.));
 float beam=irradiance()*shelter*mix(aperture+.92*bank,1.,neutral);
 float sky=.28+.72*max(normal.y,0.);
 #ifdef STONE
 // Attenuate glints on the fine silt coating and let ridges catch diffuse light.
 key+=.082*(1.-shadow)*smoothstep(.16,.82,n.y);
 spec*=1.-.79*mantle;
 #endif
 vec3 base=pow(max(albedo,vec3(.002)),vec3(2.2));
 #ifdef STONE
 base=mix(base,vec3(dot(base,vec3(.28,.57,.15))),.47)*2.02;
 #else
 base=mix(base,vec3(dot(base,vec3(.29,.57,.14))),.86)*.487;
 #endif
 vec3 direct=mix(vec3(1.66,1.135,1.046),vec3(2.8,2.8,2.8),neutral);
 vec3 ambient=mix(vec3(.181,.127,.158),vec3(.47,.5,.54),neutral);
 float horizon=max(0.,1.-abs(dot(n,v)));
 vec3 bounce=(1.-neutral)*(vec3(.093,.037,.042)*sky*horizon+bank*vec3(.51,.362,.334)*sky);
 vec3 transport=(base*(key*direct*beam+ambient*sky+bounce)+key*spec*direct*beam)*ao;
 vec3 scatter=mix(vec3(.107,.022,.037),vec3(.12,.14,.15),neutral);
 vec3 color=pow(max(transport,vec3(0.)),vec3(.455));
 float haze=smoothstep(6.5,21.,range);
 color*=mix(vec3(.94,.85,.87),vec3(1.),neutral);
 color*=mix(.48,1.,smoothstep(5.4,10.1,range));
 color=mix(color,scatter,.86*haze);
 float extinction=1.-smoothstep(12.,25.,range);
 gl_FragColor=vec4(color*extinction,extinction);
}`;

export async function material(host,stone,shared){
 const loader=new T.TextureLoader();
 // Preserve the floor material API and its disposal contract.
 const names=stone
   ?['stone-base.jpg?v=0a81149dd469','stone-surface.jpg?v=700e77a10afe','joints.jpg?v=e0373d63d36c']
   :['silt-base.jpg?v=873f38474498','silt-surface.jpg?v=7f2fab41f8d6'];
 const [pigment,relief,grainMap=relief]=await Promise.all(names.map(async(name,i)=>{
   const tex=await loader.loadAsync(new URL(name,import.meta.url).href);
   if(stone&&i<2)tex.flipY=false;else tex.wrapS=tex.wrapT=T.RepeatWrapping;
   tex.anisotropy=1;
   return {value:tex}
 }));
 const arm=pigment,strata=grainMap;
 return new T.ShaderMaterial({uniforms:{...host,...shared,strata,grainMap,pigment,relief,arm},defines:stone?{STONE:1}:{},
   vertexShader,fragmentShader,side:T.DoubleSide,forceSinglePass:true,transparent:false,depthWrite:true});
}
