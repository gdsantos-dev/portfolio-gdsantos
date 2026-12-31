// Coordenadas compartilhadas com a câmera do shader. Y=0 é o nível do mar.
export function cameraDepth(d,t=0){return 3.5+52*d*d-Math.sin(t*.52)*.09;}
export function project(x,y,z,view){
 const {width:w,height:h,depth:d,time:t,cameraX:cx,cameraY:cy}=view;
 const dz=z-cy*.45;
 if(dz<.55 || y>=-.8)return null;
 const aspect=w/h;
 const point={x:w*(.5+(x-cx*.65)/(dz*1.7*aspect)),
         y:h*(.5-((y+cameraDepth(d,t))/dz-.015-cy*.05)/1.56),
         unit:h/(dz*1.56),distance:Math.hypot(x-cx*.65,y+cameraDepth(d,t),dz)};
 return view.refract?view.refract(point):point;
}
