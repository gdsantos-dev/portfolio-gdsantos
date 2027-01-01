(()=>{
const zoomLabels=({en:['Zoom out','Zoom'],es:['Reducir','Zoom']})[document.documentElement.lang.slice(0,2)]||['Reduzir','Zoom'];
const viewer=document.getElementById('shot-viewer');
if(viewer){
  const image=viewer.querySelector('img'),frame=viewer.querySelector('iframe'),zoom=document.getElementById('zoom-shot'),stage=viewer.querySelector('.shot-stage');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let live=false,trigger,drag;
  const visibility=active=>frame.contentWindow?.postMessage({type:'orliq-preview-visibility',active},location.origin);
  const notify=()=>dispatchEvent(new Event('preview-viewer-change'));
  function setZoom(value){
    viewer.classList.toggle('is-zoomed',value);zoom.setAttribute('aria-pressed',String(value));zoom.textContent=zoomLabels[value?0:1];
    if(live){
      const doc=frame.contentDocument;if(doc?.documentElement){doc.documentElement.style.zoom=value?'1.35':'1';if(!value)frame.contentWindow.scrollTo(0,0);}
    }else if(value){
      requestAnimationFrame(()=>stage.scrollTo({left:(stage.scrollWidth-stage.clientWidth)/2,top:(stage.scrollHeight-stage.clientHeight)/2,behavior:reduced.matches?'instant':'smooth'}));
    }else stage.scrollTo({left:0,top:0,behavior:'instant'});
  }
  function open(button,source,isLive){
    trigger=button;live=isLive;viewer.classList.toggle('is-live',live);image.hidden=live;frame.hidden=!live;setZoom(false);
    if(live){const url=new URL(source,location.href);url.searchParams.set('view','expanded');frame.src=url.href;}
    else{const img=button.querySelector('img');image.src=source;image.alt=img.alt;}
    viewer.showModal();notify();zoom.focus();
  }
  zoom.addEventListener('click',()=>setZoom(zoom.getAttribute('aria-pressed')!=='true'));
  document.addEventListener('click',event=>{
    const button=event.target.closest('.shot,[data-live-expand]');
    if(!button)return;
    const isLive=button.hasAttribute('data-live-expand');
    if(isLive&&(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey))return;
    event.preventDefault();
    open(button,isLive?button.href:button.dataset.large||button.querySelector('img').src,isLive);
  });
  addEventListener('message',event=>{if(event.origin===location.origin&&event.source===frame.contentWindow&&event.data?.type==='orliq-preview-ready'&&viewer.open&&live){visibility(!document.hidden);setZoom(zoom.getAttribute('aria-pressed')==='true')}});
  frame.addEventListener('load',()=>{if(viewer.open&&live){visibility(!document.hidden);frame.contentDocument?.addEventListener('keydown',e=>{if(e.key==='Escape')viewer.close()});}});
  document.addEventListener('visibilitychange',()=>{if(viewer.open&&live)visibility(!document.hidden)});
  stage.addEventListener('pointerdown',e=>{if(live||e.pointerType!=='mouse'||e.button!==0||!viewer.classList.contains('is-zoomed'))return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:stage.scrollLeft,top:stage.scrollTop};stage.setPointerCapture(e.pointerId);stage.classList.add('dragging');e.preventDefault()});
  stage.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;stage.scrollLeft=drag.left+drag.x-e.clientX;stage.scrollTop=drag.top+drag.y-e.clientY;});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,()=>{drag=null;stage.classList.remove('dragging')});
  document.getElementById('close-shot').addEventListener('click',()=>viewer.close());
  viewer.addEventListener('close',()=>{if(live){visibility(false);frame.removeAttribute('src')}else image.removeAttribute('src');notify();trigger?.focus({preventScroll:true});drag=null;});
}
function initFrames(){
  const frames=[...document.querySelectorAll('.frame')];
  let pending=false;
  function frameUpdate(){const h=innerHeight;for(const el of frames){const section=el.closest('section'),rect=section.getBoundingClientRect();const dist=(rect.top+rect.height/2-h/2)/h;el.style.setProperty('--opacity',Math.max(.85,1-Math.abs(dist)*.13));el.style.setProperty('--drift',Math.max(-13,Math.min(13,dist*12))+'px')}pending=false}
  function requestFrame(){if(!pending){pending=true;requestAnimationFrame(frameUpdate)}}
  addEventListener('scroll',requestFrame,{passive:true});addEventListener('resize',requestFrame,{passive:true});frameUpdate();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initFrames,{once:true});
else initFrames();
})();
