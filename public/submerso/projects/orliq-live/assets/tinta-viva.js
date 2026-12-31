(() => {
  'use strict';
  let cv = document.getElementById('tinta-viva');
  if (!cv) return;
  const colors = ['#0b0709', '#3d0c1a', '#c52f4c', '#ab1f38']
    .map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));
  const speed = .65;
  const lighting = .65;
  let previewActive = window===parent;
  addEventListener('message', event => {
    if (event.source !== parent || event.origin !== location.origin || event.data?.type !== 'orliq-preview-visibility') return;
    const active = event.data.active === true;
    if (active === previewActive) return;
    previewActive = active;
    dispatchEvent(new Event('orliq-preview-state'));
  });

  function gpu() {
    let raf = 0, stopped = false;
    const lifecycle = new AbortController();
    function fail(msg) {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(raf);
      lifecycle.abort();
      console.warn(msg + ' Usando o renderizador Canvas 2D.');
      cpu();
    }
    let gl;
    try { gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false }); }
    catch { return fail('Não foi possível iniciar WebGL2.'); }
    if (!gl) return fail('Este navegador ou aparelho não oferece WebGL2.');
    if (!gl.getExtension('EXT_color_buffer_float'))
      return fail('Falta a extensão EXT_color_buffer_float, necessária para a simulação.');
    const HEAD = `#version 300 es
precision highp float;
uniform highp sampler2D S;
out vec4 o;
`;
    const VERT = `#version 300 es
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2. - 1., 0, 1);
}`;
    // Gray-Scott: r = U, g = V, bordas periódicas
    const SIM = HEAD + `
uniform vec4 seg;
uniform float raio;
uniform float dt;
uniform vec2 fluxo;
#define T(x,y) texelFetch(S, (p + ivec2(x,y) + n) % n, 0).rg
void main(){
  ivec2 n = textureSize(S, 0), p = ivec2(gl_FragCoord.xy);
  vec2 c = T(0,0);
  vec2 lap = .2  * (T(1,0) + T(-1,0) + T(0,1) + T(0,-1))
           + .05 * (T(1,1) + T(-1,1) + T(1,-1) + T(-1,-1)) - c;
  float r = c.r * c.g * c.g;
  // Pequena variação espacial e temporal, sem reiniciar as concentrações.
  vec2 pos = gl_FragCoord.xy / vec2(n);
  float onda = sin(6.2831853 * pos.x + fluxo.x) * cos(6.2831853 * pos.y - fluxo.x * .7);
  float drive = onda * fluxo.y;
  float F = .0545 + .0022 * drive, K = .062 - .00065 * drive;
  vec2 x = c + dt * vec2(lap.r - r + F * (1. - c.r),
                    .5 * lap.g + r - (F + K) * c.g);
  if (raio > 0.) {
    vec2 pa = gl_FragCoord.xy - seg.xy, ba = seg.zw - seg.xy;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), .0001), 0., 1.);
    if (length(pa - ba * h) < raio) x.g = .9;
  }
  o = vec4(clamp(x, 0., 1.), 0, 1);
}`;
    const SHOW = HEAD + `
uniform vec2 tela;
uniform vec3 baseColor, shadowColor, inkColor, edgeColor;
uniform float lighting;
float V(vec2 q){
  ivec2 n = textureSize(S, 0), i = ivec2(floor(q));
  vec2 f = fract(q);
  #define A(x,y) texelFetch(S, (i + ivec2(x,y) + n) % n, 0).g
  return mix(mix(A(0,0), A(1,0), f.x), mix(A(0,1), A(1,1), f.x), f.y);
}
void main(){
  vec2 uv = gl_FragCoord.xy / tela;
  vec2 q = uv * vec2(textureSize(S, 0)) - .5;
  float v = V(q);
  vec2 g = vec2(V(q + vec2(1,0)) - V(q - vec2(1,0)),
                V(q + vec2(0,1)) - V(q - vec2(0,1)));
  vec3 normal = normalize(vec3(-g * 5., 1.));
  float luz = max(dot(normal, normalize(vec3(-.5, .65, .6))), 0.);
  vec3 cor = baseColor;
  vec3 tinta = mix(shadowColor, inkColor, smoothstep(.18, .36, v));
  cor = mix(cor, tinta * (.45 + .8 * luz), smoothstep(.08, .2, v));
  float d = (v - .12) / .035;
  float borda = exp(-d * d);
  cor += edgeColor * borda * .65;
  cor += pow(luz, 18.) * smoothstep(.15, .3, v) * .16 * lighting;
  cor *= 1. - .35 * dot(uv - .5, uv - .5);
  o = vec4(cor, 1);
}`;
    function program(frag) {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p, s);
        gl.deleteShader(s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(p));
        gl.deleteProgram(p);
        return null;
      }
      return p;
    }
    const sim = program(SIM), show = program(SHOW);
    if (!sim || !show) return fail('Não foi possível compilar os shaders neste aparelho.');
    const uSeg = gl.getUniformLocation(sim, 'seg');
    const uRaio = gl.getUniformLocation(sim, 'raio');
    const uDt = gl.getUniformLocation(sim, 'dt');
    const uFlow = gl.getUniformLocation(sim, 'fluxo');
    const uTela = gl.getUniformLocation(show, 'tela');
    const colorUniforms = ['baseColor','shadowColor','inkColor','edgeColor'].map(name => gl.getUniformLocation(show,name));
    const uLighting = gl.getUniformLocation(show,'lighting');
    function target(w, h) {
      const tex = gl.createTexture(), fbo = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG32F, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteTexture(tex);
        gl.deleteFramebuffer(fbo);
        return null;
      }
      clear(fbo);
      return { tex, fbo };
    }
    function clear(fbo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.clearColor(1, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    let buf, W = 0, H = 0, cur = 0, last = 0, paused = false, flowTime = 0;
    function step(seg, raio = 0) {
      if (stopped) return;
      gl.useProgram(sim);
      gl.viewport(0, 0, W, H);
      gl.bindTexture(gl.TEXTURE_2D, buf[cur].tex);
      gl.bindFramebuffer(gl.FRAMEBUFFER, buf[1 - cur].fbo);
      if (seg) gl.uniform4fv(uSeg, seg);
      gl.uniform1f(uRaio, raio);
      gl.uniform1f(uDt, raio > 0 ? 0 : 1);
      gl.uniform2f(uFlow, flowTime * .48, Math.min(1,flowTime / 3));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      cur = 1 - cur;
    }
    function draw() {
      if (stopped) return;
      gl.useProgram(show);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.bindTexture(gl.TEXTURE_2D, buf[cur].tex);
      gl.uniform2f(uTela, cv.width, cv.height);
      colors.forEach((color, i) => gl.uniform3fv(colorUniforms[i], color));
      gl.uniform1f(uLighting, lighting);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function resize() {
      if (stopped) return false;
      const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
      const k = Math.min(devicePixelRatio || 1, 1.25, Math.sqrt(1.1e6 / (w * h)));
      cv.width = Math.round(w * k);
      cv.height = Math.round(h * k);
      // Limita o custo de simulação em telas maiores.
      const s = Math.min(1 / 2.2, 480 / Math.max(w, h));
      const nw = Math.max(64, Math.round(w * s)), nh = Math.max(64, Math.round(h * s));
      if (nw !== W || nh !== H) {
        const next = [target(nw, nh), target(nw, nh)];
        if (!next[0] || !next[1]) {
          next.filter(Boolean).forEach(b => { gl.deleteTexture(b.tex); gl.deleteFramebuffer(b.fbo); });
          fail('O aparelho não aceitou a textura de ponto flutuante.');
          return false;
        }
        if (buf) {
          // Preserva as concentrações no centro da malha; a área nova já está limpa.
          const cw = Math.min(W, nw), ch = Math.min(H, nh);
          const sx = (W - cw) >> 1, sy = (H - ch) >> 1;
          const dx = (nw - cw) >> 1, dy = (nh - ch) >> 1;
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, buf[cur].fbo);
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, next[0].fbo);
          gl.blitFramebuffer(sx, sy, sx + cw, sy + ch, dx, dy, dx + cw, dy + ch,
                             gl.COLOR_BUFFER_BIT, gl.NEAREST);
          buf.forEach(b => { gl.deleteTexture(b.tex); gl.deleteFramebuffer(b.fbo); });
        }
        buf = next; W = nw; H = nh; cur = 0;
      }
      draw();
      return true;
    }
    function seed() {
      if (stopped) return;
      flowTime = 0;
      buf.forEach(b => clear(b.fbo));
      for (let i = 0; i < 14; i++) {
        const x = W * (.07 + .86 * Math.random());
        const y = H * (.07 + .86 * Math.random());
        step([x, y, x + (Math.random() - .5) * 20, y + (Math.random() - .5) * 20], 5);
      }
      draw();
    }
    function frame(t) {
      if (paused || stopped) return;
      const delta = Math.min(100, Math.max(0,t - (last || t - 16)));
      flowTime += delta * speed / 1000;
      const n = Math.max(1, Math.min(14, Math.round(delta * .72 * speed)));
      last = t;
      for (let i = 0; i < n; i++) step();
      draw();
      raf = requestAnimationFrame(frame);
    }
    function setPaused(p) {
      if (stopped) return;
      paused = p;
      cancelAnimationFrame(raf);
      last = 0;
      if (!p) raf = requestAnimationFrame(frame);
    }
    const options = { signal: lifecycle.signal };
    addEventListener('resize', resize, options);
    cv.addEventListener('webglcontextlost', () => {
      setPaused(true);
      fail('O contexto gráfico foi perdido.');
    }, options);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function syncPause() {
      if (stopped) return;
      if (gl.isContextLost()) return fail('O contexto gráfico foi perdido.');
      setPaused(reduced.matches || document.hidden || !previewActive);
    }
    reduced.addEventListener('change', syncPause, options);
    document.addEventListener('visibilitychange', syncPause, options);
    addEventListener('pagehide', () => setPaused(true), options);
    addEventListener('pageshow', syncPause, options);
    addEventListener('focus', syncPause, options);
    addEventListener('orliq-preview-state', syncPause, options);
    if (!resize()) return;
    seed();
    // Inicia com tinta visível, sem aguardar as sementes crescerem.
    for (let i = 0; i < 140; i++) step();
    draw();
    syncPause();

  }

  function cpu() {
    const replacement = document.createElement('canvas');
    replacement.id = 'tinta-viva';
    replacement.setAttribute('aria-hidden', 'true');
    cv.replaceWith(replacement);
    cv = replacement;

    const ctx = cv.getContext('2d', { alpha: false });
    if (!ctx) {
      cv.hidden = true;
      return;
    }

    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let w = 0, h = 0, U, V, nextU, nextV, left, right, up, down, pixels;
    let raf = 0, last = 0, elapsed = 0, flowTime = 0, flowX, flowY;

    function resize() {
      const scale = Math.min(1, 288 / Math.max(innerWidth, innerHeight));
      const nw = Math.max(48, Math.round(innerWidth * scale));
      const nh = Math.max(48, Math.round(innerHeight * scale));
      if (nw === w && nh === h) return;

      const oldU = U, oldV = V, ow = w, oh = h;
      w = nw;
      h = nh;
      cv.width = w;
      cv.height = h;
      U = new Float32Array(w * h);
      V = new Float32Array(w * h);
      U.fill(1);
      nextU = new Float32Array(w * h);
      nextV = new Float32Array(w * h);
      left = Int32Array.from({ length: w }, (_, x) => (x + w - 1) % w);
      right = Int32Array.from({ length: w }, (_, x) => (x + 1) % w);
      up = Int32Array.from({ length: h }, (_, y) => ((y + h - 1) % h) * w);
      down = Int32Array.from({ length: h }, (_, y) => ((y + 1) % h) * w);
      pixels = ctx.createImageData(w, h);
      flowX = new Float32Array(w);
      flowY = new Float32Array(h);

      if (oldU) {
        // Preserva o padrão da reação ao mudar a orientação.
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const ox = Math.round(x * (ow - 1) / Math.max(w - 1, 1));
            const oy = Math.round(y * (oh - 1) / Math.max(h - 1, 1));
            U[y * w + x] = oldU[oy * ow + ox];
            V[y * w + x] = oldV[oy * ow + ox];
          }
        }
      } else {
        seed();
      }
      updateFlow();
      render();
    }

    function seed() {
      flowTime = 0;
      updateFlow();
      U.fill(1);
      V.fill(0);
      for (let i = 0; i < 18; i++) {
        const x = Math.floor(w * (.08 + .84 * Math.random()));
        const y = Math.floor(h * (.08 + .84 * Math.random()));
        for (let dy = -4; dy <= 4; dy++) {
          for (let dx = -4; dx <= 4; dx++) {
            if (dx * dx + dy * dy <= 16) {
              const index = ((y + dy + h) % h) * w + (x + dx + w) % w;
              V[index] = .9;
            }
          }
        }
      }
      for (let i = 0; i < 160; i++) step();
    }

    function updateFlow() {
      const phase = flowTime * .48;
      const amp = Math.min(1, flowTime / 3);
      for (let x = 0; x < w; x++) flowX[x] = Math.sin(2 * Math.PI * (x + .5) / w + phase) * amp;
      for (let y = 0; y < h; y++) flowY[y] = Math.cos(2 * Math.PI * (y + .5) / h - phase * .7);
    }

    function step() {
      for (let y = 0; y < h; y++) {
        const row = y * w, a = up[y], b = down[y];
        for (let x = 0; x < w; x++) {
          const k = row + x, l = left[x], r = right[x], u = U[k], v = V[k];
          const lu = .2 * (U[row + l] + U[row + r] + U[a + x] + U[b + x])
            + .05 * (U[a + l] + U[a + r] + U[b + l] + U[b + r]) - u;
          const lv = .2 * (V[row + l] + V[row + r] + V[a + x] + V[b + x])
            + .05 * (V[a + l] + V[a + r] + V[b + l] + V[b + r]) - v;
          const reaction = u * v * v;
          const drive = flowX[x] * flowY[y];
          const F = .0545 + .0022 * drive, K = .062 - .00065 * drive;
          nextU[k] = Math.min(1, Math.max(0, u + lu - reaction + F * (1 - u)));
          nextV[k] = Math.min(1, Math.max(0, v + .5 * lv + reaction - (F + K) * v));
        }
      }
      [U, nextU] = [nextU, U];
      [V, nextV] = [nextV, V];
    }

    function smooth(a, b, v) {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    }

    function render() {
      if (!pixels) return;
      const [base, shadow, ink, edge] = colors;
      const data = pixels.data;
      for (let y = 0; y < h; y++) {
        const row = y * w, a = up[y], b = down[y];
        for (let x = 0; x < w; x++) {
          const k = row + x, v = V[k];
          const gx = -(V[row + right[x]] - V[row + left[x]]) * 5;
          const gy = (V[b + x] - V[a + x]) * 5;
          const norm = Math.sqrt(1 + gx * gx + gy * gy);
          const light = Math.max(0, (-.5 * gx + .65 * gy + .6) / (norm * 1.0161));
          const m = smooth(.18, .36, v), mix = smooth(.08, .2, v);
          const border = Math.exp(-(((v - .12) / .035) ** 2)) * .65;
          const shine = Math.pow(light, 18) * smooth(.15, .3, v) * .16 * lighting;
          const vignette = 1 - .35 * ((x / w - .5) ** 2 + (y / h - .5) ** 2);
          for (let c = 0; c < 3; c++) {
            const pigment = (shadow[c] + (ink[c] - shadow[c]) * m) * (.45 + .8 * light);
            data[k * 4 + c] = 255 * (base[c] + (pigment - base[c]) * mix + edge[c] * border + shine) * vignette;
          }
          data[k * 4 + 3] = 255;
        }
      }
      ctx.putImageData(pixels, 0, 0);
    }

    function frame(time) {
      if (document.hidden || reduced.matches || !previewActive) return;
      if (!last) last = time - 34;
      elapsed += Math.min(100, Math.max(0, time - last));
      last = time;
      if (elapsed >= 33) {
        flowTime += elapsed * speed / 1000;
        updateFlow();
        const steps = Math.max(1, Math.min(10, Math.round(elapsed * .18 * speed)));
        for (let i = 0; i < steps; i++) step();
        render();
        elapsed = 0;
      }
      raf = requestAnimationFrame(frame);
    }

    function sync() {
      cancelAnimationFrame(raf);
      last = 0;
      elapsed = 0;
      if (!document.hidden && !reduced.matches && previewActive) raf = requestAnimationFrame(frame);
    }

    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', sync);
    addEventListener('pagehide', () => cancelAnimationFrame(raf));
    addEventListener('pageshow', sync);
    addEventListener('focus', sync);
    addEventListener('orliq-preview-state', sync);
    resize();
    sync();
  }

  gpu();
})();
