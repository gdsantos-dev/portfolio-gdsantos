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
 let lighting,engine,pending=false,failed=false,view,lastDraw=-Infinity,lastUpdate=0,drew=false,interval=32,fast=0,lastWidth=0,lastHeight=0,lastPresent=-Infinity,hadWake=false;
 function showPoster(){drew=false;hadWake=false;canvas.hidden=true;poster.classList.remove('seabed-live')}
 function fallback(){document.documentElement.dataset.seabedThread='poster';failed=true;showPoster()}
 // Start on a jump without waiting for the next pair of wave fields.
 // The first draw still requires valid fields. No work for Canvas 2D.
 function onScroll(){
  if(view&&document.documentElement.dataset.oceanEngine==='ruby-gpu'&&
     document.documentElement.scrollHeight-scrollY<2*view.height)begin(true);
 }
 addEventListener('scroll',onScroll,{passive:true});
 function begin(visible){
  removeEventListener('scroll',onScroll);
  pending=true;
  const start=()=>{
   const lite=innerWidth<700;
   const prepared=prepareAssets(lite);
   return import('./wreck/scene.js?v=86').then(async ({createSeabed})=>{
    engine=await createSeabed(canvas,lite,prepared,view.width/view.height);
    document.documentElement.dataset.seabedThread='cached';
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();engine?.dispose();engine=null;fallback()},{once:true});
    // update renders the first frame exactly once before revealing the canvas.
    update(view);
   }).catch(fallback);
  };
  // A direct jump already needs the relief. Only defer speculative preparation.
  if(visible)start();
  else if('requestIdleCallback' in window)requestIdleCallback(start,{timeout:180});
  else setTimeout(start,0);
 }
 function update(v){
  view=v;
  const extent=Math.max(0,document.documentElement.scrollHeight-v.height),offset=seabedOffset(scrollY,extent);
  if(!pending&&!failed&&offset<v.height*seabedPreload(v.width)){
   if(v.fields)begin(offset<v.height);
   else if(offset<v.height)onScroll();
  }
  if(offset>=v.height||!engine||failed||!v.fields){showPoster();return;}
  // Render the current view before revealing it; fade the poster only once ready.
  const now=performance.now();
  // Preserve the full-resolution scene; yield frame time to the water and cursor when the 3D pass stalls.
  const gap=now-lastUpdate;lastUpdate=now;
  if(drew&&gap<1500){
   if(gap>45){interval=Math.min(1000,Math.max(interval,gap*5));fast=0;}
   else if(++fast>=12){interval=Math.max(32,interval*.8);fast=0;}
  }
  drew=false;
  try{
   const state={...v,offset};
   if(canvas.hidden||lastWidth!==v.width||lastHeight!==v.height||(v.wakeField&&!hadWake)||now-lastDraw>=Math.max(interval,v.wakeField?160:32)){
    engine.render(state);lighting=state;lastDraw=now;lastPresent=now;lastWidth=v.width;lastHeight=v.height;drew=true;hadWake=!!v.wakeField;
   }else if((v.wakeField||hadWake)&&now-lastPresent>=32){
    engine.present(state);lastPresent=now;hadWake=!!v.wakeField;
   }
   canvas.hidden=false;poster.classList.add('seabed-live');
  }catch{fallback();return}
  // The cursor may reproject the last rendered frame without changing its light.
  return lighting;
 }
 return update;
}
