((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GregleVesselsCore = api;
})(typeof window === 'object' ? window : globalThis, () => {
  'use strict';
  const maxAge = 600000;
  // The map, vessel card and key share the same AIS category styles.
  // Each profile contains the body's outline, the coloured hull and optional deck details.
  const vesselTypes = [
    { label: 'Cargo', color: '#27934b', profile: [
      'M4 20h3V8h8v12h2v-7h8v-3h9v4h7v6h4l-6 6H9Z', 'M4 20h41l-6 6H9Z', 'M9 11h4m5 5h22m-15-3v7m9-6v6'
    ] },
    { label: 'Tanker', color: '#d94141', profile: [
      'M3 20h4v-8h9v8h3v-4h4v4h3v-4h5v4h4v-4h5v4h5l-6 6H8Z', 'M3 21h41l-5 5H8Z', 'M9 15h5m4 4h22'
    ] },
    { label: 'Passenger', color: '#2d6cdf', profile: [
      'M3 20h4v-4h5v-4h8V8h5v4h10l4 4h3v4h3l-5 6H8Z', 'M3 22h40l-3 4H8Z', 'M14 14h21M9 18h4m3 0h4m3 0h4m3 0h4m3 0h4'
    ] },
    { label: 'High-speed craft', color: '#00a6b2', profile: [
      'M3 20l4-3h7l5-6h13l8 6 5 3-5 4H8Z', 'M3 20h42l-5 4H8Zm5 5h30l-4 2H11Z', 'M20 14h11l5 3H17Z'
    ] },
    { label: 'Fishing', color: '#e58516', profile: [
      'M6 20h15v-6h11l4 6h8l-6 7H12Z', 'M6 21h37l-5 6H12Z', 'M12 19V7h6l-6 7m15 0V9m-3 8h8'
    ] },
    { label: 'Tug', color: '#9b5a2e', profile: [
      'M8 21h5v-5h6v-6h4V5h4v5h5v6l4 5h5l-5 7H14Z', 'M8 21h33l-5 7H14Z', 'M22 13h7m-12 5h14'
    ] },
    { label: 'Towing', color: '#b79822', profile: [
      'M3 22h15v-7h7v-5h8v5l5 6h6l-6 6H8Z', 'M3 22h41l-6 5H8Z', 'M7 21v-5h8l5 5m8-8h4m-12 5h11'
    ] },
    { label: 'Sailing', color: '#8b5cf6', profile: [
      'M9 23h31l-7 5H15Zm4-3 10-16v16Zm13-15 9 15h-9Z', 'M9 23h31l-7 5H15Z', 'M24 4v19'
    ] },
    { label: 'Pleasure craft', color: '#df5baf', profile: [
      'M5 20h8l5-3h5l2-5h7l5 6 7 1-7 7H12Z', 'M5 21h37l-5 5H12Z', 'M26 15h5l3 3h-9'
    ] },
    { label: 'Pilot vessel', color: '#f06c45', profile: [
      'M7 21h9l2-8h12l5 7h8l-6 7H13Z', 'M7 22h35l-5 5H13Z', 'M23 13V6h5m-8 11h4m3 0h4'
    ] },
    { label: 'Search and rescue', color: '#e8be24', profile: [
      'M5 22q0-4 5-4h6l4-7h10l6 7h4q4 0 4 4l-6 4H12Z', 'M5 22h39l-6 4H12Z', 'M24 11V7h4v4m-8 4h10m-20 5h5m23 0h3'
    ] },
    { label: 'Law enforcement', color: '#394f9a', profile: [
      'M5 21h8l4-5h3v-4h11l5 6 8 2-7 6H11Z', 'M5 21h38l-6 5H11Z', 'M23 12V8h6v4m-8 4h11m-3 6-3 3'
    ] },
    { label: 'Military', color: '#5a7042', profileColor: '#53667c', profile: [
      'M2 27l1-4h7v-2h3v-3h2l-.5-5h3l.5 5h3l.5-5h3l-.5 5h2v-6h5l3 3h1l2 5 9-1q-3 4-3 8Z',
      'M2 27l1-4h29l3-3 11-1q-3 4-3 8Z',
      'M28 12V5m-2 3h4m-5 2h6m-4 5h7m-19 5h5m17 0 1-2h3'
    ] },
    { label: 'Dredging', color: '#9b702b', profile: [
      'M4 22h6v-9h8v9h4v-7h8v7h13l-5 5H9Z', 'M4 22h39l-5 5H9Z', 'M24 22V7h4l10 14m-12-10 8 10m4 0v7l4 1'
    ] },
    { label: 'Diving', color: '#28a294', profile: [
      'M5 21h6v-6h9v6h12v-9h6v9h5l-6 6H11Z', 'M5 22h37l-5 5H11Z', 'M13 18h5m14-6h6m-11 9v-8l4 2m-4 1h3m-3 3h3'
    ] },
    { label: 'Port tender', color: '#9571bf', profile: [
      'M7 21h5v-7h12l5 7h12l-5 6H13Z', 'M7 22h33l-4 5H13Z', 'M14 17h8m9 4v-4h7v4'
    ] },
    { label: 'Anti-pollution', color: '#79a72c', profile: [
      'M4 20h5v-7h9v7h3v-4h3v-3h11v3h4v4h5l-5 7H10Z', 'M4 21h39l-4 6H10Z', 'M11 16h5m8 1h10m-9 3h11'
    ] },
    { label: 'Medical transport', color: '#c72a71', profile: [
      'M4 21h7v-8h6l3-4h12l5 5 4 7h4l-6 6H10Z', 'M4 22h40l-5 5H10Z', 'M23 12v7m-3.5-3.5h7m3-2h5'
    ] },
    { label: 'Other / unknown', color: '#7b8494', profile: [
      'M5 21h10v-7h13l5 7h10l-6 6H11Z', 'M5 22h37l-5 5H11Z', 'M18 17h8'
    ] }
  ];
  const typeStyles = new Map(vesselTypes.map(style => [style.label.toLowerCase(), style]));
  const vesselStyle = type => typeStyles.get(typeof type === 'string' ? type.trim().toLowerCase() : '') || vesselTypes[vesselTypes.length - 1];
  const wrap = x => ((x + 180) % 360 + 360) % 360 - 180;
  const number = (x, min, max) => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
  const text = x => typeof x === 'string' ? x.trim().slice(0, 120) : '';
  function visible(point, bounds) {
    const width = bounds[2] - bounds[0], offset = ((point[1] - bounds[0]) % 360 + 360) % 360;
    return point[0] >= bounds[1] && point[0] <= bounds[3] && (width >= 360 || offset <= width);
  }
  function area(bounds, zoom) {
    const [west, south, east, north] = bounds, width = east - west;
    if (zoom < 7 || !bounds.every(Number.isFinite) || width <= 0 || width > 12 || south >= north || north - south > 8) return null;
    // Buffer the view so small pans reuse the same vessel snapshot.
    const lat = (south + north) / 2, lng = wrap((west + east) / 2);
    const halfLat = Math.min(5, Math.max(.1, (north - south) * .75)), halfLng = Math.min(9, Math.max(.1, width * .75));
    const result = [lng - halfLng, Math.max(-85.05113, lat - halfLat), lng + halfLng, Math.min(85.05113, lat + halfLat)].map(x => Number(x.toFixed(4)));
    return (result[2] - result[0]) * (result[3] - result[1]) <= 100 ? result : null;
  }
  function covers(area, bounds) {
    return !!area && bounds[2] - bounds[0] <= area[2] - area[0] && [[bounds[1], bounds[0]], [bounds[1], bounds[2]], [bounds[3], bounds[0]], [bounds[3], bounds[2]]].every(p => visible(p, area));
  }
  function read(data, now = Date.now()) {
    if (!data || !Array.isArray(data.ships) || data.ships.length > 5000 || !number(data.now, now - maxAge, now + 30000)) throw new Error('Vessel feed unavailable or out of date');
    const ships = new Map();
    for (const s of data.ships) {
      const id = String(s?.mmsi || ''), updated = typeof s?.observed === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(s.observed) ? Date.parse(s.observed) : NaN;
      if (!/^[1-9]\d{8}$/.test(id) || !number(s.lat, -85.05113, 85.05113) || !number(s.lng, -180, 180) || !number(updated, now - maxAge + 1, now + 30000)) continue;
      if (ships.has(id) && ships.get(id).updated >= updated) continue;
      const heading = number(s.heading, 0, 359) ? s.heading : number(s.course, 0, 359.9) ? s.course : null;
      ships.set(id, { id, point: [s.lat, s.lng], name: text(s.name), type: text(s.type), country: text(s.country), destination: text(s.destination),
        heading, course: number(s.course, 0, 359.9) ? s.course : null, speed: number(s.speed, 0, 102.2) ? s.speed : null,
        source: s.source === 'openwaters' ? text(s.sourceLabel) || 'Open Waters AIS' : ({ aisstream: 'AISStream.io', barentswatch: 'Kystverket / BarentsWatch', fintraffic: 'Fintraffic Digitraffic', singapore_mpa: 'Singapore MPA' })[s.source] || 'AIS receiver network', updated: Math.min(now, updated) });
    }
    return { credits: Array.isArray(data.credits) ? data.credits.filter(x => typeof x === 'string').slice(0, 20).map(x => x.slice(0, 600)) : [], vessels: [...ships.values()], cursor: data.cursor || '', snapshotId: data.snapshotId || '', cached: data.cached === true && number(data.cacheAgeSeconds, 0, 300), pages: Number.isInteger(data.pages) && data.pages >= 1 && data.pages <= 12 ? data.pages : null, limited: data.limited === true, degraded: data.degraded === true };
  }
  return { maxAge, vesselTypes, vesselStyle, visible, area, covers, read };
});
