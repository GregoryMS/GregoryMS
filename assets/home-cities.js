'use strict';
// Local coordinates follow the existing waterfront renderer. The shoreline
// is y=0 and the same drawing is scaled for gallery cards and the homepage.
window.paintHomeCity = function (city, { c, width: w, depth, clearance, dark, rand,
  disc, poly, line, glow, gradient, rect, ring, at, bulbs, skyline }) {
  const tau = Math.PI * 2;
  const ink = dark ? '#0b172e' : '#283c53';
  const stone = dark ? '#826064' : '#d6ab78';
  const trim = dark ? '#ffd894' : '#fff1cd';
  const gold = dark ? '#ffd172' : '#da9336';
  const copper = dark ? '#165368' : '#348782';
  const snow = dark ? '#bcdcee' : '#fffcf2';
  const glass = dark ? '#285379' : '#689fb7';
  const green = dark ? '#0f3039' : '#32604d';
  const lamp = dark ? '#ffe1a0' : '#ffffef';
  const scale = Math.min(1.15, w / 920);
  const side = w < 1100 ? Math.min(scale, Math.max(0.7, clearance / 300)) : scale;
  function oval(x, y, rx, ry, colour) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, tau);
    c.fillStyle = colour;
    c.fill();
  }
  function arch(x, y, span, height, colour) {
    const r = span / 2;
    disc(x, y - height + r, r, colour);
    rect(x - r, y - height + r, span, height - r, colour);
  }
  function windows(x, y, width, height, step = 9, colour = ink) {
    for (let py = y + 5; py < y + height - 5; py += step + 2) {
      for (let px = x + 4; px < x + width - 4; px += step) {
        rect(px, py, step * 0.42, step * 0.62, dark && rand() > 0.46 ? lamp : colour);
      }
    }
  }
  function building(x, y, span, height, face, roof = ink) {
    rect(x, y - height, span + 1, height, face);
    rect(x, y - height, span * 0.22, height, '#24173129');
    windows(x, y - height, span, height);
    rect(x + span * 0.68, y - height - 17, 5, 15, face);
    poly([[x - 2, y - height], [x + 6, y - height - 12], [x + span - 5, y - height - 12],
      [x + span + 2, y - height]], roof);
    rect(x, y - height, span, 2, trim);
  }
  function houses(x, end, base, high, colours) {
    while (x < end) {
      const span = 23 + rand() * 24;
      building(x, base, span, high * (0.48 + 0.52 * rand()), colours[Math.floor(rand() * colours.length)]);
      x += span;
    }
  }
  function trees(x, end, y, size, colour = green) {
    for (; x < end; x += size * 0.72) {
      const r = size * (0.47 + rand() * 0.54);
      rect(x - 1, y - r, 3, r, ink);
      disc(x, y - r, r * 0.86, colour);
      disc(x - r * 0.38, y - r * 1.5, r * 0.59, colour);
      disc(x + r * 0.32, y - r * 1.28, r * 0.47, '#ffdf801c');
    }
  }
  function hills(y, height, colour, phase) {
    const pts = [[0, 0]];
    for (let i = 0; i <= 150; i++) {
      const a = i / 150 * tau + phase;
      pts.push([w * i / 150, y - height * (0.55 + 0.27 * Math.sin(a) +
        0.15 * Math.cos(a * 3) + 0.09 * Math.sin(a * 6) + rand() * 0.055)]);
    }
    poly([...pts, [w, 0]], colour);
  }
  function steeple(x, y, s, face = stone, roof = copper) {
    at(x, y, s, () => {
      rect(-16, -107, 32, 107, face);
      rect(-16, -107, 8, 107, '#1514254f');
      for (const dx of [-7, 0, 7]) arch(dx, -79, 4, 21, ink);
      disc(0, -62, 9, ink);
      disc(0, -62, 7, lamp);
      line([[-3, -64], [0, -62], [1, -68]], ink, 1.7);
      poly([[-21, -106], [-9, -133], [0, -207], [9, -133], [21, -106]], roof);
      poly([[0, -207], [0, -106], [21, -106], [9, -133]], '#1029384d');
      rect(-19, -110, 38, 4, trim);
      rect(-1, -219, 2, 18, ink);
      disc(0, -205, 3, gold);
    });
  }
  function boat(x, y, s, sail = false) {
    at(x, y, s, () => {
      oval(0, 5, 66, 4, '#1d264346');
      poly([[-59, -10], [63, -10], [49, 3], [-46, 3]], '#fff7e1');
      line([[-54, -4], [55, -4]], '#c93d45', 3);
      if (sail) {
        rect(-3, -139, 2.5, 130, ink);
        poly([[-6, -137], [-6, -14], [-54, -14]], snow);
        poly([[2, -119], [54, -14], [2, -14]], '#fff2c7');
        poly([[-2, -139], [22, -133], [-2, -128]], '#da2742');
      } else {
        rect(-44, -27, 83, 17, '#fff4d9');
        rect(-32, -38, 42, 12, snow);
        rect(-28, -36, 34, 7, ink);
        rect(-46, -28, 88, 3, ink);
        for (let i = -40; i < 35; i += 10) rect(i, -23, 7, 9, dark ? gold : '#2a6485');
      }
      for (let i = 0; i < 28; i++) rect(rand() * 94 - 48, rand() * 20 + 6, 12, 1.4, '#ffe8be75');
    });
  }
  function lampPost(x, y, size = 1) {
    at(x, y, size, () => {
      rect(-1.4, -26, 2.8, 26, ink);
      disc(0, -28, 4, lamp);
      if (dark) glow(0, -28, 16, '#ffc467a1', '#ffc46700');
    });
  }
  function quay() {
    rect(0, -9, w, 11, ink);
    rect(0, -10, w, 2.5, trim);
    for (let x = 11; x < w; x += 46) {
      lampPost(x, -8, 0.64);
      for (let j = 0; j < 22; j++) {
        const t = rand();
        rect(x + (rand() - 0.5) * (8 + t * 24), 3 + t * depth * 0.78,
          3 + rand() * 9, 1.3, dark ? '#ffd07980' : '#fffce068');
      }
    }
  }
  // The sun or moon stays low enough to clear the search buttons.
  if (clearance > 124 && city !== 'geneva') {
    const x = w * (city === 'oslo' || city === 'montreal' ? 0.54 : 0.615);
    const y = -Math.min(185, clearance - 36);
    glow(x, y, 104, '#ffdf8991', '#ffdf8900');
    disc(x, y, 28, dark ? '#fff5d9' : '#fffeed');
  }

  if (city === 'oslo') {
    hills(-67, 130, dark ? '#285365' : '#90adc2', 1.08);
    hills(-42, 102, dark ? '#143948' : '#60829b', 0.2);
    skyline(dark ? '#142640' : '#71919f', 69, '#ffe9ca80');
    // Bjørvika's Barcode façades alternate glass, white frames and dark fins.
    at(w * 0.175, -6, scale, () => {
      let x = -154;
      for (const [i, height] of [114, 176, 132, 205, 150, 174, 109, 158, 131].entries()) {
        const span = i % 3 ? 28 : 39;
        rect(x, -height, span, height, i % 2 ? ink : glass);
        windows(x, -height, span, height, 6, '#c6edff63');
        for (let dx = 1; dx < span; dx += i % 2 ? 10 : 6) rect(x + dx, -height, 2, height, snow);
        if (i === 3) for (let j = 0; j < 10; j++) rect(x - 4, -height + j * 19, span + 7, 5, snow);
        x += span + 6;
      }
    });
    // MUNCH, with the leaning top and perforated aluminium skin.
    at(w * 0.901, 0, side, () => {
      poly([[-46, 0], [-46, -155], [-76, -222], [20, -222], [45, -155], [45, 0]], glass);
      for (let j = 0; j < 23; j++) line([[-43 + 4 * j, 0], [-43 + 4 * j, -155],
        [-72 + j * 4, -221]], j % 2 ? '#cadbe2a6' : '#09284285', 2.2);
      for (const y of [-151, -60, -33]) rect(-46, y, 91, 7, dark ? gold : ink);
      rect(-76, -222, 96, 4, trim);
    });
    quay();
    // The white marble ramps and glazed foyer of the Opera House.
    at(w * 0.49, 1, Math.min(w / 750, 1.7, Math.max(0.75, clearance / 94)), () => {
      rect(-86, -88, 110, 77, dark ? '#6886a1' : '#e7f5ff');
      for (let x = -83; x < 24; x += 6) rect(x, -88, 1, 76, '#36557747');
      poly([[-192, -7], [-106, -58], [105, -55], [178, -7]], dark ? '#c87540' : '#427795');
      for (let x = -105; x < 100; x += 9) line([[x, -55], [x - 10, -6]], dark ? '#ffe5ac' : '#d8faff', 2);
      poly([[-228, 0], [-93, -70], [119, -61], [98, -50], [-102, -53], [-147, 0]], '#fff');
      poly([[-152, 0], [98, -50], [153, -26], [211, 0]], snow);
      poly([[98, -50], [153, -26], [211, 0], [124, -11]], '#85a8c3');
      line([[-200, -1], [79, -12], [210, 0]], '#fafcff', 5);
    });
    boat(w * 0.75, depth * 0.59, 0.71);
    return;
  }

  if (city === 'berlin') {
    skyline(dark ? '#243051' : '#8092ab', 84, '#ffc4899c');
    houses(0, w, -4, 62, [stone, '#ab634b', dark ? '#484562' : '#e6ca99']);
    // Fernsehturm, red-white antenna and faceted observation sphere.
    at(w * 0.144, 0, side, () => {
      poly([[-13, 0], [-5, -243], [5, -243], [13, 0]], snow);
      rect(0, -233, 5, 233, '#607087');
      rect(-3, -323, 6, 107, snow);
      for (let y = -324; y < -250; y += 14) rect(-3, y, 6, 7, '#d92839');
      rect(-1, -352, 2, 32, ink);
      disc(0, -352, 2.8, '#ff4747');
      disc(0, -224, 29, gradient(-253, -195, '#f3fcff', '#526277'));
      for (let y = -20; y <= 20; y += 5) {
        const dx = Math.sqrt(830 - y * y);
        rect(-dx, y - 224, dx * 2, 1.2, '#27385988');
      }
      for (let x = -25; x <= 25; x += 5) rect(x, -230, 3, 8, dark ? trim : ink);
      rect(-17, -198, 34, 5, ink);
      oval(-11, -240, 7, 4, '#fffbe0');
    });
    // Cathedral on Museum Island.
    at(w * 0.32, 0, Math.min(scale, Math.max(0.59, clearance / 192)), () => {
      rect(-79, -84, 158, 80, stone);
      for (const [x, r, y] of [[0, 45, -112], [-64, 17, -89], [64, 17, -89]]) {
        disc(x, y, r, gradient(y - r, y + 6, copper, ink));
        rect(x - r, y, r * 2, -y - 20, stone);
        rect(x - r - 3, y, r * 2 + 6, 5, trim);
        rect(x - 4, y - r - 10, 8, 14, copper);
        line([[x, y - r - 8], [x, y - r - 28]], gold, 2);
        rect(x - 5, y - r - 21, 10, 2, gold);
        for (let dx = -r + 9; dx < r; dx += 13) arch(x + dx, y + 30, 7, 21, dark ? trim : ink);
      }
      for (const x of [-29, 0, 29]) arch(x, -12, 22, 51, ink);
    });
    trees(0, w * 0.22, -4, 19);
    trees(w * 0.44, w, -4, 26);
    // Brandenburg Gate, six Doric columns and the Quadriga.
    at(w * 0.825, -5, scale, () => {
      for (const x of [-143, 82]) {
        rect(x, -78, 61, 78, stone);
        rect(x - 4, -86, 69, 10, trim);
        for (let i = 0; i < 4; i++) rect(x + 5 + i * 14, -74, 6, 74, trim);
      }
      rect(-90, -109, 180, 109, '#492d3c');
      for (let i = 0; i < 6; i++) {
        const x = -83 + i * 33;
        rect(x - 7, -106, 14, 106, gradient(-106, 0, stone, trim));
        rect(x + 3, -104, 4, 104, '#7c483c85');
        rect(x - 10, -108, 20, 8, trim);
        if (dark) glow(x, -20, 27, '#ffc26499', '#ffc26400');
      }
      for (const [y, span, height, col] of [[-140, 89, 21, stone], [-121, 99, 17, trim],
        [-144, 93, 6, trim], [-150, 59, 7, stone]]) rect(-span, y, span * 2, height, col);
      for (let i = -90; i <= 90; i += 7) rect(i, -118, 3, 9, stone);
      for (const x of [-27, -12, 12, 27]) {
        oval(x, -163, 6, 8, copper);
        oval(x - 3, -174, 5, 6, copper);
        line([[x - 4, -149], [x, -160], [x + 4, -150]], copper, 3);
      }
      rect(-4, -185, 8, 36, copper);
      disc(0, -187, 5, copper);
      ring(0, -201, 8, copper, 2);
      poly([[-18, -214], [0, -209], [18, -214], [0, -200]], copper);
    });
    quay();
    boat(w * 0.54, depth * 0.53, 1);
    return;
  }

  if (city === 'stockholm') {
    hills(-32, 90, dark ? '#183457' : '#829fab', 2);
    const oldTown = dark ? ['#a75647', '#82474a', '#b77948', '#766078'] :
      ['#e49c48', '#cc6747', '#f0c07b', '#e5b49c'];
    houses(0, w, -2, 91, oldTown);
    steeple(w * 0.697, -18, 0.87, stone, ink);
    steeple(w * 0.86, -16, side * 1.15, dark ? '#b16a54' : '#d7884d');
    // Gamla Stan gables, painted plaster and pale stone window surrounds.
    houses(w * 0.48, w, -6, 68, oldTown);
    for (let j = 0; j < 5; j++) {
      const x = w * 0.736 + (j - 2) * 38, top = -72 - (j % 3) * 12;
      const colour = oldTown[j % 4];
      rect(x - 18, top, 36, -top, colour);
      for (let k = 0; k < 4; k++) {
        rect(x - 18 + k * 4, top - k * 7, 36 - k * 8, 8, colour);
        rect(x - 18 + k * 4, top - k * 7, 36 - k * 8, 2, trim);
      }
      rect(x - 17, top, 2, -top, trim);
      windows(x - 15, top, 30, -top, 9);
      disc(x, top - 11, 3.4, lamp);
    }
    // Stadshuset's brick colonnade and three gilded crowns.
    at(w * 0.19, -5, side, () => {
      const brick = dark ? '#79383a' : '#ab503d';
      building(-153, 0, 257, 96, brick, copper);
      rect(-149, -46, 254, 46, brick);
      for (let i = -140; i < 102; i += 19) arch(i, 0, 14, 42, dark ? '#ffbd71' : ink);
      rect(-67, -234, 66, 234, brick);
      rect(-67, -234, 18, 234, '#3b192e55');
      for (let j = 0; j < 4; j++) {
        arch(-54 + j * 14, -186, 8, 29, ink);
        rect(-56 + j * 15, -115, 5, 10, trim);
        rect(-56 + j * 15, -97, 5, 10, trim);
      }
      rect(-72, -239, 76, 10, trim);
      rect(-63, -260, 58, 22, copper);
      for (let j = 0; j < 5; j++) rect(-58 + j * 11, -257, 5, 17, ink);
      poly([[-69, -260], [-46, -279], [-34, -309], [-22, -279], [1, -260]], copper);
      rect(-35, -324, 2, 32, gold);
      for (const dx of [-13, 0, 13]) {
        const x = dx - 34, y = dx ? -313 : -322;
        poly([[x - 6, y - 8], [x - 3, y - 3], [x, y - 10], [x + 3, y - 3],
          [x + 6, y - 8], [x + 4, y], [x - 4, y]], gold);
      }
    });
    quay();
    boat(w * 0.58, depth * 0.4, 0.92);
    boat(w * 0.27, depth * 0.72, 0.57, true);
    return;
  }

  if (city === 'edinburgh') {
    hills(-65, 151, dark ? '#454565' : '#9c96a0', 2.48);
    hills(-36, 103, dark ? '#393b55' : '#797881', 1.18);
    const sandstone = dark ? ['#483644', '#62444c', '#604650', '#453948'] :
      ['#9d785b', '#bd936a', '#d2ae87', '#897369'];
    houses(0, w, 7, 100, sandstone);
    // Castle Rock with the Half Moon Battery and the Great Hall.
    at(w * 0.19, 0, Math.min(scale, Math.max(0.77, clearance / 216)), () => {
      poly([[-218, 0], [-148, -103], [-128, -126], [109, -152], [164, -75], [260, 0]], ink);
      for (let i = 0; i < 34; i++) {
        const x = -133 + i * 8, y = -96 - rand() * 40;
        poly([[x, y], [x + 21, y], [x + 78 * rand() - 49, 0]], i % 2 ? '#ffffff20' : '#cfad8b53');
      }
      building(-110, -123, 95, 58, sandstone[2]);
      building(-39, -121, 66, 79, sandstone[0]);
      building(23, -122, 58, 48, sandstone[1]);
      for (const [x, y, span] of [[-153, -158, 72], [-86, -150, 145], [54, -178, 74]]) {
        rect(x, y, span, 47, sandstone[1]);
        rect(x, y, span, 4, trim);
        for (let i = 4; i < span; i += 12) {
          rect(x + i, y - 6, 6, 7, sandstone[1]);
          rect(x + i, y + 9, 5, 9, dark ? trim : ink);
        }
        if (dark) glow(x + span / 2, y + 27, 42, '#ffbe665c', '#ffbe6600');
      }
      rect(-11, -254, 2, 49, ink);
      rect(-9, -253, 34, 20, '#2061b2');
      line([[-9, -253], [25, -233]], snow, 3);
      line([[-9, -233], [25, -253]], snow, 3);
    });
    // Scott Monument, with four open Gothic arches and clustered pinnacles.
    at(w * 0.84, 0, side, () => {
      const gothic = dark ? '#171323' : '#463c40';
      for (const d of [-1, 1]) at(0, 0, 1, () => {
        c.scale(d, 1);
        poly([[55, 0], [23, -187], [0, -302], [0, -117], [28, -69], [33, 0]], gothic);
        for (const [x, y, size] of [[43, -66, 110], [26, -130, 96], [13, -187, 74], [54, -15, 103]]) {
          poly([[x - 10, y], [x, y - size], [x + 10, y]], gothic);
          line([[x - 6, y], [x, y - size + 8]], '#d699586e', 2);
        }
        for (let i = 0; i < 11; i++) {
          const x = 11 + 2 * i, y = -221 + 14 * i;
          rect(x, y, 2, 8, dark ? gold : '#ac8c64');
        }
      });
      for (let j = 0; j < 5; j++) arch(-16 + 8 * j, -126, 4.5, 39 - Math.abs(2 - j) * 8, trim);
      rect(-62, -9, 124, 10, gothic);
      rect(-13, -33, 26, 25, stone);
      disc(0, -44, 7, snow);
      rect(-8, -40, 17, 12, snow);
    });
    rect(0, 0, w, depth + 1, gradient(0, depth, dark ? '#202735' : '#64824b', dark ? '#0b2025' : '#203e38'));
    trees(0, w * 0.79, 27, 32);
    trees(w * 0.91, w, 25, 34);
    // Curved path through Princes Street Gardens.
    c.beginPath();
    c.moveTo(w * 0.59, 14);
    c.bezierCurveTo(w * 0.78, depth * 0.46, w * 0.28, depth * 0.48, w * 0.34, depth);
    c.lineTo(w * 0.53, depth);
    c.bezierCurveTo(w * 0.40, depth * 0.58, w * 0.87, depth * 0.45, w * 0.60, 14);
    c.fillStyle = dark ? '#524344' : '#d3af88';
    c.fill();
    [0.60, 0.58, 0.49, 0.38, 0.32].forEach((x, i) => {
      lampPost(w * x, depth * (0.20 + i * 0.16), 0.8 + i * 0.29);
    });
    for (const x of [0, w * 0.82]) trees(x, x + w * 0.22, depth + 15, Math.min(117, depth * 0.55), green);
    return;
  }

  if (city === 'paris') {
    const blocks = dark ? ['#5e3b57', '#724c66', '#545173'] : ['#ddaf8f', '#d8b69e', '#eac7a0'];
    skyline(dark ? '#392343' : '#bc94a7', 87, '#ffbe80ab');
    houses(0, w, -5, 66, blocks);
    // Eiffel Tower. The two curved lattice legs separate above a central arch.
    at(w * 0.157, -7, side, () => {
      const beam = dark ? '#fbb24d' : '#573743';
      const radius = y => 3.5 + 78 * (y / 310) ** 2.7;
      for (const d of [-1, 1]) {
        const points = [];
        for (let i = 0; i < 26; i++) {
          const y = 310 * i / 26, end = 310 * (i + 1) / 26;
          const x = d * radius(y), next = d * radius(end);
          const a = d * (2 + y * 0.058), b = d * (2 + end * 0.058);
          points.push([x, y - 310]);
          line([[x, y - 310], [next, end - 310]], beam, 4);
          line([[x - a, y - 310], [next - b, end - 310]], beam, 3);
          line([[x, y - 310], [next - b, end - 310], [next, end - 310], [x - a, y - 310]], beam, 1.6);
          if (dark) disc(x, y - 310, 1.6, '#fff9bb');
        }
        line(points, beam, 1.4);
      }
      c.beginPath();
      c.arc(0, 6, 60, Math.PI, tau);
      c.strokeStyle = beam;
      c.lineWidth = 6;
      c.stroke();
      for (const [y, r] of [[-302, 10], [-138, 28], [-67, 58]]) {
        rect(-r, y, r * 2, 9, beam);
        rect(-r, y + 2, r * 2, 2, ink);
        bulbs(-r, y, 2 * r);
      }
      rect(-2, -333, 4, 32, beam);
      disc(0, -334, 3, gold);
      if (dark) glow(0, -334, 21, '#ffe893ad', '#ffe89300');
    });
    // Notre-Dame's west façade, twin belfries and rose window.
    at(w * 0.845, -13, scale, () => {
      const face = dark ? '#b77e62' : '#f1c994';
      poly([[-4, -92], [26, -138], [80, -134], [117, -92]], ink);
      poly([[50, -125], [56, -224], [67, -125]], copper);
      rect(-80, -117, 161, 117, face);
      for (const x of [-56, 56]) {
        rect(x - 24, -179, 48, 179, face);
        rect(x - 27, -180, 54, 6, trim);
        for (const dx of [-10, 10]) arch(x + dx, -120, 13, 47, ink);
        for (const dx of [-23, 19]) rect(x + dx, -185, 5, 185, trim);
      }
      for (const x of [-50, 0, 50]) {
        arch(x, 0, 37, 54, stone);
        arch(x, 0, 26, 46, ink);
      }
      for (let x = -77; x <= 78; x += 8) arch(x, -99, 4, 13, ink);
      disc(0, -76, 20, ink);
      for (let j = 0; j < 12; j++) disc(12 * Math.cos(j * tau / 12), -76 + 12 * Math.sin(j * tau / 12), 2.8, trim);
      ring(0, -76, 6, gold, 2);
      for (const y of [-116, -97, -55]) rect(-84, y, 168, 4, trim);
    });
    trees(0, w * 0.08, -4, 22);
    trees(w * 0.258, w * 0.721, -6, 20);
    quay();
    const span = w / 5;
    rect(0, -15, w, 15, stone);
    for (let j = 0; j < 5; j++) {
      const x = j * span;
      c.beginPath();
      c.moveTo(x, 30);
      c.quadraticCurveTo(x + span / 2, -37, x + span, 30);
      c.strokeStyle = stone;
      c.lineWidth = 10;
      c.stroke();
      rect(x - 10, -9, 20, 45, stone);
      lampPost(x, -14, 1.4);
    }
    boat(w * 0.43, depth * 0.66, 1.12);
    return;
  }

  if (city === 'montreal') {
    // Mount Royal and its illuminated cross beyond the downtown towers.
    const hill = dark ? '#19284b' : '#62759a';
    c.beginPath();
    c.ellipse(w * 0.285, 0, w * 0.29, 156, 0, Math.PI, tau);
    c.fillStyle = hill;
    c.fill();
    rect(w * 0.282 - 2, -188, 4, 36, lamp);
    rect(w * 0.282 - 12, -181, 24, 4, lamp);
    skyline(dark ? '#302d55' : '#8491ac', 91, '#ffce9d7d');
    function block(x, height, span, face) {
      rect(x, -height, span, height, face);
      rect(x, -height, span * 0.32, height, '#08163045');
      windows(x, -height, span, height, 7, '#8ab0c9a1');
      rect(x + span - 3, -height, 3, height, snow);
    }
    at(w * 0.15, 0, side, () => {
      block(-139, 148, 67, glass);
      block(-106, 207, 46, ink);
      block(-61, 256, 83, dark ? '#3c4b78' : '#658fae');
      // 1000 de La Gauchetière's pyramidal roof.
      poly([[-61, -256], [-18, -302], [22, -256]], copper);
      poly([[-61, -256], [-18, -302], [-34, -256]], ink);
      for (let x = -60; x < 22; x += 14) rect(x, -256, 3, 234, stone);
      rect(-63, -256, 87, 6, trim);
      block(19, 124, 68, glass);
      block(61, 185, 58, ink);
      for (let j = 0; j < 4; j++) rect(61, -185 + j * 44, 58, 4, snow);
    });
    // The Old Port's clock tower and observation wheel.
    at(w * 0.637, -6, Math.min(scale, Math.max(0.58, clearance / 186)), () => {
      rect(-16, -143, 32, 143, snow);
      rect(-10, -98, 5, 68, glass);
      rect(5, -98, 5, 68, glass);
      disc(0, -125, 12, ink);
      disc(0, -125, 10, lamp);
      line([[-5, -127], [0, -125], [0, -132]], ink, 1.8);
      poly([[-19, -143], [0, -168], [19, -143]], copper);
      rect(-1, -182, 2, 20, trim);
    });
    at(w * 0.84, -119 * side, side, () => {
      const rim = dark ? '#fbbdf8' : '#557494';
      for (let j = 0; j < 42; j++) {
        const a = tau * j / 42, x = 103 * Math.cos(a), y = 103 * Math.sin(a);
        line([[0, 0], [x, y]], rim, 1.25);
        rect(x - 4, y - 3, 9, 10, dark && j % 2 ? '#80edff' : ink);
        rect(x - 3, y, 7, 4, rim);
      }
      ring(0, 0, 103, rim, 3);
      ring(0, 0, 93, rim, 2);
      line([[-43, 118], [0, 0], [43, 118]], snow, 7);
      disc(0, 0, 11, rim);
    });
    houses(0, w * 0.54, -1, 73, dark ? ['#734553', '#4c3651'] : ['#b75549', '#944737']);
    // Twin square towers of Notre-Dame Basilica.
    at(w * 0.41, -4, Math.max(0.65, Math.min(scale, clearance / 162)), () => {
      rect(-54, -83, 108, 83, stone);
      for (const x of [-46, 46]) {
        rect(x - 14, -131, 28, 131, stone);
        for (const dx of [-13, 10]) rect(x + dx, -148, 3, 141, trim);
        for (const dx of [-6, 5]) arch(x + dx, -96, 7, 28, ink);
      }
      for (const x of [-23, 0, 23]) {
        arch(x, -3, 18, 39, ink);
        arch(x, -48, 13, 26, lamp);
      }
    });
    trees(w * 0.68, w, -4, 16);
    quay();
    boat(w * 0.57, depth * 0.63, 0.87);
    return;
  }

  if (city === 'geneva') {
    // Snow on the Alps, then the closer Salève ridge.
    for (let i = 0; i <= 11; i++) {
      const x = w * (i / 11), y = -100 - rand() * 108 - (i === 4 ? 29 : 0);
      const span = w * (0.1 + rand() * 0.07);
      poly([[x - span, 0], [x, y], [x + span, 0]], dark ? '#435b88' : '#87adca');
      poly([[x, y], [x + span, 0], [x + span * 0.33, 0]], dark ? '#273c69' : '#638aaa');
      poly([[x - span * 0.42, y * 0.58], [x, y], [x + span * 0.37, y * 0.63],
        [x + span * 0.15, y * 0.82], [x + span * 0.11, y * 0.69],
        [x - span * 0.04, y * 0.84], [x - span * 0.19, y * 0.67], [x - span * 0.22, y * 0.73]], snow);
    }
    hills(-36, 91, dark ? '#142b53' : '#416887', 1.4);
    houses(0, w, 0, 52, dark ? ['#455473', '#48476a'] : ['#cb977a', '#b79175', '#d1b695']);
    at(w * 0.155, -26, side, () => {
      rect(-93, -77, 189, 79, stone);
      poly([[-101, -75], [-69, -102], [69, -102], [102, -75]], ink);
      steeple(7, -21, 1.08, stone);
      for (const x of [-58, 57]) {
        rect(x - 21, -137, 42, 135, stone);
        for (const dx of [-10, 0, 10]) arch(x + dx, -107, 6, 22, ink);
        poly([[x - 25, -137], [x, -165], [x + 25, -137]], copper);
        rect(x - 23, -137, 46, 4, trim);
      }
      rect(-25, -66, 50, 60, stone);
      poly([[-36, -59], [0, -86], [36, -59]], trim);
      for (let x = -25; x <= 25; x += 10) rect(x, -60, 4, 57, trim);
    });
    trees(0, w * 0.37, -9, 23);
    quay();
    // Jet d'Eau. Thin filaments drift downwind and disperse at the base.
    at(w * 0.804, depth * 0.16, side, () => {
      const mist = dark ? '#d8f9ff' : '#ffffff';
      oval(0, 6, 89, 7, '#f1fbff98');
      for (let j = 0; j < 210; j++) {
        const x = rand() * 5 - 2.5, a = rand(), height = 294 + 60 * rand();
        c.beginPath();
        c.moveTo(x, 0);
        c.bezierCurveTo(x, -height * 0.47, x + a * 8, -height, x - 10 + 17 * a, -height);
        c.quadraticCurveTo(x - 67 * rand(), -height + 7, -22 - a * 113, -rand() * 114);
        c.lineWidth = rand() * 2 + 0.6;
        c.strokeStyle = mist + (j < 35 ? '28' : '0c');
        c.stroke();
        const t = rand();
        disc(-t * (15 + rand() * 108), -height * (1 - t * t), 0.8 + rand() * 2, mist + '90');
      }
      for (let j = 0; j < 70; j++) disc(rand() * 110 - 79, -rand() * 12, rand() * 8, mist + '61');
      if (dark) glow(0, -50, 100, '#90faff70', '#90faff00');
    });
    boat(w * 0.29, depth * 0.69, 0.82, true);
    boat(w * 0.58, depth * 0.42, 0.65);
  }
};
