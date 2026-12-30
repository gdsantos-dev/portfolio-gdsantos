import * as T from '../wreck/three.js';
import {noise,fb,random} from '../wreck/geometry.js';

export async function scan(id){
 const r=await fetch(new URL('scan'+id+'.bin',import.meta.url));
 if(!r.ok)throw Error('scan');
 const buf=await r.arrayBuffer(),[n,m]=new Uint32Array(buf,0,2);
 if(buf.byteLength!==8+n*16+m*2)throw Error('mesh');
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(Float32Array.from(new Int16Array(buf,8,3*n),v=>v/12000),3));
 const original=new T.BufferAttribute(new Int16Array(buf,8+6*n,3*n),3,true);
 g.setAttribute('rockNormal',original);
 g.setAttribute('uv',new T.BufferAttribute(new Uint16Array(buf,8+12*n,2*n),2,true));
 g.setIndex(new T.BufferAttribute(new Uint16Array(buf,8+16*n,m),1));
 // Restore the slope at the buried margin. Scatter the exposed lip in
 // three dimensions, leaving all original points inside 78% unchanged.
 const p=g.attributes.position;
 for(let j=0;j<p.count;j++){
   const x=p.getX(j),z=p.getZ(j),d=Math.hypot(x,z);
   const t=T.MathUtils.smoothstep(d,.78,.99);
   if(t===0)continue;
   const edge=fb(x*7.1+id,z*7.4);
   const spread=1+t*(.115+.066*edge);
   p.setXYZ(j,x*spread,p.getY(j)+t*(.44+.079*edge+.024*noise(z*28,x*28)),z*spread)
 }
 g.computeVertexNormals();
 const normals=g.attributes.normal,pt=g.attributes.position;
 for(let i=0;i<normals.count;i++){
  if(Math.hypot(pt.getX(i),pt.getZ(i))<.78)normals.setXYZ(i,original.getX(i),original.getY(i),original.getZ(i));
 }
 g.deleteAttribute('rockNormal');
 return g
}
// Local X points to starboard, -Z away from the eye. Bake contact in this space.
export function buildRelief(group,meshes,materials,camera,lite,name){
 const aspect=camera.aspect;
 const k=Math.tan(camera.fov*Math.PI/360)*aspect;
 const shift=camera.projectionMatrix.elements[8]*k;
 const mid=d=>d*shift;
 const radius=d=>d*k;
 const tall=aspect<.85;
 const ravine=name==='canal',shelf=name==='laje';
 const distanceScale=tall?1.15:1;
 const rng=random(6619),transforms=new Map(),obj=new T.Object3D();
 const y=(x,d)=>{
    const center=mid(d)+(tall?.34:.96)*Math.sin(.42*d-3.48);
    const cross=(x-center)/(radius(d)+.1);
    const rift=Math.min(1.2,cross*cross);
    const s=fb(.22*x+.13*d,.145*d);
    const drift=fb(x*.11+.33,d*.27);
    // Gently asymmetric bedforms emerge only in the sheltered reach.
    const phase=d*7.2+x*2.27+1.7*drift+1.2*Math.sin(.93*x-.37*d);
    const ridges=.057*(Math.sin(phase)+.23*Math.sin(2*phase))*
      (.5+.45*noise(x*.73,d*.32))*Math.exp(-.9*rift);
    const bar=.18*Math.exp(-Math.pow((cross+.28-.12*Math.sin(.8*d))*5,2));
    return (tall?-.53:-1.03)+(tall?.37:ravine?1.02:.56)*rift+.19*s+.035*fb(x*1.13,d*.91)
          +ridges+bar-.08*Math.max(0,d-14);
 };
 const grid=new T.PlaneGeometry(1,1,lite?132:218,lite?98:153);
 const p=grid.attributes.position;
 for(let i=0;i<p.count;i++){
   const d=3+34*Math.pow(.5+p.getY(i),1.43),x=mid(d)+p.getX(i)*2.7*radius(d);
   p.setXYZ(i,x,y(x,d),-d)
 }
 grid.computeVertexNormals();
 const floor=new T.Mesh(grid,materials.sand);
 group.add(floor);
 function place(id,side,d,r,rise,stretch,yaw,tilt){
   const z=d*distanceScale;
   const x=mid(z)+radius(z)*side;
   const width=r*(tall?.39:1);
   if(!transforms.has(id))transforms.set(id,[]);
   obj.position.set(x,y(x,z)-(tall?.295:.43),-z);
   obj.rotation.set(.03,yaw,tilt,'YXZ');
   obj.scale.set(width,rise*(tall?.525:.91),width*stretch);
   obj.updateMatrix();transforms.get(id).push(obj.matrix.clone())
 }
 place(1,-1.05,12.05,5.6,4.9,1.27,.62,-.05);
 place(0,-.68,16,4.5,3.75,1.04,.33,-.04);
 place(2,1.16,11.9,4.8,4.2,.96,2.86,-.08);
 place(3,.86,14.8,4.06,2.8,1.22,-.61,.02);
 place(5,-.47,10.82,2.75,1.75,.88,2.83,-.025);
 place(4,.43,12.4,1.76,1.24,1.17,-.19,.04);
 place(4,-.91,19.5,5.3,6.1,1.24,.5,.1);
 place(3,-.70,9.9,2.54,1.86,1.26,-.54,-.04);
 place(0,.79,9.68,3.66,2.55,1.04,-.45,.06);
 place(5,.89,9.37,2.71,1.66,.91,.63,.014);
 place(4,.65,9.25,1.92,1.47,1.081,2.64,.021);
 place(2,-.75,9.7,2.94,2.21,.91,-.82,.07);
 place(1,-.64,9.56,1.8,1.58,.96,1.9,-.052);
 if(tall){
   place(3,-.97,7.56,2.56,1.84,1.17,-1.24,.01);
   place(1,.89,6.07,2.47,2.12,.94,.28,.04);
   place(4,-.61,7.31,1.27,1.47,1.13,-.55,-.08)
 }
 place(2,-.88,8.52,2.4,1.63,1.28,1.34,-.07);
 for(const [id,list] of transforms){
    const mesh=new T.InstancedMesh(meshes[id],materials.rock,list.length);
    list.forEach((m,i)=>mesh.setMatrixAt(i,m));group.add(mesh)
 }
 // Small clasts retain original scan triangles around three local summits.
 for(const [id,cx,cz] of [[0,.04,-.12],[3,.09,.21],[5,-.18,.18]]){
  const g=meshes[id],a=g.attributes.position;
  let top=-2,tx=0,tz=0;
  for(let j=0;j<a.count;j++)if(a.getY(j)>top&&Math.hypot(a.getX(j)-cx,a.getZ(j)-cz)<.31){
   top=a.getY(j);tx=a.getX(j);tz=a.getZ(j)
  }
  const idx=g.index.array,subset=[];
  for(let j=0;j<idx.length;j+=3){
    const v=idx[j];
    if(Math.hypot(a.getX(v)-tx,a.getZ(v)-tz)<.24)subset.push(idx[j],idx[j+1],idx[j+2])
  }
  // Compact each clast before rasterising its instances into the atlas.
  const remap=new Map(),shard=new T.BufferGeometry();
  shard.setIndex(subset.map(i=>{
    if(!remap.has(i))remap.set(i,remap.size);
    return remap.get(i)
  }));
  for(const name of ['position','uv']){
    const attr=g.attributes[name],size=attr.itemSize;
    const data=new attr.array.constructor(size*remap.size);
    for(const [i,j] of remap)data.set(attr.array.subarray(i*size,(i+1)*size),j*size);
    shard.setAttribute(name,new T.BufferAttribute(data,size,attr.normalized))
  }
  const q=shard.attributes.position;
  for(let j=0;j<q.count;j++){
   const x=q.getX(j)-tx,z=q.getZ(j)-tz;
   const rim=Math.max(0,Math.hypot(x,z)-.132);
   q.setXYZ(j,x,q.getY(j)-top+.113-2.6*rim,z)
  }
  shard.computeVertexNormals();
  const count=lite?36:90;
  const mesh=new T.InstancedMesh(shard,materials.rock,count);
  mesh.userData.owned=true;
  for(let j=0;j<count;j++){
    const [side,d0]=[[-.62,11.3],[.51,9.2],[-.31,10.1],[.35,13.1],[-.24,15.4],[.12,9.6],[.79,12.3],[-.55,7.84],[.61,6.84],[-.29,8.29]][j%10];
    const z=(d0+rng(-1.15,1.18))*distanceScale;
    const x=mid(z)+radius(z)*(side+rng(-.17,.17));
    const r=(.16+1.04*rng()**3)*(tall?.69:1);
    obj.position.set(x,y(x,z)-.017,-z);
    obj.scale.set(r,r*rng(.61,1.13),r*rng(.68,1.33));
    obj.rotation.set(rng(-.18,.18),rng(0,6.28),rng(-.20,.20),'YXZ');
    obj.updateMatrix();mesh.setMatrixAt(j,obj.matrix)
  }
  group.add(mesh)
 }
 return grid;
}

// Rasterize highest surfaces into a local depth atlas. No camera or GPU readback.
export function bake(group,lite){
 const size=lite?384:768;
 const floor=group.children[0].geometry.attributes.position;
 let left=Infinity,right=-Infinity;
 for(let j=0;j<floor.count;j++){
   if(floor.getZ(j)<-20)continue;
   left=Math.min(left,floor.getX(j));right=Math.max(right,floor.getX(j));
 }
 const front=-4,back=-26;
 const sx=(size-1)/(right-left),sz=(size-1)/(front-back);
 const h=new Float32Array(size*size).fill(-6);
 const v=new T.Vector3(),m=new T.Matrix4();
 for(const mesh of group.children){
   const g=mesh.geometry,a=g.attributes.position,idx=g.index.array;
   const pts=new Float32Array(a.count*3);
   for(let j=0;j<(mesh.count||1);j++){
     if(mesh.isInstancedMesh)mesh.getMatrixAt(j,m);
     for(let i=0;i<a.count;i++){
       v.fromBufferAttribute(a,i).applyMatrix4(m);
       pts[3*i]=(v.x-left)*sx;pts[3*i+1]=(v.z-back)*sz;pts[3*i+2]=v.y
     }
     for(let t=0;t<idx.length;t+=3){
       const a=3*idx[t],b=3*idx[t+1],c=3*idx[t+2];
       const x=pts[a],z=pts[a+1],dx=pts[b]-x,dz=pts[b+1]-z,ex=pts[c]-x,ez=pts[c+1]-z;
       const det=dx*ez-dz*ex;
       if(Math.abs(det)<1e-7)continue;
       const l=Math.max(0,Math.ceil(x+Math.min(0,dx,ex))),r=Math.min(size-1,x+Math.max(0,dx,ex));
       const u=Math.max(0,Math.ceil(z+Math.min(0,dz,ez))),d=Math.min(size-1,z+Math.max(0,dz,ez));
       for(let iz=u;iz<=d;iz++)for(let ix=l;ix<=r;ix++){
         const s=((ix-x)*ez-(iz-z)*ex)/det,q=(dx*(iz-z)-dz*(ix-x))/det;
         if(s>=0&&q>=0&&s+q<=1){
          const i=iz*size+ix;
          h[i]=Math.max(h[i],pts[a+2]*(1-s-q)+pts[b+2]*s+pts[c+2]*q)
         }
       }
     }
   }
 }
 const data=Uint16Array.from(h,y=>Math.min(65535,Math.max(0,Math.round((y+4)*6168))));
 // Bilinear 16 bit heights in two universal 8 bit channels.
 const atlas=new T.DataTexture(new Uint8Array(data.buffer),size,size,T.RGFormat);
 atlas.magFilter=atlas.minFilter=T.LinearFilter;atlas.needsUpdate=true;
 return {atlas,bounds:new T.Vector4(left,back,1/(right-left),1/(front-back))}
}
