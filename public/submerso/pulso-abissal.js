// Pulso Abissal: adaptação da grade de pressão e cisalhamento do Tech Lab.
// A emissão depende exclusivamente da perturbação mecânica.
const DT=1/60,C=34,NU=2.2,DRAG=.55,PDECAY=.35,REFRACT=2.8,TAU=.75;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,x)=>{let k=clamp((x-a)/(b-a));return k*k*(3-2*k)};
export function createPulseField(count=360,seed=20261229,aspect=1.5){
 const H=48,W=Math.round(H*clamp(aspect,.5,2)),N=W*H;
 const rand=()=>{seed=seed+0x6D2B79F5|0;let q=Math.imul(seed^seed>>>15,1|seed);q=q+Math.imul(q^q>>>7,61|q)^q;return ((q^q>>>14)>>>0)/4294967296};
 let u=new Float32Array(N),v=new Float32Array(N),u2=new Float32Array(N),v2=new Float32Array(N);
 const p=new Float32Array(N),stim=new Float32Array(N),sponge=new Float32Array(N);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++)sponge[y*W+x]=.82+.18*smooth(0,5,Math.min(x,y,W-1-x,H-1-y));
 const organisms=[];
 while(organisms.length<count){
  const x=2+rand()*(W-4),y=2+rand()*(H-4);
  if(rand()>.55+.3*Math.sin(x*.071+2*Math.sin(y*.053))+.25*Math.sin(y*.094-x*.031))continue;
  organisms.push({x,y,hx:x,hy:y,z:rand(),size:.55+rand()*.95,
   theta:.085+.2*rand()**1.6,delay:.015+.05*rand(),wait:-1,age:99,rest:0,amp:0,glow:0,warm:0});
 }
 let time=0,nextAuto=1.2,accumulator=0,triggered=0;
 function sample(f,x,y){
  x=clamp(x,0,W-1.001);y=clamp(y,0,H-1.001);
  const ix=x|0,iy=y|0,fx=x-ix,fy=y-iy,i=iy*W+ix;
  return (f[i]*(1-fx)+f[i+1]*fx)*(1-fy)+(f[i+W]*(1-fx)+f[i+W+1]*fx)*fy;
 }
 function perturb(cx,cy,amp,fx=0,fy=0){
  for(let y=Math.max(1,cy-9|0);y<Math.min(H-1,cy+10);y++)
   for(let x=Math.max(1,cx-9|0);x<Math.min(W-1,cx+10);x++){
    const g=Math.exp(-((x-cx)**2+(y-cy)**2)/10.24),i=y*W+x;
    p[i]+=amp*g;u[i]+=(fx-u[i])*g*.6;v[i]+=(fy-v[i])*g*.6;
   }
 }
 function tick(auto){
  time+=DT;
  if(auto&&time>=nextAuto){
   const angle=rand()*Math.PI*2;
   // Corrente local e onda de pressão, não um comando para acender.
   const strength=Math.min(1,Math.sqrt(W/72));
   const side=rand()<.5?.14:.64;
   perturb(W*(side+.22*rand()),H*(.16+.68*rand()),(.38+.22*rand())*strength,Math.cos(angle)*3.5*strength,Math.sin(angle)*3.5*strength);
   nextAuto=time+4+2.9*rand();
  }
  const visc=NU*DT,damp=Math.exp(-DRAG*DT),pd=Math.exp(-PDECAY*DT);
  for(let y=1;y<H-1;y++)for(let x=1,i=y*W+1;x<W-1;x++,i++){
   const lu=u[i-1]+u[i+1]+u[i-W]+u[i+W]-4*u[i],lv=v[i-1]+v[i+1]+v[i-W]+v[i+W]-4*v[i];
   u2[i]=(u[i]+visc*lu-C*C*DT*(p[i]-p[i-1]))*damp*sponge[i];
   v2[i]=(v[i]+visc*lv-C*C*DT*(p[i]-p[i-W]))*damp*sponge[i];
  }
  [u,u2]=[u2,u];[v,v2]=[v2,v];
  for(let y=1;y<H-1;y++)for(let x=1,i=y*W+1;x<W-1;x++,i++)
   p[i]=(p[i]-DT*(u[i+1]-u[i]+v[i+W]-v[i]))*pd*sponge[i];
  for(let y=1;y<H-1;y++)for(let x=1,i=y*W+1;x<W-1;x++,i++){
   const normal=(u[i+1]-u[i])-(v[i+W]-v[i]);
   const cross=.25*(u[i+W]+u[i+W+1]-u[i-W]-u[i-W+1]+v[i+1]+v[i+W+1]-v[i-1]-v[i+W-1]);
   stim[i]=2.6*Math.hypot(normal,cross)/C+Math.abs(p[i]);
  }
  for(const o of organisms){
   const gain=DT*(1-.6*o.z);
   o.x=clamp(o.x+sample(u,o.x,o.y)*gain+(o.hx-o.x)*.35*DT,1,W-2);
   o.y=clamp(o.y+sample(v,o.x,o.y)*gain+(o.hy-o.y)*.35*DT,1,H-2);
   o.rest=Math.max(0,o.rest-DT);
   if(o.wait<0&&o.rest===0){
    const s=sample(stim,o.x,o.y)*(1-.3*o.z);
    if(s>o.theta){o.wait=o.delay;o.amp=Math.min(1,.55+(s-o.theta)*2)}
   }
   if(o.wait>=0){
    o.wait-=DT;
    if(o.wait<0){o.age=0;o.rest=REFRACT;triggered++}
   }
   o.age+=DT;
   o.glow=o.age<6?o.amp*Math.min(1,o.age/.11)*Math.exp(-o.age/TAU):0;
   o.warm=o.age<8?o.amp*(o.age/.6)*Math.exp(1-o.age/.6)*.45:0;
  }
 }
 return {W,H,organisms,perturb,step(dt,auto=true){
  accumulator+=clamp(dt,0,.08);
  while(accumulator+1e-9>=DT){tick(auto);accumulator-=DT}
 },get triggered(){return triggered}};
}
let field,fieldAspect=0;
// Reutiliza a mesma camada de vida do oceano. Nem scroll nem cursor acionam
// emissão: a profundidade regula apenas a visibilidade das criaturas.
export function drawAbyssalPulse(ctx,view,dt){
 const aspect=view.width/view.height;
 if(!field||Math.abs(aspect-fieldAspect)>.12){fieldAspect=aspect;field=createPulseField(view.width<700?220:360,20261229,aspect)}
 field.step(dt);
 const strength=smooth(.18,.42,view.depth);
 if(strength===0)return;
 const {width:w,height:h}=view,scale=Math.min(w,h)/850,prior=ctx.globalAlpha;
 for(const o of field.organisms){
  if(o.glow<.035&&o.warm<.025)continue;
  const point={x:o.x/field.W*w,y:o.y/field.H*h};
  const {x,y}=view.refract?view.refract(point):point;
  const edge=smooth(0,26,Math.min(x,w-x,y,h-y));
  const alpha=prior*(o.glow+.24*o.warm)*strength*edge*(1-.68*o.z)*.83;
  if(alpha<.018)continue;
  // Focos menores e mais absorvidos em planos distantes; sem manchas
  // de iluminação em tela inteira nem brilho do cursor.
  const radius=clamp(o.size*scale*(1-.42*o.z)*1.65,1,2.45),halo=radius*(2.5+.7*(1-o.z));
  const g=ctx.createRadialGradient(x,y,0,x,y,halo);
  g.addColorStop(0,'rgba(228,243,237,'+alpha+')');
  g.addColorStop(.22,'rgba(168,216,207,'+(alpha*.54)+')');
  g.addColorStop(.54,'rgba(200,137,151,'+(alpha*.13)+')');
  g.addColorStop(1,'transparent');
  ctx.fillStyle=g;ctx.fillRect(x-halo,y-halo,halo*2,halo*2);
 }
}
