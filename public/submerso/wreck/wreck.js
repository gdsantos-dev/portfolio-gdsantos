import * as T from './three.js';
import {vec,random,batch,surface,tint,noise} from './geometry.js';

export function wreck(lite=false){
 const {push,beam,pole,cord,end}=batch(),rand=random(973);
 const tar=[.135,.085,.093],oak=[.67,.41,.265],rust=[.352,.164,.102],fibre=[.31,.182,.13];
 rust.iron=true;
 // The elevation and the rabbet still meet the original stem and mast.
 const rail=x=>3.23+.018*x*x-.079*x;
 function skin(x,t,s,dr=0){
   const f=Math.min(1,Math.max(0,(x+6.42)/6.42));
   const breadth=2.09*(1-Math.pow(1-f,2.54))*(1-.67*Math.pow(Math.max(0,x)/6,2));
   const section=Math.pow(Math.max(.003,Math.sin(1.84*t)),.62);
   const rake=1-.162*Math.sign(1-t)*Math.abs(1-t)**1.62;
   const stress=.018*noise(2*x,t*9)+.008*noise(x*3.4,t*23);
   return vec(x*rake,-.88+t*(rail(x)+.88),s*(.055+dr+section*breadth+stress))
 }
 const edge=(x,s)=>skin(x,1,s);
 const timber=[.48,.36,.266],heart=[.218,.151,.116];
 // One beveled, solid strake. A broken end splits along individual fibres.
 function strake(side,row,lo,hi,splitA,splitB,bulge,seed){
   const deep=row===12||row===17;
   const far=side<0||row<6;
   const nx=Math.max(4,Math.ceil((hi-lo)*(far?2:lite?4:6))),ny=far?3:lite?5:9;
   const finish=tint(deep?heart:timber,.86+.23*noise(row,side));
   const tip=(j,dir)=>.245*noise(j*.49+seed,dir)+.092*noise(j*3.83,dir*seed)+.093*noise(j*1.65,seed);
   const at=(u,v,back=0)=>{
     const j=v*ny;
     const x=lo+(hi-lo)*u+(splitA?tip(j,1)*(1-u)**6:0)+(splitB?tip(j,-1)*u**6:0);
     const line=row+v*(.933+.039*noise(x*3,row)+.035*noise(x*7,row)+.026*noise(x*19,row));
     const t=(line+.082*noise(2.16*x,row+v)+.116*noise(.8*x,1))/19;
     const bevel=(.015+.011*noise(4*x,row))*(1-Math.min(1,Math.min(v,1-v)*ny));
     const warp=.031*noise(x*2.13,row)+.024*noise(x*7.1,row)+bulge*(splitB?u:1-u)**4;
     return skin(x,t,side,(deep?.103:.044)+warp-bevel-back)
   };
   const wood=id=>[lo+id%(nx+1)*(hi-lo)/nx+row*5.47,Math.floor(id/(nx+1))/ny,1];
   push(surface(nx,ny,atUV), (x,y,z)=>tint(finish,.89+.23*noise(1.32*x,4*y)+.09*noise(x,11*z)),wood);
   function atUV(u,v){return at(u,v)}
   for(const k of [0,1])push(surface(nx,1,(u,v)=>at(u,k,v*.127)),tint(finish,k?.69:.39));
   for(const k of [0,1])if(k?splitB:splitA)
    push(surface(1,ny,(u,v)=>at(k,v,u*.127)),tint(finish,.72))
 }
 for(const s of [-1,1]){
   // Loss of the upper starboard ceiling exposes the cant frames.
   for(let row=0;row<19;row++){
     const holes={8:[-4.93,-4.17],9:[-5.35,-3.59],10:[-5.62,-3.14],11:[-5.18,-2.84],
      13:[-4.73,-3.47],14:[-5.08,-3.24],15:[-4.8,-2.96],16:[-4.43,-3.01],17:[-4.03,-3.09],18:[-5.47,-3.45]};
     const gap=s>0&&holes[row];
     const endX=(s>0?-.8:1.05)+.72*noise(row,s);
     if(gap){
       strake(s,row,-6.33,gap[0],false,true,.06+.115*noise(row,2),row);
       strake(s,row,gap[1],endX,true,true,.15,row+17)
     }else strake(s,row,-6.33,endX,false,true,.04,row+21)
   }
   for(let j=0;j<16;j++){
     const x=-6.09+j*.43;
     const high=1.018+(j%3===0?.11:.014)+.068*noise(j,s)-(j===5||j===9?.21:0);
     const at=(t,q,r)=>{
       const torn=Math.max(0,t-.93);
       return skin(x+.23*(1-t)+q+.38*torn*noise(j,s),t+torn*.17*noise(j+q*19,r*9),s,-.17+r)
     };
     // Flat sided oak frames, paired with a darker inner lining.
     for(const r of [-1,1]){
       push(surface(1,15,(u,v)=>at(.04+high*v,(u-.5)*.172,r*.072)),tint(timber,r>0?1.05:.39));
       push(surface(1,15,(u,v)=>at(.04+high*v,r*.086,(u-.5)*.144)),tint(heart,.83))
     }
     push(surface(1,1,(u,v)=>at(.04+high,(u-.5)*.172,(v-.5)*.144)),timber);
     if(j<14&&j!==4&&j!==5&&j!==6)beam(at(1.036,-.08,0),skin(x+.39,1.028,s,-.19),.118,.121,heart);
     if(s===1&&j%2===0)beam(at(.847,0,0),skin(x,.848,-1,-.18),.14,.19,heart)
   }
   for(const [a,b] of [[-6.34,-5.16],[-3.58,-.26]]){
    const curve=new T.CatmullRomCurve3(Array.from({length:12},(_,i)=>edge(a+(b-a)*i/11,s)));
    push(new T.TubeGeometry(curve,18,.079,8,false),timber)
   }
   push(surface(25,12,(u,v)=>skin(-6+u*6.32,.11+v*.78,s,-.43)),[.055,.039,.03]);
 }
 // Continuous chamfered cutwater. Longitudinal grain follows the rise.
 const knee=t=>skin(-6.39,t,1,-.05).setZ(0);
 const section=[[-.20,-.094],[-.156,-.174],[.1,-.182],[.18,-.095],[.18,.095],[.10,.182],[-.156,.174],[-.20,.094],[-.20,-.094]];
 const stemPoint=(i,t)=>{
    const [x,z]=section[i],p=knee(t);
    p.x+=x-.116*t**5+.025*noise(29*t,i);
    p.z+=z+.014*noise(i,32*t);
    p.y+=.032*noise(t*6,i)+.075*noise(i,0)*t**12;
    return p
 };
 push(surface(8,44,(u,v,j)=>stemPoint(j,v*1.096)),tint(timber,.91),k=>[Math.floor(k/9)*.144,(k%9)*.5,1]);
 // Storm damage at the last intact rail. Splits run with the grain.
 for(const [x,h] of [[-6.09,1.16],[-4.8,1.105],[-3.51,1.16]]){
   for(let i=0;i<6;i++){
     const p=skin(x+rand(-.061,.062),h-.097,1,-.15+rand(-.057,.05));
     pole(p,p.clone().add(vec(rand(-.096,.051),rand(.17,.63),rand(-.08,.058))),.041,timber,.004)
   }
 }
 for(let j=0;j<8;j++){
   const p=stemPoint(j,1.085);
   pole(p,p.clone().add(vec(.033,rand(.09,.234),rand(-.045,.045))),.038,timber,.005)
 }
 for(const t of [.55,.74,.94,1.046]){
   push(surface(8,1,(u,v,j)=>{
     const a=t+.018*v;
     const p=stemPoint(j,a),c=knee(a);
     return p.sub(c).multiplyScalar(1.113).add(c)
   }),rust)
 }
 const sprit=vec(-8.46,5.15,.06),heel=vec(-4.25,3.76,0);
 pole(heel,sprit,.152,timber,.073);
 for(let i=0;i<8;i++){
   const t=.502+i*.015;
   pole(heel.clone().lerp(sprit,t),heel.clone().lerp(sprit,t+.012),.158,fibre)
 }
 // Rotten end grain and short remnants of a second bobstay.
 const anch=knee(.62).add(vec(-.206,-.015,.032));
 cord(sprit,anch,.43,.027,tar);
 const starboard=skin(-5.48,.912,1,.201);
 const shroud=new T.CatmullRomCurve3([sprit.clone().lerp(heel,.17),vec(-7.26,4.23,.61),vec(-6.36,3.98,.90),starboard]);
 push(new T.TubeGeometry(shroud,23,.023,7),fibre);
 const snap=heel.clone().lerp(sprit,.80);
 for(let i=0;i<5;i++){
   const q=snap.clone().add(vec(.025*i,-.04,0));
   cord(q,q.clone().add(vec(.15+rand(-.12,.18),-rand(.28,.93),.045)),.05,.008,fibre)
 }
 const cap=sprit.clone().lerp(heel,.046);
 for(let i=0;i<7;i++){
   const q=sprit.clone().add(vec(rand(-.14,.05),rand(-.056,.05),rand(-.06,.06)));
   pole(cap,q,.039,timber,.004)
 }
 pole(cap,cap.clone().lerp(heel,.017),.101,rust);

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
   for(let i=0;i<5;i++)if(i!==2)cord(a.clone().lerp(b,i/4),mast(.78),.055+i*.074,.019,tar);
   for(let i=0;i<13;i++){
     const u=.066*i;
     if(i%4!==0)continue;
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

 // A single hawse pipe with a recessed throat and corroded flange.
 const hawse=skin(-5.61,.808,1,.105);
 const axis=vec(-.61,.103,.794).normalize();
 const orient=new T.Quaternion().setFromUnitVectors(vec(0,0,1),axis);
 const seat=(g,d,col)=>{g.applyQuaternion(orient);g.translate(...hawse.clone().addScaledVector(axis,d));push(g,col)};
 const socket=new T.CylinderGeometry(.176,.209,.108,20,1,true);socket.rotateX(Math.PI/2);
 seat(socket,0,rust);seat(new T.TorusGeometry(.155,.034,7,24),.056,tar);
 seat(new T.CircleGeometry(.152,24),.043,[.012,.009,.008]);

 for(let j=0;j<30;j++){
   const u=j/29;
   const q=skin(-5.646+u*.473,.808-.50*u,1,.164+.145*Math.sin(Math.PI*u));
   const link=new T.TorusGeometry(.039,.013,5,10);
   link.scale(1,1.62,1);link.rotateY(-.66+1.57*(j%2));link.rotateZ(.18);
   link.translate(...q);push(link,rust)
 }
 // Wrought iron straps and frayed lashings at the foot of the spar.
 const head=vec(-6.25,4.61,0);
 for(const sign of [-1,1]){
   const fix=skin(-5.41,.899,sign,.147);
   const cleat=skin(-6.26,.91,sign,.17);
   beam(fix,cleat,.073,.094,tar);
   pole(shift(head,0,-.31,sign*.19),fix,.09,heart,.046);
   for(const t of [.19,.56,.88]){
     const p=fix.clone().lerp(cleat,t);
     pole(p,p.clone().add(vec(-.033,0,.065*sign)),.037,rust)
   }
 }
 // Small groups settle preferentially around the stem, at cracks and in the lee of the hawse.
 const encrust=random(551);
 function patch(p,r,normal){
   const n=normal.clone().normalize(),swivel=new T.Quaternion().setFromUnitVectors(vec(0,1,0),n);
   const shell=new T.CylinderGeometry(r*.44,r,r*.81,6,1,true);
   shell.applyQuaternion(swivel);shell.translate(...p);
   push(shell,tint([.54,.464,.386],encrust(.64,1.05)))
 }
 for(let j=0;j<(lite?24:53);j++){
   const x0=encrust(-6.31,-3.37),row=Math.floor(encrust(8,19)),radius=encrust(.017,.057);
   for(let k=0;k<7;k++){
     const x=x0+encrust(-.161,.161),t=(row-.095)/19+encrust(-.014,.016);
     if(x>-5.67&&row<=11||x>-5.19&&row>12&&row<18||row===18&&x>-5.54)continue;
     patch(skin(x,t,1,(row===18||row===13?.104:.054)+encrust(-.01,.012)),radius*encrust(.45,1.06),vec(-.59,.39,.74))
   }
 }
 for(let j=0;j<35;j++){
   const a=encrust(-1,3.9);
   const p=vec(.161*Math.sin(a),.168*Math.cos(a),.069).applyQuaternion(orient).add(hawse);
   patch(p,encrust(.009,.035),axis)
 }
 function shift(p,x,y,z){return p.clone().add(vec(x,y,z))}
 for(let i=0;i<7;i++){
   const t=.511+.018*i,q=heel.clone().lerp(sprit,t);
   const p=shift(q,-.045,-.109,.083);
   cord(p,shift(p,encrust(-.16,.1),-encrust(.07,.37),.03),.045,.006,heart)
 }
 // Breasthooks and a collapsed inner stringer behind the breach.
 beam(skin(-5.56,.58,1,-.28),skin(-3.5,.46,1,-.34),.16,.11,heart);
 for(const t of [.68,.79]){
   const p=skin(-6.14,t,1,-.04);
   beam(p,skin(-4.31,t-.014,1,-.23),.138,.18,tint(heart,.75))
 }
 // Sparse iron fasteners at the futtocks. Heads sit just above the plank.
 for(const row of [8,11,12,13,16,17]){
   for(let j=0;j<(row===12?6:2);j++){
     const x=-6.09+j*.43;
     if(row===8&&j===1||row===17&&j>0)continue;
     const p=skin(x,(row+.49)/19,1,row===12||row===17?.071:.028);
     pole(p.clone().addScaledVector(axis,-.067),p.clone().addScaledVector(axis,.038),.025,rust)
   }
 }
 const g=end();
 g.rotateX(.164);g.rotateZ(-.138);g.rotateY(.53);g.translate(-.1,-.61,-13.55);
 shelter(g,lite);
 return g;
}
// Sample the hull from several points on the upper hemisphere once, in the asset worker.
// Bake soft self-occlusion into the pigment. No shadow map passes during scrolling.
export function shelter(g,lite){
 const {position, color}=g.attributes,xyz=position.array,tri=g.index.array;
 const size=lite?288:448,depth=new Float32Array(size*size);
 const q=new Float32Array(xyz.length),strength=new Float32Array(position.count);
 const directions=[[-.55,1,.36],[.15,1,1],[-1,.4,-.36],[.7,.4,.6],[-.8,.16,1],[-.3,.96,-.77],[1,.8,-.48]];
 if(lite)directions.length=4;
 const scale=size/14;
 for(const dir of directions){
  const L=vec(...dir).normalize(),U=vec(0,1,0).cross(L).normalize(),V=L.clone().cross(U);
  depth.fill(-100);
  for(let k=0;k<xyz.length;k+=3){
   const x=xyz[k]+3.9,y=xyz[k+1]-3.3,z=xyz[k+2]+11.2;
   q[k]=size*.5+scale*(x*U.x+y*U.y+z*U.z);
   q[k+1]=size*.5+scale*(x*V.x+y*V.y+z*V.z);
   q[k+2]=x*L.x+y*L.y+z*L.z
  }
  for(let k=0;k<tri.length;k+=3){
   const a=tri[k]*3,b=tri[k+1]*3,c=tri[k+2]*3;
   const x=q[a],y=q[a+1],u=q[b]-x,v=q[b+1]-y,r=q[c]-x,s=q[c+1]-y;
   const det=u*s-v*r;if(Math.abs(det)<.0001)continue;
   const i0=Math.max(0,Math.ceil(x+Math.min(0,u,r))),i1=Math.min(size-1,x+Math.max(0,u,r));
   const j0=Math.max(0,Math.ceil(y+Math.min(0,v,s))),j1=Math.min(size-1,y+Math.max(0,v,s));
   for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
    const f=((i-x)*s-(j-y)*r)/det,h=((j-y)*u-(i-x)*v)/det;
    if(f>=0&&h>=0&&f+h<=1){
     const at=i+j*size;
     depth[at]=Math.max(depth[at],q[a+2]*(1-f-h)+q[b+2]*f+q[c+2]*h)
    }
   }
  }
  for(let k=0;k<strength.length;k++){
   const i=Math.round(q[k*3]),j=Math.round(q[k*3+1]);
   if(i<0||i>=size||j<0||j>=size)continue;
   const dz=depth[i+j*size]-q[k*3+2];
   if(dz>.055)strength[k]+=Math.min(1,(dz-.055)*13)*(dir===directions[0]?1.6:1)
  }
 }
 for(let k=0;k<strength.length;k++){
   const shade=Math.exp(-1.37*strength[k]/(directions.length+.6));
   for(let c=0;c<3;c++)color.array[k*3+c]*=shade
 }
}
