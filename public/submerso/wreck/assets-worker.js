import {timber} from './timber.js?v=78';
import {wreck} from './wreck.js';

self.onmessage=({data:{lite}})=>{
 const mesh=wreck(lite),oak=timber(lite).image.data;
 const attributes=Object.fromEntries(Object.entries(mesh.attributes).map(([name,attr])=>[name,attr.array]));
 const index=mesh.index.array;
 self.postMessage({oak,attributes,index},[oak.buffer,index.buffer,...Object.values(attributes).map(a=>a.buffer)]);
};
