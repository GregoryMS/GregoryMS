'use strict';
// Drawn once per layout or colour change by the homepage canvas renderer.
// Keep the central search area quiet and move the motifs down on phones.
window.paintHomeHoliday = function (kind, { c, w, h, horizon: sea, preview, dark, rand,
  disc, poly, line, glow, gradient, citySky, water, reflection, star, tickerBottom, waterfront }) {
  const tau = Math.PI * 2;
  const portrait = w < h * 0.92;
  const u = Math.min(w * 0.44, h * (preview ? 0.53 : 0.36));
  const top = preview ? 0 : tickerBottom;
  const ink = dark ? '#0c132c' : '#303054';
  const gold = dark ? '#ffda88' : '#b26419';
  const sun = dark ? '#fff5d7' : '#fffee1';
  const at = (x, y, scale, draw, angle = 0) => {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    draw();
    c.restore();
  };
  function rect(x, y, width, height, colour) {
    c.fillStyle = colour;
    c.fillRect(x, y, width, height);
  }
  function oval(x, y, rx, ry, colour, angle = 0) {
    c.fillStyle = colour;
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, tau);
    c.fill();
  }
  function shape(path, colour) {
    c.fillStyle = colour;
    c.fill(new Path2D(path));
  }
  function orb(x, y, r) {
    glow(x, y, r * 3.5, dark ? '#ffe4ac64' : '#fff4bda6', '#fff4bd00');
    disc(x, y, r, sun);
  }
  function ridge(base, rise, colour, phase = 0, frequency = 1) {
    const pts = [[0, h]];
    for (let i = 0; i <= 160; i++) {
      const t = i / 160 * tau * frequency + phase;
      pts.push([w * i / 160, base - rise * (Math.sin(t) + 0.35 * Math.cos(t * 2))]);
    }
    poly([...pts, [w, h]], colour);
  }
  function pine(x, y, height, colour) {
    at(x, y, height / 100, () => {
      rect(-2, -25, 4, 25, colour);
      for (let j = 0; j < 5; j++) {
        const r = 9 + j * 3, t = -100 + j * 13;
        poly([[0, t], [r, t + 33], [0, t + 29], [-r, t + 33]], colour);
      }
    });
  }
  function cottage(x, y, size, colour) {
    at(x, y, size / 100, () => {
      rect(-45, -52, 90, 52, colour);
      rect(21, -85, 11, 35, colour);
      poly([[-55, -49], [-20, -86], [28, -86], [55, -49]], ink);
      poly([[-45, -52], [-20, -80], [6, -52], [6, 0], [-45, 0]], '#ffffff2f');
      line([[-57, -49], [-20, -87], [28, -87]], '#fff5db', 4);
      rect(-31, -36, 19, 36, ink);
      for (const px of [11, 28]) rect(px, -36, 10, 16, dark ? '#ffda8e' : '#ffedd4');
    });
  }
  function burst(x, y, radius, colour) {
    glow(x, y, radius * 1.28, colour + (dark ? '43' : '24'), colour + '00');
    at(x, y, radius / 100, () => {
      c.lineCap = 'round';
      for (let i = 0; i < 68; i++) {
        const a = i * tau / 68 + rand() * 0.048;
        const len = i % 3 ? 74 + rand() * 28 : 32 + rand() * 28;
        const point = t => [Math.cos(a) * t, Math.sin(a) * t + t * t * 0.0016];
        const tail = point(len * 0.32);
        const end = point(len);
        line([tail, point(len * 0.7), end], colour + '76', 1);
        line([point(len * 0.74), end], i % 5 ? colour : gold, 1.65);
        disc(...end, 1.8, dark ? '#fff9d2' : colour);
        disc(...point(len + 3 + rand() * 10), 0.9, colour);
        if (i % 6 === 0) star(...point(len + 17), 3.7, gold);
      }
      star(0, 0, 9, gold);
      disc(0, 0, 2.5, '#fff9de');
    });
  }
  function fireworks() {
    const y = preview ? 0.215 * h : portrait ? sea - u * 0.99 : top + (sea - top) * 0.30;
    const r = preview ? h * 0.19 : Math.min(u * 0.54, w * 0.127, (sea - top) * 0.29);
    burst(w * 0.139, y, r, dark ? '#ff9a87' : '#db3856');
    burst(w * 0.84, y + r * 0.16, r * 0.89, dark ? '#ffe490' : '#7a47b7');
    burst(w * (portrait ? 0.62 : 0.922), y + r * 0.96, r * 0.59, dark ? '#70e7ff' : '#087aad');
    if (!portrait) burst(w * 0.23, y + r * 0.96, r * 0.5, gold);
  }
  if (kind === 'new-year' || kind === 'victoria-day' || kind === 'king') {
    const city = { 'new-year': 'vancouver', 'victoria-day': 'victoria', king: 'london' }[kind];
    waterfront(city);
    if (kind !== 'king') {
      // Keep the harbour flags and rooftops in front of the fireworks on short screens.
      c.save();
      if (kind === 'victoria-day') c.globalCompositeOperation = 'destination-over';
      fireworks();
      c.restore();
      for (const [x, col] of [[0.14, '#ff8b89'], [0.84, '#ffcf78'], [0.93, '#78faff']]) {
        reflection(w * x, u * 0.25, col + '86', 54);
      }
      if (kind === 'new-year') return;
      // Spring rhododendrons framing Victoria's Inner Harbour.
      for (const side of [0, 1]) at(w * side, h, u / 100, () => {
        if (side) c.scale(-1, 1);
        for (let i = 0; i < 62; i++) {
          const x = rand() * 89, y = -(1 - x / 91) * rand() * 32;
          oval(x, y, 10, 3, i % 2 ? '#174843' : '#306e62', -rand());
          if (i % 2) continue;
          for (let j = 0; j < 5; j++) {
            const a = j * tau / 5;
            oval(x + Math.sin(a) * 3.8, y + Math.cos(a) * 3.8, 3, 4,
              ['#ff89ab', '#ffced4', '#de416d'][i % 3], -a);
          }
          disc(x, y, 1.4, '#ffe4a2');
        }
      });
      return;
    }
    // Red Arrows flypast above Westminster.
    const size = Math.min(u * 0.012, w / (portrait || preview ? 370 : 465));
    const y = portrait ? sea - u * 1.04 : top + (sea - top) * 0.24;
    at(w * (portrait ? 0.71 : 0.89), y, size, () => {
      const aircraft = [[0, 0], [-14, -10], [-14, 10], [-28, -20], [-28, 20],
        [-28, 0], [-42, -10], [-42, 10], [-56, 0]];
      for (const [x, dy] of aircraft) {
        const colour = dy < 0 ? '#df2446' : dy > 0 ? '#336ad0' : '#ffffff';
        const tail = x - (portrait || preview ? 238 : 93);
        const trail = c.createLinearGradient(tail, dy, x, dy);
        trail.addColorStop(0, colour + '00');
        trail.addColorStop(1, colour + 'd0');
        poly([[tail, dy - 14], [x, dy - 1], [x, dy + 1], [tail, dy + 9]], trail);
      }
      for (const [x, dy] of aircraft) at(x, dy, 1, () => {
        shape('M9 0 L2 -1.6 -4 -7 -3 -1.5 -7 -1 -9 -3 -8 0 -9 3 -7 1 -3 1.5 -4 7 2 1.6 Z', '#da1c35');
        rect(-6, -0.45, 11, 0.9, '#fff2ce');
      });
    }, -0.19);
    return;
  }

  citySky();
  const heart = 'M0 34 C-12 18 -54 -9 -33 -32 Q-16 -48 0 -28 Q16 -48 33 -32 C54 -9 12 18 0 34Z';
  if (kind === 'valentine') {
    orb(w * 0.67, sea - u * 0.25, u * 0.18);
    const hills = dark ? ['#7f385d', '#56234b', '#391737', '#280f2d'] :
      ['#ef94a2', '#d46887', '#a7466a', '#702853'];
    hills.forEach((col, i) => ridge(sea + u * (i * 0.19 - 0.12), u * 0.13, col, i * 2.7, 1.3));
    function balloon(x, y, size, colour) {
      at(x, y, size / 100, () => {
        for (const d of [-1, 1]) line([[d * 16, 17], [d * 5, 48]], '#874052', 1.2);
        shape(heart, gradient(-42, 33, colour, '#bd1745'));
        shape('M0 34 Q-57 -25 -23 -36 Q-36 -21 0 34 M0 34 Q57 -25 23 -36 Q36 -21 0 34', '#ffefd44c');
        oval(-21, -25, 8, 3, '#fffbde99', -0.64);
        poly([[-8, 46], [8, 46], [6, 56], [-6, 56]], '#7b3542');
        rect(-9, 45, 18, 3, '#fdb373');
      });
    }
    const y = portrait ? sea - u * 0.80 : top + (sea - top) * 0.4;
    balloon(w * 0.16, y, u * 0.80, '#ff6788');
    balloon(w * 0.86, y + u * 0.15, u * 0.65, '#ffbda3');
    balloon(w * 0.74, sea - u * 0.25, u * 0.28, '#fff2c1');
    for (let i = 0; i < 60; i++) {
      const x = rand() * w;
      if (Math.abs(x / w - 0.5) > 0.28) star(x, top + rand() * (sea - top), 1 + rand() * 4, '#fff7dd');
    }
    return;
  }
  if (kind === 'patrick') {
    const r = Math.min(u * 1.04, w * 0.38);
    for (const [i, col] of ['#eb6a54', '#ffa943', '#ffda57', '#4fb368', '#3684c7', '#9c71c1'].entries()) {
      c.beginPath();
      c.arc(w * 0.8, sea + r * 0.11, r * (1 - i * 0.038), Math.PI, tau);
      c.lineWidth = r * 0.04;
      c.strokeStyle = col + (dark ? '85' : 'ae');
      c.stroke();
    }
    const hills = dark ? ['#30645e', '#20524d', '#16443b', '#0b302d'] :
      ['#91be69', '#62a359', '#318456', '#145948'];
    ridge(sea - u * 0.11, u * 0.14, hills[0], 0, 1.6);
    at(w * 0.16, sea, u / 130, () => {
      const stone = dark ? '#103134' : '#476057';
      rect(-26, -51, 59, 56, stone);
      for (const [x, t] of [[-35, -69], [-7, -87], [19, -62]]) {
        rect(x, t, 23, 92, stone);
        rect(x, t, 6, 91, '#13252a51');
        for (let i = 0; i < 4; i++) rect(x + 6 * i, t - 6, 5, 7, stone);
        for (let i = 0; i < 3; i++) rect(x + 11, t + 8 + i * 16, 3, 7, dark ? gold : '#213537');
      }
      rect(4, -120, 1, 38, stone);
      ['#138556', '#fffef5', '#ff8428'].forEach((col, i) => rect(5 + 9 * i, -120, 9, 14, col));
    });
    for (let j = 1; j < 4; j++) ridge(sea + (j - 1) * u * 0.16, u * 0.115, hills[j], -j * 2.2, 1.37);
    for (let i = 0; i < w / 7; i++) disc(rand() * w, h - rand() * u * 0.16, rand() * 1.7, '#ffde7c');
    for (let i = 0; i < 24; i++) {
      const x = rand() ** 1.7;
      at(w * (i % 2 ? x * 0.45 : 1 - x * 0.45), h - u * rand() * (0.28 - x * 0.21),
        (1 - x * 0.7) * u / 530, () => {
          shape('M-3 0 Q8 36 -24 66 Q16 46 4 0Z', '#86c04c');
          for (const a of [0, 1.76, -1.76]) at(0, 0, 1, () => {
            c.translate(0, -32);
            shape(heart, gradient(-42, 34, '#bada5c', '#189858'));
            line([[0, -18], [0, 32]], '#e7ff9c7a', 2);
          }, a);
        }, rand() - 0.5);
    }
    return;
  }
  if (kind === 'norway' || kind === 'canada') {
    const norway = kind === 'norway';
    const far = norway ? (dark ? '#435479' : '#87aec3') : (dark ? '#8c334c' : '#dd7371');
    const near = norway ? (dark ? '#193254' : '#38658a') : (dark ? '#511934' : '#a03d51');
    const trees = norway ? (dark ? '#051a2c' : '#103b4a') : (dark ? '#280c23' : '#641732');
    orb(w * 0.61, sea - u * 0.31, u * 0.17);
    for (let i = 0; i < 12; i++) {
      const x = w * i / 11;
      const t = sea - u * ((0.29 + rand() * 0.34) * (0.6 + Math.abs(i - 5) * 0.12));
      const b = w * 0.16, cap = (sea - t) * 0.29;
      poly([[x - b, sea], [x, t], [x + b, sea]], far);
      poly([[x, t], [x + b * 0.38, sea], [x + b, sea]], '#17143536');
      poly([[x - b * 0.29, t + cap], [x, t], [x + b * 0.29, t + cap],
        [x + b * 0.1, t + cap * 0.62], [x, t + cap], [x - b * 0.1, t + cap * 0.54]],
      dark ? '#d6daf1' : '#fffaf0');
    }
    for (const side of [0, 1]) at(w * side, sea, 1, () => {
      if (side) c.scale(-1, 1);
      poly([[0, -u * 0.82], [w * 0.09, -u * 0.61], [w * 0.18, -u * 0.54],
        [w * 0.26, -u * 0.24], [w * 0.49, 0], [0, 0]], near);
    });
    water(norway ? '#91c8df' : '#ffb790');
    reflection(w * 0.61, u * 0.34, '#fff3c395', 120);
    for (const side of [0, 1]) at(w * side, sea, 1, () => {
      if (side) c.scale(-1, 1);
      const end = w * (side ? 0.34 : 0.41);
      poly([[0, -u * 0.29], [end, 0], [end * 0.86, u * 0.04], [0, u * 0.19]], trees);
      for (let i = 0; i < 70; i++) {
        const x = end * rand(), size = (1 - x / end) * u;
        pine(x, -size * 0.19, size * (0.13 + rand() * 0.29), trees);
      }
      if (side && norway) {
        for (let i = 0; i < 4; i++) {
          const x = end * (0.17 + i * 0.21);
          cottage(x, 0, Math.min(u * 0.165, end * 0.20), i === 1 ? '#e9aa43' : '#c02937');
          reflection(x, u * 0.09, '#ffbc6985', 20);
        }
      }
    });
    // Nordic cross (6:1:2:1:12) and Canadian pale (1:2:1).
    const size = Math.min(w * (portrait ? 0.28 : 0.19), u * 0.88);
    const base = sea + Math.min(u * 0.12, (h - sea) * 0.45);
    const pole = Math.min(base - top - 12, portrait ? u * 1.10 : u * 1.42);
    const x = w * 0.062;
    rect(x - 1, base - pole, size * 0.019, pole, '#f4eee3');
    rect(x - 2, base - pole, 2, pole, '#3b4156');
    disc(x, base - pole, size * 0.022, '#efc978');
    at(x, base - pole + size * 0.033, size / (norway ? 22 : 32), () => {
      const width = norway ? 22 : 32;
      c.transform(1, -0.048, 0, 1, 0, 0);
      rect(0, 0, width, 16, '#dc1536');
      if (norway) {
        for (const [a, b, col] of [[6, 4, '#ffffff'], [7, 2, '#00205b']]) {
          rect(a, 0, b, 16, col);
          rect(0, a, 22, b, col);
        }
      } else {
        rect(8, 0, 16, 16, '#fff');
        at(16, 8, 0.29, () => {
          shape('M0 -24 L4 -15 8 -17 6 -5 12 -11 13 -8 21 -10 19 -2 22 -1 11 8 12 12 1 11 1.3 23 -1.3 23 -1 11 -12 12 -11 8 -22 -1 -19 -2 -21 -10 -13 -8 -12 -11 -6 -5 -8 -17 -4 -15Z', '#e11132');
        });
      }
      const silk = c.createLinearGradient(0, 0, width, 0);
      for (const [t, col] of [[0, '#05072752'], [0.26, '#ffffff30'], [0.68, '#1409253b'], [1, '#ffffff23']]) silk.addColorStop(t, col);
      rect(0, 0, width, 16, silk);
    });
    if (!norway) {
      const y = portrait ? sea - u * 0.84 : top + (sea - top) * 0.33;
      burst(w * 0.848, y, Math.min(w * 0.127, u * 0.49), dark ? '#ff6672' : '#ce113d');
      burst(w * 0.76, y + u * 0.23, u * 0.225, '#fff9db');
    }
    return;
  }

  if (kind === 'halloween') {
    const y = portrait ? sea - u * 0.85 : top + (sea - top) * 0.37;
    const r = u * 0.28;
    orb(w * 0.81, y, r);
    for (let i = 0; i < 7; i++) {
      at(w * 0.81 + (rand() - 0.5) * 2.9 * r, y + (rand() - 0.5) * 2.1 * r, r * (0.004 + rand() * 0.01), () => {
        shape('M-28 -10 Q-11 -12 -3 0 L-2 -6 0 -4 2 -6 3 0 Q13 -13 28 -10 Q19 -8 20 1 Q11 -3 10 6 Q4 5 0 11 Q-5 4 -11 6 Q-11 -3 -21 1 Q-19 -7 -28 -10', '#261833');
      }, rand() - 0.5);
    }
    const shadow = dark ? '#100c20' : '#38203b';
    ridge(sea - u * 0.06, u * 0.15, dark ? '#4a2549' : '#a64440', 2, 1.7);
    at(w * 0.157, sea + 0.06 * u, u / 170, () => {
      for (const [x, t, b] of [[-46, -81, 36], [15, -64, 29], [-18, -108, 38]]) {
        rect(x, t, b, -t + 30, shadow);
        poly([[x - 7, t], [x + b * 0.64, t - b * 1.39], [x + b + 7, t]], shadow);
        for (let j = t + 11; j < -19; j += 24) {
          for (const dx of [7, b - 14]) {
            rect(x + dx, j, 7, 13, '#ffba46');
            rect(x + dx, j + 4, 7, 1.5, shadow);
          }
        }
      }
      rect(28, -107, 8, 42, shadow);
      disc(2, -125, 5, '#ffb63f');
    });
    ridge(sea, u * 0.14, shadow, 0.23, 1.45);
    ridge(sea + 0.23 * u, u * 0.14, dark ? '#080813' : '#251735', -0.7, 1.75);
    for (const [x, s] of [[0.085, 0.7], [0.94, 0.82], [0.81, 1]]) {
      at(w * x, h - 0.13 * u * s, s * u / 350, () => {
        shape('M-6 -20 Q1 -37 -10 -47 L2 -50 9 -22Z', '#685a32');
        for (let i = -2; i <= 2; i++) oval(i * 13, 0, 21, 37 - i * i * 1.5,
          gradient(-33, 30, i % 2 ? '#ee641b' : '#ff9230', '#91211b'));
        c.shadowColor = '#ffdb5d';
        c.shadowBlur = 8;
        shape('M-30 -4 L-19 -20 -10 -4Z M30 -4 L19 -20 10 -4Z M-31 6 L-15 12 -14 17 -8 17 -7 12 8 12 8 16 15 16 15 11 31 6 Q0 41 -31 6Z', '#fff29e');
      });
    }
    return;
  }

  // Remembrance Day and Remembrance Sunday share a still, muted landscape.
  const sunday = kind === 'sunday';
  const grass = dark ? '#122727' : '#354a41';
  orb(w * 0.75, sea - u * 0.29, u * 0.16);
  ridge(sea - 0.1 * u, 0.09 * u, dark ? '#393f4b' : '#94988b', 0, 1.3);
  ridge(sea - 0.02 * u, 0.06 * u, dark ? '#243338' : '#687363', 3, 1.7);
  for (let i = 0; i < 31; i++) {
    const x = rand() * w;
    const t = u * (0.025 + rand() ** 3 * 0.17);
    oval(x, sea - t * 0.43, t * 0.14, t * 0.61, grass);
  }
  rect(0, sea, w, h - sea, gradient(sea, h, grass, dark ? '#061617' : '#182c29'));
  function poppy(x, y, size) {
    at(x, y, size, () => {
      for (let i = 0; i < 4; i++) {
        const a = i * tau / 4;
        oval(0.56 * Math.cos(a), 0.56 * Math.sin(a), 0.73, 0.78,
          ['#cc1233', '#f1423b', '#b60729', '#e9202c'][i], a);
      }
      disc(0, 0, 0.45, '#170f1d');
      for (let i = 0; i < 10; i++) disc(Math.sin(i * 0.63) * 0.39, Math.cos(i * 0.63) * 0.39, 0.04, '#ffe6a2');
    }, rand() * tau);
  }
  if (sunday) {
    // Whitehall Cenotaph with stepped Portland stone and wreaths.
    at(w * 0.16, sea + u * 0.09, u / 170, () => {
      const stone = dark ? '#9da7af' : '#e5d9c6', shade = dark ? '#60697c' : '#b4a593';
      poly([[-32, -20], [-23, -131], [23, -131], [32, -20]], stone);
      poly([[14, -131], [23, -131], [32, -20], [19, -20]], shade);
      for (const [y, b, t] of [[-164, 16, 9], [-155, 21, 14], [-141, 27, 5], [-136, 25, 9],
        [-43, 34, 18], [-25, 38, 12], [-13, 44, 7], [-6, 51, 6]]) {
        rect(-b, y, b * 2, t, stone);
        rect(0.61 * b, y, 0.39 * b, t, shade);
        rect(-b, y, b * 2, 1.8, '#fff8db');
        rect(-b, y + t - 2, b * 2, 2, '#231e3233');
      }
      for (let i = 0; i < 24; i++) disc(-5 + 11 * Math.sin(i * tau / 24), -100 + 11 * Math.cos(i * tau / 24), 2.2, '#6b675a');
      for (const x of [-25, -4, 17]) {
        for (let j = 0; j < 14; j++) poppy(x + 8 * Math.sin(j * tau / 14), -18 + 8 * Math.cos(j * tau / 14), 2.6);
      }
    });
  }
  for (let i = 0; i < w * 0.85; i++) {
    const t = rand() ** 2;
    disc(rand() * w, sea + (h - sea) * t, 0.45 + t * 2.5, i % 3 ? '#c62331' : '#ed4241');
  }
  for (let i = 0; i < w / 8; i++) {
    const x = rand() * w, y = h - u * rand() * 0.21;
    const length = u * (0.05 + rand() ** 2 * 0.22);
    line([[x, y], [x + length * 0.06, y + length * 0.5], [x - length * 0.1, h]], '#53815b', 1.4);
    oval(x, y + length * 0.56, length * 0.18, length * 0.05, grass, 0.6);
    poppy(x, y, length * 0.21);
  }
};
