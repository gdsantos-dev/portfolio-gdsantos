// The surface slope used for each world-space light path is supplied by the host.
export const surface=`
uniform vec3 sun;
uniform sampler2D oak, currentField, nextField, grain;
uniform float blend;
uniform float t,density,d;
uniform vec2 resolution;
varying vec3 pigment,P,N,wood;
float n(vec2 uv){return texture2D(grain,uv/256.).r;}
vec4 waveField(vec2 p,float lod){return mix(textureLod(currentField,p,lod),textureLod(nextField,p,lod),blend);}
float waterLight(vec3 pos){
 vec2 a=(pos.xz-pos.y*sun.xz/sun.y)/24.;
 vec2 slope=(waveField(a,1.7).rg*255.-128.)*.00404;
 #ifdef LOW
 vec2 f=vec2(0.);
 #else
 vec2 f=(waveField(a*3.7+vec2(.35,.27),2.6).ba*255.-128.)*.00404;
 #endif
 vec2 cover=min(vec2(1.),vec2(resolution.x/resolution.y/1.5,1.5*resolution.y/resolution.x));
 vec2 q=(gl_FragCoord.xy/resolution-.5)*vec2(1.,-1.)*cover+.5;
 q.y+=.46*d;
 float x=(q.x-.29)/(q.y+.27);
 vec2 s=vec2((x-.36)*.41-.095,.187+q.y*.029);
 vec2 v=(waveField(s,1.35).xy*255.-128.)*.00404;
 return clamp(1.19+4.6*(v.x+.65*v.y)+1.25*slope.x+.44*f.x,.34,1.95);
}
void main(){
 vec3 V=normalize(cameraPosition-P);
 vec3 nor=normalize(N);if(dot(nor,V)<0.)nor=-nor;
 float range=distance(cameraPosition,P);
 vec2 uv=wood.z>.5?vec2(wood.x*.29,wood.y*.23+wood.x*.006):vec2(P.x-.59*P.z,P.y+.117*P.x-.14*P.z)*vec2(.38,.88);
 uv.y+=.022*n(uv*vec2(11.,17.))+.0045*n(uv*vec2(83.,99.));
 vec4 fibers=texture2D(oak,uv,-.3);
 vec2 plane=vec2(P.x-.73*P.z,P.y+.14*P.x);
 float patches=.49*n(plane*2.77)+.28*n(plane*9.27)+.23*n(plane*43.);
 float age=smoothstep(.16,.78,patches);
 float deposit=.82+.18*n(plane*3.2);
 float cut=smoothstep(.46,.75,n(uv*vec2(9.,133.)))*smoothstep(.43,.68,n(uv*vec2(7.,21.)));
 float fissure=clamp(fibers.x*1.38-.16*cut,0.,1.);
 vec3 base=pow(pigment,vec3(1.61))*vec3(.79,.775,.78)*(.52+.89*age)*(.35+fissure);
 float up=max(nor.y,0.);
 float silt=smoothstep(.57,.82,patches+.17*up);
 base=mix(base,vec3(.261,.213,.188)*length(pigment),.79*silt);
 float iron=step(2.5,wood.z);
 vec3 oxide=mix(vec3(.023,.018,.017),vec3(.18,.081,.039),age*age);
 base=mix(base,oxide*(.34+.86*patches)*(.43+.98*length(pigment)),iron);
 vec3 a1=dFdx(P),a2=dFdy(P);
 vec2 b1=dFdx(uv),b2=dFdy(uv);
 vec3 T=cross(a2,nor)*b1.x+cross(nor,a1)*b2.x,B=cross(a2,nor)*b1.y+cross(nor,a1)*b2.y;
 nor=normalize(nor+((fibers.b-.5)*T+(fibers.a-.5)*B)*1.54*inversesqrt(max(1.e-14,max(dot(T,T),dot(B,B)))));
 // Broad scattered skylight reaches the open bow even on downward facing strakes.
 float nl=max(.0,dot(nor,sun));
 vec3 path=P-sun*(P.y/sun.y);
 float diffuse=.23+.49*max(dot(nor,normalize(vec3(-.68,.22,.69))),0.);
 float transport=.68+.30*smoothstep(-.66,.75,sin(dot(path.xz,vec2(.95,.46))*.67+.3*sin(P.z)));

 vec3 H=normalize(V+sun);
 float a=.55+.28*fibers.g;
 float nh=clamp(dot(nor,H),0.,1.);
 float D=a*a/pow(1.+nh*nh*(a*a-1.),2.);
 float spec=.004*D*(.4+.6*nl);
 float light=waterLight(P);
 float elevation=smoothstep(-.3,4.2,P.y);
 vec3 key=vec3(2.43,1.27,1.035)*(base*nl+spec)*(.32+.68*elevation)*light*transport;
 key+=vec3(1.62,1.04,.931)*base*diffuse*(.36+.64*elevation)*(.53+.47*light);
 vec3 ambient=vec3(.193,.085,.098)*base;
 vec3 lit=pow(ambient+key,vec3(.48));
 // Integrate sediment along the view path. The bottom and the lee of the wreck
 // become more turbid. All fragments use world coordinates, independent of screen position.
 float optical=.019*range;
 for(int k=0;k<5;k++){
   vec3 q=mix(cameraPosition,P,(float(k)+.5)/5.);
   float lee=smoothstep(-4.18,-1.26,q.x+.21*(q.y-3.))*(1.-smoothstep(-10.,-6.,q.z));
   optical+=range*.2*(.207*exp(-max(-.8,q.y)*1.18)+lee*1.12+.108*smoothstep(4.,9.,q.y));
 }
 float contact=smoothstep(-.28,1.69,P.y);
 float trans=exp(-density*optical-.73*(1.-contact));
 lit*=.44+.56*contact;
 vec3 shade=lit*vec3(.985,.945,.97)*deposit*mix(1.,.81,d);
 gl_FragColor=vec4(shade,trans);
}`;
