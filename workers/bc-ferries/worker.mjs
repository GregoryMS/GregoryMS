const feedURL = 'https://data.trilliumtransit.com/gtfs/bcferries-bc-ca/bcferries-bc-ca.zip';
const origins = new Set(['https://maps.gregle.uk', 'https://gregle.uk', 'https://www.gregle.uk']);
const MAX_BYTES = 8 * 1024 * 1024;
const FRESH_SECONDS = 1800;

async function download() {
  const response = await fetch(feedURL, { signal: AbortSignal.timeout(10000) });
  if (!response.ok || !response.body) throw new Error(`Timetable HTTP ${response.status}`);
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_BYTES) {
        await reader.cancel();
        throw new Error('GTFS archive exceeds the size limit');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 3 || bytes[3] !== 4) {
    throw new Error('GTFS response is missing a ZIP signature');
  }
  return new Response(bytes, { headers: {
    'Content-Type': 'application/zip',
    'Cache-Control': 'public, max-age=259200',
    'X-Timetable-Fetched': new Date().toISOString()
  } });
}


const pairs = new Set(["BEC-PBB","BEC-POF","BEC-PPH","BEC-SHW","PBB-BEC","PBB-POF","PBB-SHW","POF-BEC","POF-PBB","POF-PPH","POF-SHW","PPH-BEC","PPH-POF","PPH-SHW","SHW-BEC","SHW-PBB","SHW-POF","SHW-PPH","TSA-NAN"]);
function seconds(value) {
  const m = /^(\d{1,2}):([0-5]\d)\s*(am|pm)?$/i.exec(String(value).trim());
  if (!m || (m[3] ? +m[1] < 1 || +m[1] > 12 : +m[1] > 23)) return NaN;
  const h = m[3] ? +m[1] % 12 + (/pm/i.test(m[3]) ? 12 : 0) : +m[1];
  return h * 3600 + +m[2] * 60;
}

export function daily(data, now = Date.now()) {
  if (data?.meta?.stale !== false || !Array.isArray(data.routes)) throw Error('Daily feed unavailable');
  const date = new Date(now - 7 * 3600000).toISOString().slice(0, 10);
  const tomorrow = new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10);
  const routes = {};
  for (const r of data.routes) {
    const pair = String(r?.routeCode).replace(/^([A-Z]{3})([A-Z]{3})$/, '$1-$2');
    const age = now - Date.parse(r?.observedAt);
    if (!pairs.has(pair) || r.serviceDate !== date || r.dataStatus !== 'available' ||
        !(age >= -300000 && age < 6 * 3600000) || !Array.isArray(r.sailings) || !r.sailings.length) continue;
    const rows = [];
    for (const s of r.sailings) {
      if (s?.serviceDate !== date || ![date, tomorrow].includes(s.arrivalDate)) break;
      const departure = seconds(s.scheduledTime || s.time);
      const arrival = seconds(s.arrivalTime) + (s.arrivalDate === tomorrow ? 86400 : 0);
      if (!(arrival > departure && arrival - departure <= 86400)) break;
      const note = [s.status === 'cancelled' || s.status === 'canceled' ? 'Cancelled' : '', s.vesselStatus]
        .filter(v => typeof v === 'string' && v).join(' · ').slice(0, 300);
      rows.push({ departure, arrival, note });
    }
    if (rows.length === r.sailings.length) routes[pair] = { rows, observedAt: r.observedAt };
  }
  return { date, routes };
}

function source(url) {
  const pair = url.pathname.split('/').pop();
  const period = url.searchParams.get('departureDate');
  if (url.pathname === '/today') return ['https://bcferriesapi.ca/v2/noncapacity/', 900, null];
  if (url.pathname === '/seasonal/' + pair && pairs.has(pair) &&
      (!period || /^20\d{6}-20\d{6}$/.test(period))) {
    return ['https://www.bcferries.com/routes-fares/schedules/seasonal/' + pair +
      (period ? '?departureDate=' + period : ''), 3600, 'data-schedule-day'];
  }
  if (url.pathname === '/notices') {
    const base = 'https://www.bcferries.com/current-conditions/service-notices';
    if (!url.search) return [base, 300, 'serviceNoticeSection'];
    const code = url.searchParams.get('serviceNoticeCode');
    const route = url.searchParams.get('subscriptionRoute');
    if (/^\d{1,15}$/.test(code) && /^[A-Z]{3}(?:-[A-Z]{3}){1,10}$/.test(route))
      return [base + '?serviceNoticeCode=' + code + '&subscriptionRoute=' + route, 300, 'service-notice'];
  }
}

async function supplement(url, headers, ctx) {
  const spec = source(url);
  if (!spec) return new Response('Not found', { status: 404, headers });
  const [target, ttl, marker] = spec;
  const key = new Request(url.origin + '/cache/supplement-v1/' + encodeURIComponent(target));
  let result = await caches.default.match(key);
  const previous = result;
  if (!result || Date.now() - Date.parse(result.headers.get('X-Timetable-Fetched')) >= ttl * 1000) {
    try {
      const upstream = await fetch(target, { signal: AbortSignal.timeout(15000) });
      if (!upstream.ok) throw Error('HTTP ' + upstream.status);
      let body = await upstream.text();
      if (body.length > MAX_BYTES || (marker && !body.includes(marker))) throw Error('Invalid ferry response');
      if (!marker) {
        const update = daily(JSON.parse(body));
        body = JSON.stringify(update);
      }
      result = new Response(body, { headers: {
        'Cache-Control': 'public, max-age=' + (marker ? ttl : 21600),
        'Content-Type': marker ? 'text/plain; charset=utf-8' : 'application/json',
        'X-Timetable-Fetched': new Date().toISOString()
      } });
      ctx.waitUntil(caches.default.put(key, result.clone()).catch(e => console.warn(e.message)));
    } catch (error) {
      console.warn('Ferry supplement:', error.message);
      if (!marker && previous) {
        const saved = await previous.json();
        if (saved.date === new Date(Date.now() - 7 * 3600000).toISOString().slice(0, 10)) {
          for (const pair of Object.keys(saved.routes)) {
            if (!(Date.now() - Date.parse(saved.routes[pair].observedAt) < 6 * 3600000)) delete saved.routes[pair];
          }
          if (Object.keys(saved.routes).length) {
            headers.set('Cache-Control', 'no-store');
            return Response.json(saved, { headers });
          }
        }
      }
      headers.set('X-Ferry-Error', /^HTTP \d{3}$/.test(error.message) ? error.message :
        error.message === 'Daily feed unavailable' ? 'stale-or-incomplete' :
        error.message === 'Invalid ferry response' ? 'missing-markup' : error.name);
      headers.set('Cache-Control', 'no-store');
      return new Response('Ferry source unavailable: ' + headers.get('X-Ferry-Error'), { status: 503, headers });
    }
  }
  result.headers.forEach((value, name) => headers.set(name, value));
  headers.set('Cache-Control', 'public, max-age=' + ttl);
  headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
  return new Response(result.body, { headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const headers = new Headers({ Vary: 'Origin', 'X-Content-Type-Options': 'nosniff' });
    if (origins.has(origin)) {
      headers.set('Access-Control-Allow-Origin', origin);
      headers.set('Access-Control-Expose-Headers', 'X-Timetable-Fetched');
    }
    if (request.method !== 'GET') {
      headers.set('Allow', 'GET');
      return new Response('GET required', { status: 405, headers });
    }
    if (url.pathname !== '/timetable') return supplement(url, headers, ctx);
    const cache = caches.default;
    const key = new Request(new URL('/cache/timetable-v1', url));
    let response = await cache.match(key);
    if (!response || Date.now() - Date.parse(response.headers.get('X-Timetable-Fetched')) > FRESH_SECONDS * 1000) {
      try {
        response = await download();
        ctx.waitUntil(cache.put(key, response.clone()).catch(error => console.warn('Ferry timetable cache:', error.message)));
      } catch (error) {
        console.warn('Ferry timetable download:', error.message);
        if (!response) {
          headers.set('Cache-Control', 'no-store');
          return new Response('BC Ferries timetable is temporarily unavailable', { status: 503, headers });
        }
      }
    }
    headers.set('Content-Type', 'application/zip');
    headers.set('Cache-Control', 'public, max-age=900');
    headers.set('X-Timetable-Fetched', response.headers.get('X-Timetable-Fetched'));
    return new Response(response.body, { headers });
  }
};
