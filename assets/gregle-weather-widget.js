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
  const night = icon >= 30 && icon < 40 ? true : number(icon) && icon <= 4 ? false :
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
    '&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_gusts_10m' +
    '&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=' +
    (large ? 5 : 1) + '&timeformat=unixtime&minutely_15=precipitation,snowfall&forecast_minutely_15=6');
  const c = data.current, d = data.daily;
  // Match the freshness window for the current reading in weather-details.js.
  const age = now - c?.time * 1000;
  const feelsLike = age >= -5 * minute && age <= 180 * minute ? c?.apparent_temperature : null;
  const night = c?.is_day === 0;
  const days = (d?.time || []).map((seconds,i) => ({
    key:i ? new Date((seconds + (data.utc_offset_seconds || 0)) * 1000)
      .toLocaleDateString('en-GB', {weekday:'long', timeZone:'UTC'}) : 'Today',
    high:d.temperature_2m_max?.[i], low:d.temperature_2m_min?.[i], condition:describe(d.weather_code?.[i], false)
  }));
  return {temp:c?.temperature_2m, feelsLike, condition:describe(c?.weather_code, night), night, days,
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
  return {...result, alerts, rain:om?.rain, feelsLike:om?.feelsLike};
}

// Transparent weather artwork is embedded for offline use.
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
    if (/wind|gust/.test(text)) return 'wind';
    return 'unknown';
  }

const artwork = {
  'sun': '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',
  'moon': 'iVBORw0KGgoAAAANSUhEUgAAAJAAAACQCAMAAADQmBKKAAAAe1BMVEXW4czr8fTx9/3i7vzw9v34+/7f6f/0+P76/P75+/7n8fzk7/z0+f7w8PP/87vi7/z+873+873/873/9L3+9bz/9L3d7Pz2+f7r8/3g7fv6/P7w9v7z8db2+f7h7vzr8/3h7vzk8Pzf7f/h7v3d7Pzg7vzc6/zv9PLl8P0A/QgYAAAAKHRSTlMAKUlSk6gI0/7q4Or+C0DHkfC0/k7ZofLrQvX+EvbS/oOLIf7n9v4ZaJjdSgAAA9NJREFUeNrtnGtXozAQhskQAipIlbUW26VVqfb//8It2N3troQkc8GeI+93kufMzJvLQBtFs2bNmjVr1qxIAcRaJ0dpHQMo83UoBrROs09KNXwFDQyxnDQ9kNJXmV3Xk9PcZKPStqCK4IDOHMqL4SdvddhMftEpXThZllieXdyxG1Clbhx7Sd9XP3hxTOKDk6W2x6tqwcoDV1481gBBVT0w4hRLP5zs0VYouqoqxReelSeP1fPR3RGIzfhOq/+VLQi3R56KyfjGy1zjJR0tOiAe4/uZ/aTYNsp9B8Ri/NrTXb1sq3Rn+k4LOg88BvBkS+swH0B048NTCI/94KE/gMjGD+R5shbt3QmIaHwVlC/7ImTiE091f0viWYXxDGfseNKtzvSwQFstZP3pNbBt/EdDY/LdvqwZG6TBM+k8VOBJg2OCYJ61kQQyaTDQp32MNWVJME8+tI+xFXV4wvJ8Y4k1i+3DE5aP3A/pC2O4w/I8GRuQuHWoRwTQ6FzEzRVR0Xk+Ohft+KHWCJ50dEjaAQ1TQeMlRDvCqicMkKNcKYd8VIByR7lSrkE3GJ6frlHxF0XMIu2q6YhylW7WGDmzgW42KBTPOnaNi27HxDggd3lgG1YpDshdHsiWXoHjWbsnQzY9Acdz4zM0CkjjgJyuRwtn+vWSPvOwsCUk0RTvBVucxIDiSwNKkEA7KaAUCfQsBXR1YUAGySNWQ+rSgLCu3yb0uXmByksDktrL0EDbiwPa0CfnBRL6eAAPJOR7PJBQVeOBtnzvU8+FXqmldrMCD9TI5OyAJ5Lx2fWlhajEA8mESB/wEgkREIAOEkZ7oQAdBJJmXilArcDqWJJCJED0TAISICJVdUfEXkcrItGrs9sYKMpK9KGGN23UnHVB0qwH2j2d6IjEWEr0nPVqd1yZUzxAR11rGINSANoLumEj6pLXaA3wsimMMZExRbGp+y/Cm7ZH9goRQ1n7aueXtPZ1Iu09e/swFZD3ZW6iEO0LX6CJQhRwoEun4FkFvB2aJERBi7mW5wm7E6iVNM9b4M4inrTgK4pw0sIvcUZ0MVohjgIve0Eg1HEJ3sSEbABqKR70C9FShqdBf5pvRIha7z11gKgR4CGdtQt2IuplmztrKfkuwkuEr+czMbp/yfObN9gz8bD1/OqWA4ezU2MY0lYyN0WIQdqzN7JoQVpKvCx6Ry+S/H2+33lDrUktd5OPhiQWnT9IyxCccopflqtnT8e1+n0CnF61djK1U/8PgAI7VDvey5NTATtd/oPVNnr3RTDnXOq9hrpWG8LZdNasWbNmzZr1LfQL7xU6ss0hBogAAAAASUVORK5CYII=',
  'partly': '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',
  'partly-night': 'iVBORw0KGgoAAAANSUhEUgAAAJAAAACQCAMAAADQmBKKAAAAgVBMVEXo6uDw9vXx9/7y+P35/P7w9v3m7/Tv8/H//7L6/P7t9f39/f/4+/7/873/9L3/9L3/9L3u9f3/9L3/873+8bz/873/9L3k8//h7vzy9PX0+f7v9PLw9v75+//j7/zr8/3j7/3n8vzX6fzl8Pzh7v3h7fzc6/zg7fzo8v3q8/3l8P38UASPAAAAKnRSTlMAF0iSqtNTKQr+6fXpgOFK/vTztiWT1RDhC/43/vTn/tBCZYT+9/6LpKl7s6L8AAAD7UlEQVR42u2b63aiMBRGJRcIra30oqXUFtRaO77/Aw7iqq3c8hFOYmdN9m+Vvc4lJAecTDwej8fjsUrAuBCyQvCQRZd0UYzLuMbV5XSYuI6b8AvZRHwat9JI2Y0LnUDEHYiG+a2D6HTqxDGrf3iWBLZ9wrtuH9n4NE9mlsMj4x7CxufvkwerPuy6z+da1T//mCSJMrkQCI97aZT0ZF4KMYMLYSjZ79Ms6cmiFJpfzGfa+MpT6ZPYavxI59OySs8OQpYaXxuftozxSsjKYg34pPWQ3iySI4ubZ3IhofU5z9i3jR0nnun5LpW6Db0TA3y+d0Jq3uaTJA9kdxGVAkJnq2IzRqQ5E4BPVu+xn07EFYQkLMtablnBUYlT380k4iPbvjmvhB6JfbAAtW6mDzf75J7YBwtQ1n5Pvz1k7CIBytrr5HDvoN4yYgFK27/8Ugo9XSRAHXlRZcsTB0gsIboKZUG9P1OvmFDXPnVO3fQM81l2DRkeqZsezNiy8weom/4N80k7f4C4xwIwQHL8pTDQEhLjL4XBcwxnQgUo5GxONf1lQgr0cSYU/TahFSpUOBJiqJCrdQgWylu+HLGQiwrOGNE+HxeqTTgUE2/nB20pKAZXuNDZ1ZjI2g7/r+OdcKEfbcbS7oGEHKkUwEJ3X0XSpzNeCV4Yv3KmH7PFsRhT4HtYqGr8/qnxabI1IkjozbVkrZ0an8hCYyG+h0mRdJ3SZiq0wYXyKe5jbsRwn2yIj7GRerfkY2xUgEKDfdoeHREWUT7cJ86Muv8JTJgJqdEKKaGEmWG0zwytBSjLjJKmttYC1DEp1cHfdRgHyCxEkc7HPECWQjQiQFm2MgnRtjM2h93JcjlGyKjROkK0z0epHJkqFTAWDHzLJ21LFDioQZF8wFGJWdc5UsBNx534HOKEKsmz4rGlUylhfRddfZywFp4j+Q4rI1c+JZ9QdX8Z4QcjcyRkFDrzGWL07sQnzz+hOlqVBeQK7JbC7pwJ5dCCpNApMQHQxmTjzifPkVNS6lIIeKsWn6eRoK8i9EkMEfoqcthjFbp31+CxPhUbjRByZCRFt1wPmKbRoOuzT9dCe83WHxo7kMK80L8m9NIvhI4b6Vj/srbXpWynHRRRo2l7Nv4Kw9hqFsZn10KFRmhSOBbSbvRdF5H2lK+dNtICbPP1A1lKgKFD4NJnixyn+Yc7oLNrtHXmAz6ZCZ0JrSEfd0mD59dKOvEp8BFx5MIoHTJId2A0yKfM2h/LPsXgvxPbrWyTf12wwppOivZ7jTC1orPdmb/Ls6KPUroZ9+5cxDhdnLbFzuTpYoPD47f1WNiaWf8Ds8fj8Xg8Ho/H89/yF0dUHnMA1x70AAAAAElFTkSuQmCC',
  'cloud': 'iVBORw0KGgoAAAANSUhEUgAAAJAAAACQCAMAAADQmBKKAAAAclBMVEXv9PTv9Pz1+f7v9f34+/74+/74+/76/P7s9P3o9P/w9v3y9/7v9//9/v70+f7m8f3f7fzn8fzh7vzh7vzq8vzw9v7r8/3s9P3i7v3g7fvi7vze7Pvb6vvi8P/h7vzc6/zc6/zy+P7Y6fzf7Pzl8P3h7v0bkYHXAAAAJHRSTlMAKGiPyer0/kkM6PQQ9v5myYlC1KD+/tjwwOGAhSPp/vals1X2EqN9AAACaElEQVR42u3ai3KjIBSAYeBAxZo1XlJi27RNd+P7v+JiLztqNRoFjjN7/if4hosEDWMURVEURVEURVEURVEUtTQuAKS6i6JISQlCx5iYWICK+t2DRuIIGY2UIJjigbFpJ0Vgzl00lQpI0mqS8zFKgSZuJ2dxmiCERySzPXaQuHcP3MCx/fK8kuL50xVk2hZ4vIoWeXyKlnn8iZZ6osjPyr5xf7VLfTwi98s99hxx/6tkl6Rrks5B2SpPmrpeRmKlJ00cT5paC0rd7v18tSdNXZ6z8foBcjtEq1eQ6yG6dwJyM0SFBiideFK1GsNBuqF8tfIA0W41NmkvubYDwIILbq4evHbjBVd45nyaxNxxig8BOE1q3sbTIYbne5T2M6bLhPPYYGreRFCO7cgnxid46tp+0+E9xlzGRTzBAF0RSRSPnbWRdQRIHmOGLwEFmseYwUdkiQgyA8sIZYf9S25sgIz5cXPjuB5z3M4W+6q/iipsULalJd106Z77Obanv6wfsTn9h2N1Qe+p7YmxNU3tRcSxMU3tja+xMU37rYGetwYCAk2Ub22Xnbb2HOrcq6sav5fOWYatsXWO+xxbU9eds4wV2Jy67l2FXrE9de9nPmB73npvijg26NC/dpTIoB93V43rGbi6Zm+YDbz+LDA9JRsIEEHFEIhJNM/IK3ReIXlKNpLG8VQ7tinR+YWxLYnO179U6XNgTzX15ax4CuqROzZV/B7QM/OT2TEQ5zj7Q+fpNQCnep7L+Ril0jOnvPnbND9l3nZcmRc3ar5R+xP8dtdjlmXv8Af3j+kURVEURVEURVEURf1f/QVrnE5mZmLQnAAAAABJRU5ErkJggg==',
  'fog': 'iVBORw0KGgoAAAANSUhEUgAAAJAAAACQCAMAAADQmBKKAAAAclBMVEX////c8vfv9v7i8Pvx9v3Y6fzz+P76/P7k8Pze7Pzw9v70+P7t9f36/P7z+P7z+P3f7/nj7/zi7vzL6PTr8/3e7PvO6Pbh7v3d7PzU7/Te7PzR6vXc6/zV6/fY6fvZ6Prk8P3v9f7L5/TU6fjl8P3M6PTTGMY4AAAAJHRSTlMADClTjJjT/qDn/v7m5vP2j8fSQ/5GNf7gEPey/vWDgJMXd7a2v4N8AAACkklEQVR42u3bYXebIBSAYeWiDp2JJmQ1zWKbrfn/f3HatNnZzgYI3Is5575f+vU5gKjYZBnHcRwXvVxM5akVNwrIoqw+Kr9ISMoScLf8rpQiEedfmg8TpOCoyhA5SZSVJVqStHHmJNn6FsrFQzdIULt5qqohETlN133aVuYhEC30oItgqQdZBM1yUIW4ssVXD0/V4t3bysarEssDfp4GazvKW1/QBucmIn09TYNypYnaH1RjrOuAAcIZIu8VNLeNuopy6GTvecl/Fu9CEzKQcmvai+ZXpWAO9HWk1O1Pu5MBg7UvY3H+aFN4miQK5z2fp1uBMzx30tL1BC2qp651t8yzRfZM9Qs2J9hqgkpnkWgpPForR1GuaDzTGLmBJJVH68JpAdF5tHbZkEpK0Ma+H5EOkMukkQ6Qtk8a8QDZh0hSg7RlFZHtQfc6o+dA7rHsjuRLSFvmrHij75vxok8AMr61qQQg44WfwPNWrg2kHgr0tDbQkAA0mEC7BKDeBJJP9Bn3IUgAMj4RHROA9iZQNpB7no2eBIvoZAYJcpDtobon9gwWT3ZY2QBNz2jfKVNWTybOlCCXd2kg9PQOHspJU25HjXlPBXI9jRXDujxUotHZQzJrzwtPzyWyZ1h8mg+o03by+YT2grZF7jy/v+QvKKPUh3zPO7zuImvGYwDnNk4HGF+Dk1Mj7EMxHMdxHGftAj8Ig4vNU1yJK1bmsYgu9J7r1TRrkAIEjwRa3ZStblGv77KfN8aRMPvGyHEcxz1eYh+x4MOqrDvHvZeeuzAPws3f6b87/xfKE2TIkafEAIX87ARhxsLmbMQALfnm8nd55Gts7hz0uxxQsT0q8Gc5x/H0M2Kn8HN8juM4juM4juOM/QJrPDi2m41jcAAAAABJRU5ErkJggg==',
  'rain': 'iVBORw0KGgoAAAANSUhEUgAAAJAAAACQCAMAAADQmBKKAAAAflBMVEWY5Pjx9//y9/7z+P3i7vzR8P/w9/36/P71+f70+f79/v/9/v+/6v514v7v9v2C5P71+f7q8/3o8v3w9v7r9P144f/y+P6D4/524v/d7Pvc6/zb6vzl8P3c6/x34v524v924v924v924v914v924f924v924v934f/l8P3h7v07Ytm9AAAAKHRSTlMAKEmTpQvo/tT+7vQhk/UT9lbP/v4R4FE2hfnJ6P4o2/74Ysml8ONnjM52JQAAA6xJREFUeNrtmtt6ojAURkkCFaeNWEsnVRxFbW15/xccYq0NGAg5bi5YF73Jt2HxZ0MINYomJiYmJiYmJiYsQBgTQuI4rv9ilEDLkIdZk5RgKClE0pmUeYoBdHA86+EPQYF10pmKkEpIrcNnjoRqJjIf4lPzEKSXhsXzM2/+Q8KPGj71U8B3JxEtHX6/+Z02bZ+6t30aGfh4NTLy8Whk6DObPfoxwqY+dWf7uNeQ3v3eJPUglM5tIM59iJXP3HljP1n6zF1Pmt2EcahTH2ztM184XWftA3Lb1w4CchuRi4CcdVFW77uc+Li40TBJl25kLlg+ixBZOJThkMsmlzxjk70kXr34ZEX04kKxV50LC42dG1769+EM3HMnfmerwZCUUBrO5+VlqQwJL0L68JAShU8emvS1xycL71MbdTdSkgL45PnfTqMYxKfOqKOPMJBPnstflhBEA12R3v0EzidfSNoIAfpIJw0yoFwyaegLVmg1soDyvN1FMM9EgVYXwbY0ZzGWh+INPK4Was9Z+gVOY+OWQNtwxCU2g5bhMLGnoWU4b2MTwmMTIpOQAvELEoKW4azHJtRYOzbQNm2hooKn8UZEoG2q6qH5+gGtU1WtN7QNtE/13HqnhvapWi/V4HN2t+1IgYXuNmbAEW2jO9J/kKzvhd4gfbayT0QxoNCbxCdCGzCfIpKCoXy2XV9iKZBQ9+dzMjIfGKN1FI3KqN+n7uyw99pG/T8qFvKRvRryb7wk3LQN/XlBFuahXWj80umJ+G6lDWHDdTivuPDoVKx3ejrX/sakSLduVbYFoWC/Ap+YGDcZY303R8JYZlGuDduXZXmgXcdM6KEe3zPDcn2O5TenjvHTdfxoVq7N7nA9Yin/KRn9GT7sTMr1eS9vZ5Sl/ntC+RkV5QYBlb/I2oT+Dp8Mym0Ckh4x+egXenctJF5hKbm3mTBM9cvtAtpLxs/9CajK7QL6vB//FIbP+uV2AUlOeHsGDQjorDyZg4DEDvpItMv9BkT1y50HlInjO+1y9wHRkQX0ehDGM+1yvwGd9MudBySuGpJ7PnxA4j2/1y93HlBj1TjqlzsPSLFqhA9oH7iDqOIKFauGqlyfk+IKFauGqtxKSHaFilVDVW4A7b9CxaqhKjeA9V6h8tWUuQ5ICF2x1+jYAfaWG5F8H/IgS1yxaqjKTWF0f6LS7ahi1VCVu0ecsaP94ZwKOetZK5iqg0KT3Fb680i+8rJxBcSNLhmdR+PDlSgdk84ECP8Bg5DPnVfnmZEAAAAASUVORK5CYII=',
  'snow': 'iVBORw0KGgoAAAANSUhEUgAAAJAAAACQCAMAAADQmBKKAAAAe1BMVEXh///t9//u9f3z+P3R9P3M9f/G///w9/36/P71+f70+f79/v/U+P/9/v/K+v/J+f/v9v31+f7L+P7J+v/w9v7f9P3r9P3y+P7b9P/N+P7X7/zc6/zT9v7l8P3c6/zP8/3W+/7J9//X7vzK+f/K+v/K+v/K+v/l8P3h7v26dNhnAAAAJ3RSTlMAKVCToyAJ6P7U/u4Y9GaG9fZWzv7P/uAQRoT5rej+0Awlx/n+5fNke7onAAAEAUlEQVR42u2ba5ObIBSGBQwbUqtZ3dqamHbTmGz+/y8sGE1E8Y4eOsP7IZM4DDyeCwcY4jhWVlZWVlZWVlYzhDAmhLiuyz/xhkLDkLetLEYwFBQibKvUjkEwYXfboW8ErYzDtn1aE8nrxxGeI2s5juyG8HC9YXPMU/pteSPh7yN4+CywdCSRUTgi35Z122geHttLEk3gWZRoEg8n8s3i2W6/L2MjPJWHR/YSueaNy3dZTD8PZbs5ItqByCyenfZU28zk2el22jyHCQVaefzZPLu91jo730B641qDgfSaSIeBtEURwv7clC+kIdEwYe96YHLNnIs8stcII0TyTS4J/Sn7Nhx9LKkfZJy5kLsoTq492QzmCd+X5xFiw8xEl/WWpCH7W4+tx/Px8d5rJLxfk0cYifbwxGuLdQW3tz4PJ2oPJMoAeOL4ZyuRC8LDbdQSRxiIJ47ViyUEEUCFlNlP4HjivSKMPEAepdMgDRQrnIa+YIEiwwwUx14NCGZOrKgWRbAhLbSXgUJonnpYg4dQ3WfsC1zSxo1C0whVS+wvaBihpFrooWGEsAXqEbFAPaqeIHnQMEIHafFhgKTacYSmqQOld3hJ62oCTXO/v0nFFUPj3O+uBESP0Dz3sLamhua517Zm4D5rbDsYMFBjYwZsolPzBIT9htShweNgSJ6T6ojIBQRSnsegIxiP6ygF5rRT20lsAATUfnxODOOBITo4jlFE3Tw8stfNtWP/9aJkzSn7j9fLw9dG67lt6PUCtM6k7Q4xT6ENWTqUjiQZjiP0id0FmdLDeRzOI5iSkLjspBfl9NcNwG6BK94RGsDKqlRvMNL+FhpxgksWdd6KoGmWpZ0joii7aLuqF2Zc167xUtEi7SK+ihaho0eR6CzrWNfRvEHWgYzzBpGjR/nbZR0Ll/MDqKMa+HmDqwVaFIjisgZKQAg/822DExVQgp/brGdjCejV8xghjnH160BnkU/FOs+/8DBN6kAJT4FLAU9E7p3rQL7oefwt9Edq5dPPCyi4vRJuc8m/ixtJLyBK8m+X3EaP1LoFEhCKpiVckclZFtAnEI7KZ6/h+IDhCyi8FQ9z5KD4EeEnEC2fZaOdVnbN/fYACtIsqwIlz5/RY7jMj56PkioQ91sgdSVeY7TLXr01dDtXnKrUwyHnW3uLCWUkaOuuLGtFvChU3nRDbcy3SWXtrBzwWpmPEuWAUWU7ga+qFunUf3rg5oCBHIxhw4w3uYLSpuujOfeGD/KAzUVI3W/ks94CpVKDuYuQ5FLpTHnyJplAOZpb5Rm5PTTcQobFkGlZZto8ZNxMbVotM6/am7YeMm/FaNyauiJDdh0WaLiM29sbd/ph3PmQY9wJmpXV/6R/hfMlj23K4qoAAAAASUVORK5CYII=',
  'sleet': 'iVBORw0KGgoAAAANSUhEUgAAAJAAAACQCAMAAADQmBKKAAAAgVBMVEWb3vDt9//u9f3z+P3W8P3b+f7l8P36/P71+f70+f79/v/y+P79/v/J+v+C5f/P+P7v9v31+f7N+P7T9/7w9v7r9P2K5P6R5f544v/d7Pvc6/zX9P3d+P7c6/zZ7Px24v924v924v924v/K+v/K+v914v914v/K+v924v/l8P3h7v0T4Tq8AAAAKXRSTlMAKVCTpQzo/tT+7uD0ZCiP9fZW0v7+E041hfmy7f7I3f76oP75YMvo4o50elQAAAO8SURBVHja7ZrdVqMwFEZJAm06SltBxFZnpEVb7fs/4BBaKj+BhJDkcJF94XLhOl2bLychwXqew+FwOBwOh2MCCGNCiO/7xU+MAmgZslg2oQRDSSFCl1xWFAPoYH85wB+CLOvQpQibSkisw0aO2PIhKxmfggcrvSQXTzVu5n3w4wifYhUw3UlklA6bb2aHbbRP0dsmjRR8jBop+RRG4bx8lstHMxlhVZ+is03MNTRuvjehBoToagr6V0gyyWelfaqtJ/qsdA/atAFjbLT6hJN9VlutO9vpAentaw0B6Y1IR0DaugjhcOqUv6FhomFCn/TIlExcixDZapRhkPKQS6JQ5SyJ42eTxGRcXMg3qlOyHXFyi57M+zAkz9yB2dFqIJMSovZ8np+fhCHhrU0fFlIg8ElsQ4eMXuz7FEb9jRRQAJ8keeg18kF8+kcNA/kkCX+zhCAa6AZ39hM4n2TLaSME6MMdNMiAEs6goR9YoXhmASVJu4tg1sQarS6CbWnGtikUQfu02xq8hdpjRn/AaR7coG0YjY0QtAwjrT/ooWUYr3MTiuYmRJyQgPobJAQtw9jNTajx7NhD27SF3i7wNHZEBNrmcnlvPMswtM7l4jc3RHton0vUFIIfs9amGnzMOscOCizUOZgBR7TwOtC/kOy6Qq+QPpyAPM8HFHrlCaF3MB/f44KhfBZ9b2I3QEL9r8/JzHxgjHaeNyujYZ+is/dWdfbirxelNpfsWOrfePaGTfbrBcjOou2P+KbTmphupT1J5XUYAfYNOr3t1uN0bv0dEZ8u9Kos/vkbsG+BOxzz5iVNeyeHxKwZKlch/ciy7HDk/g3F+edGvVyJr+zKiffHc14QKZersD7cPjHj3CRmPnmsWq7EsfrA7NBthLAUOquWKwWU/dJ9JAqFhsunBaQkdNQtVL/D7KW6ijDiCWEsV64roI/qIikkyLotFBYz7owkyrUF9FUFUVqUy8+vULEgdScct1xbQN/VxU1+JcZ3oaC6lgfCcu0B3YWKcbv+eg7P1ZVPgIC89Xvey0Zcrj2ge790aT7WbAXEwGeeT+tsYy0gxm8X34mxfLnugBjIHxgt6wGV1I0+09HlmgMSJmQ5IGEPWQ5IPMusBiSxDlkNSGal1h6Qd+q/Q5ln2Ul3QPVPbN+hzNP+pDugeubtO5TZDx11B+SlA3dIcuGOMdUdUC10zt5cYk89VK5GcP3Iw2Di/acOqfKRpMeP03H4feDQMUiiXD/ik6tlxGd724jfflhG4v2Qbdx7Z4ejn//++O4coLZyQgAAAABJRU5ErkJggg==',
  'storm': 'iVBORw0KGgoAAAANSUhEUgAAAJAAAACQCAMAAADQmBKKAAAAllBMVEX//7/x9//t9f3z+P3i7vzt8//x6Mbj7fH6/P71+f70+f7s8fH600ry+P79/v/h7f/m8fzr8vn1+f7k8Pzw9v7l8Pzr9P3t9P7d7Pv+zjL9zznc6/rc6/vl8P3c6/zb6vz+zjP+zTH/zTL+zjH/zTH/zjL/zjH/zjL/zjHl8P3r3qT412jt36Hh7vzl5tH60Uz02HP21mi2fbgfAAAAKXRSTlMAKFCTpRYM9/7U/vgV4PQiifj2rP7R/jaF/vr6wej+yfet1EN3MsOM6B7wAlsAAAPeSURBVHja7ZtbW+IwEIbTpBRS4griVlaWVUBhRQT9/39uG8S1h3SatEknF30vuAzvM/NNmnAgpKenp6enp6enpwUBpYyxMAzTVzqIsGXYcJSHM4olFTA+UhJziqBDwxHAmAUd6/BRHV0qiXod2TnWVZhYrOOTctVJlvTK89U39z70h4FPugu4ThIz0pHz5rZtxj5ptl0aNfBxatTIx6FRQ5/R6IcbI9rUJ022i1kTZvOehzsQ4nEb7O+QrJVPbD3Y1y19YttNa9cwycSqD23tE4+tHkbaF8huri0UKI6nFktko0DWUiTSe5cVHxuDRhm/sSNzpuVeJNjYooyEnS+56WuTuySd3brkJzMrVxA61TkzZdf65blx7yPRvHNHbruVQ+d+K3h3Pre3N7VFouMufWSRohqfpGs4ZCS690mNqoMUcQSfJLmqNApRfKq7RpF8kkR9WAowAnRBOf0MzyeZKmI0QPRRNg2zQImiacELrtDMswIlyaAghLMnZiikSGD7JFNfNsX/UL8iVOwZf0End3GLsG0k2UeswJaRZK8hFFtGcuebEPVNiPVCNUyyhyFsGck8d/jwgNyzY9hurf0rwKGJ0OytDcdfAKex5iq5czVr4zM9AT73R81VhvnjRxuhd6hAuj5vhRPaornPAfLZay9TOOY37xkYoIP+OoWrWeOegQH60F/nd/HawRsKQQE6TfXXKV3MGpZob2PgU5akBP/TADBAR4OF5mWhuwY+YID2BgstVR8RheZCUIAOJgvdKXxIMDT1gQL0brJQSJRQQx8oQK8mCy2rPomdGPkMgQCdjKpd/fE5M1kGCND90Y6PkREUICOfOSE2jKAAmQx8jU+a7IXWMgsgQCYDv6j/jupaa8sGAvRh4PMgan0IiVh9kYAAnfRKfC6P7s8LRN2mDQTIYODDgaaP7BtYJShAR+3q6H/p+tk4GlY6AQHSHLDZXCc85TpRFvKlSYDqB2z5wCaWfwUuHit9VlbfSJe1Zz6rSp81yu/xN5U+j41y2hYoQE8lNu5rVh0gVc2enfusTHy27nu4MfHpYOaAAJXZufcxCVAH8TEK0LqTLWBTZFcZH6S/LG0R46NCVMRng+RTkam/aD6RchPY4v0NTxlpnBPIJ4pd6fEJ0efZp/hIyjPfwcMUQHgVH6KYeazd8EJx5jt5mELsfIqPZO1TfEhx5pHjI9n6FB+Sn/luzmI1ZGYe6yyWIzPzHsSHZGYe7yyW52vmcR+m33zNPOJZLM/Wl93wgsA/i+VZ+RQfcpl5/IfpNzuf4iNZ+7IbXnj24mGaYetTfFKEV/GRQtgCPf8A6Wy3pJXHRBcAAAAASUVORK5CYII=',
  'wind': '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'
};

// Each sky has a daylight and a night gradient, independent of iOS appearance.
const skies = {
  sun: ['#074584 #3374B1', '#053668 #295F97'],
  partly: ['#195789 #50769B', '#103E68 #375979'],
  cloud: ['#657586 #465364', '#485768 #303B4A'],
  rain: ['#3A526B #59768A', '#233749 #405566'],
  storm: ['#313952 #606682', '#191E36 #41455D'],
  snow: ['#536F8B #58758A', '#374F66 #405975'],
  sleet: ['#445E78 #607284', '#2C4058 #3A5066'],
  fog: ['#647580 #566573', '#414D5B #303D4A'],
  wind: ['#2F6386 #48768C', '#213D58 #345368'],
  unknown: ['#47627E #566C80', '#273949 #394A5B']
};
const nightSkies = {
  moon: ['#090D2D #384778', '#050921 #26335B'],
  'partly-night': ['#121834 #404F71', '#0A0E23 #283554'],
  storm: ['#181B36 #3C405B', '#101328 #2A2E48'],
  rain: ['#112139 #334B61', '#0A1526 #22374A'],
  snow: ['#243954 #496281', '#172339 #35475E'],
  sleet: ['#22384E #40576F', '#152739 #304355'],
  fog: ['#344054 #525D6C', '#212934 #3B4553'],
  wind: ['#152C44 #36506B', '#0C1A2C #243C55'],
  cloud: ['#232F44 #414D60', '#121A2A #303A4B']
};

// The small face uses a brighter lower sky under the inset footer.
const smallSkies = {
  sun: ['#0055CB #319EEB', '#064EB5 #288BD4'],
  partly: ['#1161B8 #559BCE', '#105197 #427FB0'],
  cloud: ['#405E81 #7593B3', '#324D70 #607E9F'],
  cloudyNight: ['#09133E #38588F', '#070F36 #304C80']
};

function render(place, data, family) {
  const widget = new ListWidget();
  const small = family === 'small', large = family === 'large';
  const colour = (a,b) => Color.dynamic(new Color(a), new Color(b));
  const ink = new Color('#FFFFFF');
  const secondary = colour('#FAFCFF', '#EDF4FF');
  const accent = ink;
  const kind = iconKind(data.condition, data.night);
  const palette = data.night ? nightSkies[kind] || nightSkies.cloud : skies[kind];
  const smallPalette = small && smallSkies[data.night && kind === 'cloud' ? 'cloudyNight' : kind];
  const [light, dark] = (smallPalette || palette).map(pair => pair.split(' '));
  const sky = new LinearGradient();
  sky.startPoint = new Point(0.5, 0);
  sky.endPoint = new Point(0.5, 1);
  sky.colors = light.map((tone, i) => colour(tone, dark[i]));
  sky.locations = [0, 1];
  widget.backgroundGradient = sky;
  const runURL = URLScheme.forRunningScript();
  widget.url = runURL + (runURL.includes('?') ? '&' : '?') + 'gregleView=weather';
  widget.spacing = 0;
  widget.refreshAfterDate = new Date(Date.now() + (data.cached || !number(data.temp) ? 5 : 15) * minute);

  function text(parent, value, size, bold = false, color = ink, lines = 1) {
    const label = parent.addText(String(value));
    label.font = bold ? Font.semiboldSystemFont(size) : Font.systemFont(size);
    label.textColor = color;
    label.lineLimit = lines;
    label.minimumScaleFactor = .73;
    return label;
  }
  function row(parent) {
    const stack = parent.addStack();
    stack.layoutHorizontally();
    stack.centerAlignContent();
    return stack;
  }
  function conditions(parent, key, size) {
    if (!artwork[key]) {
      text(parent, '?', size * .72, true);
      return;
    }
    try {
      const png = Image.fromData(Data.fromBase64String(artwork[key]));
      if (!png) throw Error('Missing weather image');
      const image = parent.addImage(png);
      image.imageSize = new Size(size, size);
      image.applyFittingContentMode();
    } catch (_) {
      const symbols = {sun:'☀️', moon:'🌙', partly:'🌤️', 'partly-night':'🌙', cloud:'☁️',
        rain:'🌧️', storm:'⛈️', sleet:'🌨️', snow:'❄️', fog:'🌫️', wind:'💨', unknown:'🌡️'};
      text(parent, symbols[key], size * .7);
    }
  }
  // Reserve the bottom row for the most useful detail. Keep the sky and
  // current condition visible even when the forecast or alert feed is down.
  function symbol(parent, name, size, tint, fallback) {
    const glyph = typeof SFSymbol !== 'undefined' && SFSymbol.named(name);
    if (!glyph) return text(parent, fallback, size, true, tint);
    const image = parent.addImage(glyph.image);
    image.imageSize = new Size(size, size);
    image.tintColor = tint;
    image.applyFittingContentMode();
  }
  function alertTitle(title) {
    return title === title.toUpperCase() ? title[0] + title.slice(1).toLowerCase() : title;
  }
  function smallFooter() {
    const alert = data.alerts?.[0];
    if (alert) {
      // Uncoloured bulletins (including statements) have a neutral banner.
      const tone = new Color(alert.level === 3 ? '#FFFFFF' : '#091B36');
      const bar = row(widget);
      bar.backgroundColor = new Color(['#D8E9FC','#FFD45A','#FFAA50','#C51E37'][alert.level]);
      bar.cornerRadius = 7;
      bar.setPadding(4, 6, 4, 6);
      symbol(bar, 'exclamationmark.triangle.fill', 13, tone, '⚠︎');
      bar.addSpacer(4);
      text(bar, alertTitle(alert.title), 10, true, tone, 2);
      bar.addSpacer();
      if (data.alerts.length > 1) text(bar, '+' + (data.alerts.length - 1), 10, true, tone);
      return;
    }
    const rule = row(widget);
    rule.size = new Size(0, .6);
    rule.backgroundColor = new Color('#FFFFFF', .48);
    rule.addSpacer();
    widget.addSpacer(6);
    const footer = row(widget);
    if (data.alerts === null) {
      text(footer, 'Warnings unavailable', 9.5, false, secondary);
    } else if (data.rain) {
      const snow = data.rain.startsWith('Snow');
      symbol(footer, snow ? 'snowflake' : 'drop.fill', 10,
        new Color(snow ? '#F3FCFF' : data.night ? '#69D3FF' : '#BCF6FF'), snow ? '❄︎' : '💧');
      footer.addSpacer(3);
      text(footer, data.rain, 10, true);
    } else if (number(data.wind)) {
      symbol(footer, 'wind', 13, secondary, 'Wind');
      footer.addSpacer(4);
      text(footer, Math.round(data.wind) + ' km/h', 11, false, secondary);
    } else {
      text(footer, 'Wind unavailable', 10, false, secondary);
    }
    footer.addSpacer();
    if (data.source && !data.cached) {
      footer.addSpacer(3);
      text(footer, time, 10, false, secondary);
    }
  }

  const savedDate = new Date(data.time);
  const time = clock(savedDate);
  const older = data.cached && savedDate.toDateString() !== new Date(Date.now()).toDateString();
  const dateLabel = older ? savedDate.toLocaleDateString('en-GB', {day:'numeric',month:'short',year:'numeric'}) : '';
  const condition = data.condition || 'Sky data unavailable';
  if (small) {
    widget.setPadding(14, 17, 15, 17);
    const warning = !!data.alerts?.length;
    const compact = warning || data.cached;
    const header = row(widget);
    text(header, place.name, 16, true);
    header.addSpacer();
    if (number(data.temp)) {
      conditions(header, kind, compact ? 26 : 31);
      // Share the temperature row, leaving the condition and footer at full width.
      const showFeels = !data.cached && number(data.feelsLike);
      const temperatures = showFeels ? row(widget) : widget;
      const wide = showFeels && Math.round(data.temp) <= -10;
      const size = data.cached ? 25 : wide ? 31 : warning ? 33 : 40;
      const reading = text(temperatures, degrees(data.temp), size);
      reading.font = Font.lightSystemFont(size);
      if (showFeels) {
        temperatures.addSpacer(6);
        const estimate = temperatures.addStack();
        estimate.layoutVertically();
        const label = row(estimate);
        label.addSpacer();
        text(label, 'Feels like', 9.5, false, new Color('#FFFFFF', .86));
        const value = row(estimate);
        value.addSpacer();
        text(value, degrees(data.feelsLike), 16, true, secondary);
      }
      text(widget, condition, compact ? 12 : 13, true);
      if (data.cached) text(widget, 'Offline · ' + (dateLabel ? dateLabel + ' · ' : '') + time, 9, true, secondary);
    } else {
      widget.addSpacer();
      text(widget, 'Weather unavailable', 13, true);
      text(widget, 'Tap to open Gregle', 11, false, secondary);
    }
    widget.addSpacer();
    if (number(data.temp) || warning || data.alerts === null) smallFooter();
    return widget;
  }

  widget.setPadding(11, 15, 11, 15);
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
      bar.cornerRadius = 9;
      bar.setPadding(5, 6, 5, 6);
      text(bar, '⚠︎', 15, true, tone);
      bar.addSpacer(4);
      text(bar, alertTitle(alert.title) + (data.alerts.length > 1 ? ' +' + (data.alerts.length - 1) : ''),
        12, true, tone, 2);
    } else if (data.alerts === null) {
      text(widget, 'Warnings unavailable', 11, false, secondary);
    } else if (data.rain) {
      text(widget, data.rain, 12, true, accent);
    } else {
      text(widget, 'Gregle Weather', 11, true, accent);
    }
  }
  const header = row(widget);
  text(header, place.name, 17, true, accent);
  header.addSpacer();
  if (data.cached) text(header, 'Offline · ' + time, 10, true, accent);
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
  widget.addSpacer();
  // Keep the icon directly on the panel, alongside the reading as on the site.
  const current = row(widget);
  conditions(current, kind, large ? 65 : 56);
  current.addSpacer(9);
  text(current, degrees(data.temp), large ? 49 : 42, false);
  current.addSpacer();
  const details = current.addStack();
  details.layoutVertically();
  details.spacing = 3;
  text(details, condition, large ? 17 : 15, true);
  if (range) text(details, range, 13, false, secondary);
  if (number(data.wind)) {
    const gust = number(data.gust) && data.gust > data.wind ? ' · Gust ' + Math.round(data.gust) : '';
    text(details, 'Wind ' + Math.round(data.wind) + gust + ' km/h', 11, false, secondary);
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
  // A widget tap reopens the host script in Scriptable. Skip observation requests on this path.
  if (!config.runsInWidget && args.queryParameters?.gregleView === 'weather') {
    const browser = new WebView();
    try {
      await browser.loadURL(site + '/');
    } catch (_) {
      await browser.loadHTML(`<!doctype html>
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <style>
          :root { color-scheme: light dark }
          body { font: 17px -apple-system, sans-serif; padding: 15vh 8%; text-align: center }
          a { display:inline-block; background:#7637cc; color:white; padding:12px 24px;
              border-radius:22px; text-decoration:none }
        </style>
        <h2>Gregle Weather</h2>
        <p>Couldn’t load the weather page. Check your connection and try again.</p>
        <a href="${site}/">Try again</a>`);
    }
    await browser.present(true);
    Script.complete();
    return;
  }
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
