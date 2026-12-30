// O mesmo campo vetorial que refrata a água refrata a camada de conteúdo.
// Os links e textos continuam sendo DOM: nenhuma captura, cópia ou atraso do ponteiro.
const NS='http://www.w3.org/2000/svg';
const el=(name,attrs={})=>{
 const node=document.createElementNS(NS,name);
 for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));
 return node;
};
function assign(node,attrs){
 for(const [k,v] of Object.entries(attrs))if(node.getAttribute(k)!==String(v))node.setAttribute(k,String(v));
}
// Veludo is already an SVG drawing. Bend its original curves in screen space
// instead of resampling a flattened image of the lettering.
function vectorLettering(){
 const drawings=[];
 for(const img of document.querySelectorAll('.veludo-title img')){
  fetch(img.src).then(r=>{if(!r.ok)throw Error(r.status);return r.text()}).then(markup=>{
   const svg=new DOMParser().parseFromString(markup,'image/svg+xml').documentElement;
   if(svg.localName!=='svg')return;
   const [, ,w,h]=svg.getAttribute('viewBox').split(/\s+/);
   svg.setAttribute('width',w);svg.setAttribute('height',h);
   svg.setAttribute('class',img.className);svg.setAttribute('aria-hidden','true');
   const paths=[...svg.querySelectorAll('path')].map(node=>({
    node,original:node.getAttribute('d'),tokens:node.getAttribute('d').match(/[MLCQZ]|-?(?:\d*\.)?\d+/gi)
   }));
   img.replaceWith(svg);drawings.push({svg,paths,active:false});
  }).catch(()=>{});
 }
 function sample(wake,x,y,w,h){
  const u=Math.max(0,Math.min(wake.W-1,x/w*(wake.W-1)));
  const v=Math.max(0,Math.min(wake.H-1,y/h*(wake.H-1)));
  const i=Math.floor(u),j=Math.floor(v),fx=u-i,fy=v-j;
  const a=(j*wake.W+i)*4,b=(j*wake.W+Math.min(i+1,wake.W-1))*4;
  const c=(Math.min(j+1,wake.H-1)*wake.W+i)*4,d=c+b-a;
  return [0,1].map(k=>((wake.tex[a+k]*(1-fx)+wake.tex[b+k]*fx)*(1-fy)+(wake.tex[c+k]*(1-fx)+wake.tex[d+k]*fx)*fy-128)/127);
 }
 return function render(wake,width,height,amp,region){
  for(const drawing of drawings){
   const r=drawing.svg.getBoundingClientRect();
   const visible=wake&&r.left<region.right&&r.right>region.left&&r.top<region.bottom&&r.bottom>region.top;
   if(!visible){
    if(drawing.active){for(const p of drawing.paths)p.node.setAttribute('d',p.original);drawing.active=false}
    continue;
   }
   for(const p of drawing.paths){
    const m=p.node.getScreenCTM();if(!m)continue;
    const inv=m.inverse(),out=[];
    for(let i=0;i<p.tokens.length;){
     const token=p.tokens[i++];
     if(/[a-z]/i.test(token)){out.push(token);continue}
     const point=new DOMPoint(Number(token),Number(p.tokens[i++])).matrixTransform(m);
     const [dx,dy]=sample(wake,point.x,point.y,width,height);
     const dst=new DOMPoint(point.x-dx*amp,point.y-dy*amp).matrixTransform(inv);
     out.push(dst.x.toFixed(2),dst.y.toFixed(2));
    }
    p.node.setAttribute('d',out.join(' '));
   }
   drawing.active=true;
  }
 };
}
export function createContentRefraction(){
 const svg=el('svg',{'aria-hidden':'true',width:0,height:0,style:'position:fixed;inset:0;pointer-events:none'});
 const defs=el('defs');svg.append(defs);document.body.append(svg);
 const map=document.createElement('canvas'),context=map.getContext('2d');
 const targets=new Map(),drawLettering=vectorLettering();let buffer,enabled=false;
 function target(node){
  if(targets.has(node))return targets.get(node);
  const id='content-wake-'+targets.size,filter=el('filter',{id,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB'});
  const neutral=el('feFlood',{'flood-color':'#808080',result:'zero'});
  const image=el('feImage',{preserveAspectRatio:'none',result:'field'});
  const composite=el('feComposite',{in:'field',in2:'zero',operator:'over',result:'combined'});
  const warp=el('feDisplacementMap',{in:'SourceGraphic',in2:'combined',xChannelSelector:'R',yChannelSelector:'G',scale:0});
  const isText=!node.matches('img,#life,#wreck,.live-preview');
  filter.append(neutral,image,composite,warp);
  // A fraction of a CSS pixel restores antialiasing on raster-displaced text.
  if(isText)filter.append(el('feGaussianBlur',{stdDeviation:.32}));
  defs.append(filter);
  const base=node.style.filter,computed=getComputedStyle(node).filter;
  const info={node,filter,image,warp,base,isText,value:(computed==='none'?'':computed+' ')+`url(#${id})`,active:false};
  targets.set(node,info);return info;
 }
 function clear(info){if(info.active){info.node.style.filter=info.base;info.active=false}}
 return function render(wake,width,height,depth){
  if(!wake?.bounds){drawLettering(null,width,height,0,null);if(enabled){for(const i of targets.values())clear(i);enabled=false;}return}
  const amp=Math.min(width,height)*.032*(1-.32*depth),pad=Math.ceil(amp*1.5)+5;
  const [x0,y0,x1,y1]=wake.bounds;
  const left=x0/(wake.W-1)*width-pad,right=x1/(wake.W-1)*width+pad,top=y0/(wake.H-1)*height-pad,bottom=y1/(wake.H-1)*height+pad;
  if(map.width!==wake.W||map.height!==wake.H||!buffer){map.width=wake.W;map.height=wake.H;buffer=context.createImageData(wake.W,wake.H)}
  buffer.data.set(wake.tex);context.putImageData(buffer,0,0);
  const url=map.toDataURL('image/png');
  drawLettering(wake,width,height,amp,{left,right,top,bottom});
  const nodes=document.querySelectorAll('#life,#wreck,#wreck-poster,header,footer:not(.site-footer),.site-footer a,#hud,main h1:not(.veludo-title),main h2,main h3,main p,main dt,main dd,main figcaption,main small:not(figcaption small),main .tile-copy>span,main .case-head>span,main nav a,main .resume-link,main .depth-copy .gate-link,main .next-exhibit,main .project-end a,main .live-preview,main img:not(.veludo-title img,.live-preview img),dialog[open] img,dialog[open] button');
  const seen=new Set();
  for(const node of nodes){
   const rect=node.getBoundingClientRect(),overlap=rect.left<right&&rect.right>left&&rect.top<bottom&&rect.bottom>top;
   if(!overlap||!rect.width||!rect.height||getComputedStyle(node).visibility==='hidden'){const old=targets.get(node);if(old)clear(old);continue}
   seen.add(node);
   const info=target(node),x=Math.max(-pad,rect.left-pad)-rect.left,y=Math.max(-pad,rect.top-pad)-rect.top;
   const w=Math.min(width+pad,rect.right+pad)-rect.left-x,h=Math.min(height+pad,rect.bottom+pad)-rect.top-y;
   if(w<=0||h<=0){clear(info);continue}
   assign(info.filter,{x,y,width:w,height:h});
   assign(info.image,{x:-rect.left,y:-rect.top,width,height,href:url});
   const amount=info.isText?Math.min(amp,Math.max(3,parseFloat(getComputedStyle(node).fontSize)*.23)):amp;
   assign(info.warp,{scale:amount*2});
   if(!info.active){node.style.filter=info.value;info.active=true}
  }
  for(const info of targets.values())if(info.active&&!seen.has(info.node))clear(info);
  enabled=true;
 };
}
