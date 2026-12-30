// Both renderers are anchored in the document, at the very bottom.
// Scrolling moves the viewport, never the ship itself.
export function seabedOffset(scroll,extent){return Math.max(0,extent-scroll)}
export function createSeabedLayer(){
 const canvas=document.querySelector('#wreck'),poster=document.querySelector('#wreck-poster');
 if(!canvas)return ()=>{};
 let engine,pending=false,failed=false,warmed=false,visible=false,useGPU=false,view,lastDraw=-Infinity;
 function fallback(){failed=true;useGPU=false;canvas.hidden=true;poster.hidden=false}
 function begin(){
  pending=true;
  const start=()=>import('./wreck/scene.js?v=74').then(({createSeabed})=>{
   engine=createSeabed(canvas,innerWidth<700);
   canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();engine?.dispose();engine=null;fallback()},{once:true});
   if(view?.fields){engine.render({...view,approach:1});warmed=true;}
  }).catch(fallback);
  if('requestIdleCallback' in window)requestIdleCallback(start,{timeout:750});else setTimeout(start,0);
 }
 return v=>{
  view=v;
  const extent=Math.max(0,document.documentElement.scrollHeight-v.height),offset=seabedOffset(scrollY,extent);
  if(v.fields&&!pending&&!failed&&offset<v.height*2.6)begin();
  // The poster is in the same position as the model and is always present
  // before loading. Never switch renderers while the object is in view.
  if(offset>=v.height){
   visible=false;canvas.hidden=true;poster.hidden=false;return;
  }
  if(!visible){visible=true;useGPU=!!(engine&&warmed&&!failed&&v.fields);}
  if(useGPU&&v.fields){
   canvas.hidden=false;poster.hidden=true;
   const now=performance.now();
   if(now-lastDraw>=32){engine.render({...v,approach:1});lastDraw=now;}
  }else{canvas.hidden=true;poster.hidden=false;}
 };
}
