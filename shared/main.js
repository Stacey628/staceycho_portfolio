// Shared by every page: moving ice, dust, header blur and the menu highlight.
document.body.insertAdjacentHTML('afterbegin',
  '<canvas id="ice" aria-hidden="true"></canvas><canvas id="dust" aria-hidden="true"></canvas>');

// ---------- turn the header blur on once the page is scrolled ----------
const header = document.querySelector('header');
const onScroll = () => header.classList.toggle('scrolled', scrollY > 8);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// ---------- menu: slime on hover, bright lock on click ----------
(() => {
  const nav = document.querySelector('nav');
  const links = [...nav.querySelectorAll('a')];
  const lock = document.createElement('span'), slime = document.createElement('span');
  lock.className = 'lock'; slime.className = 'slime';
  nav.append(slime, lock);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const box = a => ({ l: a.offsetLeft - 12, r: a.offsetLeft + a.offsetWidth + 12,
                      t: a.offsetTop, h: a.offsetHeight });
  let current = nav.querySelector('[aria-current]') || links[0];
  let target = current, running = false;
  const edge = { l: 0, r: 0, vl: 0, vr: 0 };     // the slime's two sides move separately

  function placeLock() {
    const b = box(current);
    Object.assign(lock.style, { left: b.l + 'px', width: b.r - b.l + 'px', top: b.t + 'px', height: b.h + 'px' });
  }
  function drawSlime() {
    const b = box(target), width = edge.r - edge.l;
    // the longer it stretches, the thinner it gets
    const squash = Math.max(.55, Math.min(1, (b.r - b.l) / width));
    Object.assign(slime.style, { left: edge.l + 'px', width: width + 'px',
      top: b.t + b.h * (1 - squash) / 2 + 'px', height: b.h * squash + 'px' });
  }
  function step() {
    const b = box(target);
    const rightward = b.l + b.r > edge.l + edge.r;
    // leading side is quick, trailing side drags behind
    const kl = rightward ? .045 : .16, kr = rightward ? .16 : .045;
    edge.vl = (edge.vl + (b.l - edge.l) * kl) * .7;
    edge.vr = (edge.vr + (b.r - edge.r) * kr) * .7;
    edge.l += edge.vl; edge.r += edge.vr;
    drawSlime();
    running = Math.abs(b.l - edge.l) + Math.abs(b.r - edge.r) + Math.abs(edge.vl) + Math.abs(edge.vr) > .3;
    if (running) requestAnimationFrame(step);
    else if (target === current) slime.classList.remove('on');
  }
  function moveTo(a) {
    target = a;
    slime.classList.add('on');
    if (still) { Object.assign(edge, box(a)); drawSlime(); }
    else if (!running) { running = true; requestAnimationFrame(step); }
  }
  function reset() {                              // on load, resize and font load
    placeLock();
    target = current; Object.assign(edge, box(current), { vl: 0, vr: 0 });
    drawSlime();
  }

  links.forEach(a => {
    a.addEventListener('pointerenter', () => moveTo(a));
    a.addEventListener('focus', () => moveTo(a));
    a.addEventListener('click', e => {
      if (a.getAttribute('href') === '#') e.preventDefault();   // page not built yet
      current.removeAttribute('aria-current');
      current = a; a.setAttribute('aria-current', 'page');
      placeLock(); moveTo(a);
      lock.classList.remove('pop'); void lock.offsetWidth; lock.classList.add('pop');
    });
  });
  nav.addEventListener('pointerleave', () => moveTo(current));
  nav.addEventListener('focusout', e => { if (!nav.contains(e.relatedTarget)) moveTo(current); });
  addEventListener('resize', reset);
  document.fonts.ready.then(reset);
  reset();
})();

// ---------- living ice surface (light and ripples follow the mouse) ----------
(() => {
  // ---- tweak these ----
  const OPACITY = 0.22;   // strength of the ice over white (higher = darker)
  const LIGHT   = 1.0;    // how strong the mouse light is
  const RIPPLE  = 1.0;    // how much the surface bends
  const TRAIL   = 16;     // remembered mouse positions

  const canvas = document.getElementById('ice');
  const gl = canvas.getContext('webgl', { antialias: false });
  if (!gl) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const vs = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
  const fs = `
  precision highp float;
  uniform sampler2D tex;
  uniform vec2 res, img, mouse;
  uniform float time, scale, opacity, light, ripple;
  uniform vec3 trail[${TRAIL}];          // x, y, age in seconds

  vec2 cover(vec2 px) {
    float k = max(res.x / img.x, res.y / img.y);
    return (px - .5 * res) / (img * k) + .5;
  }
  float height(vec2 px) { return dot(texture2D(tex, cover(px)).rgb, vec3(.299, .587, .114)); }

  void main() {
    vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
    vec2 bend = vec2(0.);
    for (int i = 0; i < ${TRAIL}; i++) {
      vec2 d = px - trail[i].xy;
      float r = length(d) / scale, age = trail[i].z;
      float wave = sin(r * .07 - age * 10.) * exp(-r / 110.) * exp(-age * 2.4) * smoothstep(0., 25., r);
      bend += d / (length(d) + 1.) * wave;
    }
    vec2 p = px + bend * 9. * scale * ripple;

    float e = 2.5 * scale;
    vec2 slope = vec2(height(p + vec2(e, 0.)) - height(p - vec2(e, 0.)),
                      height(p + vec2(0., e)) - height(p - vec2(0., e)));
    vec3 n = normalize(vec3(-slope * 3.5 - bend * .5 * ripple, 1.));

    vec3 toLight = vec3((mouse - px) / scale, 170.);
    float dist = length(toLight.xy);
    vec3 l = normalize(toLight);
    float near = exp(-dist * dist / (320. * 320.));
    float facet = dot(n, l) - l.z;                  // which bumps face the light
    float spec = pow(max(dot(reflect(-l, n), vec3(0., 0., 1.)), 0.), 24.);

    vec3 ice = texture2D(tex, cover(p)).rgb;
    ice = clamp(mix(vec3(dot(ice, vec3(.299, .587, .114))), ice, 2.4), 0., 1.);  // keep the blue
    vec3 col = mix(vec3(1.), ice, opacity) * vec3(.97, .99, 1.008);              // cool tint
    col *= 1. - .025 * light * (1. - near);          // dimmer away from the light
    col += light * near * (max(facet, 0.) * .6 + min(facet, 0.) * .28 + spec * .4 + .03);
    col += light * .06 * pow(max(n.x * .6 - n.y * .8, 0.), 2.);
    gl_FragColor = vec4(col, 1.);
  }`;

  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(prog, n);
  const uRes = U('res'), uImg = U('img'), uMouse = U('mouse'), uTime = U('time'),
        uScale = U('scale'), uTrail = U('trail');
  gl.uniform1f(U('opacity'), OPACITY);
  gl.uniform1f(U('light'), LIGHT);
  gl.uniform1f(U('ripple'), still ? 0 : RIPPLE);

  let scale = 1, mouse = null, last = null, ready = false;
  const trail = [];
  const light = { x: innerWidth * .3, y: innerHeight * .3 };

  function resize() {
    scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = innerWidth * scale; canvas.height = innerHeight * scale;
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  function frame(now) {
    const t = now / 1000;
    // without a mouse, the light wanders slowly on its own
    const goal = mouse || { x: innerWidth * (.5 + .3 * Math.sin(t * .25)),
                            y: innerHeight * (.4 + .2 * Math.cos(t * .33)) };
    if (!still) { light.x += (goal.x - light.x) * .09; light.y += (goal.y - light.y) * .09; }
    const data = new Float32Array(TRAIL * 3);
    for (let i = 0; i < TRAIL; i++) {
      const q = trail[i];
      data.set(q ? [q.x * scale, q.y * scale, t - q.t] : [0, 0, 99], i * 3);
    }
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform2f(uMouse, light.x * scale, light.y * scale);
    gl.uniform1f(uTime, t);
    gl.uniform1f(uScale, scale);
    gl.uniform3fv(uTrail, data);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!still) requestAnimationFrame(frame);
  }

  const image = new Image();
  image.onload = () => {
    try {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    } catch (e) { canvas.remove(); return; }   // opened as a local file: keep the still ice
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.uniform2f(uImg, image.naturalWidth, image.naturalHeight);
    ready = true; resize(); requestAnimationFrame(frame);
  };
  image.src = '../shared/ICE.png';

  addEventListener('pointermove', e => {
    mouse = { x: e.clientX, y: e.clientY };
    if (!last || Math.hypot(mouse.x - last.x, mouse.y - last.y) > 28) {
      last = { ...mouse };
      trail.unshift({ ...mouse, t: performance.now() / 1000 });
      trail.length = Math.min(trail.length, TRAIL);
    }
  });
  addEventListener('resize', () => { resize(); if (ready && still) requestAnimationFrame(frame); });
})();

// ---------- swirling micro dust ----------
(() => {
  // ---- tweak these ----
  const DENSITY = 1 / 100;    // particles per pixel (smaller number = fewer)
  const DRIFT   = 0.55;       // left-to-right speed
  const SWIRL   = 0.45;       // how much they curl
  const REACH   = 190;        // how far the mouse reaches, in pixels

  const canvas = document.getElementById('dust'), ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mouse = { x: -9999, y: -9999, vx: 0, vy: 0 };
  let W, H, dust = [];

  function make() {
    const depth = Math.random();
    return { x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0, depth,
             r: 1 + depth * depth * 1.1, phase: Math.random() * 6.28,
             tone: Math.random() < .55 ? 0 : Math.random() < .85 ? 1 : 2 };
  }
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dust = Array.from({ length: Math.min(18000, Math.round(W * H * DENSITY)) }, make);
    if (still) draw();
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    // colours taken from the ice image: blue-grey grains, pale blue and white glints
    const tones = [['#8A9BB2', .7], ['#FFFFFF', .95], ['#AFC3DE', .9]];
    tones.forEach(([color, alpha], tone) => {
      ctx.fillStyle = color; ctx.globalAlpha = alpha;
      ctx.beginPath();                       // one path per colour keeps it fast
      for (const p of dust) if (p.tone === tone) ctx.rect(p.x, p.y, p.r, p.r);
      ctx.fill();
    });
  }
  let last = 0;
  function tick(now) {
    const dt = Math.min((now - last) / 16.7 || 1, 3), t = now / 1000;
    last = now;
    for (const p of dust) {
      // natural flow: rightward drift plus curling currents that don't bunch particles up
      const u = p.x * .007 - t * .4, v = p.y * .007 + t * .25;
      const fx = DRIFT * (.4 + p.depth) + Math.sin(u) * Math.cos(v) * SWIRL * 1.6 + Math.sin(p.phase + t) * .12;
      const fy = -Math.cos(u) * Math.sin(v) * SWIRL * 1.6 + Math.cos(p.phase + t * 1.3) * .12;
      p.vx += (fx - p.vx) * .03 * dt;
      p.vy += (fy - p.vy) * .03 * dt;

      // mouse: particles orbit the cursor and get swept along as it moves
      const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
      if (d < REACH && d > 1) {
        const f = (1 - d / REACH) * dt;
        const push = d < 45 ? .9 : -.12;            // push away up close, pull in further out
        p.vx += (dx / d * push - dy / d * .45) * f + mouse.vx * f * .06;
        p.vy += (dy / d * push + dx / d * .45) * f + mouse.vy * f * .06;
      }
      p.x += p.vx * dt; p.y += p.vy * dt;

      if (p.x > W + 5) { p.x = -5; p.y = Math.random() * H; }
      if (p.x < -5) p.x = W + 5;
      if (p.y > H + 5) p.y = -5;
      if (p.y < -5) p.y = H + 5;
    }
    mouse.vx *= .85; mouse.vy *= .85;
    draw();
    requestAnimationFrame(tick);
  }
  addEventListener('pointermove', e => {
    if (mouse.x > -9999) {
      mouse.vx = Math.max(-30, Math.min(30, e.clientX - mouse.x));
      mouse.vy = Math.max(-30, Math.min(30, e.clientY - mouse.y));
    }
    mouse.x = e.clientX; mouse.y = e.clientY;
  });
  document.documentElement.addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });
  addEventListener('resize', resize);
  resize();
  if (!still) requestAnimationFrame(tick);
})();
