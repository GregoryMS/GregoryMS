((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GregleAircraftCore = api;
})(typeof window === 'object' ? window : globalThis, () => {
  'use strict';
  const maxAge = 120000;
  const altitudeStops = [[0, [255, 207, 0]], [10000, [0, 230, 118]], [20000, [0, 217, 255]], [30000, [23, 107, 255]], [40000, [201, 0, 255]]];
  const neutralColour = '#788391';
  const rgb = channels => `rgb(${channels.join(', ')})`;
  const altitudeGradient = `linear-gradient(90deg, ${altitudeStops.map(([feet, colour]) => `${rgb(colour)} ${feet / 400}%`).join(', ')})`;
  function altitudeColour(altitude, ground = false) {
    if (ground || !Number.isFinite(altitude)) return neutralColour;
    const feet = Math.max(0, Math.min(40000, altitude));
    const index = Math.min(3, Math.floor(feet / 10000));
    const [low, from] = altitudeStops[index], [high, to] = altitudeStops[index + 1];
    return rgb(from.map((channel, i) => Math.round(channel + (to[i] - channel) * (feet - low) / (high - low))));
  }
  const wrap = x => ((x + 180) % 360 + 360) % 360 - 180;
  const number = (x, min, max) => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
  const text = x => typeof x === 'string' ? x.trim().slice(0, 120) : '';
  // Common ICAO designators supplement feeds that report a model but no emitter category.
  const helicopters = new Set(('R22 R44 R66 B06 B06T B47 B105 B205 B206 B212 B214 B222 B230 B407 B412 B427 B429 B430 B505 B525 ' +
    'EC20 EC25 EC30 EC35 EC45 EC55 EC75 AS32 AS50 AS55 AS65 A109 A119 A139 A149 A169 A189 AW09 ' +
    'H120 H125 H130 H135 H145 H155 H160 H175 H215 H225 H269 H369 H500 H530 H60 H64 ' +
    'S55 S58 S61 S64 S70 S76 S92 S300 S333 UH1 UH60 AH64 CH47 CH53 MD52 MD60 EN28 G2CA').toUpperCase().split(' '));
  const smallPlanes = new Set(('C120 C140 C150 C152 C162 C170 C172 C175 C177 C180 C182 C185 C188 C190 C195 C205 C206 C207 C210 T182 T206 T210 ' +
    'P28A P28B P28R P28T P32R P32T PA18 PA20 PA22 PA24 PA32 PA38 PA46 BE19 BE23 BE24 BE33 BE35 BE36 ' +
    'SR20 SR22 S22T DA20 DA40 DA50 DV20 DHC1 DHC2 DHC3 AC11 AA1 AA5 AE50 TB9 TB10 TB20 TB21 TB30 TRIN ' +
    'DR10 DR22 DR25 DR30 DR40 D140 D150 D250 CAP1 CAP2 CAP3 CUB2 CC11 CC18 CC19 CC21 EXCC ' +
    'RV3 RV4 RV6 RV7 RV8 RV9 RV10 RV12 RV14 LNC2 LNC4 COL3 COL4 VL3 WT9 P208 P200 P201 P92 BR23 PS28 S108').split(' '));
  const kindByCode = new Map(Object.entries({
    'twin-piston': 'C303 C310 C320 C335 C336 C337 C340 C401 C402 C404 C411 C414 C421 PA23 PA27 PA30 PA31 PA34 PA39 PA44 BE50 BE55 BE58 BE60 BE76 DA42 DA62 AC50 AC56 AC68 AC69 AEST BN2P P06T P212',
    'single-turboprop': 'C208 DH2T PC6T PC12 P46T M600 M700 TBM7 TBM8 TBM9',
    'twin-turboprop': 'AT43 AT45 AT46 AT72 AT73 AT75 AT76 DH8A DH8B DH8C DH8D DHC6 BE9L BE9T BE10 BE20 BE30 C408 C425 C441 B190 BN2T SF34 SB20 E110 E120 D228 D328 JS31 JS32 JS41 SW2 SW3 SW4 AC90 A748',
    seaplane: 'CL2P CL2T G21 G44 G73 G73T LA4',
    'business-jet': 'C25A C25B C25C C25M C500 C501 C510 C525 C550 C551 C55B C560 C56X C650 C680 C68A C700 C750 PC24 BE40 PRM1 H25B H25C HA4T E50P E55P E545 E550 FA10 FA20 FA50 F2TH F900 F7X F8X LJ23 LJ24 LJ25 LJ28 LJ31 LJ35 LJ36 LJ40 LJ45 LJ55 LJ60 LJ70 LJ75 G150 G200 G280 GLF2 GLF3 GLF4 GLF5 GLF6 GA5C GA6C GA7C GA8C CL30 CL35 CL60 GLEX GL5T GL7T HDJT SF50 EA50',
    'regional-jet': 'CRJ1 CRJ2 CRJ7 CRJ9 CRJX E135 E145 E170 E175 E75L E75S E190 E195 E290 E295 J328 SU95',
    'widebody-jet': 'A30B A306 A310 A332 A333 A338 A339 A359 A35K B762 B763 B764 B772 B773 B778 B779 B77L B77W B788 B789 B78X A3ST A337',
    'three-engine-jet': 'B721 B722 DC10 MD11 L101 T154',
    'four-engine-jet': 'A342 A343 A345 A346 A388 B741 B742 B743 B744 B748 B74R B74S B74D BLCF B703 B704 B720 DC85 DC86 DC87 B461 B462 B463 RJ70 RJ85 RJ1H'
  }).flatMap(([kind, codes]) => codes.split(' ').map(code => [code, kind])));
  function aircraftKind(type, description = '', category = '') {
    const code = text(type).toUpperCase(), model = text(description).toUpperCase(), emitter = text(category).toUpperCase();
    if (emitter === 'A7' || helicopters.has(code) || /^H[1-4][PTJ]$/.test(model) || /\b(?:HELICOPTERS?|ROTORCRAFT|ROBINSON R[- ]?(?:22|44|66))\b/.test(model)) return 'helicopter';
    if (/^[AS][1-4][PT]$/.test(model) || /\b(?:FLOAT[- ]?PLANE|SEA[- ]?PLANE|FLYING BOAT|AMPHIBIAN)\b/.test(model)) return 'seaplane';
    const knownKind = kindByCode.get(code);
    if (knownKind) return knownKind;
    if (emitter === 'B1' || /\b(?:GLIDER|SAILPLANE)\b/.test(model)) return 'glider';
    if (emitter === 'B2' || /\b(?:BALLOON|AIRSHIP|BLIMP)\b/.test(model)) return 'balloon';
    if (model === 'L2P') return 'twin-piston';
    if (model === 'L1T') return 'single-turboprop';
    if (model === 'L2T') return 'twin-turboprop';
    if (model === 'L3J' || /\bBOEING 727\b/.test(model)) return 'three-engine-jet';
    if (model === 'L4J' || /\b(?:BOEING 747|AIRBUS A3[48]0)\b/.test(model)) return 'four-engine-jet';
    if (/\b(?:BOEING 7[678]7|AIRBUS A3[35]0)\b/.test(model)) return 'widebody-jet';
    if (/\b(?:CITATION|LEARJET|BOMBARDIER GLOBAL)\b/.test(model)) return 'business-jet';
    if (smallPlanes.has(code) || model === 'L1P' || /\bCESSNA (?:1[2578][02578]|20[567]|210)\b/.test(model)) return 'small-plane';
    return 'airliner';
  }
  function distance(a, b) {
    const rad = Math.PI / 180, dlat = (b[0] - a[0]) * rad, dlng = wrap(b[1] - a[1]) * rad;
    const h = Math.sin(dlat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dlng / 2) ** 2;
    return 3440.065 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
  }
  function area(bounds, zoom) {
    const [west, south, east, north] = bounds, width = east - west;
    if (zoom < 5 || !bounds.every(Number.isFinite) || width <= 0 || width > 180 || south >= north || south < -85.05113 || north > 85.05113) return null;
    const lat = Number(((south + north) / 2).toFixed(2)), lng = Number(wrap((west + east) / 2).toFixed(2));
    const radius = Math.max(10, Math.ceil((Math.max(...[[south, west], [south, east], [north, west], [north, east]].map(p => distance([lat, lng], p))) + 1) / 10) * 10);
    if (radius <= 250) return { lat, lng, radius, key: `${lat}/${lng}/${radius}` };
    // Wider views use bounded source queries instead of dropping the whole layer.
    const pending = [[west, south, east, north]], tiles = [];
    while (pending.length) {
      const box = pending.shift(), [w, s, e, n] = box;
      const centre = [Number(((s + n) / 2).toFixed(2)), Number(wrap((w + e) / 2).toFixed(2))];
      const r = Math.max(10, Math.ceil((Math.max(...[[s,w],[s,e],[n,w],[n,e]].map(p => distance(centre, p))) + 1) / 10) * 10);
      if (r <= 250) { tiles.push({lat: centre[0], lng: centre[1], radius: r, key: `${centre[0]}/${centre[1]}/${r}`}); continue; }
      if (tiles.length + pending.length + 2 > 64) return null;
      if ((e - w) * Math.cos(centre[0] * Math.PI / 180) > n - s) {
        const mid = (w + e) / 2; pending.push([w,s,mid,n], [mid,s,e,n]);
      } else {
        const mid = (s + n) / 2; pending.push([w,s,e,mid], [w,mid,e,n]);
      }
    }
    return {tiles, bounds: [west, south, east, north], key: tiles.map(tile => tile.key).join(';')};
  }
  function covers(a, bounds) {
    if (a?.tiles) {
      const [w,s,e,n] = a.bounds, shift = 360 * Math.round((w - bounds[0]) / 360);
      return bounds[0] + shift >= w && bounds[2] + shift <= e && bounds[1] >= s && bounds[3] <= n;
    }
    return !!a && [[bounds[1], bounds[0]], [bounds[1], bounds[2]], [bounds[3], bounds[0]], [bounds[3], bounds[2]]].every(p => distance([a.lat, a.lng], p) <= a.radius);
  }
  function visible(point, bounds) {
    const width = bounds[2] - bounds[0], offset = ((point[1] - bounds[0]) % 360 + 360) % 360;
    return point[0] >= bounds[1] && point[0] <= bounds[3] && (width >= 360 || offset <= width);
  }
  function read(data, now = Date.now()) {
    const stamp = data?.now > 1e12 ? data.now : data?.now * 1000;
    if (typeof data?.now !== 'number' || !Array.isArray(data?.ac) || !number(stamp, now - maxAge, now + 30000)) throw new Error('Aircraft feed is unavailable or out of date');
    const records = new Map();
    for (const a of data.ac.slice(0, 10000)) {
      if (!a || typeof a.hex !== 'string' || !/^~?[a-f0-9]{6}$/i.test(a.hex) || !number(a.lat, -85.05113, 85.05113) || !number(a.lon, -180, 180) || /^C[0-9]$/.test(a.category)) continue;
      const age = number(a.seen_pos, 0, 120) ? a.seen_pos : a.seen_pos == null && number(a.seen, 0, 120) ? a.seen : null;
      if (age === null) continue;
      const updated = Math.min(now, stamp - age * 1000), id = a.hex.toLowerCase();
      if (now - updated >= maxAge || records.has(id) && records.get(id).updated >= updated) continue;
      records.set(id, { id, point: [a.lat, a.lon], callsign: text(a.flight), registration: text(a.r), type: text(a.t), description: text(a.desc), kind: aircraftKind(a.t, a.desc, a.category),
        ground: a.alt_baro === 'ground', altitude: number(a.alt_baro, -2000, 100000) ? a.alt_baro : null,
        speed: number(a.gs, 0, 2000) ? a.gs : null, heading: number(a.track, 0, 360) ? a.track % 360 : null,
        verticalRate: number(a.baro_rate, -20000, 20000) ? a.baro_rate : null, squawk: /^[0-7]{4}$/.test(a.squawk) ? a.squawk : '',
        source: ({ opensky: 'OpenSky Network', adsbfi: 'adsb.fi', adsblol: 'ADSB.lol' })[a.provider] || 'Aircraft receiver network', updated });
    }
    return { aircraft: [...records.values()].slice(0, 1500), limited: data.limited === true || records.size > 1500 || data.ac.length > 10000 };
  }
  const trackAge = 24 * 60 * 60000, trackLimit = 10000;
  function mergeTrack(previous, incoming, now = Date.now()) {
    const points = new Map();
    for (const point of [...previous, ...incoming]) {
      if (!point || !number(point.updated, now - trackAge, now) || !Array.isArray(point.point) || !number(point.point[0], -85.05113, 85.05113) || !number(point.point[1], -180, 180)) continue;
      points.set(point.updated, {updated: point.updated, point: [point.point[0], point.point[1]], altitude: number(point.altitude, -2000, 100000) ? point.altitude : null, ground: point.ground === true});
    }
    return [...points.values()].sort((a, b) => a.updated - b.updated).slice(-trackLimit);
  }
  function readTrack(data, id, now = Date.now()) {
    if (!/^[a-f0-9]{6}$/.test(id) || typeof data?.icao24 !== 'string' || data.icao24.toLowerCase() !== id || data.synthetic !== false || data.reliable_track !== true || data.track_unavailable === true || data.source === 'synthetic') return [];
    const raw = Array.isArray(data.waypoints) ? data.waypoints : Array.isArray(data.points) ? data.points : [];
    return mergeTrack([], raw.slice(0, 10000).filter(p => p?.synthetic === false && p.telemetry === true && p.reliable_track === true && !['origin', 'destination'].includes(p.phase)).map(p => ({
      updated: typeof p.time === 'number' ? p.time * 1000 : NaN,
      point: [p.lat, p.lng], altitude: number(p.alt, -609.6, 30480) ? p.alt / 0.3048 : null, ground: p.on_ground === true
    })), now);
  }
  function trackSegments(points, worldLng) {
    const result = [];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], elapsed = (b.updated - a.updated) / 1000, miles = distance(a.point, b.point);
      // Do not draw across missing coverage, implausible jumps, or a stationary report.
      if (elapsed <= 0 || elapsed > 180 || miles === 0 || miles > 2 + elapsed / 3600 * 1200) continue;
      const endLng = b.point[1] + 360 * Math.round((worldLng - b.point[1]) / 360);
      const startLng = a.point[1] + 360 * Math.round((endLng - a.point[1]) / 360);
      result.push({points: [[a.point[0], startLng], [b.point[0], endLng]], colour: altitudeColour(b.altitude, b.ground)});
    }
    return result;
  }
  return { maxAge, trackAge, trackLimit, mergeTrack, readTrack, trackSegments, altitudeColour, altitudeGradient, neutralColour, aircraftKind, distance, area, covers, visible, read };
});

