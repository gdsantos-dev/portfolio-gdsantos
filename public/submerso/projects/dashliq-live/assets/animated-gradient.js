/* DashLIQ — Animated Gradient.
 * Vanilla WebGL2 port of Spell UI's MIT-licensed Animated Gradient engine.
 * Uses the Prism preset parameters from the reference component, with no noise layer.
 */
(() => {
  const ROOT_SELECTOR = '.orliq-design.od-app';
  const CANVAS_ID = 'odSummaryAnimatedGradient';

  const MOBILE_VIEWPORT = '(max-width: 920px)';
  const mobileViewport = window.matchMedia?.(MOBILE_VIEWPORT);

  const PRISM = Object.freeze({
    color1: '#050505',
    color2: '#66B3FF',
    color3: '#FFFFFF',
    rotation: -50,
    proportion: 1,
    scale: 0.01,
    speed: 30,
    distortion: 0,
    swirl: 50,
    swirlIterations: 16,
    softness: 47,
    offset: -299,
    shape: 0,
    shapeSize: 45,
  });

  const VERTEX_SHADER = `#version 300 es
  in vec4 a_position;
  void main() {
    gl_Position = a_position;
  }`;

  const FRAGMENT_SHADER = `#version 300 es
  precision highp float;

  uniform float u_time;
  uniform float u_pixelRatio;
  uniform vec2 u_resolution;
  uniform float u_scale;
  uniform float u_rotation;
  uniform vec4 u_color1;
  uniform vec4 u_color2;
  uniform vec4 u_color3;
  uniform float u_proportion;
  uniform float u_softness;
  uniform float u_shape;
  uniform float u_shapeScale;
  uniform float u_distortion;
  uniform float u_swirl;
  uniform float u_swirlIterations;

  out vec4 fragColor;
  #define TWO_PI 6.28318530718
  #define PI 3.14159265358979323846

  vec2 rotateUv(vec2 uv, float th) {
    return mat2(cos(th), sin(th), -sin(th), cos(th)) * uv;
  }

  float randomValue(vec2 st) {
    return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
  }

  float valueNoise(vec2 st) {
    vec2 i = floor(st);
    vec2 f = fract(st);
    float a = randomValue(i);
    float b = randomValue(i + vec2(1.0, 0.0));
    float c = randomValue(i + vec2(0.0, 1.0));
    float d = randomValue(i + vec2(1.0, 1.0));
    vec2 u = f * f * (3.0 - 2.0 * f);
    float x1 = mix(a, b, u.x);
    float x2 = mix(c, d, u.x);
    return mix(x1, x2, u.y);
  }

  vec4 blendColors(vec4 c1, vec4 c2, vec4 c3, float mixer, float edgesWidth, float edgeBlur) {
    vec3 color1 = c1.rgb * c1.a;
    vec3 color2 = c2.rgb * c2.a;
    vec3 color3 = c3.rgb * c3.a;
    float r1 = smoothstep(.0 + .35 * edgesWidth, .7 - .35 * edgesWidth + .5 * edgeBlur, mixer);
    float r2 = smoothstep(.3 + .35 * edgesWidth, 1. - .35 * edgesWidth + edgeBlur, mixer);
    vec3 blendedColor2 = mix(color1, color2, r1);
    float blendedOpacity2 = mix(c1.a, c2.a, r1);
    vec3 color = mix(blendedColor2, color3, r2);
    float opacity = mix(blendedOpacity2, c3.a, r2);
    return vec4(color, opacity);
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution.xy;
    float t = .5 * u_time;
    float noiseScale = .0005 + .006 * u_scale;

    uv -= .5;
    uv *= (noiseScale * u_resolution);
    uv = rotateUv(uv, u_rotation * .5 * PI);
    uv /= u_pixelRatio;
    uv += .5;

    float n1 = valueNoise(uv * 1. + t);
    float n2 = valueNoise(uv * 2. - t);
    float angle = n1 * TWO_PI;
    uv.x += 4. * u_distortion * n2 * cos(angle);
    uv.y += 4. * u_distortion * n2 * sin(angle);

    float iterationsNumber = ceil(clamp(u_swirlIterations, 1., 30.));
    for (float i = 1.; i <= iterationsNumber; i++) {
      uv.x += clamp(u_swirl, 0., 2.) / i * cos(t + i * 1.5 * uv.y);
      uv.y += clamp(u_swirl, 0., 2.) / i * cos(t + i * 1. * uv.x);
    }

    float proportion = clamp(u_proportion, 0., 1.);
    float shape = 0.;
    float mixer = 0.;
    if (u_shape < .5) {
      vec2 checksShapeUv = uv * (.5 + 3.5 * u_shapeScale);
      shape = .5 + .5 * sin(checksShapeUv.x) * cos(checksShapeUv.y);
      mixer = shape + .48 * sign(proportion - .5) * pow(abs(proportion - .5), .5);
    } else if (u_shape < 1.5) {
      vec2 stripesShapeUv = uv * (.25 + 3. * u_shapeScale);
      float f = fract(stripesShapeUv.y);
      shape = smoothstep(.0, .55, f) * smoothstep(1., .45, f);
      mixer = shape + .48 * sign(proportion - .5) * pow(abs(proportion - .5), .5);
    } else {
      float sh = 1. - uv.y;
      sh -= .5;
      sh /= (noiseScale * u_resolution.y);
      sh += .5;
      float shapeScaling = .2 * (1. - u_shapeScale);
      shape = smoothstep(.45 - shapeScaling, .55 + shapeScaling, sh + .3 * (proportion - .5));
      mixer = shape;
    }

    vec4 colorMix = blendColors(
      u_color1,
      u_color2,
      u_color3,
      mixer,
      1. - clamp(u_softness, 0., 1.),
      .01 + .01 * u_scale
    );
    fragColor = vec4(colorMix.rgb, colorMix.a);
  }`;

  function hexToRgba(hex) {
    const value = String(hex || '#000000').replace('#', '');
    const full = value.length === 3 ? value.split('').map(char => char + char).join('') : value;
    const r = parseInt(full.slice(0, 2), 16) / 255;
    const g = parseInt(full.slice(2, 4), 16) / 255;
    const b = parseInt(full.slice(4, 6), 16) / 255;
    const a = full.length >= 8 ? parseInt(full.slice(6, 8), 16) / 255 : 1;
    return [r, g, b, a];
  }

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Não foi possível criar o shader do gradiente.');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader) || 'Falha ao compilar shader.';
      gl.deleteShader(shader);
      throw new Error(message);
    }
    return shader;
  }

  function createProgram(gl) {
    const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const program = gl.createProgram();
    if (!program) throw new Error('Não foi possível criar o programa WebGL.');
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(program) || 'Falha ao vincular shaders.';
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      throw new Error(message);
    }
    return { program, vertex, fragment };
  }

  function prefersReducedMotion(root, media) {
    return root?.dataset.odReduceMotion === 'true' || Boolean(media?.matches);
  }

  function init() {
    const root = document.querySelector(ROOT_SELECTOR);
    const canvas = document.getElementById(CANVAS_ID);
    const summaryView = document.querySelector('[data-od-view="today"]');
    if (!root || !canvas || !summaryView || canvas.dataset.odGradientBound === 'true') return;
    canvas.dataset.odGradientBound = 'true';

    const atmosphere = canvas.closest('.od-summary-atmosphere');
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const mobileViewport = window.matchMedia?.('(max-width: 920px)');
    if (mobileViewport?.matches ?? window.innerWidth <= 920) {
      atmosphere?.classList.add('od-summary-atmosphere--fallback');
      return;
    }
    let gl;
    try {
      gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: true });
    } catch (_) {
      gl = null;
    }
    if (!gl) {
      atmosphere?.classList.add('od-summary-atmosphere--fallback');
      return;
    }

    let resources;
    try {
      resources = createProgram(gl);
    } catch (error) {
      console.warn('[DashLIQ] Animated Gradient indisponível:', error);
      atmosphere?.classList.add('od-summary-atmosphere--fallback');
      return;
    }

    const { program, vertex, fragment } = resources;
    gl.useProgram(program);
    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const positionLocation = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    const uniforms = Object.fromEntries([
      'u_time', 'u_resolution', 'u_pixelRatio', 'u_scale', 'u_rotation', 'u_color1', 'u_color2', 'u_color3',
      'u_proportion', 'u_softness', 'u_shape', 'u_shapeScale', 'u_distortion', 'u_swirl', 'u_swirlIterations',
    ].map(name => [name, gl.getUniformLocation(program, name)]));

    const c1 = hexToRgba(PRISM.color1);
    const c2 = hexToRgba(PRISM.color2);
    const c3 = hexToRgba(PRISM.color3);
    let frame = 0;
    const startedAt = performance.now();
    let active = window === parent;
    let destroyed = false;
    let sizeDirty = true;
    let cachedPixelRatio = 1;
    let lastRenderedAt = 0;

    function isMobileViewport() {
      return mobileViewport?.matches ?? window.innerWidth <= 920;
    }

    function shouldAnimate() {
      return !isMobileViewport() && !prefersReducedMotion(root, media);
    }

    function frameInterval() {
      return 0;
    }

    function resize(force = false) {
      if (!force && !sizeDirty && canvas.width && canvas.height) return cachedPixelRatio;
      const width = Math.max(1, canvas.clientWidth || window.innerWidth || 1);
      const height = Math.max(1, canvas.clientHeight || window.innerHeight || 1);
      const pixelRatio = Math.min(window.devicePixelRatio || 1, isMobileViewport() ? 1.25 : 1.5);
      const targetWidth = Math.max(1, Math.round(width * pixelRatio));
      const targetHeight = Math.max(1, Math.round(height * pixelRatio));
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        gl.viewport(0, 0, targetWidth, targetHeight);
      }
      cachedPixelRatio = pixelRatio;
      sizeDirty = false;
      return pixelRatio;
    }

    function draw(now = performance.now()) {
      const pixelRatio = resize();
      const elapsed = (now - startedAt) / 1000;
      const speed = (PRISM.speed / 100) * 5;
      gl.useProgram(program);
      gl.uniform1f(uniforms.u_time, elapsed * speed + PRISM.offset * 0.01);
      gl.uniform2f(uniforms.u_resolution, canvas.width, canvas.height);
      gl.uniform1f(uniforms.u_pixelRatio, pixelRatio);
      gl.uniform1f(uniforms.u_scale, PRISM.scale);
      gl.uniform1f(uniforms.u_rotation, (PRISM.rotation * Math.PI) / 180);
      gl.uniform4f(uniforms.u_color1, c1[0], c1[1], c1[2], c1[3]);
      gl.uniform4f(uniforms.u_color2, c2[0], c2[1], c2[2], c2[3]);
      gl.uniform4f(uniforms.u_color3, c3[0], c3[1], c3[2], c3[3]);
      gl.uniform1f(uniforms.u_proportion, PRISM.proportion / 100);
      gl.uniform1f(uniforms.u_softness, PRISM.softness / 100);
      gl.uniform1f(uniforms.u_shape, PRISM.shape);
      gl.uniform1f(uniforms.u_shapeScale, PRISM.shapeSize / 100);
      gl.uniform1f(uniforms.u_distortion, PRISM.distortion / 50);
      gl.uniform1f(uniforms.u_swirl, PRISM.swirl / 100);
      gl.uniform1f(uniforms.u_swirlIterations, PRISM.swirl === 0 ? 0 : PRISM.swirlIterations);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      atmosphere?.classList.add('od-summary-atmosphere--ready');
    }

    function tick(now) {
      frame = 0;
      if (destroyed || !active || document.hidden) return;
      const interval = frameInterval();
      if (!interval || !lastRenderedAt || now - lastRenderedAt >= interval) {
        draw(now);
        lastRenderedAt = now;
      }
      if (shouldAnimate()) frame = requestAnimationFrame(tick);
    }

    function syncAnimation() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (!active || document.hidden || destroyed) return;
      draw();
      lastRenderedAt = performance.now();
      if (shouldAnimate()) frame = requestAnimationFrame(tick);
    }

    root.addEventListener('od:shell-section', event => {
      active = event.detail?.section === 'today';
      syncAnimation();
    });
    document.addEventListener('visibilitychange', syncAnimation);
    addEventListener('message', event => {
      if (event.source !== parent || event.origin !== location.origin || event.data?.type !== 'orliq-preview-visibility') return;
      active = event.data.active === true;
      syncAnimation();
    });
    window.addEventListener('resize', () => { sizeDirty = true; if (active) draw(); }, { passive: true });
    media?.addEventListener?.('change', syncAnimation);
    mobileViewport?.addEventListener?.('change', () => { sizeDirty = true; syncAnimation(); });

    const preferenceObserver = new MutationObserver(syncAnimation);
    preferenceObserver.observe(root, { attributes: true, attributeFilter: ['data-od-reduce-motion'] });

    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      atmosphere?.classList.remove('od-summary-atmosphere--ready');
      atmosphere?.classList.add('od-summary-atmosphere--fallback');
    });

    draw();
    syncAnimation();

    window.ORLIQAnimatedGradient = {
      preset: 'Prism',
      params: { ...PRISM },
      redraw: draw,
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
