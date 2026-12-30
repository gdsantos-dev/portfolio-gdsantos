// Espectro Abissal: oito bandas de 35 nm, líquido rubi fictício.
// Adaptação do modelo do laboratório para o plano de água do portfólio.
const wavelengths=[420,455,490,525,560,595,630,665];
const absorption=[.23,.20,.25,.33,.36,.22,.048,.032];
const diffuseAttenuation=[.26,.23,.29,.38,.41,.25,.060,.042];
const sun=[.82,.97,1.03,1.02,1,.97,.95,.93];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const lobe=(x,m,s1,s2)=>Math.exp(-.5*((x-m)/(x<m?s1:s2))**2);
// As mesmas curvas CIE aproximadas e normalização da iluminação do estudo.
const weights=wavelengths.map(c=>{
 let X=0,Y=0,Z=0;
 for(let l=c-17;l<=c+17;l++){
  X+=1.056*lobe(l,599.8,37.9,31)+.362*lobe(l,442,16,26.7)-.065*lobe(l,501.1,20.4,26.2);
  Y+=.821*lobe(l,568.8,46.9,40.5)+.286*lobe(l,530.9,16.3,31.1);
  Z+=1.217*lobe(l,437,11.8,36)+.681*lobe(l,459,26,13.8);
 }
 return [3.2406*X-1.5372*Y-.4986*Z,-.9689*X+1.8758*Y+.0415*Z,.0557*X-.204*Y+1.057*Z];
});
const normal=[0,1,2].map(k=>weights.reduce((s,w,i)=>s+w[k]*sun[i],0));
function rgb(values){
 let c=[0,1,2].map(k=>values.reduce((sum,v,i)=>sum+v*sun[i]*weights[i][k]/normal[k],0));
 const luminance=.2126*c[0]+.7152*c[1]+.0722*c[2],min=Math.min(...c);
 if(min<0&&luminance>0)c=c.map(v=>v+(luminance-v)*min/(min-luminance));
 return c.map(v=>clamp(v));
}
let previous=-1,cache;
export function spectralOptics(value){
 const d=clamp(value);
 if(d===previous)return cache;
 const z=52*d*d, path=.65*z+2*d,turbidity=.2+.15*d;
 const directBands=[],backBands=[];
 for(let i=0;i<8;i++){
  const l=wavelengths[i],bw=.0025*(550/l)**4.3,bp=(.006+.2*turbidity**1.5)*(550/l)**.5,extra=.035*turbidity*(480/l)**2;
  const c=absorption[i]+extra+bw+bp,kd=diffuseAttenuation[i]+extra+.5*bw+.1*bp;
  const tr=Math.exp(-c*path);
  directBands.push(tr*Math.exp(-kd*z*.18));
  // Separação direta/retroespalhada: integral analítica aproximada no raio.
  backBands.push((bw+bp)/c*(1-tr)*Math.exp(-kd*z*.45));
 }
 const blend=clamp((d-.065)/.29);
 cache={direct:rgb(directBands),back:rgb(backBands).map(v=>v*.48),mix:blend*blend*(3-2*blend)*.90};
 previous=d;
 return cache;
}

// A luz de cada amostra cruza uma distância diferente dentro do meio.
// Atenuação parcial: o motor já inclui extinção escalar; não aplicá-la duas vezes.
const rayTable=Array.from({length:201},(_,i)=>{
 const distance=i*.25, {direct}=spectralOptics(Math.sqrt(distance/52));
 return direct.map(v=>.65+.35*v);
});
export function spectralRay(distance){
 return rayTable[Math.round(clamp(distance*4,0,rayTable.length-1))];
}
