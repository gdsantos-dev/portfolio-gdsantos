import * as T from './three.js';
export const vec=(...a)=>new T.Vector3(...a);
export function random(seed){
 return (a=0,b=1)=>a+(b-a)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
const rand=random(153),values=Float32Array.from({length:65536},()=>rand(-1,1));
const f=x=>x*x*(3-2*x);
export function noise(x,z){
 let i=Math.floor(x),j=Math.floor(z);
 const u=f(x-i),v=f(z-j);
 const a=(i&255),b=(i+1)&255,c=(j&255)*256,d=((j+1)&255)*256;
 return (1-v)*(values[c+a]*(1-u)+values[c+b]*u)+v*(values[d+a]*(1-u)+values[d+b]*u);
}
export function fb(x,z){
 return noise(x,z)+.48*noise(2.32*z+21,1.91*x)+.24*noise(4.32*x,4.41*z)+.12*noise(-9.17*z,9.81*x);
}
// Assemble static parts in world coordinates. Vertex colour holds surface pigment.
export function batch(){
 const p=[],n=[],c=[],detail=[],idx=[];
 function push(g,col,attr){
   const off=p.length/3;
   if(!g.attributes.normal)g.computeVertexNormals();
   const a=g.attributes.position.array,b=g.attributes.normal.array;
   for(let i=0;i<a.length;i+=3){
     p.push(a[i],a[i+1],a[i+2]);n.push(b[i],b[i+1],b[i+2]);
     const color=typeof col==='function'?col(a[i],a[i+1],a[i+2],i/3):col;
     if(attr)detail.push(...attr(i/3));else detail.push(a[i],a[i+1],col.iron?3:0);
     c.push(color[0],color[1],color[2]);
   }
   if(g.index)for(const i of g.index.array)idx.push(i+off);
   else for(let i=0;i<a.length/3;i++)idx.push(off+i);
   g.dispose();
 }
 function beam(a,b,width,thick,col,roll=0){
   const v=b.clone().sub(a),mid=a.clone().lerp(b,.5);
   const geo=new T.BoxGeometry(width,thick,v.length());
   geo.rotateZ(roll);geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0,0,1),v.normalize()));geo.translate(...mid);
   push(geo,col);
 }
 function pole(a,b,r,col,top=r){
   const v=b.clone().sub(a),mid=a.clone().lerp(b,.5);
   const g=new T.CylinderGeometry(top,r,v.length(),r>.09?16:8);
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0,1,0),v.normalize()));g.translate(...mid);
   push(g,col);
 }
 function cord(a,b,dip,r,col){
   const m=a.clone().lerp(b,.5);m.y-=dip;
   push(new T.TubeGeometry(new T.CatmullRomCurve3([a,m,b]),32,r,6,false),col);
 }
 function end(){
   const g=new T.BufferGeometry();
   for(const [name,data] of [['position',p],['normal',n],['color',c],['detail',detail]])g.setAttribute(name,new T.Float32BufferAttribute(data,3));
   g.setIndex(idx);return g;
 }
 return {push,beam,pole,cord,end};
}
export const tint=(a,k)=>a.map(v=>v*k);
export function surface(nx,ny,point){
 const pos=[],ind=[];
 for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
   pos.push(...point(x/nx,y/ny,x,y));
   const i=y*(nx+1)+x;
   if(x<nx&&y<ny)ind.push(i,i+1,i+nx+1,i+1,i+nx+2,i+nx+1);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ind);g.computeVertexNormals();return g;
}
