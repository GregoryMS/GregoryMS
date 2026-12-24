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
  const night = icon >= 30 && icon <= 38 ? true :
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

function symbol(condition, night) {
  if (!condition) return 'thermometer';
  if (/thunder|lightning/i.test(condition)) return 'cloud.bolt.rain.fill';
  if (/freezing|sleet|ice pellet|rain.*snow|snow.*rain/i.test(condition)) return 'cloud.sleet.fill';
  if (/snow|flurr|blizzard/i.test(condition)) return 'cloud.snow.fill';
  if (/drizzle/i.test(condition)) return 'cloud.drizzle.fill';
  if (/rain|shower/i.test(condition)) return 'cloud.rain.fill';
  if (/fog|mist|haze|smoke/i.test(condition)) return 'cloud.fog.fill';
  if (/partly|few clouds|mix of sun|sunny break/i.test(condition)) return night ? 'cloud.moon.fill' : 'cloud.sun.fill';
  if (/cloud|overcast/i.test(condition)) return 'cloud.fill';
  if (/sun|clear|fair/i.test(condition)) return night ? 'moon.stars.fill' : 'sun.max.fill';
  return /wind/i.test(condition) ? 'wind' : 'thermometer';
}

function render(place, data, family) {
  const widget = new ListWidget();
  const small = family === 'small', large = family === 'large';
  const colour = (a,b) => Color.dynamic(new Color(a), new Color(b));
  const ink = colour('#10294A', '#F5F9FF');
  const secondary = colour('#365474', '#BFD2EE');
  const accent = colour('#005A96', '#78D8FF');
  const sky = new LinearGradient();
  sky.startPoint = new Point(1, 0);
  sky.endPoint = new Point(0.12, 1);
  sky.colors = [
    colour('#BFE5FF', '#233E66'),
    colour('#E3F2FF', '#141F39'),
    colour('#F9FBFF', '#080E1C')
  ];
  sky.locations = [0, 0.55, 1];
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
  function icon(parent, name, size, color) {
    try {
      const sf = SFSymbol.named(name);
      if (!sf?.image) throw Error(name);
      const image = parent.addImage(sf.image);
      image.imageSize = new Size(size, size);
      image.applyFittingContentMode();
      image.tintColor = color;
    } catch (_) {
      const fallback = /exclamation/.test(name) ? '⚠' : /snow/.test(name) ? '❄️' :
        /bolt/.test(name) ? '⛈️' : /rain|drizzle|sleet/.test(name) ? '🌧️' :
        /cloud/.test(name) ? '☁️' : /moon/.test(name) ? '🌙' : /sun/.test(name) ? '☀️' : '🌡️';
      text(parent, fallback, size * .75, false, color);
    }
  }
  function conditions(parent, description, night, size) {
    const name = symbol(description, night);
    let tint = accent;
    if (name.startsWith('sun.')) tint = colour('#9A5000', '#FFCE67');
    else if (name.includes('moon')) tint = colour('#494DA2', '#C4C1FF');
    else if (name.includes('bolt')) tint = colour('#7141A0', '#DFB7FF');
    else if (name === 'cloud.fill' || name.includes('fog')) tint = colour('#486586', '#D3E4FB');
    icon(parent, name, size, tint);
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
      icon(bar, 'exclamationmark.triangle.fill', small ? 12 : 15, tone);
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
      text(widget, 'Gregle Weather', 11, true, secondary);
    }
  }
  const header = row(widget);
  text(header, place.name, small ? 14 : 16, true);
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
  const current = row(widget);
  text(current, degrees(data.temp), small ? 35 : 40, true);
  current.addSpacer(small ? 6 : 9);
  conditions(current, data.condition, data.night, small ? 32 : 38);
  current.addSpacer();
  if (small) {
    text(widget, condition, 12, true);
    if (range) text(widget, range, 11, false, secondary);
  } else {
    const details = current.addStack();
    details.layoutVertically();
    details.spacing = 2;
    text(details, condition, 14, true);
    if (range) text(details, range, 12, false, secondary);
    if (number(data.wind)) {
      const gust = number(data.gust) && data.gust > data.wind ? ' · G ' + Math.round(data.gust) : '';
      text(details, 'Wind ' + Math.round(data.wind) + gust + ' km/h', 11, false, secondary);
    }
  }
  widget.addSpacer();
  status();
  if (large) {
    for (const day of data.days.filter(day => day.key !== 'Today').slice(0,4)) {
      widget.addSpacer();
      const line = row(widget);
      text(line, day.key.slice(0,3), 13, true);
      line.addSpacer(10);
      conditions(line, day.condition, false, 19);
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
