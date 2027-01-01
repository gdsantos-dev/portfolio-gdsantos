precision highp float;
varying vec2 uv;
uniform vec2 size,par;
uniform sampler2D currentField,nextField,lightMap;
uniform float t,d,blend;
uniform vec3 rayTransmission;
#ifdef CURSOR_WAKE
uniform sampler2D wakeField;
uniform float wakeGain;
#endif

// Uma única normal composta, amostrada no ponto de interseção do raio.
vec4 field(vec2 p){
 return (mix(texture2D(currentField,p),texture2D(nextField,p),blend)*255.-128.)*.00404;
}
vec3 swell(vec2 p){
 vec2 a=vec2(.29,-1.25), b=vec2(-1.18,-1.48), r=vec2(1.87,-1.36);
 vec3 phase=vec3(dot(p,a),dot(p,b),dot(p,r))-t*vec3(1.570796327,2.35619449,2.35619449)+vec3(0.,2.,4.18);
 vec3 amp=vec3(.049,.016,.013);
 vec3 grad=amp*cos(phase);
 return vec3(a*grad.x+b*grad.y+r*grad.z,dot(amp,sin(phase)));
}
vec2 normalSlope(vec2 P,float footprint,vec2 longSlope){
 vec2 p=P/24.;
 vec2 main=field(p).xy;
 // O deslocamento orbital das ondas maiores transporta a ondulação curta.
 p-=.0042*main;
 mat2 A=mat2(.977,.213,-.213,.977);
 mat2 B=mat2(.882,-.471,.471,.882);
 vec2 chop=field(A*p*3.7+vec2(.35,.27)).zw*A;
 p-=.00145*chop;
 vec2 fine=field(B*p*9.8+vec2(.17,.69)).zw*B;
 vec2 capillary=field(A*p*20.7+vec2(.41,.18)).xy*A;
 float shortWaves=1.-smoothstep(.009,.046,footprint);
 float crest=clamp(1.+1.65*main.y,.70,1.32);
 return longSlope*.7+main*.80+crest*(chop*.7+fine*.47*shortWaves
     +capillary*.28*(1.-smoothstep(.004,.022,footprint)));
}

// Irradiância no volume a partir das inclinações do mesmo mar na janela solar.
float shafts(vec2 q) {
 float x=(q.x-.29)/(q.y+.27);
 vec2 s=vec2((x-.36)*.41-.095,.187+q.y*.029);
 vec2 v=field(s).xy*.5+.25*(field(s+vec2(.01,0.)).xy+field(s-vec2(.01,0.)).xy);
 vec2 f=field(s*3.7+vec2(.35,.27)).zw;
 float beam=clamp((v.x+v.y*.65)*3.8+f.x*1.35,-1.,1.3);
 return beam*exp(-2.6*(x-.32)*(x-.32))*smoothstep(.05,.32,q.y)*exp(-max(0.,q.y-.34)*4.4);
}

// Cromatismo do meio: luz dourada direta, suspensão rubi e sombra vínica.
vec3 crimson(vec3 v){
 float l=clamp(dot(v,vec3(.10,.62,.28)),0.,1.);
 vec3 c;
 if(l<.12)c=mix(vec3(.026,.003,.012),vec3(.115,.008,.032),l/.12);
 else if(l<.30)c=mix(vec3(.115,.008,.032),vec3(.36,.012,.064),(l-.12)/.18);
 else if(l<.52)c=mix(vec3(.36,.012,.064),vec3(.69,.027,.095),(l-.30)/.22);
 else if(l<.72)c=mix(vec3(.69,.027,.095),vec3(.88,.075,.13),(l-.52)/.20);
 else if(l<.92)c=mix(vec3(.88,.075,.13),vec3(.985,.235,.24),(l-.72)/.20);
 else c=mix(vec3(.985,.235,.24),vec3(1.,.49,.39),(l-.92)/.08);
 float warm=clamp((v.r-.91)/.09,0.,1.)*.055;
 c.gb+=vec2(warm,warm*.55)*(1.-c.gb);
 return c;
}
void main(){
 vec2 cover=min(vec2(1.),vec2(size.x/size.y/1.5,1.5*size.y/size.x));
 vec2 q=(vec2(uv.x,1.-uv.y)-.5)*cover+.5;
 vec2 lens=q;
#ifdef CURSOR_WAKE
 vec2 wake=vec2(0.);
 if(wakeGain>0.){
  vec4 flow=texture2D(wakeField,vec2(uv.x,1.-uv.y));
  wake=(flow.rg*255.-128.)/127.;
  if(flow.a<.99)q+=(flow.ba*255.-128.)/127.*.032*min(size.x,size.y)/size*cover;
  q+=wake*.032*min(size.x,size.y)/size*cover*(1.-.32*d);
 }
#endif
 q.y+=.46*d;
 float X=q.x-.5;
 float elev=.55-q.y-.155*X*X;
 float visibility=smoothstep(.065,.31,elev)*(1.-smoothstep(.14,.61,d));
 // O guia contém apenas cor e iluminação difusa, sem textura de cristas.
 vec3 diffuse=texture2D(lightMap,q).rgb;
 vec3 water=mix(diffuse,vec3(.002,.084,.208)*exp(-2.8*max(0.,q.y-1.)),smoothstep(.85,1.06,q.y));
 if(visibility>0.){
  float y=max(.1,elev+.095);
  vec2 ray=vec2(2.55*X,1.);
  vec2 origin=par*vec2(.21,.13);
  float z=2.5/y;
  vec3 wave=swell(origin+ray*z);
  z=(2.5+wave.z)/y;
  wave=swell(origin+ray*z);
  vec2 P=origin+ray*(2.5+wave.z)/y;
  float footprint=z*z/(2.5*max(800.,size.y/cover.y));
  vec2 slope=normalSlope(P,footprint,wave.xy);
  vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
  vec3 V=normalize(vec3(ray.x,1.58*elev,1.));
  float facing=dot(V,N)-V.y;
  // A inclinação controla tanto a abertura do céu como a largura dos reflexos.
  vec2 sun=vec2(X+.23,q.y-.092);
  float disk=exp(-dot(sun*vec2(31.,48.),sun));
  float blue=smoothstep(.18,.67,diffuse.g);
  float edge=.185-.204*disk-.048*blue;
  float softness=.034+.036*disk+.010*blue+min(.038,.49*footprint);
  float sky=smoothstep(edge-softness,edge+softness,facing);
  float mean=smoothstep(-.157,.157,-edge);
  float flash=smoothstep(.188,.259,facing);
  float rim=exp(-pow(abs((facing-edge-.033)/(.037+footprint*.74)),2.));
  float side=dot(N,normalize(vec3(.82,.0,-.51)));
  float reflected=exp(-38.*side*side);
  float openSky=sky-mean+clamp(facing,-.25,.25)*1.07;
  vec3 response=vec3(.171,.162,.132)*openSky+vec3(.274,.25,.209)*flash;
  response+=vec3(.13,.135,.11)*rim*reflected*(1.-.76*disk);
  response+=disk*vec3(.052,.065,.072);
  water+=response*visibility;
 }
 // A iluminação permanece no mesmo espaço da superfície: q inclui
 // a descida da câmara e o campo FFT é o mesmo das ondas.
 float sunShaft=shafts(q+par*.01);
 water+=vec3(.025,.055,.068)*sunShaft;
 // Ombro suave nas altas luzes.
 vec3 peak=max(water-.86,vec3(0.));
 water=min(water,vec3(.86))+.15*(1.-exp(-peak/.15));
 float depth=3.5+52.*d*d;
 water=crimson(water);
 // Os comprimentos de onda dourados se perdem antes da luz carmesim.
 // A filtragem é aplicada à luz refratada, nunca como uma camada separada.
 vec3 transmitted=mix(vec3(1.),rayTransmission,smoothstep(.045,.22,d));
 water+=vec3(.065,.012,.016)*max(0.,sunShaft)*transmitted;
 vec3 attenuation=exp(-vec3(.068,.125,.106)*(depth-3.5)-vec3(.45,1.03,.70)*d);
 vec3 ambient=vec3(.042,.004,.016)*exp(-vec3(.036,.072,.053)*depth);
 water=water*attenuation+ambient*(1.-attenuation)*(1.24-lens.y*.66);
 #ifdef CURSOR_WAKE
 water+=vec3(1.,.28,.28)*dot(wake,vec2(.32,-.68))*.176*(1.-.35*d);
#endif
 gl_FragColor=vec4(water,1.);
}
