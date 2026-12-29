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

  // City coordinates use the waterline as y=0. Keep both landmarks visible
  // on phones while allowing the waterfront between them to grow on desktop.
  function paintWaterfront(kind, { c, w, h, horizon, preview, dark, rand, disc, poly, line, glow,
    gradient, citySky, water, reflection, fireworks = false }) {
    const smallLandscape = !preview && w < 790 && w / h >= 1.45 && h <= 480 && (kind.startsWith('city-') || ['london', 'vancouver', 'melbourne'].includes(kind));
    const scale = Math.min(w / 830, h / (preview ? 440 : smallLandscape ? 1000 : 760));
    const width = w / scale;
    const depth = (h - horizon) / scale;
    const sea = {
      melbourne: dark ? '#886695' : '#64b5c5',
      london: dark ? '#916482' : '#8cb8bd',
      victoria: dark ? '#785784' : '#76c6cf',
      vancouver: dark ? '#447694' : '#97d3df',
    }[kind] || (dark ? '#576d99' : '#9ed4dc');
    citySky();
    const land = kind === 'city-edinburgh';
    if (!land) water(sea);
    for (let i = 0; !land && i < width / 34; i++) {
      const colour = dark ? ['#ffc8707a', '#ff978b52', '#7cdaf85e'][i % 3] : '#d4f6ff70';
      reflection(rand() * w, scale * (14 + rand() * 28), colour, 32);
    }
    const rect = (x, y, dx, dy, colour) => {
      c.fillStyle = colour;
      c.fillRect(x, y, dx, dy);
    };
    const ring = (x, y, r, colour, thickness) => {
      c.beginPath();
      c.arc(x, y, r, 0, tau);
      c.strokeStyle = colour;
      c.lineWidth = thickness;
      c.stroke();
    };
    const at = (x, y, size, draw) => {
      c.save();
      c.translate(x, y);
      c.scale(size, size);
      draw();
      c.restore();
    };
    const bulbs = (x, y, length, step = 5) => {
      if (!dark) return;
      for (let i = 0; i <= length; i += step) disc(x + i, y, 1.35, '#fff2ad');
    };
    const skyline = (colour, height, windowColour) => {
      for (let x = 0; x < width;) {
        const span = 12 + rand() * 28, top = -height * (0.22 + rand() * 0.78);
        rect(x, top, span + 1, -top, colour);
        rect(x + 3, top - 3, span / 2, 4, colour);
        for (let y = top + 5; y < -4; y += 7) {
          for (let dx = 3; dx < span - 3; dx += 6) {
            if (rand() < 0.42) rect(x + dx, y, 3, 2, windowColour);
          }
        }
        x += span;
      }
    };
    // In short landscape windows, move the central landmarks beside the search buttons.
    const controls = preview ? 0 : document.querySelector('.button-row').getBoundingClientRect().bottom + window.scrollY;
    const clearance = (horizon - controls) / scale;
    const compact = smallLandscape || (width > 1100 && clearance < 128);
    const scene = { c, smallLandscape, width, depth, compact, clearance, dark, rand, disc, poly, line, glow, gradient,
      rect, ring, at, bulbs, skyline };
    at(0, horizon, scale, () => {
      if (kind === 'london') {
        // The search field can extend over the spire in nearly square windows.
        const field = preview ? null : document.querySelector('.search-form').getBoundingClientRect();
        const room = field && field.left < w * 0.24 ? (horizon - field.bottom - window.scrollY - 12) / scale : 322;
        paintLondon(scene, Math.min(1, Math.max(0.72, room / 322)));
      }
      if (kind.startsWith('city-')) window.paintHomeCity(kind.slice(5), scene);
      if (kind === 'melbourne') paintMelbourne(scene);
      if (kind === 'victoria') paintVictoria(scene);
      if (kind === 'vancouver') paintVancouver(scene, fireworks);
    });
  }

  // Looking along the Yarra towards Princes Bridge, with Southbank to the left.
  function paintMelbourne({ c, width, depth, dark, rand, disc, poly, line, glow, gradient,
    rect, ring, at, bulbs, skyline, clearance }) {
    const navy = dark ? '#0a1831' : '#264c63';
    const blue = dark ? '#164268' : '#4c88a6';
    const gold = dark ? '#ffd47e' : '#e7aa4e';
    const glass = dark ? '#68ccee' : '#c5eef8';
    const light = dark ? '#ffdf9b' : '#fff2d5';
    const stone = dark ? '#875a44' : '#dea469';
    const roof = dark ? '#163844' : '#247371';
    const rim = dark ? '#76fcf7' : '#d8f8ef';
    const size = Math.max(0.68, Math.min(1, clearance / 336));
    const radius = Math.min(35, clearance * 0.14);
    if (radius > 9) {
      const x = width * 0.61, y = -Math.min(196, clearance * 0.72);
      glow(x, y, radius * 3.5, '#ffe5a688', '#ffe5a600');
      disc(x, y, radius, dark ? '#fff7d9' : '#fffde9');
    }
    skyline(dark ? '#394369' : '#899fac', 106, dark ? '#fed39877' : '#e5f4fc88');
    function tower(x, height, span, face) {
      rect(x, -height, span, height, face);
      rect(x, -height, span * 0.32, height, '#07162b55');
      for (let y = 6 - height; y < -35; y += 6) {
        rect(x, y, span, 2, '#bcefff46');
        if (dark && rand() > 0.32) rect(x + rand() * (span - 12), y, 10, 1.8, light);
      }
      rect(x + span - 3, -height, 2, height, glass);
    }
    for (const side of [0, 1]) at(width * side, 0, 1, () => {
      if (side) c.scale(-1, 1);
      for (let x = -20; x < width * 0.32;) {
        const span = 20 + rand() * 36;
        const height = 65 + (1 - x / (width * 0.34)) * (58 + rand() * 110);
        tower(x, height, span, rand() > 0.5 ? blue : navy);
        x += span - 6;
      }
    });
    // Eureka Tower's stepped blue glass, red stripe and gold crown.
    at(width * 0.101, 0, Math.max(size, width > 1150 ? 1 : 0.77), () => {
      tower(-34, 247, 64, navy);
      tower(-24, 293, 48, blue);
      tower(-9, 330, 31, navy);
      rect(-9, -330, 31, 44, gradient(-330, -286, '#ffed9e', '#d98d25'));
      for (let y = -326; y < -286; y += 5) rect(-9, y, 31, 1.5, '#8c502d');
      rect(-14, -307, 5, 239, '#ed3f36');
      for (const x of [-24, -17, 18, 23]) rect(x, -291, 2, 244, glass);
      disc(19, -332, 2, '#ff6960');
    });
    // The open lattice spire above the Arts Centre.
    at(width * 0.224, 0, Math.max(size, 0.84), () => {
      const cable = dark ? '#8dedff' : '#648394';
      for (let i = -5; i <= 5; i++) {
        line([[i * 10, -52], [i * 2.5, -149], [0, -258]], cable, 1.4);
        line([[i * 10, -52], [-i * 2.5, -149], [0, -258]], cable, 0.9);
      }
      for (let y = 60; y < 214; y += 10) {
        const span = Math.max(2, 50 - (y - 52) * 0.39);
        line([[-span, -y], [span, -y]], cable, 1);
      }
      disc(0, -259, 2, '#f64447');
      poly([[-70, -33], [0, -82], [70, -33]], roof);
    });
    // Flinders Street Station's ochre frontage and copper dome.
    at(width * 0.838, 0, Math.min(1.2, width / 910), () => {
      rect(-129, -100, 282, 70, stone);
      rect(-130, -105, 285, 8, roof);
      for (let x = -124; x < 148; x += 14) {
        rect(x, -96, 8, 48, navy);
        rect(x + 1, -93, 6, 15, light);
        rect(x + 1, -71, 6, 19, light);
      }
      rect(-48, -120, 96, 89, stone);
      rect(-38, -141, 76, 22, gold);
      disc(0, -138, 38, roof);
      rect(-44, -141, 88, 11, roof);
      for (let j = -3; j <= 3; j++) {
        c.beginPath();
        c.moveTo(0, -176);
        c.quadraticCurveTo(j * 12, -166, j * 12, -140);
        c.strokeStyle = dark ? rim : '#6cacab';
        c.lineWidth = 1.6;
        c.stroke();
      }
      rect(-6, -188, 12, 14, roof);
      rect(-1, -204, 2, 18, navy);
      disc(0, -188, 5, gold);
      for (const x of [-43, 43]) {
        rect(x - 6, -137, 12, 90, gold);
        disc(x, -137, 7, roof);
      }
      disc(0, -80, 32, navy);
      rect(-32, -80, 64, 45, navy);
      for (let x = -28; x <= 28; x += 7) rect(x, -81 - Math.sqrt(900 - x * x), 4, 34, light);
      for (let i = -4; i <= 4; i++) disc(i * 7, -68, 2.9, '#fffbe6');
      bulbs(-45, -126, 90);
    });
    for (let i = 0; i < width / 9; i++) {
      const x = rand() * width;
      if (x > width * 0.72 && x < width * 0.95) continue;
      const y = -34 - rand() * 25;
      disc(x, y, 22 + rand() * 12, dark ? '#092331' : '#23594c');
      disc(x - 5, y - 10, 17, dark ? '#163546' : '#447455');
    }
    // Bridge arches, masonry piers and lamps reflected in the river.
    const span = width / 3;
    rect(0, -40, width, 12, navy);
    for (let j = 0; j < 3; j++) {
      const x = j * span;
      for (let k = 0; k < 2; k++) {
        c.beginPath();
        c.moveTo(x, 7);
        c.quadraticCurveTo(x + span / 2, -68, x + span, 7);
        c.lineWidth = k ? 2 : 13;
        c.strokeStyle = k ? gold : navy;
        c.stroke();
      }
      for (let i = 0; i <= 36; i++) {
        const t = i / 36;
        rect(x + span * t, -30, 2, 37 - 150 * t * (1 - t), navy);
      }
      rect(x - 15, -42, 30, 57, stone);
      rect(x - 19, 8, 38, 10, navy);
    }
    rect(0, -42, width, 3, gold);
    bulbs(0, -39, width, 8);
    for (let i = 0; i < 12; i++) {
      const x = i * width / 12;
      rect(x, -72, 2, 30, navy);
      disc(x + 1, -73, 3, light);
      if (dark) {
        glow(x, -73, 14, '#ffd78c99', '#ffd78c00');
        for (let j = 0; j < 20; j++) rect(x + rand() * 21 - 10, 19 + rand() * depth * 0.72, 7, 1.8, '#ffce718a');
      }
    }
    // Green and cream tram with a diamond pantograph.
    at(width * 0.47, -42, 1, () => {
      line([[-7, -23], [6, -32], [-6, -40], [-18, -32], [-7, -23]], navy, 2);
      rect(-52, -24, 104, 23, '#00845e');
      rect(-51, -21, 102, 13, '#ffe7ac');
      for (let x = -47; x <= 44; x += 10) rect(x, -20, 7, 10, dark ? '#ffc34f' : navy);
      rect(-55, -26, 110, 3, navy);
      rect(-49, -5, 98, 1, '#fff4ce');
      disc(51, -5, 2.5, light);
    });
    at(width * 0.64, depth * 0.59, 0.9, () => {
      poly([[-76, 0], [76, 0], [51, 5], [-64, 5]], '#fff5d9');
      for (let x = -36; x <= 36; x += 24) {
        disc(x, -10, 3.3, navy);
        line([[x, -7], [x + 4, -1]], gold, 5);
        line([[x - 3, -6], [x + 19, 10]], navy, 1.5);
        rect(x + 14, 8, 8, 3, '#ffe5ba');
      }
    });
  }

  function paintLondon({ c, smallLandscape, width, compact, clearance, dark, disc, poly, line, glow, gradient, rect, ring, at, bulbs, skyline }, towerScale) {
    const stone = dark ? '#a65e46' : '#a37854', gold = dark ? '#ffd684' : '#f3d6a1';
    const shade = dark ? '#302840' : '#494858', slate = dark ? '#191e36' : '#354953';
    skyline(dark ? '#614664' : '#91a6b5', 80, dark ? '#f7b27273' : '#ddecf6a6');
    const glass = dark ? '#24294e' : '#37607d', trim = dark ? '#95e6ff' : '#e5f6fa';
    const size = compact ? 1 : Math.max(0.7, Math.min(1, clearance / 195));
    // The Shard's split tips and overlapping planes of glass.
    at(width * (compact ? 0.061 : 0.29), 0, 0.45 + 0.46 * size, () => {
      poly([[-39, 0], [1, -248], [13, 0]], glass);
      poly([[3, -240], [40, 0], [6, 0]], dark ? '#4c638a' : '#8cb6c8');
      poly([[-36, 0], [-8, -215], [3, 0]], gradient(-215, 0,
        dark ? '#91cdf4' : '#c4e8ef', dark ? '#273060' : '#4a87a4'));
      for (let y = -187; y < 0; y += 6) {
        const span = (236 + y) * 0.145;
        rect(-span, y, span - 1, 1.3, dark ? '#ffdfa7b0' : '#c7f3ff91');
        rect(8, y, span - 6, 1.3, dark ? '#c1e4ff9c' : '#41668880');
      }
      line([[-22, 0], [-6, -213], [4, 0]], trim, 1.5);
      line([[4, -228], [30, 0]], trim, 1.4);
      if (dark) disc(1, -246, 2, '#ff7564');
    });
    // St Paul's Cathedral, with a ribbed dome, colonnade and lantern.
    at(width * (smallLandscape ? 0.221 : compact ? 0.28 : 0.417), 0, size, () => {
      const portland = dark ? '#f3cfa0' : '#fff1d9', lead = dark ? '#536589' : '#587988';
      const shadow = dark ? '#846074' : '#b19e8a';
      rect(-56, -64, 112, 64, shadow);
      poly([[-56, -64], [-24, -81], [24, -81], [56, -64]], lead);
      for (const x of [-48, 48]) {
        rect(x - 8, -82, 16, 82, portland);
        rect(x - 3, -79, 6, 12, glass);
        disc(x, -85, 7, lead);
        rect(x - 1, -100, 2, 12, lead);
        rect(x - 10, -85, 20, 3, portland);
      }
      rect(-32, -104, 64, 44, shadow);
      for (let x = -28; x <= 28; x += 7) {
        rect(x - 2, -96, 4, 23, portland);
        rect(x - 2, -64, 4, 12, dark ? gold : glass);
      }
      for (const y of [-101, -73, -68]) rect(-35, y, 70, 4, portland);
      c.beginPath();
      c.arc(0, -105, 30, Math.PI, tau);
      c.fillStyle = lead;
      c.fill();
      for (const x of [-21, -11, 0, 11, 21]) {
        line([[x, -106], [x * 0.84, -121], [x * 0.23, -135]], trim, 1.1);
      }
      rect(-30, -107, 60, 4, portland);
      rect(-7, -146, 14, 13, portland);
      rect(-3, -144, 6, 9, dark ? '#fff8bb' : glass);
      disc(0, -147, 6, lead);
      line([[0, -164], [0, -151]], dark ? gold : stone, 2.6);
      rect(-5, -161, 10, 2.5, dark ? gold : stone);
    });
    // 20 Fenchurch Street (the Walkie Talkie) widens towards its arched roof.
    at(width * (smallLandscape ? 0.768 : compact ? 0.721 : 0.544), 0, size, () => {
      const rim = [[-34, -146], [-26, -152], [-11, -155], [26, -152], [34, -145]];
      poly([[-21, 0], ...rim, [21, 0]], glass);
      for (let y = -141; y < 0; y += 6) {
        const span = 20 - y * 0.08;
        rect(-span, y, span * 2, 2, dark ? '#fbdcad9c' : '#80b0c6');
      }
      for (let i = -4; i <= 4; i++) {
        line([[i * 8, -149], [i * 5, 0]], trim, Math.abs(i) === 4 ? 4 : 1.2);
      }
      line(rim, trim, 4);
    });
    // The Gherkin's spiral bands and diamond glazing follow its curved outline.
    at(width * (compact ? 0.956 : 0.647), 0, size, () => {
      c.beginPath();
      c.moveTo(-19, 0);
      c.bezierCurveTo(-54, -119, -20, -183, 0, -183);
      c.bezierCurveTo(20, -183, 54, -119, 19, 0);
      c.closePath();
      c.fillStyle = gradient(-183, 0, dark ? '#5986aa' : '#91c8d9', glass);
      c.fill();
      c.clip();
      for (let y = -260; y < 80; y += 14) {
        if ((y + 260) % 42 === 0) line([[-37, y], [37, y + 79]], glass, 10);
        for (const d of [-1, 1]) line([[-37 * d, y], [37 * d, y + 79]], trim, 1.2);
      }
      if (dark) glow(0, -179, 27, '#78ffffb5', '#78ffff00');
    });
    skyline(dark ? '#3b3455' : '#546d80', 48, dark ? '#ffcca7a6' : '#afd3e2');
    // The London Eye, with two rims, 32 capsules and a pair of angled legs.
    at(width * (smallLandscape ? 0.865 : 0.837), -122, 1, () => {
      const light = dark ? '#ffd0df' : '#faffff';
      if (dark) glow(0, 0, 168, '#ff91d549', '#ff91d500');
      for (let i = 0; i < 32; i++) {
        const a = i * tau / 32, x = Math.cos(a), y = Math.sin(a);
        line([[0, 0], [100 * x, 100 * y]], dark ? '#ffd4ee80' : '#5c8297b3', 1.1);
        disc(109 * x, 109 * y, 4.3, dark ? '#bc507c' : '#436780');
        disc(109 * x, 109 * y, 2.6, light);
      }
      ring(0, 0, 104, dark ? '#ff93bd' : '#62899d', 5);
      ring(0, 0, 105, light, 1.7);
      ring(0, 0, 99, light, 1.2);
      line([[-60, 122], [0, 0], [39, 122]], dark ? '#322e4c' : '#476877', 9);
      line([[-60, 122], [0, 0], [39, 122]], dark ? '#f7b9c8' : '#fff', 3);
      disc(0, 0, 8, '#fff4d9');
    });
    // The river front runs from Victoria Tower to the clock tower at the bridge.
    const tower = width * (compact ? 0.145 : 0.204);
    const end = tower + 46;
    const ashlar = dark ? '#e8a955' : '#d5b17a';
    const recess = dark ? '#6c3832' : '#866446';
    const pane = dark ? '#552f30' : '#395367';
    const lead = dark ? '#233049' : '#49616a';
    const brass = dark ? '#ffe196' : '#d9a13a';
    function pinnacle(x, y, height) {
      rect(x - 2.1, y - height * 0.48, 4.2, height * 0.48, stone);
      rect(x - 2.1, y - height * 0.48, 1.6, height * 0.48, gold);
      rect(x - 3, y - height * 0.45, 6, 1.6, gold);
      poly([[x - 2.6, y - height * 0.48], [x, y - height], [x + 2.6, y - height * 0.48]], ashlar);
    }
    function lancet(x, y, span, height, colour) {
      const half = span / 2;
      poly([[x - half, y + height], [x - half, y + half], [x, y],
        [x + half, y + half], [x + half, y + height]], colour);
      rect(x - 0.6, y + half, 1.2, height - half, ashlar);
    }

    // Victoria Tower's square parapet, four corner pinnacles and flagstaff.
    at(29, 0, Math.min(1, tower / 200), () => {
      rect(-1, -235, 2, 54, slate);
      poly([[0, -235], [13, -233], [23, -235], [23, -223], [12, -221], [0, -223]], '#284771');
      line([[1, -234], [22, -224]], '#fff', 1.6);
      line([[1, -224], [22, -234]], '#fff', 1.6);
      rect(10, -233, 3, 11, '#e83946');
      rect(0, -230, 23, 3, '#e83946');
      rect(-23, -182, 48, 122, stone);
      rect(-22, -182, 38, 122, ashlar);
      for (const y of [-173, -139, -105]) {
        for (let x = -17; x <= 12; x += 9) lancet(x, y, 7, 25, recess);
        rect(-25, y + 27, 52, 4, gold);
      }
      for (const x of [-23, -15, 16, 24]) {
        rect(x - 2, -181, 4, 108, gold);
        pinnacle(x, -179, 32);
      }
      rect(-26, -182, 53, 4, gold);
      for (let x = -21; x < 22; x += 6) rect(x, -188, 3, 6, ashlar);
    });
    // The octagonal Central Tower rises above the pitched lead roofs.
    if (!compact) at(tower * 0.52, 0, 1, () => {
      rect(-13, -120, 26, 48, ashlar);
      for (let x = -10; x <= 10; x += 5) rect(x - 1, -115, 3, 18, recess);
      poly([[-15, -120], [0, -175], [15, -120]], lead);
      for (const x of [-14, -6, 6, 14]) line([[x, -120], [0, -175]], gold, 1.3);
      rect(-1, -184, 2, 13, brass);
      for (const x of [-14, 14]) pinnacle(x, -116, 25);
    });
    poly([[0, -78], [13, -96], [end - 15, -96], [end, -78]], lead);
    rect(0, -82, end, 82, dark ? gradient(-82, 0, '#ffbf60', '#864334') : ashlar);
    for (let x = 0; x < end - 10; x += 11) {
      lancet(x + 5, -74, 7, 22, pane);
      lancet(x + 5, -46, 7, 19, dark && x % 3 === 0 ? '#ffda7e' : pane);
      rect(x, -81, 1.8, 61, gold);
      rect(x + 2, -81, 1, 61, recess);
      if (x % 22 === 0) pinnacle(x, -78, 17);
    }
    for (const y of [-82, -51, -28]) {
      rect(0, y, end, 2.4, gold);
      rect(0, y + 2.4, end, 1.5, recess);
    }
    // Projecting bays split the long galleries into sections.
    const bays = Math.max(3, Math.round(end / 64));
    for (let i = 0; i <= bays; i++) {
      const x = 11 + i * (end - 22) / bays;
      rect(x - 12, -99, 24, 77, stone);
      rect(x - 11, -99, 19, 77, ashlar);
      for (const y of [-92, -69, -46]) {
        lancet(x - 5, y, 6, 18, dark && (i + y) % 3 === 0 ? '#ffe8a3' : pane);
        lancet(x + 3, y, 6, 18, dark && (i + y) % 3 === 0 ? '#ffe8a3' : pane);
        rect(x - 12, y + 19, 24, 2, gold);
      }
      rect(x - 13, -100, 26, 4, gold);
      for (const dx of [-10, 9]) {
        rect(x + dx - 1, -99, 2.6, 78, gold);
        pinnacle(x + dx, -98, 22);
      }
      pinnacle(x, -97, 12);
    }

    // Elizabeth Tower. Recessed stone panels, a shaded return and a gilded clock surround.
    at(tower, 0, towerScale, () => {
      c.scale(0.91, 1);
      const blue = dark ? '#0e274b' : '#153e62';
      rect(-25, -206, 51, 184, recess);
      rect(-25, -206, 42, 184, ashlar);
      for (let x = -20; x <= 12; x += 8) {
        rect(x - 2.5, -151, 5, 128, stone);
        rect(x - 2.5, -151, 1.3, 128, recess);
        for (let y = -147; y < -34; y += 32) lancet(x, y, 3.6, 22, shade);
      }
      for (const x of [-25, -22, 14, 17, 24]) rect(x, -208, 1.7, 186, gold);
      for (const y of [-208, -164, -157, -120, -87, -54]) {
        rect(-27, y, 55, 3, gold);
        rect(-27, y + 3, 55, 1.6, stone);
      }
      rect(-25, -204, 43, 41, blue);
      rect(18, -204, 8, 41, shade);
      c.beginPath();
      c.ellipse(22, -184, 3.5, 15.5, 0, 0, tau);
      c.fillStyle = dark ? '#ffe7a7' : '#d2c8af';
      c.fill();
      line([[21, -193], [22, -184], [24, -190]], blue, 1.3);
      for (const dx of [-1, 1]) {
        for (const dy of [-1, 1]) {
          const x = -4 + dx * 17, y = -184 + dy * 16;
          ring(x, y, 2.4, brass, 1.4);
          disc(x, y, 0.9, gold);
        }
      }
      if (dark) glow(-4, -184, 45, '#ffb632a6', '#ffb63200');
      at(-4, -184, 0.93, () => {
        c.scale(1, 0.91);
        disc(0, 0, 19, dark ? '#fffae1' : '#fffef5');
        ring(0, 0, 19.5, brass, 2.2);
        ring(0, 0, 17.8, blue, 0.9);
        ring(0, 0, 11, blue, 0.8);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = 'bold 5.8px serif';
        c.fillStyle = blue;
        for (const numeral of ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']) {
          c.fillText(numeral, 0, -14, 6.4);
          c.rotate(tau / 12);
        }
        line([[-8, -5], [0, 0], [12, -8]], blue, 2.1);
        disc(0, 0, 1.9, blue);
      });
      // Open belfry, steep copper roof, Ayrton Light and the gold finial.
      rect(-25, -228, 51, 20, stone);
      rect(-24, -228, 41, 20, ashlar);
      for (let x = -20; x <= 12; x += 8) {
        rect(x - 2.6, -226, 5.2, 15, slate);
        for (let y = -224; y < -211; y += 4) rect(x - 2.6, y, 5.2, 1, lead);
      }
      poly([[-27, -229], [-10, -257], [9, -257], [27, -229]], slate);
      poly([[-27, -229], [-10, -257], [5, -257], [17, -229]], lead);
      for (let i = 0; i <= 4; i++) line([[-26 + 10.5 * i, -230], [-10 + 3.6 * i, -257]], slate, 1.3);
      for (const x of [-24, 16, 25]) pinnacle(x, -228, 22);
      rect(-28, -230, 56, 3, brass);
      rect(-10, -270, 19, 14, slate);
      for (let x = -8; x <= 5; x += 4) rect(x, -268, 2, 10, dark ? '#fff2b8' : gold);
      rect(-12, -257, 23, 2, brass);
      poly([[-12, -270], [-2, -308], [11, -270]], slate);
      poly([[-12, -270], [-2, -308], [2, -270]], lead);
      rect(-12, -271, 23, 2, brass);
      rect(-3, -322, 2, 15, brass);
      disc(-2, -308, 2.5, brass);
    });
    // Westminster Bridge and a red double-decker.
    const bridge = dark ? '#162c3b' : '#27665f';
    for (let x = 0; x < width; x += 146) {
      c.beginPath();
      c.moveTo(x, -16);
      c.lineTo(x, 30);
      c.lineTo(x + 9, 30);
      c.bezierCurveTo(x + 9, -19, x + 137, -19, x + 137, 30);
      c.lineTo(x + 146, 30);
      c.lineTo(x + 146, -16);
      c.fillStyle = bridge;
      c.fill();
      rect(x - 14, 26, 28, 7, bridge);
      rect(x - 1.5, -49, 3, 34, bridge);
      if (dark) glow(x, -49, 16, '#ffbb53', '#ffbb5300');
      disc(x, -49, 3, dark ? '#fff3b0' : '#fff');
    }
    rect(0, -22, width, 9, bridge);
    if (!dark) rect(0, -21, width, 3, '#8dbc9b');
    bulbs(0, -19, width, 10);
    // Classic Routemaster, viewed from the open rear platform side.
    at(width * (compact ? 0.095 : 0.489), -22, compact ? 0.62 : 0.72, () => {
      const red = dark ? '#ed2635' : '#d51527', cream = '#ffedc2', tyre = '#101a29';
      const glazing = dark ? '#ffe29d' : '#20394b';
      const box = (x, y, w, h, r, fill) => {
        c.beginPath();
        c.roundRect(x, y, w, h, r);
        c.fillStyle = fill;
        c.fill();
      };
      rect(-48, -4, 95, 4, tyre);
      box(-48, -49, 91, 30, [9, 11, 2, 1], red);
      box(-35, -26, 67, 21, 2, red);
      box(30, -26, 13, 20, 3, '#b21022');
      rect(32, -25, 10, 9, tyre);
      box(36, -17, 16, 12, 3, red);
      rect(-47, -26, 89, 1.6, cream);
      rect(-43, -46, 78, 1.4, '#ff8382');
      // Black rubber window surrounds, split panes and a curved front windscreen.
      for (let i = 0; i < 7; i++) {
        const x = -44 + 12 * i;
        for (const y of [-43, -24]) {
          if (y === -24 && i === 0) continue;
          box(x, y, 10.5, 11, 1.6, tyre);
          box(x + 1, y + 1, 8.5, 9, 1, glazing);
          if (dark && (i + y) % 3 !== 0) {
            disc(x + 5, y + 7, 1.8, '#553d40');
            box(x + 2, y + 8, 6, 2.5, 1, '#553d40');
          }
          rect(x + 1, y + 3, 8.5, 1, dark ? '#97592f' : '#86a7b9');
        }
      }
      box(39, -40, 2.5, 9, 1, tyre);
      rect(-47, -25, 12, 20, tyre);
      rect(-48, -25, 2, 21, red);
      rect(-42, -24, 1.4, 20, cream);
      rect(-48, -6, 14, 2, '#c4c5c0');
      rect(-32, -31, 32, 5.5, tyre);
      c.fillStyle = '#fff';
      c.font = 'bold 4.5px sans-serif';
      c.textAlign = 'left';
      c.fillText('12  Westminster', -31, -26.8, 30);
      disc(1, -9, 3.1, cream);
      disc(1, -9, 1.8, red);
      rect(-3, -10, 8, 2, '#182e54');
      for (const x of [-22, 29]) {
        disc(x, -6.5, 7.9, '#8c1220');
        disc(x, -6.5, 6.5, tyre);
        disc(x, -6.5, 3.6, '#b7bdc0');
        disc(x, -6.5, 2.3, '#982232');
      }
      box(47, -16, 5, 10, 1, tyre);
      rect(48, -15, 1, 8, '#878992');
      if (dark) glow(49, -10, 14, '#ffe292bb', '#ffe29200');
      disc(45, -10, 2, '#fff8cf');
      rect(40, -6, 13, 2, '#c1c7c8');
    });
  }

  function paintVictoria({ c, width, depth, dark, rand, disc, poly, line, glow, gradient, rect, at, bulbs, skyline }) {
    const copper = dark ? '#287271' : '#37968a', light = dark ? '#ffeb9d' : '#a6d6d9';
    const wall = dark ? '#754a54' : '#d9c6a8', ink = dark ? '#213449' : '#374e59';
    const hills = dark ? ['#855c7d', '#483f63'] : ['#93b7bf', '#4d8289'];
    const parliamentX = width - Math.max(206, Math.min(width * 0.22, 252));
    const empressX = Math.max(154, Math.min(width * 0.17, 226));
    const orbX = width * 0.415;
    glow(orbX, -107, 158, dark ? '#97cdff9c' : '#ffdd7eaa', dark ? '#97cdff00' : '#ffdd7e00');
    disc(orbX, -107, 32, dark ? '#f4f9ff' : '#fff9ce');
    for (let j = 0; j < 2; j++) {
      const ridge = [[0, 0]];
      for (let i = 0; i <= 160; i++) {
        const t = i / 160;
        ridge.push([t * width, -64 + 24 * j + 16 * Math.sin(t * 22 + j) + 6 * Math.sin(t * 39) + rand() * 6]);
      }
      poly([...ridge, [width, 0]], hills[j]);
    }
    skyline(dark ? '#42394c' : '#46727a', 37, dark ? '#ffe19c' : '#a7d3d6');
    function windows(x, y, count, pitch) {
      for (let i = 0; i < count; i++) {
        const px = x + i * pitch;
        disc(px, y, 3.4, ink);
        rect(px - 3.4, y, 6.8, 12, ink);
        rect(px - 2, y + 1, 4, 10, rand() > 0.18 ? light : (dark ? '#bf7859' : '#6597ab'));
      }
    }
    function dome() {
      rect(-31, -30, 62, 30, wall);
      windows(-25, -25, 6, 10);
      c.beginPath();
      c.arc(0, -31, 32, Math.PI, tau);
      c.fillStyle = copper;
      c.fill();
      for (let i = -2; i <= 2; i++) {
        c.beginPath();
        c.moveTo(0, -63);
        c.quadraticCurveTo(i * 14, -58, i * 14, -31);
        c.strokeStyle = '#9bd0a4';
        c.lineWidth = 2;
        c.stroke();
      }
      rect(-5, -74, 10, 12, copper);
      disc(0, -75, 5, copper);
      rect(-1.5, -87, 3, 10, light);
      disc(0, -88, 2.6, light);
      bulbs(-33, -31, 66, 4);
      bulbs(-33, -9, 66, 4);
    }
    // The illuminated BC Parliament Buildings and verdigris domes.
    at(parliamentX, 0, 1, () => {
      rect(-199, -63, 398, 63, wall);
      rect(-199, -70, 398, 8, copper);
      windows(-192, -51, 32, 12);
      windows(-192, -29, 32, 12);
      bulbs(-198, -62, 396);
      bulbs(-198, -34, 396);
      for (const x of [-172, -80, 80, 172]) {
        rect(x - 19, -82, 38, 82, dark ? '#965956' : '#bca78b');
        windows(x - 11, -60, 3, 11);
        windows(x - 11, -34, 3, 11);
        at(x, -80, 0.62, dome);
        bulbs(x - 19, -75, 38, 4);
      }
      rect(-49, -105, 98, 105, wall);
      at(0, -108, 1.23, dome);
      // BC flag above the central dome, on a staff matching the Empress.
      rect(-1, -247, 2, 31, ink);
      at(1, -247, 1, () => {
        const blue = '#174993', white = '#fff9eb', red = '#d72c43', gold = '#ffca34';
        c.beginPath();
        c.rect(0, 0, 23, 14);
        c.clip();
        rect(0, 0, 23, 14, blue);
        for (const colour of [white, red]) {
          const outer = colour === white;
          const cross = outer ? 3 : 1.6;
          line([[0, 0], [23, 6]], colour, outer ? 1.7 : 0.7);
          line([[0, 6], [23, 0]], colour, outer ? 1.7 : 0.7);
          rect(11.5 - cross / 2, 0, cross, 6, colour);
          rect(0, 3 - cross / 2, 23, cross, colour);
        }
        poly([[10, 2], [11, 3], [11.5, 1.5], [12, 3], [13, 2], [12.5, 4], [10.5, 4]], gold);
        for (const y of [6.8, 9.1, 11.4]) {
          line([[0, y], [3, y + 0.6], [7, y - 0.3], [16, y - 0.3], [20, y + 0.6], [23, y]], white, 1.1);
        }
        poly([[2, 14], [6, 12], [4, 10], [9, 11], [8, 8], [11.5, 10], [15, 8],
          [14, 11], [19, 10], [17, 12], [21, 14]], gold);
        c.beginPath();
        c.arc(11.5, 14, 4.5, Math.PI, tau);
        c.fillStyle = gold;
        c.fill();
      });
      windows(-38, -94, 7, 12.5);
      poly([[-57, -63], [0, -85], [57, -63]], ink);
      line([[-57, -63], [0, -85], [57, -63]], dark ? light : '#ffeed3', 2.5);
      for (const x of [-40, -20, 0, 20, 40]) {
        disc(x, -44, 7.5, ink);
        rect(x - 7.5, -44, 15, 26, ink);
        rect(x - 4, -46, 8, 22, light);
      }
      for (let i = 0; i < 5; i++) rect(-48 - i * 3, -21 + i * 3, 96 + i * 6, 2, '#cf9a77');
      bulbs(-50, -65, 100, 4);
      bulbs(-50, -105, 100, 4);
    });
    // Steep château roofs of the Empress on the opposite side of the harbour.
    at(empressX, 0, 1, () => {
      rect(-134, -101, 284, 101, dark ? '#ad6656' : '#cc825a');
      poly([[-145, -100], [-115, -144], [130, -144], [159, -100]], ink);
      for (let i = 0; i < 5; i++) windows(-124, -92 + i * 18, 19, 14);
      for (let x = -112; x < 132; x += 28) {
        poly([[x - 8, -100], [x, -126], [x + 8, -100]], '#c59272');
        rect(x - 3, -114, 6, 9, light);
      }
      for (const x of [-106, -16, 75, 116]) {
        const roof = x === -16 ? -200 : -162;
        rect(x - 17, -117, 34, 117, dark ? '#834a4b' : '#b76648');
        poly([[x - 21, -117], [x, roof], [x + 21, -117]], ink);
        line([[x - 21, -117], [x, roof], [x, roof - 9]], '#537674', 2);
        for (let i = 0; i < 5; i++) windows(x - 8, -106 + i * 19, 2, 16);
      }
      rect(-17, -231, 2, 32, ink);
      rect(-15, -231, 23, 12, '#d72c43');
      rect(-9, -231, 11, 12, '#fff6d7');
      // Deep notches and a short stem keep the maple leaf legible at flag scale.
      at(-3.5, -225, 1, () => {
        poly([[0, -5.2], [1.1, -3], [2, -3.6], [1.5, -0.6],
          [3.4, -2.3], [3.6, -1.3], [4.9, -1.5], [4.3, 0], [5, 0.4],
          [2.5, 2.2], [2.9, 3.2], [0.5, 2.8], [0.5, 5], [-0.5, 5],
          [-0.5, 2.8], [-2.9, 3.2], [-2.5, 2.2], [-5, 0.4], [-4.3, 0],
          [-4.9, -1.5], [-3.6, -1.3], [-3.4, -2.3], [-1.5, -0.6],
          [-2, -3.6], [-1.1, -3]], '#d72c43');
      });
    });
    for (let x = 0; x < width; x += 8) {
      const height = Math.abs(x - parliamentX) < 65 ? 0 : rand() * 22;
      disc(x, -9 - height / 2, 8 + height / 2, dark ? ink : '#245e51');
    }
    rect(0, -9, width, 12, ink);
    bulbs(0, -7, width, 12);
    for (let i = 0; i < 140; i++) {
      const y = rand() * depth;
      rect(parliamentX + (rand() - 0.5) * 330, y, 2 + rand() * 18, 1.5, dark ? '#ffdd8577' : '#dbffff80');
    }
    // A little green harbour ferry with a rounded cabin and a trailing wake.
    at(width * 0.56, Math.min(88, depth * 0.54), 1, () => {
      for (let i = 0; i < 24; i++) rect(-45 - rand() * 110, rand() * 13, rand() * 42, 1.7, '#ffe5c191');
      poly([[-50, -15], [54, -15], [36, 4], [-38, 4]], '#073a38');
      rect(-47, -14, 94, 4, '#ffeb9d');
      rect(-34, -40, 66, 25, '#fff2bf');
      for (let x = -30; x < 29; x += 12) rect(x, -37, 10, 17, '#24475a');
      poly([[-40, -39], [-28, -49], [25, -49], [39, -39]], '#09614b');
      rect(-9, -54, 14, 5, '#edb455');
      line([[32, -18], [46, -31]], ink, 1.5);
      rect(45, -31, 11, 7, '#e53337');
    });
  }

  function paintVancouver({ smallLandscape, width, depth, compact, dark, rand, disc, poly, line, glow, gradient, rect, at, skyline }, fireworks) {
    const skyLight = dark ? '#e6f9ff' : '#fff9d4';
    const glass = dark ? '#163956' : '#457c9b';
    const ink = dark ? '#071f37' : '#1c465e';
    const snow = dark ? '#b2d6ef' : '#fff';
    const light = dark ? '#ffdd91' : '#dbf7ff';
    if (!fireworks) {
      const sunX = width * 0.84;
      glow(sunX, -280, 125, '#fff6bd99', '#fff6bd00');
      disc(sunX, -280, 31, skyLight);
    }
    // Snow line, shaded facets and foothills of the North Shore mountains.
    const peaks = [[-0.06, 192], [0.07, 268], [0.19, 151], [0.29, 221], [0.35, 179],
      [0.46, 245], [0.49, 229], [0.52, 250], [0.62, 146], [0.75, 208],
      [0.81, 162], [0.9, 214], [0.94, 193], [1.02, 270]];
    const ridge = peaks.map(([x, y]) => {
      // The centre of the range drops behind the search buttons.
      const valley = Math.max(0, 1 - Math.abs(x - 0.5) * 4);
      return [x * width, -y + valley * 109];
    });
    const outline = [[0, 0]];
    for (let i = 1; i < ridge.length; i++) {
      const [x, y] = ridge[i - 1], [end, top] = ridge[i];
      for (let j = 0; j < 14; j++) {
        outline.push([x + (end - x) * j / 14, y + (top - y) * j / 14 + 8 * rand()]);
      }
    }
    poly([...outline, [width, 0]], gradient(-277, -30, dark ? '#2d5278' : '#5d91b5', dark ? '#668baa' : '#bed4d6'));
    for (let i = 1; i < ridge.length - 1; i++) {
      const [x, y] = ridge[i], [lx, ly] = ridge[i - 1], [rx, ry] = ridge[i + 1];
      if (ly < y || ry < y) continue;
      poly([[x, y], [x - 14, y + 48], [x + 8, y + 78], [x - 37, -70],
        [lx, -64], [lx, ly]], dark ? '#284665' : '#457597');
      const span = Math.min((rx - x) * 0.7, 56, (rx - x) * 43 / (ry - y));
      poly([[x, y], [x + span, y + (ry - y) * span / (rx - x) + 4], [x + span * 0.52, y + 23],
        [x + 16, y + 39], [x + 3, y + 20], [x - 15, y + 51], [x - 12, y + 24],
        [x - 30, y + 40], [x - 21, y + 20], [lx + (x - lx) * 0.6, y + (ly - y) * 0.4]], snow);
    }
    skyline(dark ? '#20435e' : '#6393a8', 105, '#bcdbef8f');
    // Glass towers, staggered to leave a gap around the Lookout.
    for (let x = 0; x < width;) {
      const span = 18 + rand() * 33;
      const height = 35 + rand() * (x > width * 0.39 ? 60 : 115);
      rect(x, -height, span, height, glass);
      rect(x + span * 0.69, -height, span * 0.31, height, ink);
      rect(x + 4, -height - 5, span * 0.7, 5, ink);
      for (let y = -height + 4; y < -2; y += 7) {
        const lit = rand() > 0.73;
        rect(x, y, span * 0.68, 2, dark && lit ? light : '#b3dee690');
      }
      x += span + 2;
    }
    // Harbour Centre: the Lookout rises from the office block's exposed lift core.
    at(width * (smallLandscape ? 0.132 : 0.164), 0, 1, () => {
      const concrete = dark ? '#637f98' : '#eee4cf';
      const shadow = dark ? '#254158' : '#a4adad';
      const windows = dark ? '#09273d' : '#234f69';
      const rim = dark ? '#f6d3a1' : '#fff7e6';

      // Closely spaced ribbon windows wrap around the stepped office frontage.
      rect(-59, -154, 89, 154, shadow);
      rect(-39, -154, 69, 154, concrete);
      rect(-52, -161, 66, 7, shadow);
      rect(-37, -161, 51, 7, concrete);
      for (let floor = 0; floor < 25; floor++) {
        const y = -149 + floor * 6;
        rect(-59, y, 20, 3.6, ink);
        rect(-39, y, 69, 3.6, windows);
        if (dark) {
          for (let i = 0; i < 10; i++) {
            if ((floor * 7 + i * 13) % 17 < 5) rect(-37 + i * 6.5, y, 5, 3, light);
          }
        }
      }
      rect(-42, -154, 4, 154, shadow);
      rect(-38, -154, 3, 154, concrete);
      rect(27, -154, 3, 154, concrete);

      // Concrete flanks and the twin blue glass elevator tracks.
      rect(-17, -193, 35, 193, shadow);
      rect(-11, -193, 29, 193, concrete);
      rect(-5, -193, 13, 193, windows);
      rect(-4, -193, 4, 193, glass);
      rect(3, -193, 3, 193, dark ? '#4b89ab' : '#76b5d2');
      rect(13, -193, 2, 193, shadow);

      // Two shallow glazed drums, with a flat roof and a recessed lower tier.
      poly([[-27, -190], [27, -190], [17, -183], [-17, -183]], shadow);
      for (const [y, radius] of [[-202, 30], [-216, 36]]) {
        poly([[-radius, y], [radius, y], [radius - 3, y + 12], [3 - radius, y + 12]], windows);
        for (let x = -radius + 4; x < radius - 3; x += 5) {
          rect(x, y + 2, dark ? 3.5 : 1.2, 8, dark ? light : '#82a9b7');
        }
        rect(-radius, y + 10, radius * 2, 3, rim);
        rect(-radius - 1, y - 1, radius * 2 + 2, 3, concrete);
      }
      rect(-38, -218, 76, 3, rim);
      rect(-23, -223, 46, 5, shadow);
      rect(-14, -227, 28, 5, concrete);

      // Rooftop aerials and the lattice communications mast.
      for (const [x, top] of [[-20, -235], [-11, -241], [12, -238], [20, -232]]) {
        rect(x, top, 1.6, -222 - top, ink);
      }
      line([[-5, -226], [-2, -254], [2, -254], [5, -226]], ink, 2);
      line([[-4, -227], [3, -235], [-3, -243], [2, -252]], ink, 1.5);
      rect(-1, -271, 2, 17, ink);
      disc(0, -271, 2.2, '#f55751');
    });
    // The Marine Building's stepped Art Deco crown and terracotta piers.
    at(width * (smallLandscape ? 0.768 : compact ? 0.726 : 0.277), 0, 1, () => {
      const brick = dark ? '#874c48' : '#b56c50', trim = dark ? '#ffcf82' : '#ffe2ac';
      for (const [span, height] of [[39, 89], [29, 138], [20, 158], [11, 171]]) {
        rect(-span, -height, 2 * span, height, brick);
        rect(-span, -height, span * 2, 5, trim);
        for (const dir of [-1, 1]) {
          const x = dir * (span - 5);
          rect(x - 5, -height - 3, 2, height, trim);
          rect(x + 3, -height - 3, 2, height, trim);
          for (let y = -height + 9; y < 0; y += 7) {
            rect(x - 2, y, 4, 4, dark && (y + dir) % 3 ? light : ink);
          }
        }
      }
      poly([[-10, -171], [0, -180], [10, -171]], trim);
      line([[-8, -157], [0, -146], [8, -157]], trim, 2);
      rect(-1, -145, 2, 145, trim);
    });
    skyline(ink, 44, light);
    const sailsSize = Math.min(1, width / (smallLandscape ? 2180 : compact ? 1810 : 1110));
    const sailsX = width - Math.min(width * (smallLandscape ? 0.103 : compact ? 0.123 : 0.19), 260);
    const left = width * 0.277 + 44, right = sailsX - 196 * sailsSize;
    const size = compact ? 0.86 : Math.min(1.1, (right - left) / 270);

    // BC Place: a shallow retractable roof suspended from a ring of leaning masts.
    at(smallLandscape ? width * 0.21 : compact ? width * 0.26 : (left + right) / 2, 0, size, () => {
      const cable = dark ? '#bddfff' : '#ffffff';
      rect(-93, -48, 186, 48, ink);
      for (let i = -9; i <= 9; i++) {
        const x = i * 10;
        rect(x - 4, -21, 8, 15, glass);
        rect(x - 4, -18, 8, 3, dark ? '#a8ddff' : light);
        // Whitecaps match-night colours.
        const led = Math.abs(i) < 3 ? '#ffffff' : '#087cff';
        const top = -60 + i * i * 0.11;
        poly([[x - 6, top], [x + 6, top], [x + 4, -24], [x - 4, -24]], dark ? led : '#d6ebf0');
        line([[x - 5, top], [x + 4, -24]], dark ? '#ffffff70' : '#83a9bf', 1.4);
      }
      poly([[-97, -51], [-65, -67], [0, -72], [65, -67], [97, -51], [0, -56]], snow);
      for (let i = -6; i <= 6; i++) {
        const x = i * 16, y = -113 + i * i * 0.38;
        line([[x * 0.55, -67], [x, y], [x * 1.05, -49]], cable, 1.2);
        line([[x, y], [x * 0.92, -43]], snow, 3);
        disc(x, y, 1.8, dark ? '#ffffff' : snow);
      }
      line([[-99, -51], [0, -59], [99, -51]], cable, 4);
      rect(-94, -26, 188, 4, snow);
    });

    // Canada Place's five fabric sails and the promenade beneath them.
    at(sailsX, 0, sailsSize, () => {
      rect(-192, -39, 384, 39, glass);
      for (let x = -184; x < 188; x += 12) rect(x, -30, 8, 15, light);
      for (let i = 0; i < 5; i++) {
        const x = -194 + i * 73, y = -144 + i * 5;
        line([[x + 60, y - 8], [x + 60, -36]], snow, 2);
        poly([[x, -37], [x + 36, -80], [x + 60, y], [x + 96, -37]], dark ? '#669bc8' : '#88b4cf');
        poly([[x, -37], [x + 36, -80], [x + 60, y], [x + 50, -59], [x + 39, -37]], snow);
        line([[x + 60, y], [x + 96, -37]], snow, 2);
      }
      rect(-196, -40, 396, 5, snow);
      rect(-199, -11, 402, 6, snow);
    });
    rect(0, -5, width, 8, ink);
    // A floatplane taxiing in Coal Harbour.
    at(width * 0.34, depth * 0.52, 1, () => {
      for (let i = 0; i < 28; i++) rect(32 + rand() * 116, rand() * 9, 32 * rand(), 2, '#e8fcff99');
      line([[-19, -21], [-11, -3], [14, -21], [21, -4]], ink, 3);
      poly([[-40, -7], [41, -7], [35, -1], [-31, -1]], snow);
      poly([[-49, -28], [-31, -32], [-18, -43], [19, -41], [59, -32],
        [68, -54], [76, -54], [73, -26], [10, -15], [-45, -17]], snow);
      poly([[-46, -22], [74, -32], [73, -26], [10, -15], [-45, -17]], '#ba3542');
      rect(-18, -39, 14, 10, ink);
      rect(-1, -39, 11, 10, ink);
      rect(13, -38, 10, 9, ink);
      rect(-29, -46, 66, 6, ink);
      rect(67, -53, 9, 18, '#ba3542');
      line([[-49, -24], [-55, -24]], ink, 4);
      line([[-56, -45], [-54, -6]], ink, 2);
    });
  }

  // Tofino beach at low tide. Use the same coastline and wave shapes in both palettes.
  function paintTofino({ c, w, h, preview, dark, waterEdge, rand, disc, poly, line, glow, gradient }) {
    const sea = h * (preview ? 0.68 : 0.785);
    const depth = h - sea;
    const size = Math.min(w * 0.48, h * (preview ? 0.65 : 0.39));
    const ink = dark ? '#041928' : '#143b40';
    const sunX = w * (h < 490 && !preview ? 0.74 : 0.605);
    const sunY = sea - size * 0.206;
    const radius = size * 0.102;
    glow(sunX, sunY, 5 * radius, dark ? '#abf8ff9e' : '#ffe892f5', dark ? '#abf8ff00' : '#ffe89200');
    disc(sunX, sunY, radius, dark ? '#e6ffff' : '#fffad5');
    for (let i = 0; i < 24; i++) {
      const x = w * rand(), y = sea - size * (0.09 + rand() * 0.58);
      const length = size * (0.2 + rand() * 0.87);
      poly([[x - length, y], [x, y - size * 0.021], [x + length, y], [x + length * 0.15, y + 2]],
        dark ? '#c0faff12' : '#fff6dc52');
    }

    // Gulls above the distant shore.
    for (const [t, altitude, span] of [[0.266, 0.39, 0.042], [0.318, 0.45, 0.029], [0.35, 0.37, 0.023]]) {
      const x = w * t, y = sea - size * altitude, r = size * span;
      c.beginPath();
      c.moveTo(x - r, y - r * 0.28);
      c.quadraticCurveTo(x - r * 0.3, y - r * 0.27, x, y + r * 0.21);
      c.quadraticCurveTo(x + r * 0.35, y - r * 0.47, x + r, y - r * 0.51);
      c.strokeStyle = ink;
      c.lineWidth = Math.max(1, r * 0.15);
      c.stroke();
    }

    // Thin bands of mist separate the distant headlands.
    for (let j = 0; j < 2; j++) {
      const points = [[0, sea]];
      for (let i = 0; i <= 160; i++) {
        const t = i / 160;
        const slope = Math.max(0, Math.abs(t - 0.58) - 0.11);
        const height = slope * (0.74 - j * 0.25 + 0.14 * Math.cos(22 * t + j) + 0.06 * rand());
        points.push([w * t, sea - size * height]);
      }
      poly([...points, [w, sea]], dark ? ['#32607a', '#1b4259'][j] : ['#b0938c', '#718387'][j]);
    }
    c.fillStyle = gradient(sea - size * 0.09, sea, '#f6d5bd00', dark ? '#acdfef50' : '#ffe6cfbf');
    c.fillRect(0, sea - size * 0.09, w, size * 0.09);

    // Wet sand, a bright path across the shallows and three curling breakers.
    c.fillStyle = gradient(sea, h, dark ? '#468099' : '#ffca9d', waterEdge());
    c.fillRect(0, sea, w, depth);
    for (let j = 3; j > 0; j--) {
      const edge = [];
      for (let i = 0; i <= 260; i++) {
        const t = i / 260;
        const curve = 0.047 * Math.sin(t * 8 + j) + 0.016 * Math.sin(t * 21 - j);
        const swell = Math.min(depth, w * 0.19);
        const y = sea + depth * j * 0.152 + swell * (j * curve + 0.013 * rand());
        edge.push([t * w, y]);
      }
      const water = gradient(sea + (j - 1) * depth * 0.13, sea + j * depth * 0.175,
        dark ? '#123957' : '#3e7481', dark ? '#12637b' : '#87c6be');
      poly([[0, sea], ...edge, [w, sea]], water);
      line(edge, dark ? '#22bcca' : '#bde4dd', 1 + size * j * 0.006);
      line(edge, dark ? '#a6ffef' : '#fff9e7', 1 + size * j * 0.002);
      for (let i = 0; i < 160; i++) {
        const [x, y] = edge[Math.floor(rand() * edge.length)];
        disc(x, y + size * (rand() - 0.5) * 0.034, rand() * 1.6, dark ? '#47fff1be' : '#fffcefbb');
      }
    }
    for (let i = 0; i < 460; i++) {
      const t = rand(), x = i < 220 ? w * rand() : sunX + (rand() - 0.5) * radius * (1.75 + t * 2);
      c.fillStyle = i < 220 ? '#ffffff30' : (dark ? '#bbffff72' : '#fff1b9a8');
      c.fillRect(x, sea + t * depth, size * (rand() * 0.07 + 0.01), 0.55 + rand());
    }

    // Irregular, wind-swept spruce silhouettes on the rock outcrops.
    function spruce(x, y, height, colour) {
      const lean = 0.025 + rand() * 0.095;
      const trunk = t => [x + height * t * lean, y - height * t];
      line([trunk(0), trunk(0.86)], colour, Math.max(0.8, height * 0.023));
      const [tx, ty] = trunk(0.83);
      poly([trunk(1.035), [tx - height * 0.023, ty], [tx + height * 0.035, ty]], colour);
      for (let i = 0; i < 16; i++) {
        const t = 0.99 - i * 0.048;
        const [bx, by] = trunk(t);
        const spread = (1.08 - t) * height * (0.09 + rand() * 0.2);
        for (const dx of [-spread * 0.72, spread]) {
          poly([[bx, by], [bx + dx, by + height * (0.04 + rand() * 0.06)],
            [bx + dx * 0.56, by + height * 0.085], trunk(t - 0.17)], colour);
        }
      }
    }
    function islet(x, y, span, height, trees, colour) {
      const base = [[x - span, y]];
      for (let i = 1; i < 48; i++) {
        const t = i / 24 - 1;
        const px = x + span * t;
        const py = y - height * (1 - Math.abs(t) ** 1.55) * (0.78 + rand() * 0.22);
        base.push([px, py]);
        if (trees && Math.abs(t) < 0.72 && i % 2 === 0) {
          spruce(px, py + height * 0.19, height * (0.47 + rand() * 1.55) * (1 - Math.abs(t)), colour);
        }
      }
      poly([...base, [x + span, y]], colour);
    }
    const far = dark ? '#102e43' : '#375c60';
    islet(w * 0.88, sea + depth * 0.04, w * 0.146, size * 0.145, true, far);
    islet(w * 0.708, sea + depth * 0.068, w * 0.037, size * 0.044, false, far);
    islet(w * 0.365, sea + depth * 0.087, w * 0.066, size * 0.08, true, far);
    islet(w * 0.46, sea + depth * 0.095, w * 0.028, size * 0.036, false, far);
    islet(0, sea + depth * 0.236, w * 0.28, size * 0.232, false, ink);
    for (let i = 0; i < 33; i++) {
      const t = i / 33;
      spruce(t * w * 0.216, sea + depth * 0.16, size * (0.25 + rand() * 0.76) * (1 - t * 0.75), ink);
    }
    islet(w * 0.22, sea + depth * 0.26, w * 0.081, size * 0.064, false, ink);

    // Surfer carrying a board and a faint reflection on the wet beach.
    function surfer() {
      disc(0, -42, 4, ink);
      line([[-6, 0], [0, -20], [5, -10], [9, 0]], ink, 3.6);
      poly([[-4, -38], [4, -38], [6, -33], [3, -17], [-4, -17], [-6, -33]], ink);
      line([[-4, -36], [-9, -28], [-10, -20]], ink, 2.8);
      c.beginPath();
      c.ellipse(6, -24, 27, 4.5, -0.18, 0, tau);
      c.fillStyle = dark ? '#6ac5cd' : '#d35637';
      c.fill();
      line([[4, -36], [7, -28], [4, -21]], ink, 3);
    }
    c.save();
    if (dark) glow(w * 0.752, sea + depth * 0.7, size * 0.33, '#8adadf57', '#8adadf00');
    c.translate(w * 0.752, sea + depth * 0.756);
    c.scale(size / 295, size / 295);
    c.lineCap = 'round';
    surfer();
    c.scale(1, -0.82);
    c.globalAlpha = 0.31;
    surfer();
    c.restore();
  }

  // A striped light and keeper’s cottage on the outer headland.
  function paintLighthouse({ c, w, h, horizon, unit, dark, rand, disc, poly, line, glow,
    citySky, water, reflection }) {
    const x = w * 0.83, y = horizon + unit * 0.04;
    const sun = w * 0.165, altitude = horizon - 0.39 * unit;
    citySky();
    glow(sun, altitude, unit * 0.61, dark ? '#acd8ff73' : '#ffe696ce', dark ? '#acd8ff00' : '#ffe69600');
    disc(sun, altitude, unit * 0.105, dark ? '#ecf8ff' : '#fffdf1');
    // Offshore ridges disappear into the haze towards the open channel.
    for (let j = 0; j < 3; j++) {
      const ridge = [[0, horizon]];
      const span = w * (0.75 - j * 0.2);
      for (let i = 0; i <= 110; i++) {
        const t = i / 110;
        const height = (1 - t) * (0.23 - j * 0.053 + 0.053 * Math.sin(17*t + j)
          + 0.027 * Math.sin(37*t + j*5) + 0.024 * rand());
        ridge.push([t * span, horizon - height * unit]);
      }
      poly(ridge, (dark ? ['#315579','#223f62','#122d4b'] : ['#abcacd','#729fa9','#487384'])[j]);
    }
    water(dark ? '#235177' : '#51b9cb');
    reflection(sun, unit * 0.41, dark ? '#addfff8c' : '#fff8c6bd', 135);
    reflection(x, unit * 0.31, dark ? '#ffd98368' : '#15394a42', 90);

    // Draw the cliffs and buildings in the same coordinate system at every size.
    c.save();
    c.translate(x, y);
    c.scale(unit / 200, unit / 200);
    const right = (w - x) * 200 / unit + 2;
    const ink = dark ? '#050e21' : '#20374a', roof = dark ? '#7e2837' : '#c83235';
    const ivory = dark ? '#a8c9e2' : '#fff9e9', shade = dark ? '#466080' : '#aec7d3';
    const pane = dark ? '#ffdc89' : ink;
    if (dark) {
      const beam = c.createLinearGradient(0, 0, -310, 0);
      beam.addColorStop(0, '#fff6c3c9');
      beam.addColorStop(1, '#fff6c300');
      poly([[0,-127],[-310,-147],[-310,-63],[0,-118]], beam);
    }
    const rocks = [[-118,23],[-102,14],[-88,15],[-82,6],[-66,3],[-59,-10],
      [-42,-14],[-18,-27],[18,-26],[51,-18],[right,-31],[right,31],[64,34],
      [35,28],[24,30],[-9,22],[-38,26],[-75,21]];
    poly(rocks, ink);
    poly([[-87,14],[-67,3],[-58,-10],[-17,-25],[-35,-2],[-56,4],[-61,12]], dark ? '#254064' : '#68808a');
    poly([[-40,17],[-13,-25],[16,-24],[2,-10],[-19,-6]], dark ? '#182d4c' : '#405665');
    poly([[-67,0],[-58,-12],[-19,-28],[22,-28],[53,-21],[right,-35],[right,-18],[55,-8],
      [15,-19],[-16,-19]], dark ? '#123345' : '#749449');
    for (const [px,py] of [[-117,24],[-61,27],[-24,22],[36,34]]) {
      line([[px-15,py],[px,py-1],[px+13,py+1],[px+39,py+1]], dark ? '#9bc8e58c' : '#e1ffffc9', 1.5);
    }
    // Keeper’s house.
    c.fillStyle = shade;
    c.fillRect(13,-43,47,18);
    poly([[12,-25],[12,-43],[25,-55],[38,-43],[38,-25]], ivory);
    poly([[24,-55],[49,-55],[63,-42],[37,-42]], roof);
    line([[10,-42],[24,-55],[38,-42]], ink, 2);
    c.fillStyle = pane;
    for (const dx of [20,30,43,52]) c.fillRect(dx,-39,4,7);

    // Taper the two red bands with the tower and shade its seaward face.
    poly([[-18,-24],[-11,-108],[11,-108],[18,-24]], ivory);
    for (const top of [-91,-57]) {
      const a = 11 + (top + 108) / 12, b = a + 1.5;
      poly([[-a,top],[a,top],[b,top+18],[-b,top+18]], roof);
    }
    poly([[2,-108],[11,-108],[18,-24],[1,-24],[6,-46],[6,-85]], '#00153455');
    c.fillStyle = ink;
    c.fillRect(-7,-39,10,15);
    c.fillRect(-19,-27,38,4);
    c.fillRect(-17,-112,34,5);
    c.fillRect(-10,-132,20,20);
    c.fillStyle = pane;
    c.fillRect(-5,-68,4,8);
    c.fillRect(-5,-101,4,7);
    c.fillStyle = dark ? '#fff2b0' : '#91d7ea';
    c.fillRect(-8,-130,16,15);
    for (const dx of [-16,-11,-5,5,11,16]) {
      line([[dx,-111],[dx,Math.abs(dx) === 5 ? -132 : -119]], ink, 1.3);
    }
    line([[-17,-119],[17,-119]], ink, 1.4);
    poly([[-14,-131],[-7,-139],[0,-142],[7,-139],[14,-131]], roof);
    line([[0,-141],[0,-150]], ink, 1.5);
    disc(0,-143,2.3,ink);
    if (dark) {
      glow(-2,-123,34,'#ffbe42ea','#ffbe4200');
      disc(-2,-123,5,'#fffce2');
    }
    c.restore();
    if (!dark) {
      for (const [dx,dy,size] of [[0.28,0.49,0.057],[0.34,0.58,0.04],[0.38,0.44,0.032]]) {
        const bx = dx*w, by = horizon - dy*unit, r = size*unit;
        c.beginPath();
        c.moveTo(bx-r,by-r*0.24);
        c.quadraticCurveTo(bx-r*0.4,by-r*0.37,bx,by+r*0.16);
        c.quadraticCurveTo(bx+r*0.3,by-r*0.42,bx+r,by-r*0.4);
        c.strokeStyle = ink;
        c.lineWidth = Math.max(1, r*0.13);
        c.stroke();
      }
    }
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
    const glow = (x, y, r, col, edge = 'transparent') => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, col);
      g.addColorStop(1, edge);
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
    // Keep the horizon below the controls and the skyline low in the centre.
    const dark = root.classList.contains('dark-mode');
    const horizon = h * (preview ? 0.71 : 0.81);
    const unit = Math.min(w * 0.38, h * (preview ? 0.55 : 0.36));
    function gradient(y, bottom, from, to) {
      const g = c.createLinearGradient(0, y, 0, bottom);
      g.addColorStop(0, from);
      g.addColorStop(1, to);
      return g;
    }
    function line(points, colour, width = 1) {
      c.beginPath();
      for (const p of points) c.lineTo(...p);
      c.strokeStyle = colour;
      c.lineWidth = width;
      c.stroke();
    }
    function stars() {
      for (let i = 0; i < Math.min(w * h / 2200, 1200); i++) {
        const x = rand() * w, y = rand() * horizon * 0.84;
        if (rand() < 0.025) star(x, y, 3, '#fffada');
        else disc(x, y, 0.35 + rand() ** 4, '#fffaff91');
      }
    }
    // Sky details must not move the seeded buildings when the mode changes.
    function citySky() {
      const skylineSeed = seed;
      if (dark) {
        stars();
      } else {
        for (let i = 0; i < 12; i++) {
          const x = w * (i % 2 ? 1 - rand() * 0.32 : rand() * 0.32);
          const y = horizon - unit * (0.59 + rand() * 0.74);
          const span = unit * (0.1 + rand() * 0.28);
          c.beginPath();
          c.moveTo(x - span, y);
          c.quadraticCurveTo(x - span * 0.7, y - span * 0.13, x - span * 0.42, y - span * 0.09);
          c.bezierCurveTo(x - span * 0.12, y - span * 0.37, x + span * 0.24, y - span * 0.25, x + span * 0.32, y - span * 0.11);
          c.quadraticCurveTo(x + span * 0.6, y - span * 0.15, x + span, y);
          c.fillStyle = gradient(y - span * 0.24, y, '#ffffffbf', '#ffffff38');
          c.fill();
        }
      }
      seed = skylineSeed;
    }
    const waterEdge = () => getComputedStyle(canvas).getPropertyValue('--water-edge').trim();
    function water(top, bottom = waterEdge()) {
      c.fillStyle = gradient(horizon, h, top, bottom);
      c.fillRect(0, horizon, w, h - horizon);
      for (let i = 0; i < w * 0.55; i++) {
        const t = rand();
        c.fillStyle = rand() < 0.5 ? '#ffffff21' : '#061f4224';
        c.fillRect(w * rand(), horizon + t * (h - horizon), unit * rand() * 0.18, 0.5 + t);
      }
    }
    function reflection(x, width, colour, count) {
      c.fillStyle = colour;
      for (let i = 0; i < count; i++) {
        const t = rand(), span = width * (0.5 + t);
        c.fillRect(x + (rand() - 0.7) * span, horizon + (h - horizon) * t,
          span * (0.1 + rand() * 0.35), 0.6 + rand() * 1.7);
      }
    }
    if (kind.startsWith('holiday-')) {
      const tools = { c, w, h, horizon, preview, dark, rand, disc, poly, line, glow, fireworks: true,
        gradient, citySky, water, reflection };
      return window.paintHomeHoliday(kind.slice(8), { ...tools, star, tickerBottom,
        waterfront: city => paintWaterfront(city, tools) });
    }
    if (kind === 'tofino') {
      if (dark) {
        const coastSeed = seed;
        stars();
        seed = coastSeed;
      }
      return paintTofino({ c, w, h, preview, dark, waterEdge, rand, disc, poly, line, glow, gradient });
    }
    if (kind.startsWith('city-') || ['london', 'victoria', 'vancouver', 'melbourne'].includes(kind)) {
      return paintWaterfront(kind, { c, w, h, horizon, preview, dark, rand, disc, poly, line, glow,
        gradient, citySky, water, reflection });
    }
    if (kind === 'lighthouse') {
      return paintLighthouse({ c, w, h, horizon, unit, dark, rand, disc, poly, line, glow,
        citySky, water, reflection });
    }
    if (kind === 'pacific') {
      const x = w * 0.75, y = horizon - unit * 0.22;
      glow(x, y, unit * 0.87, '#ffb647e6', '#ffb64700');
      disc(x, y, unit * 0.155, '#fff5c4');
      for (let i = 0; i < 22; i++) {
        const cx = rand() * w, cy = horizon - unit * (0.21 + rand() * 0.57);
        const length = unit * (0.1 + rand() * 0.64);
        poly([[cx - length, cy], [cx - length * 0.1, cy - unit * 0.021],
          [cx, cy - unit * 0.016], [cx + length, cy]], '#ffd3a944');
      }
      for (let j = 0; j < 3; j++) {
        const coast = [[0, horizon]];
        for (let i = 0; i <= 150; i++) {
          const t = i / 150;
          const height = 0.13 - 0.05 * j + 0.055 * Math.cos(14 * t + j * 2)
            + 0.018 * Math.sin(t * 38) + 0.022 * rand();
          coast.push([w * t, horizon - unit * height]);
        }
        poly([...coast, [w, horizon]], ['#a6536a', '#754263', '#492f51'][j]);
      }
      water('#f99377', '#50335b');
      reflection(x, unit * 0.33, '#ffe199a8', 155);
      // Rocky headland and a white lighthouse with a red lantern room.
      c.translate(0.16 * w, horizon + unit * 0.03);
      c.scale(unit / 200, unit / 200);
      const edge = -0.16 * w * 200 / unit - 1;
      const headland = [[edge, -44], [-72, -30], [-22, -13], [15, -15], [29, -7],
        [46, -5], [60, 6], [77, 9], [92, 18], [edge, 18]];
      for (let i = 0; i < 28; i++) {
        const px = -24 - rand() * w * 0.16 * 200 / unit;
        pine(px, -12, 14 + rand() * 46 - px * 0.18, '#2b233f');
      }
      poly(headland, '#2b233f');
      poly([[edge, 3], [-75, 2], [-29, 14], [-13, 22], [25, 25], [45, 35], [edge, 35]], '#1a1a32');
      poly([[-11, -13], [-7, -66], [7, -66], [11, -13]], '#ffe6ba');
      poly([[-11, -13], [-7, -66], [1, -66], [-1, -13]], '#bb8390');
      c.fillStyle = '#472942';
      c.fillRect(-10, -69, 20, 4);
      c.fillRect(-2, -24, 5, 11);
      c.fillRect(0, -48, 3, 6);
      c.fillRect(-6, -81, 12, 12);
      c.fillRect(-0.8, -94, 1.6, 9);
      poly([[-10, -81], [0, -89], [10, -81]], '#b03242');
      glow(2, -75, 27, '#ffb835', '#ffb83500');
      c.fillStyle = '#ffffc8';
      c.fillRect(-3, -79, 8, 9);
      for (const [bx, by, size] of [[27, -109, 8], [50, -101, 5], [63, -111, 4]]) {
        c.beginPath();
        c.moveTo(bx - size, by - 2);
        c.quadraticCurveTo(bx - 2, by - 2, bx, by + 2);
        c.quadraticCurveTo(bx + 2, by - 2, bx + size, by - 3);
        c.strokeStyle = '#3a233f';
        c.lineWidth = 1.4;
        c.stroke();
      }
      return;
    }
    if (kind === 'alpine') {
      if (dark) stars();
      const x = w * (w >= 960 ? 0.865 : 0.76);
      const y = horizon - unit * (w >= 960 ? 0.87 : 0.69);
      glow(x, y, unit * 0.54, '#fff9c999', '#fff9c900');
      disc(x, y, unit * 0.114, '#fffde2');
      water(dark ? '#4d929e' : '#9ee4db', dark ? '#062837' : '#087783');
      reflection(x, unit * 0.28, '#fffcd368', 70);
      const peaks = [[-0.04, 0.59], [0.04, 0.32], [0.125, 0.74], [0.18, 0.58], [0.27, 0.32],
        [0.32, 0.39], [0.45, 0.16], [0.54, 0.24], [0.64, 0.15], [0.72, 0.36], [0.8, 0.29],
        [0.89, 0.61], [0.94, 0.5], [1.03, 0.81]];
      const ridge = peaks.map(([t, height]) => [w * t, horizon - unit * height]);
      const mountain = [[0, horizon], ...ridge, [w, horizon]];
      poly(mountain, gradient(horizon - unit * 0.73, horizon,
        dark ? '#355476' : '#5389a3', dark ? '#7295ac' : '#b3dbd5'));
      for (let i = 1; i < ridge.length - 1; i++) {
        const [px, py] = ridge[i];
        const [lx, ly] = ridge[i - 1], [rx, ry] = ridge[i + 1];
        if (ly < py || ry < py) continue;
        poly([[px, py], [rx, ry], [rx + unit * 0.12, horizon], [px - unit * 0.02, horizon],
          [px + unit * 0.04, py + (horizon - py) * 0.33]], dark ? '#203b5b' : '#427493');
        const snow = Math.min(ly - py, ry - py, unit * 0.17);
        poly([[px + (lx - px) * snow / (ly - py), py + snow], [px, py], [px + (rx - px) * snow / (ry - py), py + snow],
          [px + unit * 0.035, py + snow * 0.6], [px + unit * 0.04, py + snow * 1.4], [px - unit * 0.014, py + snow * 0.7],
          [px - unit * 0.05, py + snow * 1.23]], dark ? '#b9dfea' : '#f8fffe');
      }
      poly(mountain.map(([mx, my]) => [mx, horizon + (horizon - my) * 0.47]), '#194c6c45');
      for (let j = 0; j < 3; j++) {
        const slope = [[0, horizon]];
        const colour = (dark ? ['#194059', '#103046', '#05212f'] : ['#45878a', '#20646c', '#0b4148'])[j];
        for (let i = 0; i <= 180; i++) {
          const t = i / 180;
          const height = unit * (0.47 * Math.abs(t * 2 - 1) ** 1.4 + 0.055 * Math.sin(13 * t + j) - j * 0.08);
          const py = horizon - Math.max(0, height);
          slope.push([w * t, py]);
          if (height > 0) pine(w * t, py + 3, unit * (0.02 + rand() * 0.065), colour);
        }
        slope.push([w, horizon]);
        poly(slope, colour);
        poly(slope.map(([mx, my]) => [mx, horizon + (horizon - my) * 0.57]), colour+'9c');
      }
      for (let i = 0; i < 24; i++) {
        const t = rand() * 0.16;
        pine(w * (i % 2 ? t : 1 - t), h + unit * 0.11, unit * ((0.16 - t) * 2 + 0.23 + rand() * 0.27),
          dark ? '#031829' : '#083b40');
      }
      return;
    }
    if (kind === 'blossom') {
      const colours = dark ? ['#c55279', '#f883a3', '#ffc0c8'] : ['#ef7499', '#ffacc1', '#fff4ee'];
      function petal(x, y, angle, r, colour) {
        c.save();
        c.translate(x, y);
        c.rotate(angle);
        c.scale(r, r);
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(-0.78, -0.62, -0.34, -1.28, 0, -0.89);
        c.bezierCurveTo(0.34, -1.28, 0.78, -0.62, 0, 0);
        c.fillStyle = colour;
        c.fill();
        c.restore();
      }
      function flower(x, y, r) {
        const angle = rand() * tau, colour = colours[Math.floor(rand() * 3)];
        for (let j = 0; j < 5; j++) petal(x, y, angle + j * tau / 5, r, colour);
        disc(x, y, r * 0.31, '#bd315caa');
        for (let j = 0; j < 5; j++) {
          const a = angle + j * tau / 5;
          disc(x + r * 0.29 * Math.sin(a), y + r * 0.29 * Math.cos(a), r * 0.068, '#ffe4a1');
        }
      }
      function branch(x, y, angle, length, depth) {
        const a = angle + (rand() - 0.5) * 0.44;
        const endX = x + length * Math.cos(a), endY = y + length * Math.sin(a);
        line([[x, y], [endX, endY]], dark ? '#231225' : '#683746', length * (0.042 + depth * 0.019));
        if (depth) {
          branch(endX, endY, a - 0.25, length * 0.77, depth - 1);
          branch(endX, endY, a + 0.61, length * 0.68, depth - 1);
        }
        if (depth < 3) {
          for (let i = 0; i < 4; i++) {
            const t = rand();
            flower(x + (endX - x) * t, y + (endY - y) * t + (rand() - 0.5) * length * 0.8, unit * (0.017 + rand() * 0.035));
          }
        }
      }
      c.lineCap = 'round';
      branch(-unit * 0.06, h * 0.12, 0.27, unit * 0.31, 5);
      branch(-unit * 0.04, h * 0.04, -0.18, unit * 0.4, 5);
      c.save();
      c.translate(w, h);
      c.rotate(Math.PI);
      branch(-unit * 0.08, unit * 0.21, 0.28, unit * 0.36, 5);
      branch(-unit * 0.04, unit * 0.1, -0.14, unit * 0.46, 5);
      c.restore();
      for (let i = 0; i < 84; i++) {
        const px = rand(), py = rand();
        if (px > 0.21 && px < 0.79 && py < 0.7) continue;
        c.globalAlpha = 0.25 + rand() * 0.6;
        petal(px * w, py * h, rand() * tau, unit * (0.018 + rand() * 0.045), colours[i%3]);
      }
      return;
    }
    if (kind === 'city') {
      citySky();
      const x = w * (w >= 960 ? 0.865 : 0.79);
      const y = horizon - unit * 0.91, r = unit * 0.093;
      glow(x, y, r * 2.6, dark ? '#b7faff73' : '#ffd582aa', dark ? '#b7faff00' : '#ffd58200');
      disc(x, y, r, dark ? '#e4fbff' : '#fff7d1');
      water(dark ? '#294677' : '#aea5cd');
      const walls = dark ? ['#324474', '#142951', '#071935'] : ['#8b97bb', '#617ca3', '#354e7b'];
      for (let j = 0; j < 3; j++) {
        const wall = walls[j];
        for (let left = 0; left < w;) {
          const width = unit * (0.053 + rand() * 0.115);
          const t = Math.abs(2 * left / w - 1);
          const height = unit * (0.08 + rand() ** 2 * (0.15 + 0.58 * t) - j * 0.036);
          const top = horizon - height;
          c.fillStyle = wall;
          c.fillRect(left, top, width + 1, height + 1);
          if (rand() < 0.35) c.fillRect(left + width * 0.2, top - 5, width * 0.5, 6);
          if (height > unit * 0.36) {
            c.fillRect(left + width / 2, top - unit * 0.09, 1, unit * 0.09);
            disc(left + width / 2, top - unit * 0.09, 1.45, '#ff8373');
          }
          const light = (dark ? ['#ffdd98', '#62dcff', '#ff92ac'] : ['#ffdfbd', '#cae7ff', '#fffafa'])[Math.floor(3 * rand())];
          const step = Math.max(3, unit / 55);
          for (let wy = top + step; wy < horizon - step; wy += step) {
            for (let wx = left + step / 2; wx < left + width - step / 2; wx += step) {
              if (rand() < 0.55) continue;
              c.fillStyle = rand() < 0.3 ? light : '#b4dbfb67';
              c.fillRect(wx, wy, step * 0.51, step * 0.4);
            }
          }
          if (j === 2) reflection(left, width, light+'56', 33);
          left += width;
        }
      }
      // Suspended deck across the harbour.
      const steel = dark ? '#041128' : '#28355b';
      const deck = horizon + unit * 0.035, span = w * 0.56, rise = unit * 0.34;
      for (const px of [w * 0.22, w * 0.78]) {
        c.fillStyle = steel;
        c.fillRect(px - unit * 0.016, deck - rise, unit * 0.032, rise + unit * 0.13);
        c.fillRect(px - unit * 0.034, deck + unit * 0.09, unit * 0.068, unit * 0.04);
        if (dark) glow(px, deck - rise, 9, '#ff5777', '#ff577700');
        disc(px, deck - rise, 1.8, dark ? '#fff5cf' : steel);
      }
      for (let i = -1; i <= 1; i++) {
        const points = [];
        for (let k = 0; k <= 64; k++) {
          const t = k / 64, px = w * 0.22 + span * (i + t);
          const py = deck - rise * (0.14 + 0.78 * (t * 2 - 1) ** 2);
          points.push([px, py]);
          if (k % 2 === 0) line([[px, py], [px, deck]], steel, 1.4);
          if (dark) disc(px, deck - 2, 1.4, '#ffd58f');
        }
        line(points, dark ? '#ffdc9f' : steel, 1.6);
      }
      line([[0, deck], [w, deck]], steel, unit * 0.024);
      return;
    }
    if (kind === 'synth') {
      stars();
      const controls = preview ? 0 : document.querySelector('.button-row').getBoundingClientRect().bottom + window.scrollY;
      const space = horizon - controls - 14;
      const radius = preview ? unit * 0.51 : Math.min(unit * 0.41, Math.max(unit * 0.23, space / 1.41));
      const x = !preview && space < 0 ? w * 0.78 : w / 2, y = horizon - radius * 0.41;
      glow(x, y, radius * 1.8, '#ff477fbb', '#ff477f00');
      c.save();
      c.beginPath();
      c.rect(0, 0, w, y - radius * 0.26);
      for (let i = 0; i < 9; i++) {
        c.rect(0, y + radius * (0.15 * i - 0.23), w, radius * (0.134 - i * 0.012));
      }
      c.clip();
      disc(x, y, radius, gradient(y - radius, y + radius, '#fff46a', '#ff238c'));
      c.restore();
      for (let j = 0; j < 3; j++) {
        const points = [];
        for (let i = 0; i <= 64; i++) {
          const t = i / 64;
          const height = Math.max(0, Math.abs(2 * t - 1) - j * 0.12);
          points.push([t * w, horizon - unit * height * (0.46 + 0.21 * Math.sin(t * 31 + j) + rand() * 0.19)]);
        }
        poly([[0, horizon], ...points, [w, horizon]], ['#772784', '#43105f', '#1c083d'][j]);
        line(points, '#fe55cb', 1.5);
      }
      c.fillStyle = gradient(horizon, h, '#4c0a76', '#0b0628');
      c.fillRect(0, horizon, w, h - horizon);
      c.shadowColor = '#25c7ff';
      c.shadowBlur = 6;
      for (let i = -32; i <= 32; i++) {
        line([[x + i * w / 64, horizon], [x + i * w / 9, h]], '#42ddffae', 1.3);
      }
      for (let i = 0; i <= 10; i++) {
        const py = horizon + (h - horizon) * (i / 10) ** 2.5;
        line([[0, py], [w, py]], '#53e4ffdd', 1.4);
      }
      return;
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
    if (!['lights', 'space', 'northern', 'village'].includes(kind)) {
      if (logo.width) logo.width = 0;
      return;
    }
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
  const browserColour = document.querySelector('meta[name="theme-color"]');
  const defaultColour = browserColour.content;
  function syncBrowserColour() {
    const colour = root.classList.contains('bat-signal') ? '#000000'
      : getComputedStyle(root).getPropertyValue('--sky-top').trim() || defaultColour;
    if (browserColour.content !== colour) browserColour.content = colour;
  }
  function render() {
    const kind = root.dataset.scene;
    if (!kind || kind.startsWith('colour-') || root.classList.contains('bat-signal')) {
      if (landscape.width) landscape.width = logo.width = 0;
      return;
    }
    paint(landscape, kind);
    decorate(logo, kind);
  }
  document.addEventListener('homepalettechange', syncBrowserColour);
  syncBrowserColour();
  const size = new ResizeObserver(render);
  for (const el of [landscape, logo.parentElement, ticker, document.querySelector('.topbar')]) size.observe(el);
  // Changes from the device or another tab can arrive with Settings still open.
  const previews = dialog.querySelectorAll('canvas');
  let lastDark = root.classList.contains('dark-mode');
  new MutationObserver(() => {
    syncBrowserColour();
    render();
    const dark = root.classList.contains('dark-mode');
    if (dialog.open && dark !== lastDark) {
      for (const canvas of previews) paint(canvas, canvas.dataset.scene, true);
    }
    lastDark = dark;
  }).observe(root, { attributes: true, attributeFilter: ['data-scene', 'class'] });
  const cards = new ResizeObserver((entries) => {
    for (const { target } of entries) paint(target, target.dataset.scene, true);
  });
  for (const canvas of previews) cards.observe(canvas);
});
