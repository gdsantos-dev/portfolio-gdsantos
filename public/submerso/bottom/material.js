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
 vec2 coord=P.xz*.69;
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
 float depositMix=smoothstep(.18,.6,drift+.15*sin(P.z*.8+P.x*.29));
 float band=L.z*20.9-6.21*L.x+2.18*sin(.88*L.x+.49*L.z)+drift*.94;
 float ripple=sin(band)+.32*sin(2.*band+.3);
 float sand=(.71+.29*cos(.63*L.x+.98*L.z))*(1.-smoothstep(.24,.71,drift));
 float vary=smoothstep(.17,.76,grit.r+.14*drift);
 detail.xy=detail.xy*(.068+.18*depositMix)+.122*(texture2D(relief,fineUV).xy*2.-1.);
 detail.xy+=vec2(.235,.457)*ripple*sand;
 albedo=mix(vec3(.347,.346,.343),albedo,.068+.107*depositMix)*(.88+.266*grit.r)*(.973+.24*sand*ripple);
 // Fine sediment fills the trough. Larger grains remain on its scoured margins.
 float basin=smoothstep(.28,.72,drift+.21*sin(.57*L.x-.24*L.z)+.079*grit.r);
 albedo*=mix(vec3(.88,.88,.86),vec3(1.19,1.22,1.23),basin)*(.81+.31*vary);
 detail.xy*=1.11-.55*basin;
 #endif
 vec3 normal=normalDetail(n,coord,detail);
 #ifdef STONE
 // R and G encode surface gradients, B the cavities between mineral plates.
 vec3 weights=n*n;weights*=weights;weights/=dot(weights,vec3(1.));
 vec3 s=P*.34;
 s.y+=.221*s.x+.071*s.z;
 vec3 aX=texture2D(grainMap,s.zy).rgb;
 vec3 aY=texture2D(grainMap,s.xz).rgb;
 vec3 aZ=texture2D(grainMap,s.xy).rgb;
 vec3 joint=vec3(aX.b,aY.b,aZ.b);
 float mineral=dot(joint,weights);
 vec3 bump=(vec3(0.,aX.g,aX.r)-vec3(0.,.5,.5))*weights.x
          +(vec3(aY.r,0.,aY.g)-vec3(.5,0.,.5))*weights.y
          +(vec3(aZ.r,aZ.g,0.)-vec3(.5,.5,0.))*weights.z;
 // Broken mineral grains along the bedding, finer than the joint network.
 vec2 grainUV=vec2(s.x-.62*s.z,s.y+.48*s.z)*3.26;
 float chips=texture2D(grainMap,grainUV).b;
 mineral+=.31*(chips-.57);
 float dust=smoothstep(.44,.94,n.y)*smoothstep(.34,.68,mineral);
 float crevice=1.-smoothstep(.22,.56,mineral);
 float feldspar=smoothstep(.40,.79,mineral+.29*(albedo.r-.29));
 float mantle=dust*(.69+.23*sin(4.7*s.x+3.1*s.z));
 vec3 matrixColor=mix(vec3(.23,.254,.29),vec3(.45,.422,.389),feldspar);
 albedo=mix(albedo,matrixColor,.30+.55*margin)*clamp(.61+.62*chips,.61,1.13);
 albedo*=mix(vec3(.73,.75,.78),vec3(1.15,1.145,1.1),feldspar);
 material.r*=1.-.67*crevice;
 material.g=clamp(material.g+.2*crevice+.17*mantle+.09-.18*feldspar,.51,.96);
 normal=normalize(mix(normal,n,.58*margin)+2.17*(bump-n*dot(bump,n)));
 albedo=mix(albedo,vec3(.34,.322,.304),.45*mantle);
 normal=normalize(mix(normal,n,.17*mantle));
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
 float ao=exp(-.246*cavity)*(.23+.77*material.r);
 #ifndef STONE
 // A high adjacent lip shelters small drift pockets. Avoid a continuous edge outline.
 float exposure=smoothstep(.09,1.89,cavity);
 albedo=mix(albedo,vec3(.274,.254,.224),exposure*(.11+.48*depositMix));
 #endif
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
 float beam=irradiance()*shelter*mix(aperture+.39*bank,1.,neutral);
 float sky=.28+.72*max(normal.y,0.);
 #ifdef STONE
 // Attenuate glints on the fine silt coating and let ridges catch diffuse light.
 key+=.082*(1.-shadow)*smoothstep(.16,.82,n.y);
 spec*=1.-.79*mantle;
 #endif
 vec3 base=pow(max(albedo,vec3(.002)),vec3(2.2));
 #ifdef STONE
 base=mix(base,vec3(dot(base,vec3(.28,.57,.15))),.47)*2.15;
 #else
 base=mix(base,vec3(dot(base,vec3(.29,.57,.14))),.86)*.487;
 #endif
 vec3 direct=mix(vec3(1.66,1.135,1.046),vec3(2.8,2.8,2.8),neutral);
 vec3 ambient=mix(vec3(.165,.106,.141),vec3(.47,.5,.54),neutral);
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
   ?['stone-base.jpg?v=0a81149dd469','stone-surface.jpg?v=700e77a10afe','joints.jpg?v=5a07a272122b']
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
