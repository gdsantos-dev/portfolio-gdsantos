import * as T from './three.js';
import {vec,random,batch,surface,tint,noise} from './geometry.js';

export function wreck(lite=false){
 const {push,beam,pole,cord,end}=batch(),rand=random(973);
 const tar=[.135,.085,.093],oak=[.67,.41,.265],rust=[.352,.164,.102],fibre=[.31,.182,.13];
 // Bow at port end of the local X axis. The stern shears off below the poop.
 const rail=x=>3.24+.017*x*x-.083*x;
 const flare=x=>2.11*(1-Math.pow(Math.abs(x/6.4),2.28));
 function skin(x,t,s,dr=0){
   return vec(x*(.838+.162*t),-.88+t*(rail(x)+.88),s*(.09+dr+flare(x)*Math.max(0,Math.sin(t*1.92))**.69));
 }
 const edge=(x,s)=>skin(x,1,s);
 for(const s of [-1,1]){
   for(let i=0;i<19;i++){
     const a=i/19,b=(i+.945)/19;
     const strips=[[-6.33,5.5-rand(.08,.83)]];
     if(s===1&&i>=7){
       const gap=Math.sin((i-7)/14*Math.PI);
       strips.splice(0,1,[-6.33,1.94-1.76*gap+rand(-.82,.43)],[2.18+1.74*gap+rand(-.2,.47),5.42-rand(.21,1.26)]);
     }
     for(const [lo,hi] of strips){
       if(hi-lo<.22||i>16&&hi>4&&rand()<.22)continue;
       const shade=rand(.74,1.06);
       const finish=i===17||i===12?tar:oak;
       const count=Math.ceil((hi-lo)*(lite?4:9));
       const board=surface(count,8,(u,v,j,k)=>{
         const fray=(j===count&&hi<5.3||j===0&&lo>0)?rand(-.185,.19):0;
         const x=lo+u*(hi-lo)+fray;
         const bevel=k===0||k===8?-.008:0;
         const warp=.0034*noise(x*2.2,i)+.0015*noise(x*9,i);
         return skin(x,a+(b-a)*v+warp,s,.04+.014*(1-v)+.023*noise(x*2,i)+bevel);
       });
       push(board,(x,y,z)=>tint(finish,shade*(.76+.12*noise(x*2,y*18)+.067*y)),id=>[
         lo+id%(count+1)/count*(hi-lo)+13*i,Math.floor(id/(count+1))/8,1]);
       const wire=new T.CatmullRomCurve3(Array.from({length:count+1},(_,j)=>skin(lo+(hi-lo)*j/count,b,s,.015)));
       push(new T.TubeGeometry(wire,count,.015,6,false),tint(rust,shade));
     }
   }
   for(let j=0;j<=22;j++){
     const x=-6.18+j*.53;
     const high=s===1&&x>0&&x<4.5?rand(.5,1.08):1.005;
     const spine=Array.from({length:13},(_,k)=>skin(x,high*k/12,s,-.075));
     push(new T.TubeGeometry(new T.CatmullRomCurve3(spine),16,.102,12),tint(oak,rand(.43,.78)));
     if(j%2===0&&high>=1&&x<4.9){
       const foot=edge(x,s),top=foot.clone().add(vec(.01,.52,s*.04));
       pole(foot,top,.046,rust);
       if(x<-.93||s<0&&x<3.4){
         const next=edge(x+1.06,s).add(vec(0,.52,s*.04));
         pole(top,next,.046,oak);pole(top.clone().add(vec(0,-.26,0)),next.clone().add(vec(0,-.26,0)),.026,rust);
       }
     }
   }
   for(const [a,b] of [[-6.32,.46],[3.58,4.6]]){
     const curve=new T.CatmullRomCurve3(Array.from({length:22},(_,i)=>edge(a+(b-a)*i/21,s)));
     push(new T.TubeGeometry(curve,32,.102,14),oak);
   }
   for(let j=0;j<5;j++){
     const x=-4.91+j*1.03;
     const p=skin(x,.829,s,.13);
     const rot=Math.atan(s*.72*(x/6.4));
     const collar=new T.CylinderGeometry(.192,.194,.084,36);collar.rotateX(Math.PI/2);collar.rotateY(rot);collar.translate(...p);push(collar,tar);
     p.add(vec(Math.sin(rot),0,Math.cos(rot)).multiplyScalar(.046*s));
     const ring=new T.TorusGeometry(.169,.032,10,40);ring.rotateY(rot);ring.translate(...p);push(ring,rust);
     const dark=new T.CircleGeometry(.161,40);dark.rotateY(rot);dark.translate(...p);push(dark,[.004,.003,.003]);
   }
 }
 // Deck beams, ragged planking and rib stubs.
 for(let j=0;j<18;j++){
   const x=-5.97+.605*j;
   if(x>.2&&x<3.5&&rand()>.34)continue;
   const a=skin(x,.912,-1),b=skin(x,.912,1);
   if(x>.2)b.z*=rand(-.56,.53);
   beam(a,b,.157,.15,rust);
 }
 for(let j=-8;j<=8;j++){
   const z=j*.219;
   const left=-6.15*Math.sqrt(1-Math.abs(z)/2.27);
   const right=j>0?rand(-.31,.83):rand(1.65,4.6);
   if(j===-3||j===4)continue;
   push(surface(24,1,(u,v)=>{
     const x=left+u*(right-left);
     return vec(x,rail(x)-.338+.025*noise(x,j),z+v*.204);
   }),tint(oak,rand(.47,.9)));
 }
 const stem=edge(-6.32,1);stem.z=0;
 beam(vec(-5.32,-.87,0),stem.clone().add(vec(-.08,.52,0)),.27,.32,rust);
 const sprit=vec(-9.15,5.46,.06);
 pole(vec(-4.25,3.76,0),sprit,.148,tint(oak,.6),.060);
 for(let i=0;i<7;i++)pole(vec(-6.42-.058*i,4.49+i*.019,.03),vec(-6.46-.058*i,4.51+i*.019,.03),.145,fibre);
 cord(sprit,vec(-6.02,2.44,.04),.43,.024,tar);
 // A snapped mast with a hanging yard, shrouds, ratlines and slack backstays.
 const base=vec(-1.68,2.5,0),peak=vec(-2.45,8.38,.08);
 pole(base,peak,.246,oak,.141);
 for(let i=0;i<14;i++){
   const q=peak.clone().add(vec(rand(-.085,.085),-.23,rand(-.08,.08)));
   pole(q,q.clone().add(vec(rand(-.142,.064),rand(.24,.83),rand(-.08,.11))),.048,oak,.006);
 }
 const mast=t=>base.clone().lerp(peak,t);
 for(const t of [.15,.19,.55,.71,.734,.93])pole(mast(t),mast(t+.012),.259-.087*t,tar);
 const yardA=vec(-4.94,5.76,1.37),yardB=vec(.25,7.67,-1.14);
 pole(yardA,yardB,.077,rust,.062);
 cord(yardA,mast(.94),.3,.028,tar);cord(yardB,mast(.94),.21,.028,tar);
 cord(sprit,mast(.91),1.07,.03,fibre);cord(mast(.87),edge(4.06,-1),1.19,.027,tar);
 for(const s of [-1,1]){
   const a=edge(-3.36,s),b=edge(-1.34,s);
   for(let i=0;i<5;i++)cord(a.clone().lerp(b,i/4),mast(.78),.095,.019,tar);
   for(let i=0;i<13;i++){
     const u=.066*i;
     if(i===5||i===8)continue;
     cord(a.clone().lerp(mast(.78),u),b.clone().lerp(mast(.78),u),.07,.013,fibre);
   }
 }
 // Strips of waterlogged sail, missing cloth at the torn edge.
 for(let j=0;j<9;j++){
   if(j===2||j===4||j===6)continue;
   const drop=rand(.23,1.43);
   push(surface(19,22,(u,t,i,k)=>{
     const v=(j+u*.963)/9;
     const p=yardA.clone().lerp(yardB,v);
     p.y-=t*drop*(1.09+.24*noise(i*.27,j)+.09*u)+t**5*.15*noise(i,j);
     p.z+=Math.sin(t*2.2)*(.29+.089*Math.cos(v*28))+t*(.075*Math.cos(v*117+t)+.018*noise(k,j));
     p.x+=t*.28;return p;
   }),tint([.48,.364,.27],rand(.91,1.46)),id=>[id%20/19,Math.floor(id/20)/22,2]);
 }
 // Short aft stump and fallen spar.
 pole(vec(3.4,.21,-.72),vec(4.55,5.14,-.64),.21,oak,.124);
 pole(vec(3.94,4.24,-.64),vec(7.77,.22,1.3),.116,rust,.08);
 cord(vec(4.55,5.14,-.64),vec(.25,7.67,-1.14),2.4,.021,tar);

 // Calcareous growth collects on seams, iron bands and the exposed handrail.
 for(let j=0;j<(lite?39:86);j++){
   const x=rand(-6.05,-.4),t=rand(.36,.996),w=rand(.021,.086);
   for(let i=0;i<rand(5,18);i++){
     const a=Math.min(1,t+rand(-.024,.024));
     if(Math.abs(a-.829)<.077)continue;
     const q=skin(x+rand(-.23,.23),a,1,.051);
     const r=w*rand(.18,.85),shell=new T.CylinderGeometry(r*.39,r,r*1.33,8,1,true);shell.rotateX(1.61);
     shell.scale(1,rand(.79,1.24),.82);shell.translate(...q);
     push(shell,tint([.5,.395,.315],rand(.62,1.06)));
   }
 }
 for(let i=0;i<38;i++){
   const u=i/37,x=-5.6+u*.9;
   const q=skin(x,.77-.52*u,1,.16+.14*Math.sin(Math.PI*u));
   const link=new T.TorusGeometry(.046,.013,5,11);
   link.scale(1,1.56,1);link.rotateY(.67+1.57*(i%2));link.rotateZ(.41);
   link.translate(...q);push(link,rust);
 }
 // Broken strakes expose a split end rather than a machined flat cut.
 for(let j=0;j<16;j++){
    const h=rand(.49,.94),x=rand(.1,.32)+1.85-1.76*Math.sin((h*19-7)/14*Math.PI);
    const a=skin(x-.85,h,1,.044),b=skin(x+rand(.02,.63),h+rand(-.024,.024),1,rand(.04,.22));
    pole(a,b,rand(.017,.04),tint(oak,rand(.56,.91)),.005);
 }
 const g=end();
 g.rotateX(.164);g.rotateZ(-.138);g.rotateY(.53);g.translate(-.1,-.61,-13.55);
 return g;
}
