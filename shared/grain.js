// The speckled, cloud-like dissolve, shared by the opening and the About page.
// makeGrain(width, height, pixelRatio) returns erode(ctx, ice, progress 0..1).
function makeGrain(W, H, dpr) {
  const holes = document.createElement('canvas'), specks = document.createElement('canvas');
  let field, holeData, speckData;

    // grain map for the fade: soft clouds mixed with fine random speckle
    const cell = Math.max(2, Math.round(dpr * 1.5));
    const gw = holes.width = specks.width = Math.ceil(W / cell);
    const gh = holes.height = specks.height = Math.ceil(H / cell);
    const layer = (cols, rows) => {
      const g = Array.from({ length: (cols + 1) * (rows + 1) }, Math.random);
      return (u, v) => {
        const x = u * cols, y = v * rows;
        const i = Math.min(x | 0, cols - 1), j = Math.min(y | 0, rows - 1);
        const ease = a => a * a * (3 - 2 * a);
        const fx = ease(x - i), fy = ease(y - j), at = (a, b) => g[b * (cols + 1) + a];
        return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy)
             + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
      };
    };
    const big = layer(4, 3), small = layer(11, 8);
    field = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) {
        const u = x / gw, v = y / gh;
        field[y * gw + x] = .5 * big(u, v) + .2 * small(u, v) + .3 * Math.random();
      }
    let lo = 1, hi = 0;
    for (const f of field) { if (f < lo) lo = f; if (f > hi) hi = f; }
    field = field.map(f => (f - lo) / (hi - lo));
    // even out the values so the screen erodes steadily over the whole fade
    const hist = new Float64Array(1024);
    for (const f of field) hist[f * 1023 | 0]++;
    for (let i = 1; i < 1024; i++) hist[i] += hist[i - 1];
    field = field.map(f => hist[f * 1023 | 0] / field.length);
    holeData = holes.getContext('2d').createImageData(gw, gh);
    speckData = specks.getContext('2d').createImageData(gw, gh);

  // eats the screen away in speckled, cloud-like patches
  return function erode(ctx, bg, g) {
    if (g <= 0) return;
    const edge = .3, level = g * 1.12 - .02;
    const hole = holeData.data, speck = speckData.data;
    for (let i = 0; i < field.length; i++) {
      const d = field[i] - level, k = i * 4;
      hole[k + 3] = d < 0 ? 255 : 0;
      let alpha = 0;
      // dense speckle right at the dissolving edge, thinning outwards
      if (d > -.1 && d < edge && Math.random() < .7 * (1 - Math.abs(d) / edge))
        alpha = d < 0 ? 255 * (1 + d / .1) : 255;
      speck[k + 3] = alpha * (1 - g ** 8);
    }
    holes.getContext('2d').putImageData(holeData, 0, 0);
    const sc = specks.getContext('2d');
    sc.putImageData(speckData, 0, 0);
    sc.globalCompositeOperation = 'source-in';   // fill the speckles with the ice image
    sc.drawImage(bg, 0, 0, specks.width, specks.height);
    sc.globalCompositeOperation = 'source-atop'; // slightly deeper so they read on white
    sc.fillStyle = 'rgba(111, 124, 141, .22)';
    sc.fillRect(0, 0, specks.width, specks.height);
    sc.globalCompositeOperation = 'source-over';
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(holes, 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;          // keep the grain crisp
    ctx.drawImage(specks, 0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
  }
}
