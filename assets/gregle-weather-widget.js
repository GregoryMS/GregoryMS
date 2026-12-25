// Gregle Weather for Scriptable. Optional parameter: latitude,longitude,city
const site = 'https://weather.gregle.uk';
const minute = 60000;
const number = Number.isFinite;
const en = v => v && typeof v === 'object' ? v.en : v;
const metric = v => en(v?.value);
const degrees = n => number(n) ? Math.round(n) + '°' : '—';
const clock = date => date.toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'});
const victoria = {latitude:48.4284, longitude:-123.3656, name:'Victoria', country:'CA'};

// Keep the last two writes in local documents so an interrupted write leaves a usable copy.
function observationStore(key) {
  const fm = FileManager.local();
  const paths = [0, 1].map(i => fm.joinPath(fm.documentsDirectory(), 'gregle-weather-' + key + '-' + i + '.json'));
  function read(path) {
    try {
      const record = JSON.parse(fm.readString(path));
      const p = record.place;
      if (number(record.temp) && number(record.time) && record.time <= Date.now() &&
          number(p.latitude) && number(p.longitude) && typeof p.name === 'string') return record;
    } catch (_) {}
    return null;
  }
  const records = paths.map(read);
  const newest = (records[1]?.time ?? -1) > (records[0]?.time ?? -1) ? 1 : 0;
  return {
    saved:records[newest],
    save(record) {
      try { fm.writeString(paths[1 - newest], JSON.stringify(record)); }
      catch (e) { console.log(String(e)); }
    }
  };
}

async function locate(fixed, label, previous) {
  let coords;
  try {
    if (fixed) coords = fixed;
    else {
      Location.setAccuracyToKilometer();
      coords = await Location.current();
    }
    if (!number(coords?.latitude) || !number(coords?.longitude)) throw Error('No coordinates');
  } catch (_) { return previous || victoria; }
  const {latitude, longitude} = coords;
  const local = Math.abs(latitude - victoria.latitude) < .08 && Math.abs(longitude - victoria.longitude) < .12;
  let address;
  try { address = (await Location.reverseGeocode(latitude, longitude))[0]; } catch (_) {}
  const nearby = previous && Math.abs(previous.latitude - latitude) < .02 &&
    Math.abs(previous.longitude - longitude) < .02 ? previous : null;
  return {latitude, longitude, name:label || address?.locality || nearby?.name ||
    (local ? 'Victoria' : fixed ? 'Local weather' : 'My location'),
    country:address?.isoCountryCode || nearby?.country || (local ? 'CA' : '')};
}

async function get(url) {
  const req = new Request(url);
  req.timeoutInterval = 5;
  return await req.loadJSON();
}

async function station(place) {
  const {latitude, longitude, name} = place;
  if (/^victoria$/i.test(name) && Math.abs(latitude - 48.4284) <= .08 &&
      Math.abs(longitude + 123.3656) <= .12) return 'bc-75';
  const stations = await get(site + '/assets/weather-stations-ca.json');
  const scale = Math.cos(latitude * Math.PI / 180);
  let nearest, best = Infinity;
  for (const id of Object.keys(stations)) {
    const [, lon, lat] = stations[id];
    const d = (lat - latitude) ** 2 + ((lon - longitude) * scale) ** 2;
    if (d < best) { nearest = id; best = d; }
  }
  if (!nearest) throw Error('No weather station');
  return nearest === 'bc-85' ? 'bc-75' : nearest;
}

function warnings(items, now) {
  if (!Array.isArray(items)) return null;
  const severity = {red:3, orange:2, yellow:1, neutral:0};
  const active = [];
  let invalid = false;
  for (const item of items) {
    const type = String(en(item?.type)).toLowerCase();
    const title = String(en(item?.description) || '').trim();
    if (/\b(ended|cancelled|canceled)\b/i.test(type + ' ' + title)) continue;
    const expires = Date.parse(en(item?.expiryTime));
    if (expires <= now) continue;
    if (!number(expires) || !title || !/^(warning|watch|advisory|statement)$/.test(type)) {
      invalid = true;
      continue;
    }
    const colour = String(en(item.alertColourLevel) || title.match(/^(red|orange|yellow)\b/i)?.[1] || '').toLowerCase();
    const level = type === 'statement' ? 0 : severity[colour] || 0;
    if (!active.some(a => a.title === title)) active.push({title, level});
  }
  return invalid && !active.length ? null : active.sort((a,b) => b.level - a.level);
}

async function canada(place, now) {
  const id = await station(place);
  const url = 'https://api.weather.gc.ca/collections/citypageweather-realtime/items/';
  const p = (await get(url + id + '?f=json')).properties;
  const age = now - Date.parse(en(p.lastUpdated));
  if (!number(age) || age > 120 * minute || age < -5 * minute) throw Error('Stale ECCC data');
  const c = p.currentConditions;
  const icon = metric(c?.iconCode);
  const rise = Date.parse(en(p.riseSet?.sunrise)), set = Date.parse(en(p.riseSet?.sunset));
  const night = number(icon) ? icon >= 30 && icon < 40 :
    number(rise) && number(set) ? now < rise || now >= set : undefined;
  const days = [];
  for (const f of p.forecastGroup?.forecasts || []) {
    const raw = en(f.period?.value) || en(f.period?.textForecastName) || '';
    const key = /^(today|tonight|this morning|this afternoon|this evening)$/i.test(raw)
      ? 'Today' : raw.replace(/ night$/i, '');
    if (!key) continue;
    let day = days.find(d => d.key === key);
    if (!day) { day = {key}; days.push(day); }
    for (const t of f.temperatures?.temperature || []) {
      const kind = en(t.class);
      if (['high','low'].includes(kind) && number(metric(t))) day[kind] = metric(t);
    }
    if (!day.condition || !/night/i.test(raw)) day.condition = en(f.abbreviatedForecast?.textSummary);
  }
  const observed = Date.parse(en(c?.timestamp));
  const fresh = !number(observed) || (now - observed < 120 * minute && observed <= now + 5 * minute);
  // Use the station's sky icon when the accompanying text is blank.
  const sky = {0:'Sunny', 1:'Mainly sunny', 2:'Partly cloudy', 3:'Mostly cloudy', 4:'Cloudy',
    30:'Clear', 31:'Mainly clear', 32:'Partly cloudy', 33:'Mostly cloudy', 34:'Cloudy'};
  const condition = String(en(c?.condition) || '').trim();
  return {temp:fresh ? metric(c?.temperature) : null,
    condition:fresh ? condition || sky[icon] : null,
    wind:fresh ? metric(c?.wind?.speed) : null, gust:fresh ? metric(c?.wind?.gust) : null,
    night, days, alerts:warnings(p.warnings, now)};
}

function describe(code, night) {
  if (!number(code)) return '';
  if (code === 0) return night ? 'Clear' : 'Sunny';
  if (code === 1) return night ? 'Mainly clear' : 'Mainly sunny';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Cloudy';
  if (code <= 48) return 'Fog';
  if (code <= 55) return 'Drizzle';
  if (code <= 57 || code === 66 || code === 67) return 'Freezing rain';
  if (code <= 65) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Showers';
  if (code <= 86) return 'Snow showers';
  return 'Thunderstorms';
}

// Each amount covers the preceding 15 minutes. Keep the notice without drawing a chart.
function precipitation(series, now) {
  if (!Array.isArray(series?.time)) return '';
  for (let i = 0; i < series.time.length; i++) {
    const end = (series.time[i] * 1000 - now) / minute;
    if (end <= 0 || end > 60 || !(series.precipitation?.[i] > 0)) continue;
    const type = series.snowfall?.[i] > 0 ? 'Snow' : 'Rain';
    return end <= 15 ? type + ' expected now' :
      type + ' in ' + Math.floor(end - 15) + '–' + Math.ceil(end) + ' min';
  }
  return '';
}

async function openMeteo(place, now, large) {
  const coords = 'latitude=' + place.latitude + '&longitude=' + place.longitude;
  const data = await get('https://api.open-meteo.com/v1/forecast?' + coords +
    '&current=temperature_2m,weather_code,is_day,wind_speed_10m,wind_gusts_10m' +
    '&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=' +
    (large ? 5 : 1) + '&timeformat=unixtime&minutely_15=precipitation,snowfall&forecast_minutely_15=6');
  const c = data.current, d = data.daily;
  const night = c?.is_day === 0;
  const days = (d?.time || []).map((seconds,i) => ({
    key:i ? new Date((seconds + (data.utc_offset_seconds || 0)) * 1000)
      .toLocaleDateString('en-GB', {weekday:'long', timeZone:'UTC'}) : 'Today',
    high:d.temperature_2m_max?.[i], low:d.temperature_2m_min?.[i], condition:describe(d.weather_code?.[i], false)
  }));
  return {temp:c?.temperature_2m, condition:describe(c?.weather_code, night), night, days,
    wind:c?.wind_speed_10m, gust:c?.wind_gusts_10m, rain:precipitation(data.minutely_15, now)};
}

async function weather(place, large, store) {
  const now = Date.now();
  const canadian = place.country === 'CA';
  const log = e => { console.log(String(e)); return null; };
  const [ca, om] = await Promise.all([
    canadian ? canada(place, now).catch(log) : null, openMeteo(place, now, large).catch(log)
  ]);
  const alerts = canadian ? ca?.alerts ?? null : [];
  const primary = number(ca?.temp) ? ca : om;
  if (!number(primary?.temp)) {
    let saved = store.saved;
    if (!saved) {
      // Recover the previous widget's cache only for the matching coordinates.
      try {
        const fm = FileManager.local();
        const key = place.latitude.toFixed(2) + '-' + place.longitude.toFixed(2);
        const old = JSON.parse(fm.readString(fm.joinPath(fm.cacheDirectory(), 'gregle-v3-' + key + '.json')));
        if (number(old.temp) && number(old.time) && old.time <= now) {
          saved = {...old, place};
          store.save(saved);
        }
      } catch (_) {}
    }
    if (!saved) return {alerts, time:now};
    // Never attach another location's alerts or a previous day's forecast to the observation.
    const samePlace = saved.place.latitude === place.latitude && saved.place.longitude === place.longitude;
    return {...saved, cached:true, days:[], rain:'',
      alerts:samePlace ? alerts : saved.place.country === 'CA' ? null : []};
  }
  // Some stations report temperature and wind without a sky observation.
  const hasSky = primary.condition?.trim() && !/^(n\/a|unknown|not observed)$/i.test(primary.condition);
  const sky = hasSky ? primary : om;
  const days = ca?.days?.length ? ca.days : om?.days || [];
  const today = days[0];
  if (today?.key === 'Today' && om?.days?.length) {
    today.high = today.high ?? om.days[0].high;
    today.low = today.low ?? om.days[0].low;
  }
  const source = primary === om ? 'Open-Meteo' : !hasSky && om?.condition ? 'ECCC + Open-Meteo' : 'ECCC';
  const result = {time:now, source, temp:primary.temp, wind:primary.wind ?? om?.wind,
    gust:primary.gust, condition:sky?.condition || '', night:sky?.night ?? om?.night, days};
  store.save({...result, place});
  return {...result, alerts, rain:om?.rain};
}

// Same classification and line artwork as weather-core.js. Embed PNGs for offline Scriptable use.
function iconKind(condition, night = false) {
    const text = String(condition || '').toLowerCase();
    if (/thunder|storm/.test(text)) return 'storm';
    if (/freezing|sleet|ice pellet|rain.*snow|snow.*rain/.test(text)) return 'sleet';
    if (/snow|flurr|blizzard/.test(text)) return 'snow';
    if (/rain|shower|drizzle/.test(text)) return 'rain';
    if (/fog|mist|haze|smoke/.test(text)) return 'fog';
    if (/partly|few cloud|mix of|mainly/.test(text)) return night ? 'partly-night' : 'partly';
    if (/cloud|overcast/.test(text)) return 'cloud';
    if (/clear|sun/.test(text)) return night ? 'moon' : 'sun';
    return 'unknown';
  }

const artwork = {
  'sun': 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAAANlBMVEXfnybUlybUlyjVlyfVlyjVmCnTlijUlifTlijUlyfUlyjVlyjVlijVlyfVlijVlijVlyjVlyaOp2OsAAAAEnRSTlMALKjr/jdDmxdNkHfFbdn18SHE6BNQAAABzklEQVRo3u1Z2ZKDIBCUS8Hb///ZVZCIioowk61U0W9rtJuBOdmiyMjIyMj4OgilBFWAcc4w+QWfIRAFykWgzAL/KUAWAVQ/rTivwFbrjSlCQt98xBJTQS4v4qJPx1SIwsIfFX0sTMHwx+SPwC8D1xFte/BOXim4FkhV0xm1knsLYvkP/te0/IO28b+TgI7xHVgHwbots+cn9IApo7TLH9oZgzUCLOuplbBaGctqFVQw/EIveaidR7LWz0aQ6im9oWR2jck4zh2oPtHp+HjS507T+XWNYb4kzWCqD708TQVigtSB6/9Nh/b0ju+E7qbMaxNSI5repWwGsEfjHceiPr5lJFRjTZfTbcDq/VtDoTHfPXuVTTtGgdx2Wmpz1MYmqCd+YZMl3f68FCi3kkftd4/Zw2PB5RbFWIB/BgfAe5GHAzUOHiM5teg85qLkioCdTY2jjoj1AL2i2Zp8OGhTk3uImlyI0XQVDhloV3HuixRwX+R2dn3b9vCd3ewxTmf96bBhx9lTdw2yPdfzQed/5yVO86mdcNxnCRMO9oyGPmViz8lfmfRR7yrwb1u8gLwv8loFVGMu8fuXgr8vgH53jX77jv//g4yMjIyMjDj8AfhbEE69/9O+AAAAAElFTkSuQmCC',
  'moon': 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAAAP1BMVEXfnijRlC3UlijVlyfVlyjVlijVlifVlynVlyjVlyjVlyfUlyfVlifVmSXVlifVlijVlijUlifVlijUlijVlyfHDi7rAAAAFXRSTlMAEEVugacqN8z+607FInnb8Jz1HeOYvtn2AAACHUlEQVRo3u1Y27KDIAwsSFTAekH//1tPAVspigWMD2eGfak6nYUsZBN4PAoKCgpuAKEVA6hvYm9Yyw3ELfSy4x888el7wR0QbHrauvR8wOZnH2ZGx9fPhEtPVvEVNK83/dSj8ter+swIX+tHeQN/N9tXql8aTH0WO/33O8XepWb7qE0T7Agmjx97AMn9NUVeZLHflKjb1CQY7MfESjSis1Z4vqOzrsUMoD/6iGR2Wo3F/yjxVtlQVf5XovbrkgmtttqLAWga8eOpyi/ruAAaElsvzYgQQnC79EghQLA2Chw/aoMp2+PUZREWwnj4Zb84cbVZISwDOUwzV6SrpnpKAfx6DOdztK0MXEkHcTpFYnu94cJu7X6Y2tqO5QcBR2btYrIjjCzzuND/dM1KrS1rV+WEETS7DfPWdC/ApKRpI4wRlUV+HRu4SFJrOi44vk6DO0JSqYutLBJE3gAmE+LOe7QH2ySnrQJLsYPZbKckftt4qTnuz21OO8PiZ2WyJr3ji64sVOWVUZNswaqwwZ6zctyb8Rhp6yW/SsdUlqdIz+IN7c8EqkZzzsqtDMRawRJKIWJjVPkN9/ugD0cJQdhoXS7RSL8Bb6PxZ9mw1YWWyGwMwaqsJwrVW+paso+PXqr9ls25jOJi6Qa3DAiU8453Y+TQYxwVDCQc0LeoNzvELS2vndnm9hNnqGXPJgDG5A0XgwUFBQUFBQUFBQX/F3/TEx1ti2FWpwAAAABJRU5ErkJggg==',
  'partly': 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAAAclBMVEW6kEd6gn2TiGXUlijVlyjVlifVlyjVlijVlyjUlifVlyfTlinVlyjPlS1he5VmfZBhfJZhfJZhe5VhfJZhfJVge5Zhe5Zge5Z8gntufomMhm54j6aTprmpusmesMGGnLFqg5u2xdPj7PPt9PrS3eeCmK3sM/w/AAAAGHRSTlMAJxjw/q1gRfw7st7KczvR/vC6qVCW3XKLIW9SAAAC4ElEQVRo3u1X23arIBCtqNE0TZREPW3VRiX5/188cvEuMhC7Vh/YT43VvZk9zAy8vVnsAud36ZHrueg3BXzP83wrYAVewqEVOOzGtlZTB/8AfFMJWlOwDx2z6qN2gxRafqPEUAGIAuM3EUDsQ2XswNfMlwYNVKowFUCO40wXC06VRGEUOwp8FpPn+sHoKXizrUsMfzEvevjOyjsvAPmhN0Xo7zl4eL5neMWZGY6CvzWfwu9+HnfiD7g978Hw5J3bFLzAOkCU0nS5gXl9LXCiVKc5FWKPP/YwSLJUHtgOJlGecG3DsNS4L/PTGeadV/913iUEX55LZDgIpiShnOQSfX7FcYyvt8R8NwUyG1CK4xGuFzinQ6u1W9J5PZEojeeIkvYzQPdAog8IW2gKTktzcLyC7xBSen1XRv3PRQr65edFWZY/90r8rEJA0gECgj+vGyLwKPijr1AtoLaI81c1GePx5AonwH5SJPnCl9+QGUr2/Kbmn2KxTVFGee5kiZopJJoCi0JjBj0bIlPAuiHMWgVi/q/yE8JSnWXRLdUou1mzYwHU6/ykqfqawCm4e7iT2UgrLCcylKOyw6lOmoVJzmYAkxCoWcAgPsTIRGnGP2ykAm3F3YuiyLsgYAcbMfT77il3aIikznUU6GwMP/vIS7UATQdzK4OZdHR7/uoJ42/dqjQq24k4e/kAsg8KMJN4fysaDXoiKlsRAtdHGt6PwTrs1l7tLiAsgB9tfvJQdL/uCoWAm3OJatOj/hKYbJfvBoqt9jrcT6lDlQk/700ygeF+mkkmjBr1VpaH+2lmlmKVwHA/xUZ7VGnRcD/FxhEUsHZ0Nc5BBetG6cYY3oSq0DoY10GuahUd8OpJSwlIs+O4GfUijXaNsEE31Ro4//TnQal1sOAmwSdaP/Thd7drN5Pz510JzWPLOAYtRHp3zwRr8kOPjqNUZ3B2jcPvGE6S3iDQOb5bWFhYWFhYWPw5/Ac/+u9bFMZXzgAAAABJRU5ErkJggg==',
  'partly-night': 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAAAbFBMVEWZiGKZiF/EkjiPhmrUlifVlyhmfo7UlijUlijTlinVlyjVlyjVlihge5VhfJVhfJVhfJVkfJJhfJZhe5Vhe5Zge5Z1gYJ4j6aTprmpusmesMGGnLFqg5y2xdPj7PPt9PrO2uTW4OmCmK2eilwG26uAAAAAFnRSTlMAFjVMjp0psP7yWM7fka7w/s6ButtyIdfm7gAAAmJJREFUaN7tV8t2gjAUNAaiaCFaaYEKpNr//8c2D5BihHtD7Okis1IWM9zHTMJqFRAQEPAEkDWN4pg8iZ1Fm61C8hR6atglmH/6XbIdwHuP2H5Iv33xzR/1zNFaVhL7pSfdaGPZevlr55ffdD9SjSfyJ30C/8bMlfleIvKiX7/7711ArU9y64lvgVjxr28PPAtQ1Z8Bv+8hJ/dL6XVNlcFGrvJpNLWhySh3pOv2PgvY2R56CrvElmtrf1Omdip/Q9hYJrAy1vDSI8sKsTTjhx+8H+lyCXbnsVdF3uG0dBCjdSHpYYzTssiIf+0Q4wcL0iUC++EI+tcvyqqqPs61+XtcMIpkcAwY/qJphcFnqR/l7goDG2v+uhFDXK5aYZGAXhSmX78VI1Tqeba4ApJLnrO4R6MUXNe1F1ANurbikQJ3FOiGTFT/rfxCqFHn+TFL8Z7YmDVVBTR2ftHWvSd4ilyozmjSYYV4hGpgO47z3U5FBZss4FcJWFfIk+XLBET7UEBcynNZlkVXBGYUyVefD2IWbVOgFY595dW8gBxHjXP2ybDXVxj/Tz7VGGdnmr26ANlvCrAm6XwrWwS9MM4GlUAQvR9CJSxkV1UBH2h+8QlMPwJcznvUsB7RaftOoITFq+xQ7cKvs2leIH9wwsyjgU2ZO63QnwgAW8TdltQMGRBHJ+cZANc0nTiGJwE1mrMPCmhUcOtNaxbwsMucsggR14Q7pCnqwHnDnwcV7mKBPNH6Qx9+cenP5OJ6noXTtSU7oIH84KEcyY//ZHvL4ezoy68Go2kGgcP1PSAgICAgICDg/+Abkb3XbVC75IsAAAAASUVORK5CYII=',
  'cloud': 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAAAPFBMVEVddJZgfJZgfJVge5ZhfJZhfJZhfJZhfJZgfJVifZVhfZZhfJVhfJZhfJZhfJVgfJZgfJZge5ZhfZVhfJYol4aGAAAAFHRSTlMAJEdxhOL+8apgFIDr98o7wdwdiyPO2NIAAAHaSURBVGje7VfZkoMgEFwYiIocmvz/v27EI25WYDjykKrpR7F6TnqGnx8CgUAgEAhfBsZBPAGcfYKdC3k70PWDaks/6tsbOtHQhPhHv8C0MsHsyW+tT8Ykb8EPZqOzwL3Lyg39/k00SM/KpN/yAVvJ+zb85sJT6PzR1IJ/dldnbKqPgcedXM1DOT/TCRdXC+W91PvmqfsjmSAZv03+jsh5nsSQr1AWEf/9dLVtZjUcqgvFWT10hgkHPoBk3EqeLdwsLlFs12ZE/VjfC/Gw3S6BiJ5Sr7CHjJDFZiOZJv4KWuL5T44lvDrc17bP7TznfTMu9s/GP49Fg1dNqcDH1fmM3L9ZmONjYlU3WzEL2VJqEwxf1g8RiIUADUaId1LHzmrXKghLGMQLhIQKsyzq3tUvOzaoMcsAe1Tz+6vUXR24TPUJwWf66mBA6XMaPMQTtFxi4KqUrQzApw0Ei9yqBsE2dXVb1I7IRWuyLsekYrnJptpAROx4Cy2KCpqODgsUmIlxjFW77ILUyJwr66xsYuhXzmTE2gLrwlWkqbjFa/tJgkPSHsFjV8fzZofHsfx2aSngfxfyPNg7KpemkF5iHyBKlESR94Rig8gowfMRUvAIJBAIBAKBQCB8FX4BlMsaM/PUTJkAAAAASUVORK5CYII=',
  'fog': 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAAATlBMVEVbeaZkf5Ffe5dgfJVge5ZhfJZhfZZhfJVhfJVgfJVhfJZhfJZhe5VgfZRhfJZge5VRjcNhfJVhe5ZhfJZge5VTj8FTj8FSj8FSjsFTj8FS0SMsAAAAGXRSTlMAHEBXdi0jgKnp/udOE/eWL8nawrWpuut4q79xDwAAAeNJREFUaN7tluuSgyAMha1QpCKIdnt7/xfdaUTX7nhJIs62O3w/FU4MyYlkWSLxrzjkQkpxVLuIq0KfyoDRlY0sL3T5iqtj5uGbcoIiWhZ1Oc2piiJv+89v60qpzKpcDtWoI+gr02npfPy0Ooen2/VbEGr87xeViRLBtrNHYbvGKrYFABEnpl92xZd8dVF0EmJuAbw+MQ2RaxdaZeETNbsMI2st7bdQaU/XL37cZBb9KngpDIOnbfTKCUOm1CoEfS0Qa3NGIxUz1prmaZSGpO9pDoVWPR8JARpa3QR17MGhUnI26938gqZ2ttK0CI7e2KohDCWxOHzmgEo7lB2gR6n6YRsq8ee3tPQAYAeUozXZNx0C+/PhBkA7mntEsNEh1kG1ODeqCrmR16b9RkyVGUajBSCPioDEni152I0+DNcdxHEdsPijJf5wAjWhOeA0y7On6KtnAga7evjpo/3QXZHx//7h2mJWry2dPvzVKANAji5eiOWg7zwhQOa/hgjr+3zJsX9/+UVm4DjjJZe1xtVA6wNDP5F4U/zlupmLXwhwe0TgtpBADP3Hw/9dBvvXIJH4JOiGILY/w9I3ij5rKJFS2DuD/WuQSHwQ93UD3DfpYyy8JcIVE+D6zhnsXoNEIpEAvgEKHmLvQbC3xwAAAABJRU5ErkJggg==',
  'rain': 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAAASFBMVEVdfaNgfJZgfJVge5ZhfJZhfJZhfJZhfJZgfJVaha1hfJVhfJZhfJZhfJVRjcNge5ZgfJZegJ5hfZVTj8FSj8FTjsBSj8BTj8H8e2fgAAAAF3RSTlMAJEhxiOL+8aoSgOv3yi/cwTodqe2DemWPaRgAAAIZSURBVGje7VfbkoMgDFXACnLR1V7+/09XwVpbFRKhM7sznMeIJ/cQiiIjIyMjIyPjn6EklI2gpPwGO2HVZUHNiUjKLhp5+UDNEqpgG/oJKpWKUq/slnKlrCIp+Kma6TR1gReG8KeMJQiPY5If8aCtk/M0/GrHUlqn0OD4W7P3reTxGoifwqmn5/lLGTDRaThfSzYGOu5EMECVv5s6m6O25ezEhLI///jP9KvW7pDZMKAaYevpIREqDLUTIui3qNYaLhoWqJLNjQrIX8/5eEno+jkCATUlXm4jKtCwWUcwTOTldAXnXxkWsGoxX2reoxSMXtjIKuM7M/O3DZbcOeH6wnOiccaf7n7R+q8JN910xF3YT6lWh8VaxY946nPBfuyi+ItiCpL0OCBj1yp6XKrUnyAgxDHLNN3r+GVHH84YmW4Rqfc+mLj7b4GN9F4gCGg+h3HIYzXH8zsFex6kUkC/reAwyalycFimiarI02hJ1mXfqJg6WUV3smfYkRSzyDvQpPeyAKFXPo4mapedELoy28g8By/9yDsZsLbQiPcpbPF67kXUAGkX56Gr43qzg2NZfuuw8+R9IcehgyyEgqmT9BX0ASKe7wOc9agnVEkYIgX81CMw44+gH4YeL4FDXB+PK1qCwO0xwmAlOAferYNIsA7csBIErHECK8kO/B8H7hvjIBIEho1xEAnSgztagtIw3E9IMjIyNvgFyFcs4BnxdxQAAAAASUVORK5CYII=',
  'snow': 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAAARVBMVEVXgatgfJZgfJVge5ZhfJZhfJZhfJZhfJZgfJVhfZZhfJVhfJZhfJVRjcNge5ZgfJZhfZVTj8FSj8FTj8FSjsBhe5dTj8IcLxd9AAAAF3RSTlMAJEhxiOr+66oUgPfKL9zBHanr/nam4IQ60XAAAAItSURBVGje7VjbkoMgDFUuCwqo1bb//6mrUq3tSgiCM90O58lpnBNy4SS2KDIyMjIyMjL+GUpC2QhKyjPYCeM/K4QkVVr6esNuoVhCF0z87CCZi1JvcsP5xhknKfipetBpahNfGSKX31iC9DwO+5YP2tjfZRp+tXNSKlJ4sPyN2bOVMt4DgSmse3qcvxSeI1oPx3tpzoGOe8ObIA7fpnauUdNIdkChWkT83eZqt4HVMKgeYVv14AEuDJ0Vwht39SqDGpeokj0uKqJ+nZTjkNCLRClET1XPsAM60Cya600TeQbN8fybg3lOtR6fa9kFORijmDOrDPTOg7+pQ8ltEPZeAG/UkZOkauAxYdVNR8zCbppFytmsPF7iKRTCbGyj+ItiSpIAAhCxaxV1tyqFC4RE5WaZ1F3ELzvaqTEi3SKi9gwmbv6tmDO9ZyAoffbDyeP0fMTBXilTOaBnO2Cum5aqBs42TdRFwEVLsi5DUiFdNyQIgNiRFFoECpoAhwUK8MCpo3bZCb6R2UTW2Tv0I2cyYm2hEVsFbvFa9iJqkLRr8NjVcd3shJZ46OXLGbH8kj//SwSg7VC5VAfp0R8g1fJ9EHb6oE+okrCAEshDH4EZHwJzuZijVgR7UfTD0M8PoVYMfT/012HEdXwwYVYUbsMGtzDrZzgYk7BiN0WAFcV/uT8p7u/dAltR6IcX9CFWVADDGwze+hkRnF+D07voOy7auVp0uppallPnQcZ34BdkVzgjRjE41QAAAABJRU5ErkJggg==',
  'sleet': 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAAASFBMVEVdfKBgfJZgfJVge5ZhfJZhfJZhfJZhfJZgfJVchKlhfJVhfJZhfJVRjcNge5ZgfJZef5xhfZVTj8FSjsFTj8FSj8FTjsBTj8EtZe6pAAAAF3RSTlMAJEhxiOr+66oTgPfKL9zBOh2pebntg2XO3zsAAAJhSURBVGje7VjbcoQgDF25FFjRrZXW///TKqzWIpdg2Jl2xvPU0ew5SQhJ7O124cKFCxcuXPhnaAhlMyhpXsFOGH/bICRRdenvO3aHllWUYOItgGoSjd7lhvOdGCc1+Gn7pNPUJV51RK7PWIX0PJ318kF791zW4W8DnlJRQ8Hx913oXSPxCiRN4eTpef5GZFx0CudryeZA4yyyCeLp2/SwZ9T3kp3oUPbH72mbYXe1H4Wn0YFqhO27By+Q6KjtENm41e82qGGJatjzogLOb5ByHhJ6bVEtoKbUT9gFFditPTebJvITNIfz7xzLeLW5z7UcigTmKGxm2y5l8+Tv76XkLgh3LxIWd+QkUX16TLjuphGzcFhmURstVo5v8TQVgn35QPHfbkuSRCIAgV2raLxUafqAgFBxlqW7C/yyo6M9RtRbRNrQiw43/zbYTIdeEFB/ziPKE1U+IxA6yloC9NUCLHbTap1BtEwrVVHiolVZl1OtQsZuSBESzY7U6EXJhiaSwwKE9MC5o3bZBbmR2SPPOTv0kTMZsLZQxFYBW7zWvYh2QNoteOjquG12Qks49PrlDFh+yeH/EgV4QBZCxdqT9OAPELV+H5R5X/QJ1RBWcATy1EfghT+C4ePjUNqjGbM2UKjPafr0+adpGjM2YHzNZJPXlsz8yGRsSgI4eOcJBG2KAvhKCwRtoLDO+ePHEwjanA1gNDMs4/LHiA1A+c4t9bPHGLBBBWA8AVM5gEAEqADGo3OHMxgxJWQizu2ryCACOLSEkEDMBqhggr/9dQ8iNij4vag6cGkBKbwgLRf+M74BG7MxwYRC8O0AAAAASUVORK5CYII=',
  'storm': 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAAAXVBMVEV3fIJgfJZgfJVge5ZhfJZhfJZhfJZhfJZgfJVofo9hfJVhfJZhfJZhfJVge5ZgfJZgfJaBhXVhe5bUlyfTlijUlijLlDDVlifVlyfVlSjVlijVlyjUlyiWiGN4goHsnHVDAAAAHXRSTlMAJEhxiOL+8aoUgOv3ytzBOxwvm+/+4a1aRNE5kcS/DmgAAAKKSURBVGje7VjZlqMgEJXFKOIyRO3p6WX+/zNHisQ2CUsp8DDneB+juZfaC4vixIkTJ06cOPGfgVDGFzBKcrBTXl5WVDUVSdlFIy9PqHhCCf5Cr9GmkiDd5txSbsRKmoKftTe6jhnHC0Lr+288gXsMk3zyB+vN73Ua/tZyUlalUDD8vTXxSR2vQP0URp4d5ycycESjcDyXwAdd3BtBB5X+ahogRn1f8wMdCv78y/+O2pT2sDMaBJUjfNs95A4JwqBDBO0W5Vbh0uEcRfitUBHxU3W9DImuurdARE6JH7N3ZOCV3zSCbqI/Rpd4/s3BAqdajy+7Wu0SWFwLnm2vCP6+2UtujDB14XmjMYc/XP2i948J0926iFmodKhbZ7KW8S2e+UyAh0MUf1FoJ0mPATJ2rWLuVGX+ACEh3Cy6u1fxy07n7DEy3SJS2R6QuPm3AjxtcwRF9ecwnDygHM9vBGwWpBJguQWcQU4VA2eaXhFbBAKeQkuyLvtaha7kNrqSPc2OpuhF3oYmvcMCBdX6OJqoXVYjNDL7yDgHhz5mJqtxdG0ciLWFBe+naprnyX581OJ134uYK05v8wLLQ4pdHbebnQXAP738vC6/VXig0MeF/BHfmn/+dj4fMEkueHuQv8ReQMT9fvCEv17+fVcoQvmLo4dJ87/ZQnPoEviC3xDgtJ+ithiBP8v3NMA7BOBPNn4K/E02fgUBHrPxFx+QQPn4TYAP3dtQaCAASb4BWvEJ/CMFXOP5nmECvCK9p8b5EclzKbvAk4vmz9QCy9pKb9BSUzyfE0Qb8JVR4Msx8ZNhytsvTMG9ZxSAfM030QqRuWObmZahCFZ8ZC4ClbsIVO4i0EmUM8TahgOT4B8abCyzy3UyqwAAAABJRU5ErkJggg==',
  'unknown': 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAAAQlBMVEVfdpdhe5VhfJVgfJZhfJVhfJZhfJZgfJVhfJZhfJZhfJZge5Zge5ZgfJZhfJVge5ZhfJVhe5Zhe5Vhe5Zhe5Vfe5e8AANgAAAAFnRSTlMAJBOJquL+SPegzG1YwerdYPE6LIBAZzxS6QAAAr5JREFUaN7tWNty4yAMDXcC2AFv8v+/ugac1Em5CHBmZ3Z8XmpTKokj6Zjqcjlx4sSJE/8dEP6ibUIZ55zGNyGOdoUkjxD+7bo+KH2oD73Z52Z9wdszPST0SIbZbE5h8XkcPWweU85n5J/ITREtRFy2mwcyat+6nBlB1pTLZdA+KRIhNIo/Ta99DUrlSqLqrKdwAFaJL1QUQ10OhA+/FhyWIx4IgF4beGRfFBEjO1oC2YYzC9nsYD22S3jAllCaoM04rprsY5dqL0xcrFv3+1eNOaap/l0Yf4H9aTP4AZEqi8XxHVxfWW5QT1nekxDjd0q5TFni6wTUDPwjyz8IXe1Cqeg5qYA+LKD4scRWt+MFeQ/u8wgS/gVaFLMfS/atl3SCw8vkF7v72TPk3qP95MgMfeJ84e56SaXomN/3tDvYWUw6CHXQ6wCxN0VOdrqAnQCpdC3sOyuZ5HVZTYD+o/VUhTKVvWT4JrgWd4h0o0FRLbZ4FWC99tHr/plBUFo+p0UB1XOA0vl74VqyTwDMLeUTBCXnKh1oCK52Bn8LkXlFCQTlaiB4rwqqud0KDBVvegZygjLKGbJDehpQztB9RIx2DrIsk5H+2MBKJgywwTXJVwKitJBFQe8A+2slyrFSqMCNKBkE6oBUFRHU8tHxh9A5Q/LeBQBE6SJoqSGzgizgOuG3zs1hqgYh0o5l5CAvyLaTWKiDePkWzQbBFOnjhi9pmj1Dc5tS5xORxMRd28jCC7Ns8dD6oXl4UmX3HAUABh1padonjSh6qN5CaLf4Rg8VkmzY1PlvB1bVIQodHN3pbWhmMuUU73mVyzgA60lmkvIRHMzDAvHgb0Qs9k6nOU7CKGAkVsfyHFCEULdJ5MbLMdPyp839VPkAad4Ba/85uYVnufN2qA9jIht+qswoOUD6s/jqrezEiRMnTvwb/AUNtxg/a86nKgAAAABJRU5ErkJggg=='
};

const weatherTints = {
  sun: ['#FFF1C9','#473B26'], partly: ['#FFF6DF','#393329'],
  moon: ['#E7E4FF','#282344'], 'partly-night': ['#E9E7FB','#302D47'],
  rain: ['#DCEFFC','#1E374A'], storm: ['#EDE1FC','#3C2A52'],
  snow: ['#E6F8FF','#234354'], sleet: ['#E0EDF9','#273D55'],
  fog: ['#E9ECED','#383C3D'], cloud: ['#E4EBF3','#333D47'],
  unknown: ['#F4F6F8','#353535']
};

function render(place, data, family) {
  const widget = new ListWidget();
  const small = family === 'small', large = family === 'large';
  const colour = (a,b) => Color.dynamic(new Color(a), new Color(b));
  const ink = colour('#0B1726', '#F1F1F1');
  const secondary = colour('#47596A', '#C1C5CB');
  const accent = colour('#7637CC', '#C7A4F5');
  const kind = iconKind(data.condition, data.night);
  const panel = colour('#FFFFFF', '#2C2C2C');
  const sky = new LinearGradient();
  sky.startPoint = new Point(0, 0);
  sky.endPoint = new Point(0.88, 0.85);
  sky.colors = [colour(...weatherTints[kind]), panel, panel];
  sky.locations = [0, 0.72, 1];
  widget.backgroundGradient = sky;
  widget.url = site;
  widget.spacing = 0;
  widget.setPadding(11, small ? 12 : 15, 11, small ? 12 : 15);
  widget.refreshAfterDate = new Date(Date.now() + (data.cached || !number(data.temp) ? 5 : 15) * minute);

  function text(parent, value, size, bold = false, color = ink, lines = 1) {
    const label = parent.addText(String(value));
    label.font = bold ? Font.semiboldSystemFont(size) : Font.systemFont(size);
    label.textColor = color;
    label.lineLimit = lines;
    label.minimumScaleFactor = .73;
  }
  function row(parent) {
    const stack = parent.addStack();
    stack.layoutHorizontally();
    stack.centerAlignContent();
    return stack;
  }
  function conditions(parent, key, size) {
    try {
      const png = Image.fromData(Data.fromBase64String(artwork[key]));
      if (!png) throw Error('Missing weather image');
      const image = parent.addImage(png);
      image.imageSize = new Size(size, size);
      image.applyFittingContentMode();
    } catch (_) {
      const symbols = {sun:'☀️', moon:'🌙', partly:'🌤️', 'partly-night':'🌙', cloud:'☁️',
        rain:'🌧️', storm:'⛈️', sleet:'🌨️', snow:'❄️', fog:'🌫️', unknown:'🌡️'};
      text(parent, symbols[key], size * .7);
    }
  }
  function status() {
    const alert = data.alerts?.[0];
    if (alert) {
      const [tone, background] = [
        [colour('#70500A', '#FFE096'), colour('#FFF1CC', '#403219')],
        [colour('#893D05', '#FFC088'), colour('#FFE7CF', '#482817')],
        [colour('#951631', '#FFB4C0'), colour('#FFE3E9', '#4B1B2B')]
      ][Math.max(0, alert.level - 1)];
      const bar = row(widget);
      bar.backgroundColor = background;
      bar.cornerRadius = small ? 7 : 9;
      const padding = small ? 3 : 5;
      bar.setPadding(padding, 6, padding, 6);
      text(bar, '⚠︎', small ? 12 : 15, true, tone);
      bar.addSpacer(4);
      const title = alert.title === alert.title.toUpperCase() ?
        alert.title[0] + alert.title.slice(1).toLowerCase() : alert.title;
      text(bar, title + (data.alerts.length > 1 ? ' +' + (data.alerts.length - 1) : ''),
        small ? 10 : 12, true, tone, 2);
    } else if (data.alerts === null) {
      text(widget, 'Warnings unavailable', small ? 10 : 11, false, secondary);
    } else if (data.rain) {
      text(widget, data.rain, small ? 11 : 12, true, accent);
    } else if (small && number(data.wind)) {
      text(widget, 'Wind ' + Math.round(data.wind) + ' km/h', 11, false, secondary);
    } else if (!small) {
      text(widget, 'Gregle Weather', 11, true, accent);
    }
  }
  const header = row(widget);
  text(header, place.name, small ? 14 : 17, true, accent);
  header.addSpacer();
  const time = clock(new Date(data.time));
  const savedDate = new Date(data.time);
  const older = data.cached && savedDate.toDateString() !== new Date(Date.now()).toDateString();
  const dateLabel = older ? savedDate.toLocaleDateString('en-GB', {day:'numeric',month:'short',year:'numeric'}) : '';
  if (data.cached) text(header, 'Offline · ' + time, 10, true, accent);
  else if (small && data.source) text(header, time, 10, false, secondary);
  else if (data.source) text(header, data.source + ' · ' + time, 10, false, secondary);
  if (!number(data.temp)) {
    widget.addSpacer();
    text(widget, 'Weather unavailable', 13, true);
    text(widget, 'Tap to open Gregle', 11, false, secondary);
    widget.addSpacer();
    status();
    return widget;
  }

  const today = data.days[0]?.key === 'Today' ? data.days[0] : null;
  const range = dateLabel || [number(today?.high) ? 'H ' + degrees(today.high) : '',
    number(today?.low) ? 'L ' + degrees(today.low) : ''].filter(Boolean).join('   ');
  const condition = data.condition || 'Sky data unavailable';
  widget.addSpacer();
  // Keep the icon directly on the panel, alongside the reading as on the site.
  const current = row(widget);
  conditions(current, kind, small ? 41 : large ? 65 : 56);
  current.addSpacer(small ? 5 : 9);
  text(current, degrees(data.temp), small ? 35 : large ? 48 : 41, true);
  current.addSpacer();
  if (small) {
    text(widget, condition, 12, true);
    if (range) text(widget, range, 11, false, secondary);
  } else {
    const details = current.addStack();
    details.layoutVertically();
    details.spacing = 3;
    text(details, condition, large ? 17 : 15, true);
    if (range) text(details, range, 13, false, secondary);
    if (number(data.wind)) {
      const gust = number(data.gust) && data.gust > data.wind ? ' · Gust ' + Math.round(data.gust) : '';
      text(details, 'Wind ' + Math.round(data.wind) + gust + ' km/h', 11, false, secondary);
    }
  }
  widget.addSpacer();
  status();
  if (large && data.days.some(day => day.key !== 'Today')) {
    widget.addSpacer();
    text(widget, 'Forecast', 13, true, accent);
    for (const day of data.days.filter(day => day.key !== 'Today').slice(0,4)) {
      widget.addSpacer();
      const line = row(widget);
      text(line, day.key.slice(0,3), 13, true);
      line.addSpacer(10);
      conditions(line, iconKind(day.condition), 24);
      line.addSpacer(7);
      text(line, day.condition || 'Forecast', 12, false, secondary);
      line.addSpacer();
      text(line, degrees(day.high) + ' / ' + degrees(day.low), 13, true);
    }
  }
  return widget;
}

module.exports = async function (preview = 'small') {
  const family = config.widgetFamily || preview;
  const [lat, lon, ...label] = (args.widgetParameter || '').split(',');
  const fixed = lat?.trim() && lon?.trim() && Math.abs(+lat) <= 90 && Math.abs(+lon) <= 180
    ? {latitude:+lat, longitude:+lon} : null;
  const store = observationStore(fixed ? fixed.latitude + '_' + fixed.longitude : 'auto');
  const place = await locate(fixed, label.join(',').trim(), store.saved?.place);
  const data = await weather(place, family === 'large', store);
  const widget = render(data.place || place, data, family);
  Script.setWidget(widget);
  if (!config.runsInWidget) {
    if (family === 'large') await widget.presentLarge();
    else if (family === 'medium') await widget.presentMedium();
    else await widget.presentSmall();
  }
  Script.complete();
};
