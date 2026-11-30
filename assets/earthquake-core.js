(function (root) {
  'use strict';
  const HOUR = 3600000;
  function officialURL(value, host, base = `https://${host}/`) {
    if (typeof value !== 'string' || !value.trim()) return null;
    try {
      const url = new URL(value, base);
      if (url.hostname !== host || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
      url.protocol = 'https:';
      return url.href;
    } catch (_) { return null; }
  }
  function earthquakes(data) {
    if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features) || !Number.isFinite(data.metadata?.generated)) throw new Error('Invalid earthquake feed');
    return data.features.flatMap(feature => {
      const p = feature?.properties, c = feature?.geometry?.coordinates;
      if (feature?.geometry?.type !== 'Point' || !p || !Array.isArray(c) || !Number.isFinite(c[0]) || !Number.isFinite(c[1]) || Math.abs(c[0]) > 180 || Math.abs(c[1]) > 90 || !Number.isFinite(p.time) || !Number.isFinite(p.mag)) return [];
      if (p.type && p.type !== 'earthquake') return [];
      return [{ id:String(feature.id), magnitude:p.mag, place:String(p.place || 'Location not reported'), time:p.time,
        longitude:c[0], latitude:c[1], depth:Number.isFinite(c[2]) ? c[2] : null,
        url:officialURL(p.url, 'earthquake.usgs.gov') || 'https://earthquake.usgs.gov/earthquakes/map/' }];
    }).sort((a,b) => b.time - a.time);
  }
  function filterEarthquakes(events, magnitude, period, now = Date.now()) {
    return events.filter(e => e.magnitude >= magnitude && e.time >= now - HOUR * (period === 'week' ? 168 : 24) && e.time <= now + 60000);
  }
  function tsunamiKind(value) {
    const category = String(value || '').trim();
    if (/^(Information|Cancellation|No Threat)$/i.test(category)) return null;
    if (/^(Warning|Advisory|Watch)$/i.test(category)) return category[0].toUpperCase() + category.slice(1).toLowerCase();
    if (/^(Potential Threat|Threat|>3\.0 meters|1-3 meters|0\.3-1 meters|0-0\.3 meters)$/i.test(category)) return 'Threat';
    throw new Error('Unrecognised tsunami status');
  }
  // NOAA product coverage can differ from the earthquake's location.
  const tsunamiRegions = [
    { id:'north-american-pacific', label:'BC, Alaska & U.S. West Coast', products:['PAAQWEAK51','PAAQWEAK53'] },
    { id:'north-american-atlantic', label:'Eastern Canada, U.S. Atlantic & Gulf Coast', products:['PAAQWEXX32'] },
    { id:'hawaii', label:'Hawaii', products:['PHEBWEHW40','PHEBWEHW42'] },
    { id:'guam-northern-marianas', label:'Guam & Northern Mariana Islands', products:['PHEBWEGM40','PHEBWEGM42'] },
    { id:'american-samoa', label:'American Samoa', products:['PHEBWEZS40','PHEBWEZS42'] },
    { id:'us-caribbean', label:'Puerto Rico & U.S. Virgin Islands', products:['PHEBWECA40','PHEBWECA42'] },
    { id:'international-pacific', label:'International Pacific', products:['PHEBWEPA40','PHEBWEPA42'] },
    { id:'international-caribbean', label:'International Caribbean', products:['PHEBWECA41','PHEBWECA43'] },
  ];
  const tsunamiProducts = tsunamiRegions.flatMap(region => region.products);
  const tsunamiRegion = product => tsunamiRegions.find(region => region.products.includes(product));
  function bulletinText(value) {
    if (typeof value !== 'string') return '';
    const entities = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ' };
    // NOAA sometimes includes escaped XML CDATA in its JSON text fields.
    // Decode as plain text only; the renderer continues to use textContent.
    let text = value;
    for (let depth = 0; depth < 3; depth++) {
      const decoded = text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (entity, code) => {
        if (code[0] !== '#') return entities[code.toLowerCase()];
        const point = /^#x/i.test(code) ? parseInt(code.slice(2),16) : Number(code.slice(1));
        return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : entity;
      });
      if (decoded === text) break;
      text = decoded;
    }
    return text.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1').replace(/\s+/g,' ').trim();
  }
  function tsunamiBulletin(item, product) {
    // The same current regional products used by tsunami.gov. Alerts persist
    // until replaced/cancelled; old bulletin issue dates are not fetch dates.
    if (!item || item.TWCID + item.WMOID !== product || !Number.isFinite(Date.parse(item.bulletinIssueTime)) || !Array.isArray(item.alerts?.areaList)) throw new Error('Invalid tsunami bulletin');
    const areas = item.alerts.areaList.flat();
    const segments = item.segments || [];
    if (!Array.isArray(segments) || areas.some(area => !area || typeof area !== 'object')) throw new Error('Invalid tsunami areas');
    // The persistent area list includes regions left in effect by earlier messages.
    const entries = [...areas, ...segments];
    const active = entries.map(entry => ({ entry, kind:tsunamiKind(entry.category) })).filter(x => x.kind);
    const rank = { Watch:1, Advisory:2, Threat:3, Warning:4 };
    active.sort((a,b) => rank[b.kind] - rank[a.kind]);
    const url = officialURL(`${item.eventDir}${item.WMOID}.txt`, 'www.tsunami.gov');
    if (!url || !String(item.eventDir).startsWith('/events/')) throw new Error('Invalid bulletin link');
    const coordinate = (value, limit) => value !== null && value !== '' && Number.isFinite(Number(value)) && Math.abs(Number(value)) <= limit ? Number(value) : null;
    return { id:product, kind:active[0]?.kind || null, issued:Date.parse(item.bulletinIssueTime),
      place:bulletinText(item.quakeLocation) || 'See official bulletin', latitude:coordinate(item.eventLat,90), longitude:coordinate(item.eventLon,180),
      areas:[...new Set(active.map(({entry}) => bulletinText(entry.headline) || [entry.bkp_start_location,entry.bkp_end_location].map(bulletinText).filter(Boolean).join(' to ') || bulletinText(entry.zone) || bulletinText(entry.headLine) || 'See official bulletin for affected areas'))],
      instructions:[...new Set(active.map(({entry}) => bulletinText(entry.recommendedActions)).filter(Boolean))],
      links:[{ label:item.WMOID, url }] };
  }
  function fresh(checked, now = Date.now()) { return Number.isFinite(checked) && now >= checked - 60000 && now - checked <= 180000; }
  const api = { earthquakes, filterEarthquakes, tsunamiBulletin, tsunamiProducts, tsunamiRegions, tsunamiRegion, tsunamiKind, officialURL, fresh };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GregleEarthquakes = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
