import {handle} from '../canadian-weather/worker.mjs';
import stations from '../../assets/weather-stations-ca.json' with {type:'json'};

// The notification Worker cannot use DOMParser. Read just the fixed CitypageWeather
// warning fields and reject unknown structures instead of reporting an all-clear.
function iso(raw) {
  if (!/^\d{14}$/.test(raw)) throw Error('Missing warning timestamp');
  const value = new Date(raw.replace(/(....)(..)(..)(..)(..)(..)/,'$1-$2-$3T$4:$5:$6Z')).toISOString();
  if (!value.replace(/\D/g,'').startsWith(raw)) throw Error('Invalid warning timestamp');
  return value;
}
function utc(xml, name) {
  for (const match of xml.matchAll(/<dateTime\b([^>]*)>([\s\S]*?)<\/dateTime>/g)) {
    if (match[1].includes('name="'+name+'"') && match[1].includes('zone="UTC"')) {
      return iso(match[2].match(/<timeStamp>(\d+)<\/timeStamp>/)?.[1]);
    }
  }
  throw Error('Missing UTC date');
}
export function warningData(xml, code) {
  if (!code || xml.match(/<location>[\s\S]*?<name\b[^>]*\bcode="([^"]+)"/)?.[1] !== code ||
      !xml.includes('</siteData>')) throw Error('Wrong or incomplete station');
  const lastUpdated = utc(xml,'xmlCreation');
  const section = xml.match(/<warnings\b[^>]*?(?:\/>|>([\s\S]*?)<\/warnings>)/);
  if (!section || xml.match(/<warnings\b/g)?.length !== 1) throw Error('Missing warning section');
  const warnings = [];
  const remaining = (section[1] || '').replace(/<event\b([^>]*)>([\s\S]*?)<\/event>/g, (_, attributes, body)=>{
    const attrs = Object.fromEntries(Array.from(attributes.matchAll(/(\w+)="([^"]*)"/g),
      m=>[m[1],m[2].replaceAll('&apos;',"'").replaceAll('&quot;','"').replaceAll('&amp;','&')]));
    if (/<event\b/.test(body)) throw Error('Malformed event');
    if (attrs.type !== 'ended') warnings.push({
      type:attrs.type,description:attrs.description,url:attrs.url,alertColourLevel:attrs.alertColourLevel,
      eventIssue:utc(body,'eventIssue'),expiryTime:iso(attrs.expiryTime)
    });
    return '';
  });
  if (remaining.trim()) throw Error('Unknown warning content');
  return {properties:{lastUpdated,warnings}};
}

export function localDirectory() {
  return {features:Object.entries(stations).map(([identifier,[name,lon,lat]])=>({
    properties:{identifier,name:{en:name}},geometry:{coordinates:[lon,lat]}
  }))};
}

export async function datamart(id) {
  const code=stations[id]?.[4];
  if (!code) throw Error('No exact station mapping');
  // Run the existing bounded Datamart reader locally. No cross-Worker HTTP hop.
  const response=await handle(new Request('https://local.invalid/city/'+id.slice(0,2).toUpperCase()+'/'+code));
  if (!response.ok) throw Error('Datamart unavailable');
  return warningData(await response.text(),code);
}
