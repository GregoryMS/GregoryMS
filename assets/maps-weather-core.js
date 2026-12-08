/* Weather-card normalization. All calendar dates use the forecast city's zone. */
((root,factory)=>{const api=factory(typeof module==='object'&&module.exports?require('./weather-core.js'):root.GregleWeather);if(typeof module==='object'&&module.exports)module.exports=api;else root.GregleMapWeatherData=api;})(globalThis,weather=>{
 'use strict';
 function dayKey(time,zone){const p=new Intl.DateTimeFormat('en',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(time)),get=t=>p.find(p=>p.type===t).value;return `${get('year')}-${get('month')}-${get('day')}`;}
 const shift=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
 const weekday=date=>new Intl.DateTimeFormat('en',{weekday:'long',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
 function cityCandidate(row,point,limit=Infinity){
  if(!Array.isArray(row)||row.length!==7||!Number.isSafeInteger(row[0])||typeof row[1]!=='string'||!row[1].trim()||row[1].length>160||!weather.coordinates(row[2],row[3])||!/^[A-Z]{2}$/.test(row[4])||typeof row[5]!=='string'||typeof row[6]!=='string')return null;
  const distance=weather.distance(point,{latitude:row[2],longitude:row[3]});if(distance>=limit)return null;
  return {id:row[0],name:row[1],latitude:row[2],longitude:row[3],country:row[4],region:row[5],timezone:row[6],distance};
 }
 function link(city){
  if(!weather.coordinates(city.latitude,city.longitude))throw Error('Invalid weather location');
  const url=new URL('https://weather.gregle.uk/');
  for(const [key,value]of Object.entries({lat:city.latitude,lon:city.longitude,name:city.name,country:city.country,region:city.region,tz:city.timezone}))if(value!==null&&value!==undefined&&value!=='')url.searchParams.set(key,String(value));
  return url.href;
 }
 function model(data,city,now=Date.now()){
  const parsed=weather.globalWeather(data),current=parsed.current,today=dayKey(now,city.timezone),date=shift(today,1),index=data.daily.time.indexOf(date);
  if(!Number.isFinite(current.temperature_2m)||index<0||!Number.isFinite(data.daily.temperature_2m_max[index])||!Number.isFinite(data.daily.temperature_2m_min[index]))throw Error('Current conditions or tomorrow’s forecast are unavailable.');
  const todayIndex=data.daily.time.indexOf(today);
  return {source:'Open-Meteo',sourceURL:'https://open-meteo.com/',zone:city.timezone,
   current:{temperature:current.temperature_2m,condition:weather.condition(current.weather_code),night:current.is_day===0,humidity:current.relative_humidity_2m,wind:current.wind_speed_10m,time:current.time,localTime:true},
   today:todayIndex>=0?{...parsed.days[todayIndex],rain:data.daily.precipitation_probability_max?.[todayIndex]}:null,
   tomorrow:{date,condition:weather.condition(data.daily.weather_code[index]),high:data.daily.temperature_2m_max[index],low:data.daily.temperature_2m_min[index],rain:data.daily.precipitation_probability_max?.[index]}};
 }
 function canadianDay(forecasts,base,date){
  const matching=forecasts.filter(item=>{
   const raw=String(item.period?.value?.en||item.period?.textForecastName?.en||'').toLowerCase().replace(/\s+night$/,'');
   if(['today','tonight'].includes(raw))return base===date;
   if(raw==='tomorrow')return shift(base,1)===date;
   for(let n=0;n<7;n++){const candidate=shift(base,n);if(weekday(candidate).toLowerCase()===raw)return candidate===date;}return false;
  });
  const day=matching.find(item=>!/night/i.test(item.period?.value?.en||item.period?.textForecastName?.en||'')),period=day||matching[0];
  if(!period)return null;
  let high=null,low=null;
  for(const item of matching)for(const temperature of item.temperatures?.temperature||[]){const kind=temperature.class?.en,value=temperature.value?.en;if(Number.isFinite(value)){if(kind==='high')high=value;if(kind==='low')low=value;}}
  return {date,night:!day,condition:period.abbreviatedForecast?.textSummary?.en||period.cloudPrecip?.en||'See detailed forecast',high,low,rain:period.abbreviatedForecast?.pop?.value?.en};
 }
 function canadian(data,city,now=Date.now()){
  const p=data?.properties,c=p?.currentConditions,group=p?.forecastGroup,issued=Date.parse(group?.timestamp?.en),observed=Date.parse(c?.timestamp?.en);
  if(!Number.isFinite(issued)||!Number.isFinite(observed)||Math.abs(now-observed)>6*3600000||Math.abs(now-issued)>36*3600000||!Number.isFinite(c?.temperature?.value?.en)||!Array.isArray(group.forecasts))throw Error('Canadian weather is unavailable or out of date.');
  const base=dayKey(issued,city.timezone),today=dayKey(now,city.timezone),tomorrow=canadianDay(group.forecasts,base,shift(today,1));
  if(!tomorrow||tomorrow.night||!Number.isFinite(tomorrow.high))throw Error('Tomorrow’s forecast is unavailable.');
  const code=c.iconCode?.value;
  return {source:'Environment Canada',sourceURL:'https://weather.gc.ca/',zone:city.timezone,
   current:{temperature:c.temperature.value.en,condition:c.condition?.en||'Conditions unavailable',night:Number.isFinite(code)&&code>=30&&code<40,humidity:c.relativeHumidity?.value?.en,wind:c.wind?.speed?.value?.en,time:c.timestamp.en,station:c.station?.value?.en},
   today:canadianDay(group.forecasts,base,today),tomorrow};
 }

 function warningRegion({lat,lng}){
  // GeoMet's published extent and a bounding rectangle around the UK warning areas.
  if(lng>=-145.27&&lng<=-48.11&&lat>=37.3&&lat<=87.61)return 'CA';
  if(lng>=-15&&lng<=5&&lat>=48&&lat<=63)return 'GB';
  return null;
 }

 function canadianWarningURL({lat,lng}){
  return 'https://api.weather.gc.ca/collections/weather-alerts/items?' + new URLSearchParams({
   f:'json',bbox:[lng,lat,lng,lat].join(','),limit:'50',
   properties:'alert_type,alert_name_en,alert_text_en,display_status,status_en,risk_colour_en,publication_datetime,validity_datetime,event_end_datetime,expiration_datetime,feature_name_en'
  });
 }

 function inRing(ring,{lat,lng}){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
   const [x,y]=ring[j],[nextX,nextY]=ring[i];
   if(x===nextX&&y===nextY)continue;
   const cross=(lng-x)*(nextY-y)-(lat-y)*(nextX-x);
   if(Math.abs(cross)<1e-10&&lng>=Math.min(x,nextX)&&lng<=Math.max(x,nextX)&&lat>=Math.min(y,nextY)&&lat<=Math.max(y,nextY))return true;
   if((y>lat)!==(nextY>lat)&&lng<x+(nextX-x)*(lat-y)/(nextY-y))inside=!inside;
  }
  return inside;
 }

 function coversPoint(geometry,point){
  const polygons=geometry?.type==='Polygon'?[geometry.coordinates]:geometry?.type==='MultiPolygon'?geometry.coordinates:[];
  return Array.isArray(polygons)&&polygons.some(polygon=>polygon?.length&&inRing(polygon[0],point)&&!polygon.slice(1).some(hole=>inRing(hole,point)));
 }

 function canadianWarnings(data,point,now=Date.now()){
  const stamp=Date.parse(data?.timeStamp);
  if(data?.type!=='FeatureCollection'||!Array.isArray(data.features)||data.numberMatched>data.features.length||data.links?.some(link=>link.rel==='next')||!Number.isFinite(stamp)||now-stamp>10*60000||stamp-now>5*60000)throw Error('Warning data unavailable.');
  const ranks={red:3,orange:2,yellow:1,neutral:0},warnings=new Map();
  const url='https://weather.gc.ca/en/location/index.html?'+new URLSearchParams({coords:`${point.lat},${point.lng}`});
  for(const feature of data.features){
   const item=feature?.properties;
   if(item?.alert_type!=='warning'||item.display_status!=='visible'||/^(ended|cancelled|canceled|changed_from)$/i.test(item.status_en))continue;
   const issued=Date.parse(item.publication_datetime),starts=Date.parse(item.validity_datetime),end=Date.parse(item.event_end_datetime),expiry=Date.parse(item.expiration_datetime);
   const expires=end>starts?Math.min(end,expiry):expiry;
   if(![issued,starts,expires].every(Number.isFinite)||issued>now+5*60000||expires<=now||expires<=starts||typeof item.alert_name_en!=='string'||!item.alert_name_en.trim()||!coversPoint(feature.geometry,point))continue;
   const colour=Object.hasOwn(ranks,item.risk_colour_en)?item.risk_colour_en:'neutral';
   const title=item.alert_name_en.trim().replace(/^./,letter=>letter.toUpperCase());
   const text=typeof item.alert_text_en==='string'?item.alert_text_en.trim():'';
   const key=String(feature.id||'').split('_fea')[0]||`${title}|${starts}`;
   if(warnings.has(key)&&warnings.get(key).issued>=issued)continue;
   warnings.set(key,{title,colour,issued,starts,expires,url,text,area:typeof item.feature_name_en==='string'?item.feature_name_en:''});
  }
  return [...warnings.values()].sort((a,b)=>ranks[b.colour]-ranks[a.colour]||b.issued-a.issued);
 }
 return {dayKey,shift,weekday,cityCandidate,link,model,canadian,warningRegion,canadianWarningURL,canadianWarnings};
});
