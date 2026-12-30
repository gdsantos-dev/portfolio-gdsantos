import {spectrum} from './spectrum.js';

const sea=spectrum();
self.onmessage=({data:{index,seconds}})=>{
  // field() reaproveita o buffer. Transferir só a cópia da amostra pronta.
  const pixels=sea.field(seconds).slice();
  self.postMessage({index,pixels},[pixels.buffer]);
};
