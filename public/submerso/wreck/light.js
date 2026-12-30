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
 vec2 f=(waveField(a*3.7+vec2(.35,.27),2.6).ba*255.-128.)*.00404;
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
 vec4 fibers=texture2D(oak,uv,.38);
 float patches=.64*n(P.xy*2.38)+.36*n(P.zy*6.7);
 float age=.55+.62*patches+.27*n(P.xy*12.5);
 float deposit=.76+.24*n(P.xy*3.2+P.z);
 vec3 base=pow(pigment,vec3(1.54))*vec3(.63,.62,.7)*age*(.52+fibers.x*.77);
 float up=clamp(nor.y,0.,1.);
 float silt=smoothstep(.47,.86,patches+.12*up);
 base=mix(base,vec3(.17,.11,.09),.44*silt);
 nor=normalize(nor+vec3(fibers.ba-.5,0.)*.22);
 float nl=max(.0,dot(nor,sun));

 vec3 H=normalize(V+sun);
 float a=.55+.28*fibers.g;
 float nh=clamp(dot(nor,H),0.,1.);
 float D=a*a/pow(1.+nh*nh*(a*a-1.),2.);
 float spec=.007*D*(.4+.6*nl);
 float light=waterLight(P);
 float elevation=smoothstep(-.3,4.2,P.y);
 vec3 key=vec3(2.74,1.05,.71)*(base*nl+spec)*(.15+.85*elevation)*light;
 vec3 ambient=vec3(.075,.016,.018)*base;
 vec3 lit=pow(ambient+key,vec3(.48));
 // Integrate sediment along the view path. The bottom and the lee of the wreck
 // become more turbid. All fragments use world coordinates, independent of screen position.
 float optical=.025*range;
 for(int k=0;k<5;k++){
   vec3 q=mix(cameraPosition,P,(float(k)+.5)/5.);
   float lee=smoothstep(-5.05,-1.1,q.x+.21*(q.y-3.))*(1.-smoothstep(-10.,-6.,q.z));
   optical+=range*.2*(.36*exp(-max(-.8,q.y)*1.18)+lee*1.77+.18*smoothstep(4.,9.,q.y));
 }
 float trans=exp(-density*optical-.77*(1.-smoothstep(.4,2.55,P.y)));
 vec3 shade=lit*vec3(.92,.76,.78)*deposit*mix(1.,.81,d);
 gl_FragColor=vec4(shade,trans);
}`;
