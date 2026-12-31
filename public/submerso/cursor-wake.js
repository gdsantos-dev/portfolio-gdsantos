// Rastro líquido: campo de altura amortecido, impulsionado por movimento real.
// Não desenha um cursor ou uma trilha: deforma apenas a própria água.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function createWake(width,height){
 const H=76,W=clamp(Math.round(H*width/height),40,155),n=W*H;
 const h=new Float32Array(n),v=new Float32Array(n),next=new Float32Array(n);
 const tex=new Uint8Array(n*4);tex.fill(128);
 let point=null,age=99,acc=0,bounds=null;
 function stamp(x,y,strength){
  const radius=2.8;
  for(let j=Math.max(1,Math.floor(y-radius*2));j<Math.min(H-1,y+radius*2);j++)
   for(let i=Math.max(1,Math.floor(x-radius*2));i<Math.min(W-1,x+radius*2);i++){
    const d=((i-x)**2+(j-y)**2)/radius**2;
    v[j*W+i]=clamp(v[j*W+i]+strength*(.38*Math.exp(-d*.65)-Math.exp(-d*2)),-.6,.6);
   }
 }
 function move(x,y,t){
  x=clamp(x,0,1)*(W-1);y=clamp(y,0,1)*(H-1);
  const old=point;point={x,y,t};
  if(!old||t-old.t>420)return;
  const dx=x-old.x,dy=y-old.y,l=Math.hypot(dx,dy);
  if(l<.08||l>Math.max(W,H)*.6)return;
  const speed=l/Math.max(8,t-old.t)*16.667;
  const k=Math.min(.29,.038+speed*.021),steps=Math.min(25,Math.ceil(l/1.1));
  for(let j=1;j<=steps;j++)stamp(old.x+dx*j/steps,old.y+dy*j/steps,k);
  age=0;
 }
 function step(dt){
  if(age>2.2)return false;
  age+=dt;acc+=Math.min(dt,.08);
  if(age>2.2){h.fill(0);v.fill(0);next.fill(0);bounds=null;acc=0;return false}
  while(acc+1e-9>=1/60){
   for(let j=1;j<H-1;j++)for(let i=1,k=j*W+1;i<W-1;i++,k++){
    const lap=h[k-1]+h[k+1]+h[k-W]+h[k+W]-4*h[k];
    v[k]=(v[k]+lap*.185)*.91;
    next[k]=(h[k]+v[k])*.982;
   }
   h.set(next);acc-=1/60;
  }
  let x0=W,y0=H,x1=0,y1=0;
  for(let j=0;j<H;j++)for(let i=0,k=j*W;i<W;i++,k++){
   const gx=(h[j*W+Math.min(W-1,i+1)]-h[j*W+Math.max(0,i-1)])*.5;
   const gy=(h[Math.min(H-1,j+1)*W+i]-h[Math.max(0,j-1)*W+i])*.5;
   const r=Math.round(127*clamp(gx*3.1,-1,1))+128,g=Math.round(127*clamp(gy*3.1,-1,1))+128;
   tex[k*4]=r;tex[k*4+1]=g;tex[k*4+2]=128;tex[k*4+3]=255;
   if(Math.abs(r-128)+Math.abs(g-128)>3){x0=Math.min(x0,i);y0=Math.min(y0,j);x1=Math.max(x1,i);y1=Math.max(y1,j)}
  }
  bounds=x1>=x0&&y1>=y0?[x0,y0,x1,y1]:null;
  return !!bounds;
 }
 function canvas(ctx,depth){
  if(!bounds)return;
  const cw=ctx.canvas.width,ch=ctx.canvas.height,scale=Math.min(cw,ch),amp=scale*.032*(1-.32*depth);
  const pad=Math.ceil(amp)+4,xb=clamp(Math.floor(bounds[0]/(W-1)*cw)-pad,0,cw-1),yb=clamp(Math.floor(bounds[1]/(H-1)*ch)-pad,0,ch-1);
  const xe=clamp(Math.ceil(bounds[2]/(W-1)*cw)+pad,xb+1,cw),ye=clamp(Math.ceil(bounds[3]/(H-1)*ch)+pad,yb+1,ch);
  const rw=xe-xb,rh=ye-yb,src=ctx.getImageData(xb,yb,rw,rh),out=ctx.createImageData(rw,rh),a=src.data,b=out.data;
  b.set(a);
  for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){
   const u=(x+xb)/cw*(W-1),q=(y+yb)/ch*(H-1),ix=u|0,iy=q|0,fx=u-ix,fy=q-iy;
   const k=(iy*W+ix)*4,k1=(iy*W+Math.min(W-1,ix+1))*4,k2=(Math.min(H-1,iy+1)*W+ix)*4,k3=(Math.min(H-1,iy+1)*W+Math.min(W-1,ix+1))*4;
   const gx=((tex[k]*(1-fx)+tex[k1]*fx)*(1-fy)+(tex[k2]*(1-fx)+tex[k3]*fx)*fy-128)/127;
   const gy=((tex[k+1]*(1-fx)+tex[k1+1]*fx)*(1-fy)+(tex[k2+1]*(1-fx)+tex[k3+1]*fx)*fy-128)/127;
   if(Math.abs(gx)+Math.abs(gy)<.012)continue;
   const sx=clamp(x+gx*amp,0,rw-1),sy=clamp(y+gy*amp,0,rh-1),ax=sx|0,ay=sy|0,dx=sx-ax,dy=sy-ay;
   const l=(ay*rw+ax)*4,m=(ay*rw+Math.min(rw-1,ax+1))*4,o=(Math.min(rh-1,ay+1)*rw+ax)*4,p=(Math.min(rh-1,ay+1)*rw+Math.min(rw-1,ax+1))*4;
   const light=(gx*.32-gy*.68)*46*(1-.35*depth),dst=(y*rw+x)*4;
   for(let c=0;c<3;c++)b[dst+c]=(a[l+c]*(1-dx)+a[m+c]*dx)*(1-dy)+(a[o+c]*(1-dx)+a[p+c]*dx)*dy+light*(c===0?1:.28);
  }
  ctx.putImageData(out,xb,yb);
 }
 function refract(point,width,height,depth){
  if(!bounds)return point;
  const u=point.x/width*(W-1),q=point.y/height*(H-1);
  if(u<bounds[0]-1||u>bounds[2]+1||q<bounds[1]-1||q>bounds[3]+1)return point;
  const x=clamp(u,0,W-1),y=clamp(q,0,H-1),ix=x|0,iy=y|0,fx=x-ix,fy=y-iy;
  const a=(iy*W+ix)*4,b=(iy*W+Math.min(ix+1,W-1))*4,c=(Math.min(iy+1,H-1)*W+ix)*4,d=c+b-a;
  const amp=Math.min(width,height)*.032*(1-.32*depth)/127;
  point.x-=amp*((tex[a]*(1-fx)+tex[b]*fx)*(1-fy)+(tex[c]*(1-fx)+tex[d]*fx)*fy-128);
  point.y-=amp*((tex[a+1]*(1-fx)+tex[b+1]*fx)*(1-fy)+(tex[c+1]*(1-fx)+tex[d+1]*fx)*fy-128);
  return point;
 }
 return {W,H,tex,move,step,canvas,refract,leave(){point=null},get bounds(){return bounds}};
}
