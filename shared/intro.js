// Opening transition: plays from the front door and on refresh of any page.
(() => {
  // ---- tweak these ----
  const NAME     = 'STACEY CHO';
  const COLOR    = '#6F7C8D';
  const DURATION = 2350;   // total milliseconds
  const SCRAMBLE_END = 0.319;   // letters have formed the name (0.75s)
  const CLEAR_AT = 0.511;   // name is fully sharp (1.2s, so 0.45s to clear)
  const BREAK_AT = 0.5745;   // grain fade begins (1.35s, lasts 1s)
  const SYMBOLS = 'γλθτξεμνψρουπκβηωζδφχ0123456789=×+/#%:';

  // plays when arriving from index.html (the site's front door) or on refresh
  const reloaded = performance.getEntriesByType('navigation')[0]?.type === 'reload';
  if (location.hash !== '#intro' && !reloaded) return;
  if (location.hash === '#intro') history.replaceState(null, '', location.pathname + location.search);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  window.introPlaying = true;   // tells the About page to skip its own opening

  const fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  fonts.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@500&display=swap';
  document.head.appendChild(fonts);

  // full-screen layer over the homepage; the grain fade eats holes in it
  const intro = document.createElement('canvas');
  intro.id = 'intro';
  intro.setAttribute('aria-hidden', 'true');
  intro.style.cssText = 'position:fixed;inset:0;z-index:30;width:100vw;height:100vh;' +
                        'background:#c5ccd4 url(../shared/ICE.png) center/cover no-repeat';
  document.body.prepend(intro);
  const finish = () => intro.remove();
  const ctx = intro.getContext('2d');
  const make = () => document.createElement('canvas');
  const bg = make(), frame = make();
  const img = new Image();
  let W, H, size, slots, erode;

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = () => SYMBOLS[Math.random() * SYMBOLS.length | 0];
  const clamp = v => Math.max(0, Math.min(1, v));
  const font = px => `500 ${px}px Inter, sans-serif`;

  function setup() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = intro.width = frame.width = bg.width = Math.round(innerWidth * dpr);
    H = intro.height = frame.height = bg.height = Math.round(innerHeight * dpr);

    // ice background, scaled like CSS "cover"
    const b = bg.getContext('2d');
    b.fillStyle = '#c5ccd4'; b.fillRect(0, 0, W, H);
    if (img.naturalWidth) {
      const k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
      const w = img.naturalWidth * k, h = img.naturalHeight * k;
      b.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    }

    // where each letter of the name belongs
    size = W * 0.092;
    ctx.font = font(size);
    const left = (W - ctx.measureText(NAME).width) / 2;
    slots = [...NAME].map((ch, i) => ({
      ch,
      x: left + ctx.measureText(NAME.slice(0, i + 1)).width - ctx.measureText(ch).width / 2,
      lock: rand(0.18, SCRAMBLE_END),   // when this letter settles
      now: pick(), dx: 0, dy: 0
    })).filter(s => s.ch !== ' ');

    erode = makeGrain(W, H, dpr);
  }

  // blurred text using a shadow, because Safari ignores canvas "filter"
  function glyph(c, ch, x, y, px, blur, alpha) {
    const off = blur > 0.5 ? W * 2 : 0;
    c.save();
    c.font = font(px);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.globalAlpha = alpha;
    c.fillStyle = COLOR;
    if (off) { c.shadowColor = COLOR; c.shadowBlur = blur; c.shadowOffsetX = off; }
    c.fillText(ch, x - off, y);
    c.restore();
  }

  let lastSwap = 0;
  function drawName(c, t) {
    c.drawImage(bg, 0, 0);
    const blur = size * 0.11 * (t < SCRAMBLE_END ? 1 - 0.3 * clamp(t / SCRAMBLE_END)
                  : 0.7 * (1 - clamp((t - SCRAMBLE_END) / (CLEAR_AT - SCRAMBLE_END))));
    const swap = performance.now() - lastSwap > 55;
    if (swap) lastSwap = performance.now();

    if (t >= SCRAMBLE_END) return glyph(c, NAME, W / 2, H / 2, size, blur, 1);

    for (const s of slots) {
      if (t >= s.lock) { glyph(c, s.ch, s.x, H / 2, size, blur, 1); continue; }
      const chaos = 1 - t / s.lock;
      if (swap) {
        s.now = Math.random() < 0.2 ? s.ch : pick();
        s.dx = rand(-.25, .25) * size * chaos;
        s.dy = rand(-.45, .45) * size * chaos;
      }
      glyph(c, s.now, s.x + s.dx, H / 2 + s.dy, size * rand(.85, 1), blur * .6, .95);
      // small stray symbols scattered around, like a typewriter poem
      for (let k = 0; k < 3; k++) {
        glyph(c, pick(), s.x + rand(-.6, .6) * size,
              H / 2 + rand(-1.1, 1.1) * size * chaos, size * rand(.15, .3), 0, chaos);
      }
    }
  }

  let start;
  function tick(now) {
    start ??= now;
    const t = (now - start) / DURATION;
    if (t >= 1) return finish();
    ctx.clearRect(0, 0, W, H);
    if (t < BREAK_AT) drawName(ctx, t);
    else {
      drawName(frame.getContext('2d'), t);
      ctx.drawImage(frame, 0, 0);
      erode(ctx, bg, (t - BREAK_AT) / (1 - BREAK_AT));
    }
    requestAnimationFrame(tick);
  }

  // wait (briefly) for the image and font so nothing is lost to loading
  const imageReady = new Promise(r => { img.onload = img.onerror = r; img.src = '../shared/ICE.png'; });
  const fontReady = new Promise(r => { fonts.onload = fonts.onerror = r; })
    .then(() => document.fonts.load("500 100px Inter", NAME + SYMBOLS)).catch(() => {});
  Promise.race([Promise.all([imageReady, fontReady]), new Promise(r => setTimeout(r, 2500))])
    .then(() => { setup(); intro.style.background = 'none'; requestAnimationFrame(tick); });

})();
