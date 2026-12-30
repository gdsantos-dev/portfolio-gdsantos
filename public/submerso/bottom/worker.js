import {layout} from './layout.js';
self.onmessage=async ({data:{aspect,lite}})=>{
 try{
   const data=await layout(aspect,lite);
   const buffers=new Set([data.atlas.buffer]);
   for(const mesh of data.meshes){
     buffers.add(mesh.index.buffer);
     if(mesh.matrices)buffers.add(mesh.matrices.buffer);
     for(const attr of Object.values(mesh.attributes))buffers.add(attr.array.buffer);
   }
   self.postMessage(data,[...buffers]);
 }catch(e){self.postMessage({error:e.message})}
};
