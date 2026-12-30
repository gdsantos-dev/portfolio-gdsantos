// Superfície periódica em espaço, de 24 metros de lado. A fase de cada modo
// evolui independentemente. Só a exportação de frames fecha o espectro no tempo.
const N = 128, TAU = 2 * Math.PI, dk = TAU / 24;
const bits = new Uint8Array(N);
const cos = new Float64Array(N), sin = new Float64Array(N);
for (let i=0; i<N; i++) {
  bits[i] = (bits[i>>1]>>1) | ((i&1)<<6);
  cos[i] = Math.cos(TAU*i/N);
  sin[i] = Math.sin(TAU*i/N);
}

function transform(real, imag, start, stride) {
  for (let i=0; i<N; i++) {
    if (bits[i]<=i) continue;
    const a=start+i*stride, b=start+bits[i]*stride;
    const x=real[a], y=imag[a];
    real[a]=real[b]; imag[a]=imag[b]; real[b]=x; imag[b]=y;
  }
  for (let m=1; m<N; m*=2) {
    const step=N/(2*m);
    for (let i=0; i<N; i+=2*m) {
      for (let j=0; j<m; j++) {
        const a=start+(i+j)*stride, b=a+m*stride, k=step*j;
        const x=cos[k]*real[b]-sin[k]*imag[b], y=sin[k]*real[b]+cos[k]*imag[b];
        real[b]=real[a]-x; imag[b]=imag[a]-y;
        real[a]+=x; imag[a]+=y;
      }
    }
  }
}

export function spectrum(period=0) {
  const height=new Float32Array(N*N), imag=new Float32Array(N*N);
  const pixels=new Uint8Array(N*N*4), modes=[];
  let seed=43218, energy=0;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)+.5)/4294967296;
  for (let z=-N/2; z<N/2; z++) for (let x=-N/2; x<N/2; x++) {
    const k=Math.hypot(x,z)*dk;
    if (k<.55 || k>13.5) continue;
    // Vento dominante e mar cruzado mais fraco.
    const wind=Math.max(0,(.33*x-.944*z)*dk/k);
    const cross=Math.max(0,(-.82*x-.572*z)*dk/k);
    const directional=wind**(20/(1+.14*k))+.18*cross**7+.009;
    const density=directional*Math.exp(-((1.45/k)**2)- (k/12)**4)/k**3.7;
    const amp=Math.sqrt(-Math.log(rand())*density);
    // Dispersão gravitacional e corrente de deriva no sentido do vento.
    const omega=Math.sqrt(9.81*k)*.40+(.022*x-.056*z)*dk;
    const rate=period ? Math.max(1,Math.round(omega*period/TAU))*TAU/period : omega;
    const fastRate=period?Math.round(omega*1.92*period/TAU)*TAU/period:omega*1.92;
    modes.push({fastRate,at:(z+N)%N*N+(x+N)%N,amp,rate,phase:rand()*TAU});
    energy+=amp*amp*.5;
  }
  const scale=.056/Math.sqrt(energy);
  const encode=x=>Math.max(0,Math.min(255,128+Math.round(x)));
  return {size:N, field(time) {
    height.fill(0); imag.fill(0);
    for (const m of modes) {
      const a=m.phase-time*m.rate;
      // Duas superfícies reais na mesma FFT complexa. A segunda escala
      // ocupa 1/3,7 do espaço e oscila sqrt(3,7) vezes mais rápido.
      const b=m.phase*7-time*m.fastRate;
      const mirror=(N*N-(m.at&~127))%(N*N)+((N-m.at)&127);
      const x=m.amp*scale*.5;
      const ca=Math.cos(a)*x,sa=Math.sin(a)*x,cb=Math.cos(b)*x,sb=Math.sin(b)*x;
      height[m.at]+=ca-sb;imag[m.at]+=sa+cb;
      height[mirror]+=ca+sb;imag[mirror]+=-sa+cb;
    }
    for(let i=0;i<N;i++) transform(height,imag,i*N,1);
    for(let i=0;i<N;i++) transform(height,imag,i,N);
    for (let y=0;y<N;y++) for (let x=0;x<N;x++) {
      const i=y*N+x;
      const l=height[y*N+((x+N-1)%N)], r=height[y*N+((x+1)%N)];
      const u=height[(i+N*N-N)%(N*N)], b=height[(i+N)%(N*N)];
      pixels[i*4]=encode((r-l)*660);
      pixels[i*4+1]=encode((b-u)*660);
      pixels[i*4+2]=encode((imag[y*N+((x+1)%N)]-imag[y*N+((x+N-1)%N)])*660);
      pixels[i*4+3]=encode((imag[(i+N)%(N*N)]-imag[(i+N*N-N)%(N*N)])*660);
    }
    return pixels;
  }};
}
