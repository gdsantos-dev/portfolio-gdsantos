addEventListener('message', event => {
 if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='orliq-preview-visibility')return;
 document.body.classList.toggle('preview-playing',event.data.active===true);
});
const nav=document.querySelector('.od-topbar-nav'),selected=nav.querySelector('[aria-current="page"]');
function positionIndicator(){nav.style.setProperty('--od-nav-indicator-x',selected.offsetLeft+'px');nav.style.setProperty('--od-nav-indicator-width',selected.offsetWidth+'px');nav.dataset.odIndicatorReady='true'}
addEventListener('resize',positionIndicator,{passive:true});
addEventListener('load',async()=>{await document.fonts.ready;positionIndicator();if(window===parent)document.body.classList.add('preview-playing');else parent.postMessage({type:'orliq-preview-ready'},location.origin)});
