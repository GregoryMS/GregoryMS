// Datamart publishes timestamped files and does not allow direct browser reads.
const ROOT = 'https://dd.weather.gc.ca/';
const HOUR = 3600000;
const headers = {'Access-Control-Allow-Origin':'*', 'X-Content-Type-Options':'nosniff'};
function reply(body, status, type = 'text/plain', ttl = 0) {
  return new Response(body, {status, headers:{...headers, 'Content-Type':type+'; charset=utf-8',
    'Cache-Control':ttl ? 'public, max-age='+ttl : 'no-store'}});
}

export function folder(time, now) {
  const iso = new Date(time).toISOString();
  const day = iso.slice(0,10).replaceAll('-','');
  const prefix = Math.floor(time/86400000) === Math.floor(now/86400000) ? 'today' : day+'/WXO-DD';
  return {root:ROOT+prefix+'/', day, hour:iso.slice(11,13)};
}

async function read(url, fetcher, signal, ttl) {
  const response = await fetcher(url, {signal, redirect:'manual', cf:{cacheEverything:true,cacheTtlByStatus:{'200-299':ttl,'400-599':0}}});
  if (response.status === 404) return '';
  if (!response.ok || Number(response.headers.get('Content-Length')) > 1500000) throw Error('Feed unavailable '+response.status);
  const text = await response.text();
  if (text.length > 1500000) throw Error('Oversized feed');
  return text;
}

async function cityFile(province, code, now, get) {
  // Check the previous hour when a new UTC hour has begun but publication is still in progress.
  for (let offset=0; offset<=2; offset++) {
    const {root, day, hour} = folder(now-offset*HOUR,now);
    const dir = root+'citypage_weather/'+province+'/'+hour+'/';
    const index = await get(dir,30);
    const files = [...index.matchAll(/href="(\d{8}T\d{6}(?:\.\d+)?Z_MSC_CitypageWeather_(s\d{7})_en\.xml)"/g)]
      .filter(m=>m[2]===code && m[1].startsWith(day+'T'+hour)).map(m=>m[1]).sort();
    if (!files.length) continue;
    const xml = await get(dir+files.at(-1),300);
    if (!xml.includes('<siteData') || !xml.includes('code="'+code+'"') || !xml.includes('</siteData>')) throw Error('Invalid station file');
    return reply(xml,200,'application/xml',30);
  }
  throw Error('Missing forecast');
}

async function airFile(region, id, now, get) {
  for (const time of new Set([now,now-3*HOUR].map(t=>Math.floor(t/86400000)*86400000))) {
    const {root,day} = folder(time,now);
    const dir = root+'air_quality/aqhi/'+region+'/observation/realtime/json/';
    const index = await get(dir,120);
    const files = [...index.matchAll(/href="(\d{8}T\d{4}Z_MSC_AQHI-Observation_([A-Z]{5})\.json)"/g)]
      .filter(m=>m[2]===id && m[1].startsWith(day+'T')).map(m=>m[1]).sort();
    if (!files.length) continue;
    const data = JSON.parse(await get(dir+files.at(-1),120));
    if (data?.properties?.location_id !== id) throw Error('Invalid observation');
    return reply(JSON.stringify(data),200,'application/json',120);
  }
  throw Error('Missing observation');
}

export async function handle(request,{fetcher=fetch,now=Date.now(),cache,ctx}={}) {
  const url = new URL(request.url);
  if (request.method !== 'GET') return reply('GET only',405);
  const city = /^\/city\/(AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT)\/(s\d{7})$/.exec(url.pathname);
  const air = /^\/aqhi\/(atl|ont|pnr|pyr)\/([A-Z]{5})$/.exec(url.pathname);
  if (url.search || (!city && !air)) return reply('Unknown station',404);
  const hit = await cache?.match(request);
  if (hit) return hit;
  const signal = AbortSignal.timeout(8500);
  const get = (url,ttl)=>read(url,fetcher,signal,ttl);
  try {
    const result = city ? await cityFile(city[1],city[2],now,get) : await airFile(air[1],air[2],now,get);
    if (cache) ctx.waitUntil(cache.put(request,result.clone()).catch(()=>{}));
    return result;
  } catch {
    return reply('Environment Canada data temporarily unavailable',503);
  }
}
export default {fetch(request,env,ctx){return handle(request,{cache:caches.default,ctx});}};
