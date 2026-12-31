const expanded=window===parent||new URLSearchParams(location.search).get('view')==='expanded';
if(expanded){
 document.documentElement.classList.add('expanded-preview');
 const svg=document.getElementById('odSummarySvg');
 function alignChartLabels(){
  const box=svg.getBoundingClientRect(),view=svg.viewBox.baseVal;
  if(!box.width||!box.height)return;
  const sx=box.width/view.width,sy=box.height/view.height,ratio=sy/sx;
  let dateIndex=0;
  for(const label of svg.querySelectorAll('text')){
   const x=Number(label.getAttribute('x')),y=Number(label.getAttribute('y'));
   if(y>250)label.style.display=box.width<440&&dateIndex++%2===1?'none':'';
   const shift=y>250?Math.max(22/sx-x,Math.min(0,(box.width-22)/sx-x)):0;
   label.setAttribute('transform',`translate(${x+shift} ${y}) scale(${ratio} 1) translate(${-x} ${-y})`);
  }
 }
 if(svg){new ResizeObserver(alignChartLabels).observe(svg);addEventListener('resize',alignChartLabels);alignChartLabels()}
}
addEventListener('message', event => {
 if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='orliq-preview-visibility')return;
 document.body.classList.toggle('preview-playing',event.data.active===true);
});
const nav=document.querySelector('.od-topbar-nav'),selected=nav.querySelector('[aria-current="page"]');
function positionIndicator(){nav.style.setProperty('--od-nav-indicator-x',selected.offsetLeft+'px');nav.style.setProperty('--od-nav-indicator-width',selected.offsetWidth+'px');nav.dataset.odIndicatorReady='true'}
addEventListener('resize',positionIndicator,{passive:true});
addEventListener('load',async()=>{await document.fonts.ready;positionIndicator();if(window===parent)document.body.classList.add('preview-playing');else parent.postMessage({type:'orliq-preview-ready'},location.origin)});
