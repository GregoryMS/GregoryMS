// Dedicated service Worker: no route or workers.dev endpoint. Never receives DAV credentials.
export const MAX_HTML = 1024 * 1024;
export const MAX_IMAGE = 2 * 1024 * 1024;
export function publicURL(value) {
  if (typeof value !== 'string' || value.length > 4096) throw new Error('Use an HTTPS webpage URL under 4 KB.');
  const url = new URL(value);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) ||
      /(?:^|\.)(?:localhost|local|internal|lan|home|test|invalid|onion)$/.test(host) ||
      /(?:^|\.)gregle\.uk$/.test(host)) throw new Error('Use a public HTTPS website, without credentials or a custom port.');
  url.hash = '';
  return url;
}
export function publicAddress(ip) {
  if (ip.includes(':')) {
    // Global unicast only; exclude transition, documentation and special-use ranges.
    return /^[23][0-9a-f]{0,3}:/i.test(ip) && !/^2001:(?:[01]?[0-9a-f]{1,2}:|db8:)/i.test(ip) &&
      !/^2002:/i.test(ip) && !/^3fff:/i.test(ip);
  }
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a,b,c] = p;
  return !(a===0 || a===10 || a===127 || a>=224 || (a===100&&b>=64&&b<=127) ||
    (a===169&&b===254) || (a===172&&b>=16&&b<=31) || (a===192&&(b===168||(b===0&&(c===0||c===2))||(b===88&&c===99))) ||
    (a===198&&(b===18||b===19||(b===51&&c===100))) || (a===203&&b===0&&c===113));
}
export async function boundedBytes(response, max) {
  if (Number(response.headers.get('Content-Length')) > max) { await response.body?.cancel(); throw new Error('Content is too large.'); }
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks = []; let size=0;
  try {
    while (true) {
      const {done,value}=await reader.read(); if (done) break;
      size+=value.length; if (size>max) throw new Error('Content is too large.'); chunks.push(value);
    }
  } finally { await reader.cancel().catch(()=>{}); reader.releaseLock(); }
  const result=new Uint8Array(size); let offset=0;
  for (const chunk of chunks) { result.set(chunk,offset); offset+=chunk.length; }
  return result;
}
async function checkDNS(url, signal, fetcher) {
  const answers=await Promise.all(['A','AAAA'].map(async type=>{
    const dns=new URL('https://cloudflare-dns.com/dns-query');
    dns.searchParams.set('name',url.hostname); dns.searchParams.set('type',type);
    const response=await fetcher(dns,{headers:{Accept:'application/dns-json'},signal,redirect:'manual'});
    if (!response.ok) throw new Error('Could not check the website address.');
    const data=JSON.parse(new TextDecoder().decode(await boundedBytes(response,32768)));
    if (data.Status!==0) throw new Error('Could not resolve the website address.');
    return data.Answer??[];
  }));
  const addresses=answers.flat().filter(a=>a.type===1||a.type===28);
  if (!addresses.length || addresses.some(a=>!publicAddress(a.data))) throw new Error('This website does not have an allowed public address.');
}
export async function safeFetch(value, kind, fetcher=fetch) {
  const signal=AbortSignal.timeout(15000);
  let url=publicURL(value);
  for (let redirects=0;redirects<=3;redirects++) {
    await checkDNS(url,signal,fetcher);
    const response=await fetcher(url,{method:'GET',redirect:'manual',signal,cache:'no-store',
      headers:{Accept:kind==='image'?'image/avif,image/webp,image/png,image/jpeg,image/gif':'text/html,application/xhtml+xml',
        'User-Agent':'GregleNotesImporter/1.0'}});
    if ([301,302,303,307,308].includes(response.status)) {
      await response.body?.cancel();
      const location=response.headers.get('Location');
      if (!location || redirects===3) throw new Error('The website redirected too many times.');
      url=publicURL(new URL(location,url).href); continue;
    }
    if (!response.ok) { await response.body?.cancel(); throw new Error('The website returned '+response.status+'. Try the browser clipper or save a link.'); }
    const type=(response.headers.get('Content-Type')??'').split(';')[0].trim().toLowerCase();
    if (kind==='image' ? !['image/jpeg','image/png','image/webp','image/gif','image/avif'].includes(type) :
      !['text/html','application/xhtml+xml'].includes(type)) {
      await response.body?.cancel(); throw new Error(kind==='image'?'Unsupported image format.':'This URL is not an HTML webpage.');
    }
    const bytes=await boundedBytes(response,kind==='image'?MAX_IMAGE:MAX_HTML);
    if (kind==='image') return new Response(bytes,{headers:{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
    // Extract inert HTML on the edge; Readability does article scoring on the device.
    const raw=new TextDecoder().decode(bytes);
    const html=await new HTMLRewriter().on('script,style,iframe,object,embed,form,input,button,textarea,select,link,base',
      {element(e){e.remove();}}).transform(new Response(raw,{headers:{'Content-Type':'text/html; charset=utf-8'}})).text();
    return Response.json({url:url.href,html},{headers:{'Cache-Control':'no-store'}});
  }
}
export default {
  async fetch(request,env) {
    if (request.method!=='POST') return new Response(null,{status:405});
    try {
      const input=JSON.parse(new TextDecoder().decode(await boundedBytes(request,8192)));
      if (!['page','image'].includes(input.kind)) return new Response(null,{status:400});
      if (env.IMPORT_LIMITER && !(await env.IMPORT_LIMITER.limit({key:request.headers.get('X-Import-User')||'unknown'})).success)
        return Response.json({error:'Please wait a minute before importing more pages or images.'},{status:429});
      return await safeFetch(input.url,input.kind);
    } catch (error) {
      return Response.json({error:error.name==='TimeoutError'?'The website took too long to respond.':error.message},{status:400,headers:{'Cache-Control':'no-store'}});
    }
  }
};
