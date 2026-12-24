// About page opening: photos come into focus on the glass, then it all
// dissolves into the page. Same pacing as the opening intro.
(() => {
  // ---- tweak these (milliseconds) ----
  const BREAK_AT = 1350;   // grain dissolve begins
  const FADE = 1000;       // and lasts this long

  const reveal = document.getElementById('reveal');
  if (!reveal) return;
  // after a refresh the opening intro plays instead
  if (window.introPlaying || matchMedia('(prefers-reduced-motion: reduce)').matches) return reveal.remove();

  const photos = [...reveal.querySelectorAll('img')];
  const glass = new Image(); glass.src = 'glass.jpg';
  const ice = new Image(); ice.src = '../shared/ICE.png';
  const loaded = [...photos, glass, ice].map(img => img.decode().catch(() => {}));

  // draws an image to fill a box, cropping like CSS "cover"
  function cover(c, img, x, y, w, h) {
    if (!img.naturalWidth) return;
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const sw = w / k, sh = h / k;
    c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  }

  // swaps the glass and photos for one picture of them, then eats it away
  function dissolve() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const view = reveal.getBoundingClientRect();
    const W = Math.round(view.width * dpr), H = Math.round(view.height * dpr);
    const make = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
    const canvas = make(), still = make(), bg = make();

    const s = still.getContext('2d');
    s.fillStyle = '#E6ECF2'; s.fillRect(0, 0, W, H);
    cover(s, glass, -.07 * W, -.07 * H, 1.14 * W, 1.14 * H);
    for (const p of photos) {
      const r = p.getBoundingClientRect();
      cover(s, p, r.left * dpr, r.top * dpr, r.width * dpr, r.height * dpr);
    }
    cover(bg.getContext('2d'), ice, 0, 0, W, H);

    const ctx = canvas.getContext('2d');
    ctx.drawImage(still, 0, 0);
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    const erode = makeGrain(W, H, dpr);
    reveal.replaceChildren(canvas);
    reveal.classList.add('dissolving');

    let start;
    requestAnimationFrame(function tick(now) {
      start ??= now;
      const g = (now - start) / FADE;
      if (g >= 1) return reveal.remove();
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(still, 0, 0);
      erode(ctx, bg, g);
      requestAnimationFrame(tick);
    });
  }

  Promise.race([Promise.all(loaded), new Promise(r => setTimeout(r, 2500))]).then(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => reveal.classList.add('show')));
    setTimeout(dissolve, BREAK_AT);
  });
})();
