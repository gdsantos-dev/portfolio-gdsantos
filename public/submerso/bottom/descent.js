// V3 force balance, SI units, positive downward. The page is a staging space.
const volume=.00017908946899202475, water=1025, stone=2650;
const load=9.81*(stone-water)*volume, mass=volume*(stone+.55*water);
const hz=240,rate=.096;
export const impact=34, settled=impact+1.75, end=impact+4;
const clamp=x=>Math.max(0,Math.min(1,x));
export function smooth(a,b,x){const u=clamp((x-a)/(b-a));return u*u*(3-2*u)}
function pitch(t){
 return -.48+.19*Math.exp(-.68*t)+.185*Math.sin(1.04*t)*Math.exp(-.024*t)-.37*smooth(28,34,t);
}
function drag(t){
 const angle=Math.abs(pitch(t/rate));
 return .5*water*(.0075118293*Math.sin(angle)+.00288*Math.cos(angle))*(1.18+1.72*Math.exp(-t/.048));
}
// Midpoint integration once. Interpolation allows identical poses on skipped frames.
const steps=Math.ceil(impact*rate*hz),fall=new Float64Array(steps+1);
let speed=2.95;
for(let i=0;i<steps;i++){
 const k=drag((i+.5)/hz),a=v=>(load-k*v*Math.abs(v))/mass;
 const mid=speed+a(speed)/(2*hz);
 fall[i+1]=fall[i]+mid/hz;
 speed+=a(mid)/hz;
}
function meters(t){
 const u=clamp(t/impact)*impact*rate*hz,i=Math.floor(u);
 return fall[i]+(fall[i+1]-fall[i])*(u-i)
}
const total=meters(impact);
export function state(t){
 const age=Math.max(0,t-impact),f=Math.min(impact,t),p=meters(f)/total;
 const falloff=(1-smooth(.52,1.25,age))*Math.exp(-5.2*age);
 const rock=Math.sin(age*9)*falloff,rest=1-(1+5*age)*Math.exp(-5*age)*(1-smooth(.82,1.45,age));
 const turn=.41*Math.sin(.485*f+.29)-.72*Math.exp(-.21*f);
 return {p,meters:p*total,age,
   pitch:pitch(f)+(-1.11-pitch(impact))*rest-.091*rock,
   yaw:turn*(1-rest)+.08*rest+.034*rock,
   roll:-.17+.32*Math.sin(.79*f-.72)*Math.exp(-.03*f)+.087*Math.sin(.33*f)+.051*rock,
   drift:(.39*Math.sin(.87*f)+.32*Math.sin(.42*f))*(1-smooth(.91,1,p))+.022*rock,
   lift:0};
}
export function projectFall(t,w,h,length){
 const b=state(t),mobile=w/h<.85;
 const size=Math.min(mobile?w*.177:h*.142,w*.179,123)*(1-.18*b.p+.041*Math.sin(1.09*t)*(1-smooth(.88,1,b.p)))
   *(mobile?1-.15*smooth(.05,.154,b.p)*(1-smooth(.3,.66,b.p)):1);
 // Pass along the outer edge of the mobile heading, then rejoin the channel.
 const edge=.761+.148*smooth(.045,.157,b.p)-.06*smooth(.235,.39,b.p);
 const lane=mobile?edge-.224*smooth(.61,.78,b.p):.091+.22*smooth(.13,.47,b.p)-.047*smooth(.5,.78,b.p);
 const drift=b.drift*size*(mobile?.44-.31*smooth(.06,.14,b.p)*(1-smooth(.23,.38,b.p)):.75);
 const x=w*(lane+(.51-lane)*smooth(.78,.974,b.p))+drift;
 const bed=length-h*(mobile?.095:.075);
 // Start with the lowest point out of frame. Recover the original projection
 // gradually without retiming the trajectory or changing touchdown.
 const lead=.118*h+Math.max(.076*h,.58*size);
 let y=.118*h-lead*(1-smooth(0,.57,b.p))+(bed-.118*h)*b.p*(.67+.33*smooth(0,.77,b.p));
 // Cushion the last fraction of a diameter. The support stays on the
 // contact plane from impact on, while the stone rocks onto its broader face.
 const gap=(bed-y)/size;
 if(gap>0&&gap<.78)y+=size*.59*gap*(1-gap/.78)**2;
 // Local slopes measured in the central channel. Screen-space contact plane.
 const slope=mobile?.05:.155;
 return {...b,x,y,size,bed,slope,roll:b.roll-slope*smooth(.945,1,b.p)}
}
