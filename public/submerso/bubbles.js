// Tiny water/air lenses. One optical lookup shared by the GPU and 2D backgrounds.
// XY points right/down on the screen, Z points away from the camera.
const size=28, stride=size+4, cols=8, w=288, h=192;
const clamp=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v));
const plate=document.createElement('canvas');
plate.width=w;plate.height=h;
const atlas=document.createElement('canvas');
atlas.width=atlas.height=cols*stride;
const paint=atlas.getContext('2d');
const patch=paint.createImageData(atlas.width,atlas.height);
let light=null;

// Coordinates for a sphere seen under orthographic projection. The lens
// loses transmission at sin(i) = nAir/nWater. Both interfaces contribute.
function rays(){
 const table=[];
 const eta=1.333;
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
   const x=(2*i+1)/size-1,y=(2*j+1)/size-1;
   const r=Math.hypot(x,y);
   if(r>=1)continue;
   const cos=Math.sqrt(1-r*r);
   const sinT=eta*r;
   let F=1,bend=0;
   if(sinT<1){
     const t=Math.sqrt(1-sinT*sinT);
     const s=(eta*cos-t)/(eta*cos+t),p=(cos-eta*t)/(cos+eta*t);
     F=(s*s+p*p)*.5;
     bend=Math.sin(2*(Math.asin(sinT)-Math.asin(r)))/r;
   }
   const transmit=(1-F)/(1+F);
   table.push({x,y,r,rx:2*x*cos,ry:2*y*cos,rz:1-2*cos*cos,
     tx:x*bend,ty:y*bend,T:transmit,edge:clamp((1-r)*18),
     offset:4*((j+2)*atlas.width+i+2)});
 }
 return table;
}
const map=rays();

function shade(b,k,view){
 const {x,y,phase,tilt,alpha}=b;
 const base=4*(k%cols*stride+Math.floor(k/cols)*stride*atlas.width);
 const dst=patch.data;
 const aspect=view.width/view.height;
 const u=.5+(x/view.width-.5)*Math.min(1,aspect/1.5);
 const v=.5+(y/view.height-.5)*Math.min(1,1.5/aspect);
 // The surface window sits above and to the left. Small rotations move
 // its reflection across the compressed upper face as the bubble tips.
 const ax=.21*Math.sin(phase)+tilt,ay=.052*Math.cos(phase*1.37);
 const dx=(.22-u)*1.29+ax,dy=-.97+ay,dz=.19;
 const inv=1/Math.hypot(dx,dy,dz);
 const attenuation=Math.exp(-3.5*view.depth*view.depth-1.7*view.depth);
 const ox=u*.79+.105,oy=.72+.13*(v-.6);
 const source=4*(Math.floor((.14+.05*ay)*h)*w+Math.floor((.287+.17*ax)*w));
 for(const ray of map){
   const {x:lx,y:ly,r,rx,ry,rz,tx,ty,T,edge}=ray;
   const j=base+ray.offset;
   const sx=rx-tilt*ry,sy=ry+tilt*rx;
   const glint=clamp(((sx*dx+sy*dy+rz*dz)*inv-.951)*20.4);
   const a=4*(Math.floor(clamp(ox+.46*sx+.07*ax,0,.999)*w)
              +Math.floor(clamp(oy+.63*sy+.4*ay,0,.999)*h)*w);
   const c=4*(Math.floor(clamp(u+.41*tx-.13*tilt*ty,0,.999)*w)
              +Math.floor(clamp(v+.72*ty+.13*tilt*tx,0,.999)*h)*w);
   // Narrow caustic below the transmission window. Only the part facing
   // the refracted source gathers light; leave the rest in shadow.
   const lobe=clamp((ly-(.39+ax)*lx+.17*ax-.46)*4.7);
   const focus=lobe*clamp(1-Math.abs(r-.662+.093*ax)*10);
   const shine=glint*glint*202;
   const under=clamp((ly+.24*lx)*1.5);
   // Multiply the premultiplied contribution by path visibility. No white rim.
   const refl=(1-T)*(.86-.38*under), trans=T*.49;
   const gain=1/(refl+trans);
   for(let channel=0;channel<3;channel++){
     const rim=light[a+channel]*(.78-.22*under)+shine;
     const through=light[c+channel]*(.7+.32*under)+focus*light[source+channel]*1.13;
     dst[j+channel]=gain*(refl*rim+trans*through);
   }
   dst[j+3]=255*alpha*edge*attenuation*(refl+trans);
 }
}

export function drawLenses(ctx,visible,view,reference){
 if(!visible.length||view.depth>.85)return;
 if(!light){
   const env=plate.getContext('2d',{willReadFrequently:true});
   env.drawImage(reference,0,0,w,h);
   light=env.getImageData(0,0,w,h).data;
 }
 visible.sort((a,b)=>b.distance-a.distance);
 for(let i=0;i<visible.length;i++)shade(visible[i],i,view);
 paint.putImageData(patch,0,0,0,0,atlas.width,stride*Math.ceil(visible.length/cols));
 ctx.save();
 ctx.imageSmoothingEnabled=true;
 ctx.imageSmoothingQuality='medium';
 for(let k=0;k<visible.length;k++){
   const {x,y,tilt,r,flat,phase}=visible[k];
   ctx.save();ctx.translate(x,y);ctx.rotate(tilt);
   ctx.scale(r/Math.sqrt(flat),r*flat);
   // Vary shear with lateral slip and flattening.
   const skew=.083*Math.sin(phase*1.21)*(1-flat)*5;
   const srcX=k%cols*stride+2,srcY=Math.floor(k/cols)*stride+2;
   ctx.transform(1,0,skew,1,0,0);
   ctx.drawImage(atlas,srcX,srcY,size,size,-1,-1,2,2);
   ctx.restore();
 }
 ctx.restore();
}

export function rise(b,dt,time){
 // The same vertical scale as cameraDepth, not the stylised depth readout.
 const expansion=Math.cbrt(1.75/(1+Math.max(0,-b.y)/10.3));
 const radius=b.r*expansion;
 const sizeFactor=clamp((radius-.012)/.045);
 const phase=b.phase+time*(2.95-1.14*sizeFactor+.64*Math.cos(b.phase));
 const sway=Math.sin(phase)+.38*Math.sin(phase*1.72+b.phase);
 const speed=(.105+.31*b.speed+.20*sizeFactor)*(.96+.06*Math.sin(phase*1.6));
 b.y+=dt*speed;
 b.x+=dt*((.017+.042*sizeFactor)*sway+.018*Math.sin(.47*time+b.z));
 const tilt=(.055+.14*sizeFactor)*sway;
 const flat=.979-sizeFactor*(.206+.079*Math.sin(phase*2.09)+.027*Math.sin(phase*3.54));
 return {radius,phase,tilt,flat};
}
