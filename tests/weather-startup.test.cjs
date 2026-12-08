const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const assert = require('node:assert/strict');
const {test} = require('node:test');

const startup = readFileSync(require.resolve('../assets/weather-startup.js'), 'utf8');

function start(mode, href, store = {}) {
  const requests = [];
  const window = {
    document: {currentScript: {dataset: {weatherView: mode}}},
    location: {href},
    localStorage: {getItem: key => store[key] ?? null},
    fetch(url, {signal}) {
      return new Promise(resolve => requests.push({url, signal, resolve}));
    }
  };
  runInNewContext(startup, {window, URL, AbortController, setTimeout: () => 1, clearTimeout() {}});
  return {requests, weather: window.GregleWeatherStartup};
}

test('the Victoria Widget link starts its harbour forecast before loading the forecast UI', () => {
  const link = 'https://weather.gregle.uk/?lat=48.4284&lon=-123.3656&name=Victoria&country=CA';
  const {requests} = start('forecast', link, {'gregle-weather-city': 'vancouver'});
  assert.deepEqual(requests.map(({url}) => url), ['https://api.weather.gc.ca/collections/citypageweather-realtime/items/bc-75?f=json']);
  assert.equal(start('forecast', link.replace('48.4284', '49.2827')).requests.length, 0);
});

test('forecast and warning consumers share a warmed request and can cancel independently', async () => {
  const {requests, weather} = start('search', 'https://gregle.uk/');
  assert.equal(requests.length, 2);
  const station = requests.find(({url}) => url.includes('/bc-75?'));
  const forecast = new AbortController();
  const alerts = new AbortController();
  const first = weather.read(station.url, forecast.signal);
  const second = weather.read(station.url, alerts.signal);
  forecast.abort();
  await assert.rejects(first, {name: 'AbortError'});
  assert.equal(station.signal.aborted, false);
  station.resolve({ok: true, json: async () => ({properties: {warnings: []}})});
  assert.deepEqual(await second, {properties: {warnings: []}});
});
