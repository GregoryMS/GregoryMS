// Regional forecasts. Keep the default forecast available when a provider is down.
(function(root){
  'use strict';
  const uk='UK Met Office via Open-Meteo';
  const norway='MET Norway';
  const cache=new Map();
  const kmh=v=>Number.isFinite(v)?v*3.6:null;

  function met(place,product) {
    const url='https://api.met.no/weatherapi/'+product+'/2.0/complete?lat='+place.latitude.toFixed(4)+'&lon='+place.longitude.toFixed(4);
    const now=Date.now();
    for(const [key,item] of cache) if(item.expires<=now) cache.delete(key);
    if(cache.has(url)) return cache.get(url).promise;
    // Share in-flight forecasts across views. Each consumer checks its own location version.
    const item={expires:now+10000};
    item.promise=fetch(url,{signal:AbortSignal.timeout(5000)}).then(async response=>{
      if(!response.ok) throw Error('MET Norway unavailable');
      const {properties}=await response.json();
      if(!properties?.timeseries?.length) throw Error('Missing MET Norway forecast');
      item.expires=Date.parse(response.headers.get('Expires')) || now+300000;
      return properties;
    }).catch(error=>{cache.delete(url);throw error;});
    cache.set(url,item);
    return item.promise;
  }
  function describe(symbol='') {
    const code=symbol.split('_')[0];
    if(code.includes('thunder')) return 'Thunderstorms';
    const sky={clearsky:'Clear',fair:'Mainly clear',partlycloudy:'Partly cloudy',cloudy:'Overcast',fog:'Fog'};
    if(sky[code]) return sky[code];
    const precipitation=code.match(/rain|snow|sleet/);
    if(!precipitation) return '';
    const text=(code.includes('heavy')?'heavy ':code.includes('light')?'light ':'')+precipitation[0]+(code.includes('showers')?' showers':'');
    return text[0].toUpperCase()+text.slice(1);
  }
  function rowsFor(properties,now) {
    const start=Math.floor(now/3600000)*3600000;
    const rows=properties.timeseries.filter(row=>Date.parse(row.time)>=start);
    if(!rows.length || Date.parse(rows[0].time)>start+3600000) throw Error('Stale forecast');
    return rows;
  }
  function daily(properties,now=Date.now()) {
    const timezone='Europe/Oslo',rows=rowsFor(properties,now);
    const local=new Intl.DateTimeFormat('sv-SE',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const groups=new Map();
    for(const {time,data} of rows) {
      const [date,clock]=local.format(new Date(time)).split(' ');
      if(!groups.has(date)) groups.set(date,[]);
      groups.get(date).push({hour:Number(clock.slice(0,2)),data});
    }
    const days=Array.from(groups).slice(0,7).map(([date,group])=>{
      const temps=group.map(r=>r.data.instant.details.air_temperature).filter(Number.isFinite);
      const midday=group.reduce((a,b)=>Math.abs(b.hour-12)<Math.abs(a.hour-12)?b:a).data;
      const period=midday.next_6_hours || midday.next_1_hours;
      const condition=describe(period?.summary?.symbol_code);
      if(!temps.length || !condition) throw Error('Incomplete daily forecast');
      return {date,label:new Date(date+'T12:00Z').toLocaleDateString('en-CA',{weekday:'long',timeZone:timezone}),
        high:Math.max(...temps),low:Math.min(...temps),condition,description:condition+'.'};
    });
    const first=rows[0],d=first.data.instant.details,symbol=first.data.next_1_hours?.summary?.symbol_code;
    if(days.length<7 || !Number.isFinite(d.air_temperature) || !describe(symbol)) throw Error('Incomplete forecast');
    return {days,timezone,source:norway,issued:properties.meta.updated_at,current:{
      time:local.format(new Date(first.time)),temperature_2m:d.air_temperature,description:describe(symbol),
      relative_humidity:Math.round(d.relative_humidity),is_day:symbol.endsWith('_night')?0:1,
      wind_speed_10m:kmh(d.wind_speed),wind_gusts_10m:kmh(d.wind_speed_of_gust),wind_direction_10m:d.wind_from_direction
    }};
  }
  function hourly(properties,now,labels) {
    const hours=rowsFor(properties,now).slice(0,24).map(({time,data})=>{
      const d=data.instant.details,period=data.next_1_hours,symbol=period?.summary?.symbol_code;
      if(!describe(symbol)||!Number.isFinite(d.air_temperature)) throw Error('Incomplete hourly forecast');
      return {...labels(Date.parse(time)),temperature:d.air_temperature,feelsLike:d.apparent_air_temperature,
        description:describe(symbol),night:symbol.endsWith('_night'),chance:period.details?.probability_of_precipitation,wind:kmh(d.wind_speed)};
    });
    if(hours.length!==24) throw Error('Incomplete hourly forecast');
    return {hours,timezone:'Europe/Oslo',events:[]};
  }
  function nowcast(properties) {
    if(properties.meta.radar_coverage!=='ok') throw Error('No radar coverage');
    const time=[],precipitation=[];
    for(const row of properties.timeseries) {
      const rate=row.data.instant.details.precipitation_rate;
      time.push(Date.parse(row.time)/1000+300);
      precipitation.push(Number.isFinite(rate)?rate/12:null);
    }
    return {time,precipitation,minutes:5};
  }
  async function preferred(place,url,signal,parse,local) {
    try {
      if(place.country==='NO') return {value:local(await met(place,'locationforecast')),source:norway};
      if(place.country==='GB') {
        const timeout=AbortSignal.any([signal,AbortSignal.timeout(5000)]);
        const response=await fetch(url+'&models=ukmo_seamless',{signal:timeout});
        if(response.ok) return {value:parse(await response.json()),source:uk};
      }
    } catch { /* Fall back to the standard forecast. */ }
    if(signal.aborted) throw signal.reason;
    const response=await fetch(url,{signal});
    if(!response.ok) throw Error('Forecast unavailable');
    return {value:parse(await response.json()),source:'Open-Meteo'};
  }
  const api={uk,norway,met,daily,hourly,nowcast,preferred};
  if(typeof module==='object' && module.exports) module.exports=api;
  else root.GregleRegional=api;
})(globalThis);
