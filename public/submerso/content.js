const zoomLabels=({en:['Zoom out','Zoom'],es:['Reducir','Zoom']})[document.documentElement.lang.slice(0,2)]||['Reduzir','Zoom'];
const viewer=document.getElementById('shot-viewer');
if(viewer){
const enlarged=viewer.querySelector('img'),zoom=document.getElementById('zoom-shot'),stage=viewer.querySelector('.shot-stage');
function setZoom(value){viewer.classList.toggle('is-zoomed',value);zoom.setAttribute('aria-pressed',String(value));zoom.textContent=value?zoomLabels[0]:zoomLabels[1];stage.scrollTop=stage.scrollLeft=0}
zoom.addEventListener('click',()=>setZoom(zoom.getAttribute('aria-pressed')!=='true'));
document.querySelectorAll('.shot').forEach(button=>button.addEventListener('click',()=>{
 const img=button.querySelector('img');enlarged.src=img.src;enlarged.alt=img.alt;setZoom(false);viewer.showModal();
}));
document.getElementById('close-shot').addEventListener('click',()=>viewer.close());
viewer.addEventListener('click',e=>{if(e.target===viewer)viewer.close()});
}
const frames=[...document.querySelectorAll('.frame')];
let pending=false;
function frameUpdate(){const h=innerHeight;for(const el of frames){const section=el.closest('section'),rect=section.getBoundingClientRect();const dist=(rect.top+rect.height/2-h/2)/h;el.style.setProperty('--opacity',Math.max(.85,1-Math.abs(dist)*.13));el.style.setProperty('--drift',Math.max(-13,Math.min(13,dist*12))+'px')}pending=false}
function requestFrame(){if(!pending){pending=true;requestAnimationFrame(frameUpdate)}}
addEventListener('scroll',requestFrame,{passive:true});addEventListener('resize',requestFrame,{passive:true});frameUpdate();
