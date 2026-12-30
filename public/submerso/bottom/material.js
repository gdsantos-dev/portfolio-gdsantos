import * as T from '../wreck/three.js';

const vertexShader=`
varying vec3 P,N,L;
varying vec2 st;
varying float margin;
void main(){
 st=uv;
 margin=smoothstep(.736,.96,length(position.xz));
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
uniform sampler2D strata,grainMap,pigment,relief,arm,atlas,currentField,nextField;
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
 return clamp(.83+3.3*(v.x+.65*v.y)+2.1*slope.x,.31,1.65);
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
 vec2 coord=P.xz*.69;
 float drift=texture2D(pigment,P.xz*.068).r;
 coord+=vec2(drift*.08,.11*sin(P.x*.77+P.z*.34));
 #endif
 vec3 albedo=texture2D(pigment,coord).rgb;
 vec3 material=texture2D(arm,coord).rgb;
 vec3 detail=texture2D(relief,coord).rgb*2.-1.;
 #ifndef STONE
 vec2 fineUV=mat2(.8,-.6,.6,.8)*coord*2.73;
 vec3 grit=texture2D(pigment,fineUV).rgb;
 float depositMix=smoothstep(.18,.6,drift+.15*sin(P.z*.8+P.x*.29));
 float band=L.z*16.-6.7*L.x+2.7*sin(1.29*L.x+.48*L.z)+drift*1.2;
 float ripple=sin(band)+.28*sin(2.*band);
 float sand=(.68+.32*cos(.87*L.x+.93*L.z))*(1.-smoothstep(.32,.69,drift));
 detail.xy=detail.xy*(.095+.28*depositMix)+.18*(texture2D(relief,fineUV).xy*2.-1.);
 detail.y+=.56*ripple*sand;
 detail.x+=.26*ripple*sand;
 albedo=mix(vec3(.35,.34,.322),albedo,.09+.21*depositMix)*(.75+.51*grit.g)*(.95+.126*sand*ripple);
 #endif
 vec3 normal=normalDetail(n,coord,detail);
 #ifdef STONE
 vec3 weights=pow(abs(n),vec3(4.));weights/=dot(weights,vec3(1.));
 vec3 s=P*1.73;
 s.y+=.24*s.x+.09*s.z;
 vec3 veins=texture2D(strata,s.zy).rgb*weights.x+texture2D(strata,s.xz).rgb*weights.y+texture2D(strata,s.xy).rgb*weights.z;
 vec2 x=texture2D(grainMap,s.zy).rg*2.-1.;
 vec2 y=texture2D(grainMap,s.xz).rg*2.-1.;
 vec2 z=texture2D(grainMap,s.xy).rg*2.-1.;
 vec3 bump=vec3(0.,x.y,x.x)*weights.x+vec3(y.x,0.,y.y)*weights.y+vec3(z,0.)*weights.z;
 // Follow bedding in world space. Vertical rock faces expose more seams.
 float bedding=dot(P,vec3(.22,1.,-.14))+.29*veins.g+.067*sin(4.*P.x+P.z)+.033*cos(5.*P.z-P.y);
 float layer=abs(sin(11.*bedding+2.*sin(bedding*5.)));
 float seam=(1.-smoothstep(.025,.21+fwidth(bedding)*2.,layer))*(1.-abs(n.y))*smoothstep(.06,.32,.41-veins.g);
 albedo=mix(albedo,veins*1.11,.84*margin)*clamp(.14+veins*3.7,.38,1.64)*(1.-.29*seam);
 material.r*=1.-seam*.51;
 normal=normalize(mix(normal,n,.72*margin)+1.58*(bump-n*dot(bump,n)));
 #endif
 float cavity=0.;
 for(int i=0;i<6;i++){
    float a=float(i)*1.04719755;
    vec2 dir=vec2(cos(a),sin(a));
    float nearH=ground(L.xz+.105*dir)-L.y;
    float farH=ground(L.xz+.42*dir)-L.y;
    cavity+=max(smoothstep(.018,.15,nearH),.78*smoothstep(.075,.53,farH));
 }
 float ao=exp(-.31*cavity)*(.15+.85*material.r);
 vec3 l=normalize(sun+vec3(-.12,-.49,-.79));
 // The same incoming direction as the key, in the rotated relief frame.
 vec2 ray=(l*mat3(modelMatrix)).xz/l.y;
 float shadow=0.;
 for(int i=1;i<=8;i++){
   float l=float(i)*float(i)*.048;
   shadow=max(shadow,smoothstep(.025,.075+l*.19,ground(L.xz+ray*l)-L.y-l));
 }

 float key=max(.0,dot(normal,l))*(1.-.89*shadow);
 vec3 H=normalize(v+l);
 float ndh=max(0.,dot(normal,H));
 float rough=clamp(material.g,.42,.97);
 float a=rough*rough;
 float spec=.018*a*a/pow(1.+ndh*ndh*(a*a-1.),2.);
 vec2 keel=(P.xz-vec2(-3.6,-11.99))/vec2(2.9,1.92);
 float shelter=1.-.7*exp(-dot(keel,keel));
 float range=distance(P,cameraPosition);
 float pathAlong=dot(P.xz-P.y*sun.xz/sun.y,vec2(.95,.46));
 float aperture=.49+.58*smoothstep(-.66,.75,sin(pathAlong*.67+.3*sin(P.z)));
 // A wide, filtered return illuminates the ridge opposite the wreck.
 float bank=exp(-.072*pow(abs(L.x+10.5),2.));
 float beam=irradiance()*shelter*mix(aperture+.39*bank,1.,neutral);
 float sky=.35+.65*max(n.y,0.);
 vec3 base=pow(max(albedo,vec3(.002)),vec3(2.2));
 #ifdef STONE
 base=mix(base,vec3(dot(base,vec3(.28,.57,.15))),.52)*1.67;
 #else
 base=mix(base,vec3(dot(base,vec3(.29,.57,.14))),.76)*.38;
 #endif
 vec3 direct=mix(vec3(1.62,1.116,.987),vec3(2.8,2.8,2.8),neutral);
 vec3 ambient=mix(vec3(.108,.058,.096),vec3(.47,.5,.54),neutral);
 float horizon=max(0.,1.-abs(dot(n,v)));
 vec3 bounce=(1.-neutral)*(vec3(.125,.015,.039)*sky*horizon+bank*vec3(.235,.12,.096)*sky);
 vec3 transport=(base*(key*direct*beam+ambient*sky+bounce)+key*spec*direct*beam)*ao;
 vec3 scatter=mix(vec3(.133,.024,.047),vec3(.12,.14,.15),neutral);
 vec3 color=pow(max(transport,vec3(0.)),vec3(.455));
 float haze=smoothstep(6.5,21.,range);
 color*=mix(vec3(.94,.85,.87),vec3(1.),neutral);
 color*=mix(.43,1.,smoothstep(5.4,10.9,range));
 color=mix(color,scatter,.86*haze);
 float extinction=1.-smoothstep(12.,25.,range);
 gl_FragColor=vec4(color*extinction,extinction);
}`;

export async function material(host,stone,shared){
 const loader=new T.TextureLoader();
 const maps=await Promise.all(['diff','nor_gl','arm'].map(async k=>{
   const name=(stone?'coast_rocks_03':'coral_mud_01')+'_'+k+'_1k.jpg';
   const tex=await loader.loadAsync(new URL(name,import.meta.url).href);
   if(stone)tex.flipY=false;else tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=2;
   return {value:tex}
 }));
 const [pigment,relief,arm]=maps;
 const [strata,grainMap]=stone?await Promise.all(['diff','nor_gl'].map(async key=>{
  const value=await loader.loadAsync(new URL('seaside_rock_'+key+'_1k.jpg',import.meta.url).href);
  value.wrapS=value.wrapT=T.RepeatWrapping;value.anisotropy=2;
  return {value}
 })): [pigment,relief];
 return new T.ShaderMaterial({uniforms:{...host,...shared,strata,grainMap,pigment,relief,arm},defines:stone?{STONE:1}:{},
   vertexShader,fragmentShader,side:T.DoubleSide,forceSinglePass:true,transparent:false,depthWrite:true});
}
