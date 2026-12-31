// Both renderers are anchored in the document, at the very bottom.
// Scrolling moves the viewport, never the ship itself.
export function seabedOffset(scroll,extent){return Math.max(0,extent-scroll)}
export const seabedPreload=width=>width<700?2.6:1.9;
// The geometry and oak grain are static; building them does not need the UI thread.
function prepareAssets(lite){
 if(!window.Worker)return Promise.resolve(null);
 return new Promise(resolve=>{
  let worker,timer;
  const finish=data=>{clearTimeout(timer);worker?.terminate();resolve(data)};
  try{
   worker=new Worker(new URL('./wreck/assets-worker.js?v=78',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>finish(data);
   worker.onerror=()=>finish(null);
   timer=setTimeout(()=>finish(null),12000);
   worker.postMessage({lite});
  }catch{finish(null)}
 });
}
export function createSeabedLayer(){
 const canvas=document.querySelector('#wreck'),poster=document.querySelector('#wreck-poster');
 if(!canvas)return ()=>{};
 let engine,pending=false,failed=false,view,lastDraw=-Infinity;
 function showPoster(){canvas.hidden=true;poster.classList.remove('seabed-live')}
 function fallback(){failed=true;showPoster()}
 function begin(){
  pending=true;
  const start=()=>{
   const lite=innerWidth<700;
   const prepared=prepareAssets(lite);
   return import('./wreck/scene.js?v=81').then(async ({createSeabed})=>{
    engine=await createSeabed(canvas,lite,prepared,view.width/view.height);
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();engine?.dispose();engine=null;fallback()},{once:true});
    if(view?.fields){engine.render(view);lastDraw=performance.now();}
    update(view);
   }).catch(fallback);
  };
  if('requestIdleCallback' in window)requestIdleCallback(start,{timeout:750});else setTimeout(start,0);
 }
 function update(v){
  view=v;
  const extent=Math.max(0,document.documentElement.scrollHeight-v.height),offset=seabedOffset(scrollY,extent);
  if(v.fields&&!pending&&!failed&&offset<v.height*seabedPreload(v.width))begin();
  if(offset>=v.height||!engine||failed||!v.fields){showPoster();return;}
  // Render the current view before revealing it; fade the poster only once ready.
  const now=performance.now();
  try{
   if(canvas.hidden||now-lastDraw>=32){engine.render(v);lastDraw=now;}
   canvas.hidden=false;poster.classList.add('seabed-live');
  }catch{fallback();}
 }
 return update;
}
