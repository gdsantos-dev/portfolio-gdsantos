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
 function warpDrawing(drawing,wake,width,height,amp,region){
  const r=drawing.svg.getBoundingClientRect();
  if(!wake||r.left>=region.right||r.right<=region.left||r.top>=region.bottom||r.bottom<=region.top){
   if(drawing.active){for(const p of drawing.paths)p.node.setAttribute('d',p.original);drawing.active=false}
   return;
  }
  const W=wake.W,H=wake.H,tex=wake.tex,wx=(W-1)/width,hy=(H-1)/height;
  const matrices=drawing.paths.map(p=>p.node.getScreenCTM());
  const outPaths=[];
  for(let k=0;k<drawing.paths.length;k++){
   const p=drawing.paths[k],m=matrices[k];if(!m)continue;
   const inv=m.inverse(),out=[];let changed=false;
   for(let i=0;i<p.tokens.length;){
    const token=p.tokens[i++];if(/[a-z]/i.test(token)){out.push(token);continue}
    const x=Number(token),y=Number(p.tokens[i++]),px=m.a*x+m.c*y+m.e,py=m.b*x+m.d*y+m.f;
    if(px<region.left||px>region.right||py<region.top||py>region.bottom){out.push(x,y);continue}
    const u=Math.max(0,Math.min(W-1,px*wx)),v=Math.max(0,Math.min(H-1,py*hy)),ix=u|0,iy=v|0,fx=u-ix,fy=v-iy;
    const a=(iy*W+ix)*4,b=(iy*W+Math.min(ix+1,W-1))*4,c=(Math.min(iy+1,H-1)*W+ix)*4,d=c+b-a;
    const dx=(((tex[a]*(1-fx)+tex[b]*fx)*(1-fy)+(tex[c]*(1-fx)+tex[d]*fx)*fy)-128)/127*amp;
    const dy=(((tex[a+1]*(1-fx)+tex[b+1]*fx)*(1-fy)+(tex[c+1]*(1-fx)+tex[d+1]*fx)*fy)-128)/127*amp;
    if(Math.abs(dx)+Math.abs(dy)<.015){out.push(x,y);continue}
    changed=true;out.push((x-inv.a*dx-inv.c*dy).toFixed(2),(y-inv.b*dx-inv.d*dy).toFixed(2));
   }
   outPaths.push([p,changed?out.join(' '):p.original]);
  }
  for(const [p,value] of outPaths)if(p.node.getAttribute('d')!==value)p.node.setAttribute('d',value);
  drawing.active=true;
 }
 return function render(wake,width,height,amp,region){for(const drawing of drawings)warpDrawing(drawing,wake,width,height,amp,region)};
}
// Warp native text as vectors at word scale instead of rasterizing whole sections.
function wordRefraction(){
 const words=[];
 const selector='main h1:not(.veludo-title),main h2,main h3,main p,main dt,main dd,main figcaption,main small,main .tile-copy>span,main .case-head>span,main nav a,main .resume-link,main .gate-link,main .next-exhibit,main .project-end a,.site-footer a';
 let prepared=false;
 function prepare(){if(prepared)return;prepared=true;
 const visited=new Set();
 for(const block of document.querySelectorAll(selector)){
  const walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT),nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
  for(const node of nodes){
   if(visited.has(node)||!node.nodeValue.trim()||node.parentElement.closest('.wake-word'))continue;
   visited.add(node);const display=getComputedStyle(node.parentElement).display,parts=display.includes('flex')||display.includes('grid')?[node.nodeValue]:node.nodeValue.split(/(\s+)/),frag=document.createDocumentFragment();
   for(const part of parts){if(!part||/^\s+$/.test(part)){frag.append(part);continue;}
    const word=document.createElement('span');word.className='wake-word';word.style.cssText='display:inline-block;font:inherit;color:inherit;text-align:inherit';word.textContent=part;frag.append(word);words.push({word,active:false});
   }
   node.replaceWith(frag);
  }
 }
 }
 if(matchMedia('(any-pointer:fine)').matches)prepare();
 let dirty=true,measuredScroll=-1,active=false,last=-Infinity,settleUntil=0;
 addEventListener('resize',()=>{dirty=true},{passive:true});document.fonts?.ready.then(()=>{dirty=true});
 const clear=w=>{if(w.active){w.word.style.transform='';w.active=false;w.value=''}};
 return (wake,width,height,depth,region)=>{
  if(!wake){if(active){for(const w of words)clear(w);active=false;}last=-Infinity;return;}
  if(!prepared){prepare();dirty=true;}
  const now=performance.now();if(measuredScroll!==scrollY)settleUntil=now+250;if(now-last<28&&!dirty&&measuredScroll===scrollY)return;last=now;
  if(dirty||measuredScroll!==scrollY||now<settleUntil){for(const w of words)clear(w);for(const w of words){const r=w.word.getBoundingClientRect();w.x=r.left+r.width/2;w.y=r.top+r.height/2;w.w=r.width;w.h=r.height;}dirty=false;measuredScroll=scrollY;}
  const amp=Math.min(width,height)*.032*(1-.32*depth),field=(x,y)=>wake.refract({x,y},width,height,depth);
  for(const w of words){const {x,y}=w;if(!w.w||!w.h||x+w.w/2<region.left||x-w.w/2>region.right||y+w.h/2<region.top||y-w.h/2>region.bottom||y< -40||y>height+40){clear(w);continue;}
   const a=field(x,y),b=field(x+Math.min(12,w.w*.35),y),c=field(x,y+Math.min(8,w.h*.35));const gain=Math.min(1,Math.max(3,w.h*.23)/amp),sx=Math.min(12,w.w*.35)||1,sy=Math.min(8,w.h*.35)||1;
   const dx=(a.x-x)*gain,dy=(a.y-y)*gain,xx=1+(b.x-a.x-sx)/sx*gain,xy=(b.y-a.y)/sx*gain,yx=(c.x-a.x)/sy*gain,yy=1+(c.y-a.y-sy)/sy*gain;
   if(Math.abs(dx)+Math.abs(dy)+Math.abs(xx-1)+Math.abs(yy-1)+Math.abs(xy)+Math.abs(yx)<.05){clear(w);continue;}
   const value=`matrix(${xx.toFixed(3)},${xy.toFixed(3)},${yx.toFixed(3)},${yy.toFixed(3)},${dx.toFixed(2)},${dy.toFixed(2)})`;if(w.value!==value){w.word.style.transform=value;w.value=value}w.active=true;active=true;
  }
 };
}
export function createContentRefraction(){
 const svg=el('svg',{'aria-hidden':'true',width:0,height:0,class:'refraction-defs'});
 const defs=el('defs');svg.append(defs);document.body.append(svg);
 const map=document.createElement('canvas'),context=map.getContext('2d');
 const targets=new Map(),drawLettering=vectorLettering(),drawWords=wordRefraction();let buffer,enabled=false,lastRaster=-Infinity;
 function target(node){
  if(targets.has(node))return targets.get(node);
  const id='content-wake-'+targets.size,filter=el('filter',{id,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB'});
  const neutral=el('feFlood',{'flood-color':'#808080',result:'zero'});
  const image=el('feImage',{preserveAspectRatio:'none',result:'field'});
  const composite=el('feComposite',{in:'field',in2:'zero',operator:'over',result:'combined'});
  const warp=el('feDisplacementMap',{in:'SourceGraphic',in2:'combined',xChannelSelector:'R',yChannelSelector:'G',scale:0});
  const isText=!node.matches('img,#life,#wreck,#orbita,.live-preview,.depth-visual,.visual');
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
  if(!wake?.bounds){drawLettering(null,width,height,0,null);drawWords(null,width,height,depth,null);if(enabled){for(const i of targets.values())clear(i);enabled=false;lastRaster=-Infinity;}return}
  const amp=Math.min(width,height)*.032*(1-.32*depth),pad=Math.ceil(amp*1.5)+5;
  const [x0,y0,x1,y1]=wake.bounds;
  const left=x0/(wake.W-1)*width-pad,right=x1/(wake.W-1)*width+pad,top=y0/(wake.H-1)*height-pad,bottom=y1/(wake.H-1)*height+pad;
  drawLettering(wake,width,height,amp,{left,right,top,bottom});drawWords(wake,width,height,depth,{left,right,top,bottom});
  const now=performance.now();if(now-lastRaster<40)return;lastRaster=now;
  const nodes=document.querySelectorAll('#orbita,#wreck,#wreck-poster,.work-preview .live-preview,.depth-visual,.case-page .visual img,.case-page .visual .live-preview');
  const seen=new Set(),visible=[];
  for(const node of nodes){
   const rect=node.getBoundingClientRect(),overlap=rect.left<right&&rect.right>left&&rect.top<bottom&&rect.bottom>top;
   if((node.id==='wreck'&&document.documentElement.dataset.seabedThread==='cached')||!overlap||!rect.width||!rect.height||getComputedStyle(node).visibility==='hidden'||(node.id==='wreck-poster'&&getComputedStyle(node).opacity==='0')){const old=targets.get(node);if(old)clear(old);continue}
   seen.add(node);visible.push([node,rect]);
  }
  if(!visible.length){for(const info of targets.values())clear(info);return;}
  const sx=Math.max(0,x0-2),sy=Math.max(0,y0-2),ex=Math.min(wake.W,x1+3),ey=Math.min(wake.H,y1+3),cw=ex-sx,ch=ey-sy;
  if(map.width!==cw||map.height!==ch||!buffer){map.width=cw;map.height=ch;buffer=context.createImageData(cw,ch)}
  for(let y=0;y<ch;y++)buffer.data.set(wake.tex.subarray(((sy+y)*wake.W+sx)*4,((sy+y)*wake.W+ex)*4),y*cw*4);
  context.putImageData(buffer,0,0);
  const url=map.toDataURL('image/png');
  const imageX=sx/wake.W*width,imageY=sy/wake.H*height,imageW=cw/wake.W*width,imageH=ch/wake.H*height;
  for(const [node,rect] of visible){
   const info=target(node),x=Math.max(-pad,rect.left-pad)-rect.left,y=Math.max(-pad,rect.top-pad)-rect.top;
   const w=Math.min(width+pad,rect.right+pad)-rect.left-x,h=Math.min(height+pad,rect.bottom+pad)-rect.top-y;
   if(w<=0||h<=0){clear(info);continue}
   assign(info.filter,{x,y,width:w,height:h});
   assign(info.image,{x:imageX-rect.left,y:imageY-rect.top,width:imageW,height:imageH,href:url});
   const amount=info.isText?Math.min(amp,Math.max(4,parseFloat(getComputedStyle(node).fontSize)*.23)):amp;
   assign(info.warp,{scale:amount*2});
   if(!info.active){node.style.filter=info.value;info.active=true}
  }
  for(const info of targets.values())if(info.active&&!seen.has(info.node))clear(info);
  enabled=true;
 };
}
