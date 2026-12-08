/* Start the first forecast while the page and its optional widgets load. */
(function (win) {
  'use strict';
  const stationRoot = 'https://api.weather.gc.ca/collections/citypageweather-realtime/items/';
  const stationURL = id => `${stationRoot}${id}?f=json`;
  const currentURL = (lat, lon) => `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day&temperature_unit=celsius&timezone=auto`;
  const requests = new Map();

  function prefetch(url) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const promise = win.fetch(url, {signal: controller.signal}).then(response => {
      if (!response.ok) throw Error('Weather request failed');
      return response.json();
    }).finally(() => clearTimeout(timeout));
    const request = {promise, started: Date.now()};
    requests.set(url, request);
    promise.catch(() => { if (requests.get(url) === request) requests.delete(url); });
  }

  function read(url, signal) {
    const request = requests.get(url);
    if (!request || Date.now() - request.started > 30000) return null;
    return new Promise((resolve, reject) => {
      const abort = () => reject(signal.reason);
      if (signal.aborted) { abort(); return; }
      signal.addEventListener('abort', abort, {once: true});
      request.promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    });
  }

  function victoriaStation(location) {
    return location.country === 'CA' && location.name.trim().toLowerCase() === 'victoria' &&
      Math.abs(location.latitude - 48.4284) <= 0.08 && Math.abs(location.longitude + 123.3656) <= 0.12 ? 'bc-75' : null;
  }

  win.GregleWeatherStartup = {currentURL, read, victoriaStation};
  const mode = win.document.currentScript?.dataset.weatherView;
  const valid = (lat, lon) => Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180;
  if (mode === 'search') {
    let cached;
    try { cached = JSON.parse(win.localStorage.getItem('gregle-weather-cache') || 'null'); } catch {}
    const age = Date.now() - cached?.savedAt;
    if (age >= 0 && age <= 1800000 && Number.isFinite(cached.temperature) && Number.isInteger(cached.weatherCode) && valid(cached.latitude, cached.longitude)) {
      prefetch(currentURL(cached.latitude, cached.longitude));
      if (cached.latitude === 48.4284 && cached.longitude === -123.3656) prefetch(stationURL('bc-75'));
    } else {
      prefetch(currentURL(48.4284, -123.3656));
      prefetch(stationURL('bc-75'));
    }
  } else if (mode === 'forecast') {
    const stations = {vancouver: 'bc-74', victoria: 'bc-75', chilliwack: 'bc-24'};
    const params = new URL(win.location.href).searchParams;
    const latitude = Number(params.get('lat')), longitude = Number(params.get('lon'));
    let station;
    if (params.get('lat')?.trim() && params.get('lon')?.trim() && valid(latitude, longitude)) {
      const known = {'49.24,-123.12': 'bc-74', '48.421,-123.393': 'bc-75', '49.17,-121.94': 'bc-24'};
      if (params.get('country') === 'CA') station = known[`${latitude},${longitude}`] || victoriaStation({name: params.get('name') || '', country: 'CA', latitude, longitude});
    } else {
      let city;
      try { city = win.localStorage.getItem('gregle-weather-city'); } catch {}
      if (!['tofino', 'oslo', 'london', 'stockholm'].includes(city)) station = Object.hasOwn(stations, city) ? stations[city] : stations.vancouver;
    }
    if (station) prefetch(stationURL(station));
  }
})(window);
