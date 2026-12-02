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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const headers = new Headers({ Vary: 'Origin', 'X-Content-Type-Options': 'nosniff' });
    if (origins.has(origin)) {
      headers.set('Access-Control-Allow-Origin', origin);
      headers.set('Access-Control-Expose-Headers', 'X-Timetable-Fetched');
    }
    if (url.pathname !== '/timetable') return new Response('Not found', { status: 404, headers });
    if (request.method !== 'GET') {
      headers.set('Allow', 'GET');
      return new Response('GET required', { status: 405, headers });
    }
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
