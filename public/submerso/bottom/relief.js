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
   const normals=new Int16Array(buf,offset+6*n,3*n);
   // Roll the cut perimeter under the silt. Transform the scan normals by
   // the inverse transpose of the same vertical displacement.
   for(let j=0;j<p.length;j+=3){
     const x=p[j],z=p[j+2],edge=x*x+z*z-.524;
     if(edge<=0)continue;
     p[j+1]-=.84*edge*edge;
     const ny=normals[j+1],nx=normals[j]+3.36*x*edge*ny,nz=normals[j+2]+3.36*z*edge*ny;
     const k=32767/Math.max(1,Math.sqrt(nx*nx+ny*ny+nz*nz));
     normals[j]=nx*k;normals[j+1]=ny*k;normals[j+2]=nz*k
   }
   g.setAttribute('position',new T.BufferAttribute(p,3));
   g.setAttribute('normal',new T.BufferAttribute(normals,3,true));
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
export function buildRelief(group,meshes,materials,camera,lite){
 const aspect=camera.aspect;
 const k=Math.tan(camera.fov*Math.PI/360)*aspect;
 const shift=camera.projectionMatrix.elements[8]*k;
 const mid=d=>d*shift;
 const radius=d=>d*k;
 const tall=aspect<.85;
 const distanceScale=tall?1.15:1;
 const rng=random(6619),transforms=new Map(),obj=new T.Object3D();
 // Keep continuous phase on the mesh. A crest's relief and its grain sorting
 // must stay together even where the flow splits around the bank.
 const grid=new T.PlaneGeometry(1,1,lite?96:146,lite?100:134);
 const {position:p,uv}=grid.attributes;
 const bell=x=>Math.exp(-x*x);
 for(let i=0;i<p.count;i++){
   const d=4+22*Math.pow(.5+p.getY(i),1.62),x=mid(d)+p.getX(i)*2.56*radius(d);
   const u=(x-mid(d))/radius(d);
   const cross=u-(tall?.15:.11)*Math.sin(.68*d-5.9);
   const rift=Math.min(1.2,cross*cross);
   const drift=fb(x*.19+.33,d*.33),cut=fb(.8*x-.13*d,.49*d);
   // Eroded inner bend and a low bar tapering across the main flow.
   const shelf=bell((cross+.27-.108*drift+.032*cut)*5.1);
   const chute=bell((cross-.144+.133*drift-.043*cut)*7.1);
   const apron=Math.min(1,rift*3.6);
   const s=u*(tall?2.45:5.4);
   const split=1.36*s-.59*d+drift+.62*cut;
   const eddy=bell((cross+.075+.051*cut)*8.4)*bell((d-(tall?9.1:10.4))*.46);
   const phase=9.45*d+2.49*s+2.12*drift+.98*cut+1.51*Math.sin(split)-3.4*eddy;
   const fan=phase+2.71*s+1.85*d+1.18*cut+1.7*eddy;
   const mix=.39+.34*Math.sin(1.49*s+.68*d+drift);
   // Transport the two components, not a wrapped angle, through interpolation.
   const bars=bell(2.18*(cross+.027+.152*drift));
   const train=bars*(1-.47*eddy)*Math.min(1,Math.max(0,1.11+.53*cut-.22*drift-.35*chute));
   const a=train*((1-mix)*Math.sin(phase)+mix*Math.sin(fan));
   const b=train*((1-mix)*Math.cos(phase)+mix*Math.cos(fan));
   const ripple=a*(1+.56*b);
   const height=(tall?-.55:-1.06)+(tall?.33:.51)*rift+.132*drift+
     (tall?.63:1)*(.165*shelf-.09*chute+.057*ripple+.117*cut*apron+.074*eddy)+
     (.014+.065*apron)*fb(x*1.43,d*1.86)-.085*Math.max(0,d-14);
   p.setXYZ(i,x,height,-d);
   uv.setXY(i,a,b)
 }
 const footprint=new Float32Array(p.count);
 // Sample the same triangles as the visible bed, rather than evaluating
 // the sediment noise again for every transformed rock vertex.
 const {widthSegments:nx,heightSegments:nz}=grid.parameters;
 function bedHeight(x,d,rockTop){
   if(d<=4||d>=26)return -Infinity;
   const row=nz*(1-Math.pow((d-4)/22,1/1.62));
   const top=Math.min(nz-1,Math.floor(row)),stride=nx+1;
   const col=nx*(.5+(x-mid(d))/(2.56*radius(d)));
   if(col<0||col>=nx)return -Infinity;
   const i=top*stride+Math.floor(col),u=col%1;
   const v=(d+p.getZ(i))/(p.getZ(i)-p.getZ(i+stride));
   const a=p.getY(i),b=p.getY(i+stride),c=p.getY(i+stride+1),e=p.getY(i+1);
   const height=u+v<1?a+(b-a)*v+(e-a)*u:c+(b-c)*(1-u)+(e-c)*(1-v);
   if(rockTop>height){
     const j=i+(v>.5?stride:0)+(u>.5?1:0);
     footprint[j]=Math.max(footprint[j],Math.min(1,(rockTop-height)*5))
   }
   return height
 }
 const floor=new T.Mesh(grid,materials.sand);
 group.add(floor);
 function place(id,side,d,r,rise,stretch,yaw,tilt){
   const z=d*distanceScale;
   const x=mid(z)+radius(z)*side;
   const width=r*(tall?.39:1);
   if(!transforms.has(id))transforms.set(id,[]);
   obj.position.set(x,bedHeight(x,z)-(tall?.25:.40),-z);
   obj.rotation.set(.03,yaw,tilt,'YXZ');
   obj.scale.set(width,rise*(tall?.525:.91),width*stretch);
   obj.updateMatrix();transforms.get(id).push(obj.matrix.clone())
 }
 // Broad asymmetric benches. Expose the intact faces and bury the cut ends.
 place(1,-1.14,13.25,5.13,4.35,1.12,.48,-.14);
 place(0,-.65,15.53,4.47,3.6,1.02,.54,.106);
 place(1,1.14,12.77,3.92,2.61,1.08,-2.23,-.112);
 place(0,.76,11.81,2.66,2.06,1.02,.73,-.09);
 place(5,-.59,10.74,2.51,2.41,.86,.174,.07);
 place(2,-.823,9.78,4.03,3.27,.95,-.83,.065);
 place(4,.565,12.3,2.16,1.52,.84,.37,.048);
 place(5,.886,10.43,3.33,2.28,.83,.13,.072);
 place(2,.986,9.11,3.52,2.63,.92,tall?-1.89:-.24,tall?.057:-.082);
 place(4,.654,9.75,1.87,1.49,.97,1.96,-.052);
 place(3,-.936,8.09,3.3,2.28,1.17,-1.413,-.068);
 if(tall){
   place(5,-1.09,7.78,2.69,1.77,.96,.07,-.091);
   place(2,1.112,7.09,3.87,2.32,.97,.053,-.103)
 }else place(3,.96,7.99,2.49,1.81,.84,-2.08,-.081);
 for(const [id,list] of transforms){
    // Share caps between instances. Retain a safety band under the
    // actual bed and beyond the horizontal field for contact shadows.
    const g=meshes[id],points=g.attributes.position,idx=g.index.array;
    const use=new Uint8Array(points.count),pos=points.array;
    for(const {elements:e} of list){
      for(let j=0;j<points.count;j++){
        const i=j*3,x=pos[i],y=pos[i+1],z=pos[i+2];
        const px=x*e[0]+y*e[4]+z*e[8]+e[12];
        const d=-(x*e[2]+y*e[6]+z*e[10]+e[14]);
        if(Math.abs(px-mid(d))>radius(d)*1.16+1.06)continue;
        const h=x*e[1]+y*e[5]+z*e[9]+e[13];
        if(h>bedHeight(px,d,h)-.13)use[j]=1;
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
 // Mobile sand accumulates behind the actual exposed outcrops. Smooth across
 // grid cells, then compare the sheltered and the upstream sides of each ridge.
 const stride=nx+1,temp=new Float32Array(p.count);
 for(let i=0;i<p.count;i++){
   const j=i%stride;
   temp[i]=.5*footprint[i]+.25*(footprint[i-(j?1:0)]+footprint[i+(j<nx?1:0)])
 }
 for(let i=stride;i<p.count-stride;i++)footprint[i]=.5*temp[i]+.25*(temp[i-stride]+temp[i+stride]);
 for(let i=3*stride;i<p.count-3*stride;i++){
   const j=i%stride;
   if(!j||j===nx)continue;
   const lee=footprint[i-2*stride-1],front=footprint[i+2*stride+1];
   const rise=.086*lee-.062*front+.061*footprint[i];
   p.setY(i,p.getY(i)+rise*(tall?.68:1));
   const damp=1-.86*Math.max(lee,front,footprint[i]);
   uv.setXY(i,uv.getX(i)*damp,uv.getY(i)*damp)
 }
 grid.computeVertexNormals();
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
  const cell=lite?12:17;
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
  const count=lite?32:66;
  const mesh=new T.InstancedMesh(shard,materials.rock,count);
  mesh.userData.owned=true;
  for(let j=0;j<count;j++){
    const [side,d0]=[[-.64,11.51],[.53,9.23],[-.32,10.38],[.346,12.4],[-.274,8.66],[.205,9.33],[.73,12.34],[-.53,7.63],[.67,6.64],[-.34,8.63]][j%10];
    const u=rng(-1,1),z=(d0+u*1.49)*distanceScale;
    const x=mid(z)+radius(z)*(side+rng(-.093,.093)+u*.079+.061*Math.sin(z*2));
    const r=(.155+1.33*rng()**3.73)*(tall?.66:1)*(Math.abs(side)<.33?.69:1);
    obj.position.set(x,bedHeight(x,z)-r*(.019+.026*u),-z);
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
