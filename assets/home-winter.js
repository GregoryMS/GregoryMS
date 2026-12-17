// Decorative layers only. Redraw on size or theme changes, never on an animation loop.
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const tau = Math.PI * 2;
  function fit(canvas, scale = 1) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(8000000 / (w * h)));
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    const c = canvas.getContext('2d');
    c.scale(d * scale, d * scale);
    return c;
  }

  function paintSpace({ c, w, h, preview, tickerBottom, rand, disc, glow }) {
    const narrow = w < 600;
    const radius = preview ? Math.min(h * 0.22, 49) : Math.min(w * 0.062, h * 0.087, 104);
    const planetX = w - radius * 2.46;
    const planetY = preview ? h * 0.41 : tickerBottom + radius * 1.45 + (narrow ? 10 : 24);
    const haze = (x, y, rx, ry, angle, colour) => {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.scale(rx, ry);
      glow(0, 0, 1, colour);
      c.restore();
    };

    // A sparse field of brighter stars over finer, more distant points.
    const colours = ['#bad9ff', '#ffffff', '#fbd7ad', '#c1bbff'];
    for (let i = 0; i < Math.min((w * h) / 480, 5200); i++) {
      const x = rand() * w,
        y = rand() * h,
        magnitude = rand() ** 8;
      const size = 0.3 + magnitude * 0.95;
      c.globalAlpha = 0.28 + rand() * 0.65;
      if (magnitude > 0.88) glow(x, y, 6, '#82bcff91');
      disc(x, y, size, colours[Math.floor(rand() * colours.length)]);
    }
    c.globalAlpha = 1;

    // Tilt the spiral arms together, leaving open sky behind the wordmark.
    const gx = w * 0.145;
    const brand = logo.parentElement.getBoundingClientRect();
    let gy = preview ? h * 0.49 : brand.top + window.scrollY + brand.height * 0.7;
    // On phones, use the space below the controls or the gap above the logo.
    if (narrow) gy = h > 620 ? h * 0.78 : planetY;
    const span = Math.min(w * 0.235, h * 0.42);
    c.save();
    c.translate(gx, gy);
    c.rotate(-0.54);
    c.scale(span, span * 0.33);
    c.globalCompositeOperation = 'lighter';
    glow(0, 0, 1.55, '#4334a780');
    glow(0, 0, 0.84, '#7474ee68');
    for (let i = 0; i < 6200; i++) {
      const r = 0.04 + rand() ** 1.5;
      const angle = 4.5 * Math.log(r + 0.16) + (i % 2) * Math.PI + (rand() + rand() - 1) * 0.88;
      const x = r * Math.cos(angle),
        y = r * Math.sin(angle) + (rand() - 0.5) * 0.11;
      const size = 0.004 + rand() ** 4 * 0.015;
      c.globalAlpha = (1 - r * 0.94) * 0.32;
      c.fillStyle = i % 5 === 0 ? '#ffd6ef' : '#8eaaff';
      c.fillRect(x, y, size, size * 1.7);
    }
    c.globalAlpha = 1;
    glow(0, 0, 0.38, '#ffa68fb0');
    glow(0, 0, 0.19, '#ffead4e0');
    c.restore();

    // Draw the far half of the rings, banded globe, then the near half.
    haze(planetX, planetY, radius * 3.8, radius * 2.6, -0.35, '#6851c945');
    c.save();
    c.translate(planetX, planetY);
    c.rotate(-0.36);
    c.scale(radius, radius);
    const rings = (front) => {
      const light = c.createLinearGradient(-2, 0, 2, 0);
      light.addColorStop(0, '#ffdbb0');
      light.addColorStop(0.53, '#e8c29e');
      light.addColorStop(0.8, '#978eb6');
      light.addColorStop(1, '#b0abdf');
      c.strokeStyle = light;
      for (let i = 0; i < 84; i++) {
        if (i >= 50 && i <= 55) continue;
        const r = 1.2 + i * 0.011;
        c.lineWidth = 0.013;
        c.globalAlpha = (0.55 + rand() * 0.45) * (i < 16 ? 0.33 : i < 50 ? 1 : 0.72);
        c.beginPath();
        c.ellipse(0, 0, r, r * 0.235, 0, front ? 0 : Math.PI, front ? Math.PI : tau);
        c.stroke();
      }
      c.globalAlpha = 1;
    };
    rings(false);
    c.save();
    c.beginPath();
    c.ellipse(0, 0, 1, 0.92, 0, 0, tau);
    c.clip();
    c.fillStyle = '#f4d1a6';
    c.fillRect(-1, -1, 2, 2);
    for (let i = -55; i <= 55; i++) {
      const latitude = i / 59;
      c.strokeStyle = ['#b17761', '#fff2c7', '#bc836a', '#ffeac5'][Math.floor(rand() * 4)];
      c.globalAlpha = 0.08 + rand() * 0.34;
      c.lineWidth = 0.028;
      c.beginPath();
      c.moveTo(-1, latitude);
      c.quadraticCurveTo(0, latitude + 0.36, 1, latitude);
      c.stroke();
    }
    c.globalAlpha = 1;
    const shade = c.createRadialGradient(-0.79, -0.32, 0.12, -0.55, -0.23, 1.48);
    shade.addColorStop(0, '#fff6dc70');
    shade.addColorStop(0.25, '#fcbe8a17');
    shade.addColorStop(0.46, '#9d557979');
    shade.addColorStop(0.67, '#291c42f7');
    shade.addColorStop(1, '#10142e');
    c.fillStyle = shade;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
    rings(true);
    c.restore();

    // A thin atmosphere along the curved horizon, with the sun just below it.
    const rise = Math.min(h * 0.155, w * 0.19);
    const R = (w * w) / (8 * rise) + rise / 2;
    const cy = h - rise + R;
    const sky = c.createRadialGradient(w / 2, cy, R - rise, w / 2, cy, R + rise * 0.8);
    for (const [at, col] of [
      [0, '#020513'],
      [0.35, '#091638'],
      [0.51, '#245da2'],
      [0.55, '#80ceff'],
      [0.558, '#b1edff'],
      [0.58, '#448dff9e'],
      [0.72, '#394de935'],
      [1, '#274dee00'],
    ])
      sky.addColorStop(at, col);
    c.fillStyle = sky;
    c.fillRect(0, h - rise * 1.8, w, rise * 1.8);
    const dx = -0.18 * w,
      sunY = cy - Math.sqrt(R * R - dx * dx);
    c.globalCompositeOperation = 'lighter';
    haze(w * 0.32, sunY, rise * 1.6, rise * 0.31, (-0.18 * w) / R, '#617fffbc');
    glow(w * 0.32, sunY, rise * 0.31, '#fff3cece');
    haze(w * 0.32, sunY, rise * 0.45, rise * 0.043, (-0.18 * w) / R, 'white');
    c.globalCompositeOperation = 'source-over';
  }

  // Render the same scene in the settings cards at a smaller scale.
  function paint(canvas, kind, preview = false) {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    const scale = preview ? canvas.clientWidth / 760 : 1;
    const w = canvas.clientWidth / scale,
      h = canvas.clientHeight / scale;
    const tickerBottom = preview ? 18 : ticker.getBoundingClientRect().bottom + window.scrollY;
    const c = fit(canvas, scale);
    // Keep the layout of the landscape stable across redraws.
    let seed = 7089;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const disc = (x, y, r, colour) => {
      c.fillStyle = colour;
      c.beginPath();
      c.arc(x, y, r, 0, tau);
      c.fill();
    };
    const poly = (points, colour) => {
      c.fillStyle = colour;
      c.beginPath();
      for (const p of points) c.lineTo(...p);
      c.closePath();
      c.fill();
    };
    const glow = (x, y, r, col) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, col);
      g.addColorStop(1, 'transparent');
      disc(x, y, r, g);
    };
    if (kind === 'space') {
      return paintSpace({ c, w, h, preview, tickerBottom, rand, disc, glow });
    }
    function star(x, y, r, col, n = 4) {
      const pts = [];
      for (let i = 0; i < n * 2; i++) {
        let a = (i * Math.PI) / n,
          l = i % 2 ? r * 0.32 : r;
        pts.push([x + Math.sin(a) * l, y - Math.cos(a) * l]);
      }
      poly(pts, col);
    }
    function pine(x, y, s, col, snow, lit) {
      c.save();
      c.translate(x, y);
      c.scale(s, s);
      c.fillStyle = col;
      c.fillRect(-0.02, -0.84, 0.04, 0.84);
      for (let j = 0; j < 6; j++) {
        let a = 0.072 + j * 0.036,
          b = -1 + j * 0.126;
        const pts = [[0, b]];
        for (let k = -10; k <= 10; k++) {
          let u = k / 10;
          pts.push([a * u, b + 0.22 + 0.057 * Math.abs(u) + rand() * 0.038]);
        }
        poly(pts, col);
        if (snow)
          poly(
            [
              [0, b],
              [-a * 0.86, b + 0.23],
              [-a * 0.35, b + 0.18],
              [-a * 0.28, b + 0.2],
              [0, b + 0.14],
              [a * 0.63, b + 0.21],
              [a * 0.45, b + 0.17],
              [a * 0.8, b + 0.22],
            ],
            snow,
          );
      }
      if (lit) {
        for (let j = 0; j < 5; j++)
          for (let k = 0; k < 4 + j * 2; k++) {
            let u = (2 * k) / (3 + 2 * j) - 1,
              px = u * (0.035 + j * 0.038),
              py = -0.81 + j * 0.148 + 0.045 * Math.cos(u * 2.6 + j * 0.7);
            glow(px, py, 0.046, '#ffb12fbb');
            disc(px, py, 0.009, '#fff2ac');
          }
        glow(0, -1, 0.18, '#ffbc4f9c');
        star(0, -1, 0.066, '#ffe09a', 5);
      }
      c.restore();
    }
    function house(x, y, s, col, tower) {
      c.save();
      c.translate(x, y);
      c.scale(s, s);
      const height = tower ? 1.43 : 0.7;
      c.fillStyle = col;
      c.fillRect(-0.5, -height, 1, height);
      c.fillStyle = '#142d4e';
      c.fillRect(0.22, -height - 0.43, 0.13, 0.42);
      poly(
        [
          [-0.56, -height],
          [0, -height - 0.42],
          [0.56, -height],
        ],
        col,
      );
      poly(
        [
          [-0.62, -height + 0.03],
          [0, -height - 0.51],
          [0.62, -height + 0.03],
          [0.53, -height + 0.05],
          [0, -height - 0.36],
          [-0.54, -height + 0.06],
        ],
        '#f2f9ff',
      );
      if (tower) {
        c.fillStyle = col;
        c.fillRect(-0.21, -2.02, 0.42, 0.44);
        poly(
          [
            [-0.31, -1.97],
            [0, -2.84],
            [0.31, -1.97],
          ],
          '#173352',
        );
        disc(0, -2.84, 0.038, '#ffda8e');
        disc(0, -1.8, 0.103, '#ffe09b');
      }
      c.fillStyle = '#14283f';
      c.fillRect(-0.105, -0.42, 0.21, 0.42);
      for (const k of [-1, 1]) {
        const xx = 0.3 * k;
        glow(xx, -0.36, 0.4, '#ffc05066');
        c.fillStyle = '#ffe6a2';
        c.fillRect(xx - 0.081, -0.48, 0.162, 0.22);
        c.fillStyle = col;
        c.fillRect(xx - 0.009, -0.48, 0.018, 0.22);
        c.fillRect(xx - 0.081, -0.38, 0.162, 0.014);
      }
      disc(0, -height - 0.09, 0.067, '#ffd987');
      c.restore();
    }
    if (kind === 'lights') {
      const rings = Math.max(2, Math.round(w / 242)),
        step = w / rings;
      const cable = (x) => tickerBottom + 5 + 22 * Math.sin((Math.PI * (x % step)) / step);
      c.beginPath();
      for (let i = 0; i <= w; i++) c.lineTo(i, cable(i));
      c.lineWidth = 1.6;
      c.strokeStyle = '#204c3d';
      c.stroke();
      const bulbs = ['#d82a3b', '#f5b829', '#0b9875', '#e34835', '#2693c7', '#f9b324'];
      let n = Math.round(w / (preview ? 43 : 31));
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) * w) / n,
          col = bulbs[i % bulbs.length];
        c.save();
        c.translate(x, cable(x));
        c.rotate(0.48 * Math.sin(3.67 * i));
        if (preview) c.scale(1.65, 1.65);
        glow(0, 10, 20, col + '56');
        c.fillStyle = '#234836';
        c.fillRect(-2.6, 0, 5.2, 6);
        c.fillStyle = col;
        c.beginPath();
        c.ellipse(0, 10, 4.1, 6.5, 0, 0, tau);
        c.fill();
        disc(-1.3, 8, 1.2, '#fffbd6');
        c.restore();
      }
      for (let side of [0, 1]) {
        c.save();
        c.translate(side ? w : 0, h);
        if (side) c.scale(-1, 1);
        const span = Math.min(242, w * 0.41);
        for (let i = 0; i < 8; i++) {
          c.save();
          c.translate(-5, 7);
          c.rotate(-0.06 - i * 0.169);
          const len = span * (1 - 0.063 * i) * (0.76 + rand() * 0.26);
          for (let k = 0; k < len; k += 1.9) {
            for (let d of [-1, 1]) {
              const l = (7 + rand() * 18) * Math.min(1, (len - k) / 24);
              c.strokeStyle = ['#1c644e', '#124a37', '#32725b', '#447653'][Math.floor(rand() * 4)];
              c.lineWidth = 1.3;
              c.beginPath();
              c.moveTo(k, 0);
              c.lineTo(k + l, d * l * (0.3 + rand() * 0.8));
              c.stroke();
            }
          }
          c.restore();
        }
        for (let [x, y] of [
          [0.28, -0.35],
          [0.72, -0.1],
          [0.11, -0.5],
        ])
          for (let k = 0; k < 3; k++) {
            let a = span * x + Math.cos(k * 2.1) * 6,
              b = span * y + Math.sin(k * 2.1) * 6;
            disc(a, b, 5.7, '#ae1730');
            disc(a - 1.6, b - 2, 1.4, '#ffd5ac');
          }
        c.restore();
      }
      for (let i = 0; i < w / 24; i++) {
        let x = rand() * w,
          y = tickerBottom + 50 + rand() * (h - tickerBottom - 50);
        if (y < 390 && Math.abs(x - w / 2) < w * 0.35) continue;
        star(x, y, 2 + rand() * 4, '#d3aa58');
      }
    } else {
      if (kind === 'northern') {
        c.save();
        c.globalCompositeOperation = 'screen';
        for (let j = 0; j < 3; j++)
          for (let x = 0; x < w; x += 2) {
            const f = x / w,
              base =
                h * (0.44 + 0.125 * Math.sin(5.6 * f + j * 0.86) - 0.18 * f + j * 0.11) + Math.sin(f * 17) * 10;
            const g = c.createLinearGradient(x, base - 190, x, base + 48);
            const color = ['87,255,190', '47,222,201', '148,124,238'][j],
              alpha = (0.11 + rand() * 0.055) * (1 + 0.68 * Math.cos(f * 9 - j));
            for (const [p, o] of [
              [0, 0],
              [0.38, 0.3],
              [0.69, 0.78],
              [0.8, 1],
              [0.88, 0.4],
              [1, 0],
            ])
              g.addColorStop(p, 'rgba(' + color + ',' + alpha * o + ')');
            c.fillStyle = g;
            c.fillRect(x, base - 190, 2.2, 238);
          }
        c.restore();
      }
      for (let i = 0; i < w * 0.24; i++) {
        const x = rand() * w,
          y = rand() * h * 0.83;
        if (y > 155 && y < 285 && Math.abs(x - w / 2) < w * 0.19) continue;
        disc(
          x,
          y,
          0.5 + rand() * (kind === 'village' ? 1.3 : 0.65),
          'rgba(255,255,255,' + (0.25 + 0.65 * rand()) + ')',
        );
      }
      if (kind === 'village' && w > 510) {
        const x = w * 0.133,
          y = tickerBottom + 64;
        glow(x, y, 59, '#ffe7a033');
        disc(x, y, 20, '#ffefc7');
        disc(x + 7, y - 6, 18, '#0f2348');
      }
      const ridge = (y, amp, col, phase) => {
        let points = [[0, h]];
        for (let i = 0; i <= 80; i++) {
          let t = i / 80;
          points.push([
            t * w,
            y + amp * (Math.sin(9 * t + phase) * 0.56 + Math.sin(25 * t + phase) * 0.27 + rand() * 0.3),
          ]);
        }
        points.push([w, h]);
        poly(points, col);
      };
      const hill = (x, j) => h - j + Math.cos((x / w) * 6 + 1.8) * 9 + Math.sin((x / w) * 12) * 4;
      function drift(j, col) {
        let a = [[0, h]];
        for (let x = 0; x <= w + 4; x += 4) a.push([x, hill(x, j)]);
        a.push([w, h]);
        poly(a, col);
      }
      if (kind === 'village') {
        ridge(h - 79, 22, '#667faf', 0);
        for (let x = -10; x < w + 10; x += 7) pine(x, hill(x, 47), 17 + rand() * 43, '#375782');
        drift(60, '#b4cce9');
        const s = Math.min(1, w / 680);
        for (const [t, size, col, tower] of [
          [0.14, 53, '#9d4643'],
          [0.22, 31, '#354466', 1],
          [0.29, 38, '#305178'],
          [0.63, 35, '#934246'],
          [0.7, 38, '#30527c'],
          [0.79, 47, '#823843'],
        ]) {
          let x = t * w;
          house(x, hill(x, 45), size * s, col, tower);
        }
        drift(46, '#deedff');
        for (let t of [0.008, 0.054, 0.35, 0.56, 0.75, 0.945, 0.99])
          pine(
            t * w,
            hill(t * w, 21),
            (t < 0.06 || t > 0.9 ? 110 : 64) * (0.8 + rand() * 0.4) * s,
            '#153453',
            '#8cabcd',
          );
        pine(0.87 * w, hill(0.87 * w, 21), Math.min(164, w * 0.245), '#103849', '#4e7589', true);
        drift(21, '#f4faff');
      } else {
        ridge(h - 96, 52, '#416782', 1.6);
        ridge(h - 85, 50, '#21445d', 4.7);
        ridge(h - 61, 34, '#112e46', 3);
        for (let j = 0; j < 2; j++)
          for (let x = -5; x < w + 10; x += 7 + rand() * 8) {
            const edge = Math.pow(Math.abs(x / w - 0.5) * 2, 3);
            pine(
              x,
              h + 7 - j * 29,
              (20 + rand() * 54 + edge * (60 + rand() * 100)) * (w < 540 ? 0.65 : 1),
              j ? '#0d293a' : '#071b29',
            );
          }
        for (let x = -6; x < w + 10; x += 16 + rand() * 20)
          pine(
            x,
            h + 15,
            (37 + rand() * 50 + Math.pow(Math.abs(x / w - 0.5) * 2, 4) * 120) * (w < 540 ? 0.66 : 1),
            '#04121e',
          );
      }
    }
    c.save();
    const snow = { village: 44, lights: 8, northern: 12 };
    for (let i = 0; i < (snow[kind] * w) / 400; i++) {
      const x = rand() * w,
        y = rand() * h,
        r = 0.5 + rand() * 1.9;
      if (Math.abs(x - w / 2) < Math.min(w * 0.38, 220) && y > 150 && y < 295) continue;
      disc(x, y, r, kind === 'lights' ? '#debd7b4a' : 'rgba(255,255,255,' + (0.2 + rand() * 0.68) + ')');
    }
    c.restore();
  }

  function decorate(logo, kind) {
    if (!logo.clientWidth || !logo.clientHeight) return;
    const p = fit(logo),
      unit = logo.clientHeight / 200;
    p.scale(unit, unit);
    p.translate(logo.clientWidth / unit / 2, 100);
    if (kind === 'lights') {
      p.translate(-logo.parentElement.clientWidth / unit / 2 + 24, -27);
      p.rotate(-0.29);
      p.scale(0.9, 0.9);
      p.beginPath();
      p.moveTo(-37, 0);
      p.bezierCurveTo(-32, -38, -7, -56, 13, -52);
      p.bezierCurveTo(37, -48, 37, -28, 53, -17);
      p.quadraticCurveTo(37, -12, 21, -23);
      p.lineTo(36, 2);
      p.closePath();
      p.fillStyle = '#c22136';
      p.fill();
      p.beginPath();
      p.moveTo(-35, 0);
      p.quadraticCurveTo(-14, -44, 14, -51);
      p.quadraticCurveTo(-16, -50, -35, 0);
      p.fillStyle = '#e84246';
      p.fill();
      p.shadowColor = '#3e312637';
      p.shadowBlur = 5;
      p.shadowOffsetY = 3;
      p.fillStyle = '#fff';
      p.beginPath();
      p.roundRect(-41, -7, 81, 17, 8);
      p.fill();
      p.beginPath();
      p.arc(54, -16, 11, 0, tau);
      p.fill();
    } else {
      p.fillStyle = { village: '#ffda88', northern: '#d8fff8', space: '#c6d7ff' }[kind];
      p.shadowColor = p.fillStyle;
      p.shadowBlur = 9;
      for (const [x, y, r] of [
        [-188, -16, 10],
        [-174, -36, 4],
        [184, 8, 6],
        [167, -32, 12],
        [184, -45, 3],
      ]) {
        p.beginPath();
        p.moveTo(x, y - r);
        p.quadraticCurveTo(x, y, x + r * 0.72, y);
        p.quadraticCurveTo(x, y, x, y + r);
        p.quadraticCurveTo(x, y, x - r * 0.72, y);
        p.quadraticCurveTo(x, y, x, y - r);
        p.fill();
      }
    }
  }
  const root = document.documentElement;
  const ticker = document.getElementById('newsTicker');
  const landscape = document.getElementById('homeLandscape');
  const logo = document.getElementById('homeDecoration');
  const dialog = document.getElementById('homeSettings');
  function render() {
    const kind = root.dataset.scene;
    if (!kind || root.classList.contains('bat-signal')) {
      if (landscape.width) landscape.width = logo.width = 0;
      return;
    }
    paint(landscape, kind);
    decorate(logo, kind);
  }
  const size = new ResizeObserver(render);
  for (const el of [landscape, logo.parentElement, ticker, document.querySelector('.topbar')]) size.observe(el);
  new MutationObserver(render).observe(root, { attributes: true, attributeFilter: ['data-scene'] });
  const cards = new ResizeObserver((entries) => {
    for (const { target } of entries) paint(target, target.dataset.scene, true);
  });
  for (const canvas of dialog.querySelectorAll('canvas')) cards.observe(canvas);
});
