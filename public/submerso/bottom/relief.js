import * as T from '../wreck/three.js';
import {noise,fb,random} from '../wreck/geometry.js';

// One transfer for the six indexed scans. Fractures and normals are baked
// by tools/malhas.mjs. Keep the same per-scan API for the existing worker.
let shelves;
async function loadShelves(){
 const r=await fetch(new URL('shelves.bin?v=ee369932dd81',import.meta.url));
 if(!r.ok)throw Error('scan');
 const buf=await r.arrayBuffer(),parts=[];
 let offset=0;
 for(let i=0;i<6;i++){
   const [n,m]=new Uint32Array(buf,offset,2);
   offset+=8;
   if(!n||n>65535||!m||m%3||offset+n*16+m*2>buf.byteLength)throw Error('mesh');
   const g=new T.BufferGeometry();
   const p=new Float32Array(new Int16Array(buf,offset,n*3));
   for(let j=0;j<p.length;j++)p[j]/=12000;
   g.setAttribute('position',new T.BufferAttribute(p,3));
   g.setAttribute('normal',new T.BufferAttribute(new Int16Array(buf,offset+6*n,3*n),3,true));
   g.setAttribute('uv',new T.BufferAttribute(new Uint16Array(buf,offset+12*n,n*2),2,true));
   g.setIndex(new T.BufferAttribute(new Uint16Array(buf,offset+16*n,m),1));
   parts.push(g);offset+=16*n+2*(m+m%2)
 }
 if(offset!==buf.byteLength)throw Error('mesh size');
 return parts
}
export async function scan(id){
 if(!shelves)shelves=loadShelves().catch(error=>{shelves=null;throw error});
 return (await shelves)[id]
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
    const phase=d*7.24+x*1.73+1.18*drift+1.27*Math.sin(.74*x-.44*d);
    const ridges=.069*(Math.sin(phase)+.25*Math.sin(2*phase+.7))*
      (.61+.39*noise(x*.63,d*.31))*Math.exp(-1.9*rift);
    const bar=.175*Math.exp(-Math.pow((cross+.22-.16*Math.sin(.61*d))*6,2));
    const chute=.14*Math.exp(-Math.pow((cross-.13+.12*drift)*5,2));
    const toe=Math.max(0,Math.min(1,(rift-.09)*2.6));
    return (tall?-.55:-1.06)+(tall?.38:ravine?1.02:.54)*rift+.14*s+.021*fb(x*1.13,d*.91)
          +ridges+bar-chute+toe*.088*fb(x*.96+.07*d,d*.86)-.085*Math.max(0,d-14);
 };
 const grid=new T.PlaneGeometry(1,1,lite?96:151,lite?100:135);
 const p=grid.attributes.position;
 for(let i=0;i<p.count;i++){
   const d=4+22*Math.pow(.5+p.getY(i),1.62),x=mid(d)+p.getX(i)*2.56*radius(d);
   p.setXYZ(i,x,y(x,d),-d)
 }
 grid.computeVertexNormals();
 // Sample the same triangles as the visible bed, rather than evaluating
 // the sediment noise again for every transformed rock vertex.
 const {widthSegments:nx,heightSegments:nz}=grid.parameters;
 function bedHeight(x,d){
   if(d<=4||d>=26)return -Infinity;
   const row=nz*(1-Math.pow((d-4)/22,1/1.62));
   const top=Math.min(nz-1,Math.floor(row)),stride=nx+1;
   const col=nx*(.5+(x-mid(d))/(2.56*radius(d)));
   if(col<0||col>=nx)return -Infinity;
   const i=top*stride+Math.floor(col),u=col%1;
   const v=(d+p.getZ(i))/(p.getZ(i)-p.getZ(i+stride));
   const a=p.getY(i),b=p.getY(i+stride),c=p.getY(i+stride+1),e=p.getY(i+1);
   return u+v<1?a+(b-a)*v+(e-a)*u:c+(b-c)*(1-u)+(e-c)*(1-v)
 }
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
 // Broad shelves and a scree apron. Leave the ship's stem and centre channel open.
 place(1,-1.12,12.5,5.46,4.87,1.22,.58,-.13);
 place(0,-.61,15.5,4.5,3.7,1.04,.54,.14);
 place(1,1.062,12.82,3.95,2.66,1.08,-2.21,-.113);
 place(0,.765,11.78,2.54,1.96,1.04,.73,-.093);
 place(5,-.53,10.42,2.74,2.37,.89,2.02,-.11);
 place(4,.54,12.59,2.11,1.47,.79,.34,.08);
 place(2,-.79,9.84,3.47,2.52,.97,-.72,.04);
 place(0,.946,10.14,3.42,2.06,.84,-1.34,.084);
 place(5,.97,10.47,2.86,1.84,1.18,.72,-.07);
 place(4,.72,9.21,1.86,1.58,.87,2.7,.089);
 if(!tall)place(3,.814,8.22,1.83,1.94,.91,2.21,-.085);
 place(2,.547,9.89,1.44,1.42,1.09,2.57,.109);
 place(2,-.93,8.11,2.36,2.05,1.07,1.59,-.16);
 if(tall){
   place(3,-.91,7.45,2.54,1.91,1.14,-1.14,.12);
   place(5,.886,6.96,2.45,1.69,.73,2.51,.134)
 }
 for(const [id,list] of transforms){
    // Share caps between instances. Retain a safety band under the
    // actual bed and beyond the horizontal field for contact shadows.
    const g=meshes[id],points=g.attributes.position,idx=g.index.array;
    const use=new Uint8Array(points.count),pos=points.array;
    for(const {elements:e} of list){
      for(let j=0;j<points.count;j++){
        if(use[j])continue;
        const i=j*3,x=pos[i],y=pos[i+1],z=pos[i+2];
        const px=x*e[0]+y*e[4]+z*e[8]+e[12];
        const d=-(x*e[2]+y*e[6]+z*e[10]+e[14]);
        if(Math.abs(px-mid(d))>radius(d)*1.16+1.06)continue;
        const h=x*e[1]+y*e[5]+z*e[9]+e[13];
        if(h>bedHeight(px,d)-.14)use[j]=1;
      }
    }
    const faces=new Uint16Array(idx.length);
    let used=0;
    for(let j=0;j<idx.length;j+=3){
      const a=idx[j],b=idx[j+1],c=idx[j+2];
      if(use[a]||use[b]||use[c]){
        faces[used++]=a;faces[used++]=b;faces[used++]=c;
      }
    }
    const cap=new T.BufferGeometry().setIndex(new T.BufferAttribute(faces.slice(0,used),1));
    for(const [name,a] of Object.entries(g.attributes))cap.setAttribute(name,a);
    const mesh=new T.InstancedMesh(cap,materials.rock,list.length);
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
  const remap=new Map(),shard=new T.BufferGeometry(),cells=new Map(),faces=[];
  // Keep scan vertices nearest the exposed surface in a 3D lattice.
  // No height resampling and no change to the six large meshes.
  const cell=lite?14:19;
  for(const i of subset){
   if(remap.has(i))continue;
   const key=(Math.round(a.getX(i)*cell)+48)*16384+(Math.round(a.getY(i)*cell)+48)*128+Math.round(a.getZ(i)*cell)+48;
   if(!cells.has(key))cells.set(key,{index:cells.size,v:i});
   const record=cells.get(key);
   if(a.getY(i)>a.getY(record.v))record.v=i;
   remap.set(i,record.index)
  }
  for(let j=0;j<subset.length;j+=3){
   const x=remap.get(subset[j]),y=remap.get(subset[j+1]),z=remap.get(subset[j+2]);
   if(x!==y&&y!==z&&z!==x)faces.push(x,y,z)
  }
  shard.setIndex(faces);
  for(const name of ['position','uv']){
    const attr=g.attributes[name],size=attr.itemSize;
    const data=new attr.array.constructor(size*cells.size);
    for(const {index,v} of cells.values())data.set(attr.array.subarray(v*size,(v+1)*size),index*size);
    shard.setAttribute(name,new T.BufferAttribute(data,size,attr.normalized))
  }
  const q=shard.attributes.position;
  for(let j=0;j<q.count;j++){
   const x=q.getX(j)-tx,z=q.getZ(j)-tz;
   const rim=Math.max(0,Math.hypot(x,z)-.132);
   q.setXYZ(j,x,q.getY(j)-top+.113-2.6*rim,z)
  }
  shard.computeVertexNormals();
  const count=lite?36:64;
  const mesh=new T.InstancedMesh(shard,materials.rock,count);
  mesh.userData.owned=true;
  for(let j=0;j<count;j++){
    const [side,d0]=[[-.64,11.51],[.53,9.23],[-.32,10.11],[.34,13.1],[-.22,15.4],[.17,9.8],[.73,12.34],[-.53,7.63],[.67,6.64],[-.34,8.63]][j%10];
    const u=rng(-1,1),z=(d0+u*1.49)*distanceScale;
    const x=mid(z)+radius(z)*(side+rng(-.132,.132)+u*.164);
    const r=(.126+1.34*rng()**3.02)*(tall?.66:1)*(Math.abs(side)<.33?.69:1);
    obj.position.set(x,y(x,z)-r*.019,-z);
    obj.scale.set(r,r*rng(.48,1.17),r*rng(.52,1.24));
    obj.rotation.set(rng(-.13,.13),rng(-1.38,1.28)+u*.67,rng(-.173,.173),'YXZ');
    obj.updateMatrix();mesh.setMatrixAt(j,obj.matrix)
  }
  group.add(mesh)
 }
 return grid;
}

// Rasterize highest surfaces into a local depth atlas. No camera or GPU readback.
export function bake(group,lite){
 const size=lite?352:576;
 const floor=group.children[0].geometry.attributes.position;
 let left=Infinity,right=-Infinity;
 for(let j=0;j<floor.count;j++){
   if(floor.getZ(j)<-20)continue;
   left=Math.min(left,floor.getX(j));right=Math.max(right,floor.getX(j));
 }
 const front=-4,back=-26;
 const sx=(size-1)/(right-left),sz=(size-1)/(front-back);
 const h=new Float32Array(size*size).fill(-6);
 const m=new T.Matrix4();
 for(const mesh of group.children){
   const g=mesh.geometry,a=g.attributes.position,idx=g.index.array;
   const pts=new Float32Array(a.count*3),pos=a.array;
   for(let j=0;j<(mesh.count||1);j++){
     if(mesh.isInstancedMesh)mesh.getMatrixAt(j,m);
     const e=m.elements;
     for(let i=0;i<pos.length;i+=3){
       const x=pos[i],y=pos[i+1],z=pos[i+2];
       pts[i]=(x*e[0]+y*e[4]+z*e[8]+e[12]-left)*sx;
       pts[i+1]=(x*e[2]+y*e[6]+z*e[10]+e[14]-back)*sz;
       pts[i+2]=x*e[1]+y*e[5]+z*e[9]+e[13]
     }
     for(let t=0;t<idx.length;t+=3){
       const a=3*idx[t],b=3*idx[t+1],c=3*idx[t+2];
       const x=pts[a],z=pts[a+1],dx=pts[b]-x,dz=pts[b+1]-z,ex=pts[c]-x,ez=pts[c+1]-z;
       const det=dx*ez-dz*ex;
       if(Math.abs(det)<1e-7)continue;
       const l=Math.max(0,Math.ceil(x+Math.min(0,dx,ex))),r=Math.min(size-1,x+Math.max(0,dx,ex));
       const u=Math.max(0,Math.ceil(z+Math.min(0,dz,ez))),d=Math.min(size-1,z+Math.max(0,dz,ez));
       if(l>r||u>d)continue;
       const inv=1/det;
       for(let iz=u;iz<=d;iz++)for(let ix=l;ix<=r;ix++){
         const s=((ix-x)*ez-(iz-z)*ex)*inv,q=(dx*(iz-z)-dz*(ix-x))*inv;
         if(s>=0&&q>=0&&s+q<=1){
          const i=iz*size+ix;
          h[i]=Math.max(h[i],pts[a+2]*(1-s-q)+pts[b+2]*s+pts[c+2]*q)
         }
       }
     }
   }
 }
 const data=new Uint16Array(h.length);
 for(let i=0;i<h.length;i++)data[i]=Math.min(65535,Math.max(0,Math.round((h[i]+4)*6168)));
 // Bilinear 16 bit heights in two universal 8 bit channels.
 const atlas=new T.DataTexture(new Uint8Array(data.buffer),size,size,T.RGFormat);
 atlas.magFilter=atlas.minFilter=T.LinearFilter;atlas.needsUpdate=true;
 return {atlas,bounds:new T.Vector4(left-.5/sx,back-.5/sz,sx/size,sz/size)}
}
