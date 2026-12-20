// Adapt the official Datamart XML product to the GeoMet fields used by Gregle.
(function (win) {
  'use strict';
  // Keep direct GeoMet requests available on browsers without timed abort signals.
  if (!win.AbortSignal?.timeout || !win.AbortSignal.prototype.throwIfAborted) return;
  const base = 'https://gregle-canadian-weather.square-rain-5ded.workers.dev';
  const en = value => ({en:value});
  function timestamp(value) {
    if (!/^\d{12}(\d{2})?$/.test(value)) return null;
    const s = value.padEnd(14,'0');
    const date = new Date(s.replace(/(....)(..)(..)(..)(..)(..)/,'$1-$2-$3T$4:$5:$6Z'));
    return Number.isFinite(+date) && date.toISOString().replace(/\D/g,'').startsWith(s) ? date.toISOString() : null;
  }
  const text = (node,selector) => node?.querySelector(selector)?.textContent.trim() || '';
  const date = (node,name) => timestamp(text(node,'dateTime[name="'+name+'"][zone="UTC"] > timeStamp'));
  function number(node,selector) {
    const raw = text(node,selector);
    return raw && Number.isFinite(Number(raw)) ? Number(raw) : null;
  }
  const metric = (node,selector) => ({value:en(number(node,selector))});
  function temperatures(node) {
    return {temperature:Array.from(node?.querySelectorAll('temperature') || [], t=>({
      class:en(t.getAttribute('class')),value:en(t.textContent.trim() ? Number(t.textContent) : null)
    }))};
  }
  const wind = node=>({speed:metric(node,'wind > speed'),gust:metric(node,'wind > gust'),
    direction:{value:en(text(node,'wind > direction'))}});
  function parseCity(xml,code,now=Date.now()) {
    const doc = new win.DOMParser().parseFromString(xml,'application/xml');
    const root = doc.documentElement;
    const name = root.querySelector('location > name');
    if (root.nodeName !== 'siteData' || doc.querySelector('parsererror') || name?.getAttribute('code') !== code)
      throw Error('Invalid Environment Canada station');
    const lastUpdated = date(root,'xmlCreation');
    const age = now-Date.parse(lastUpdated);
    if (!Number.isFinite(age) || age > 7200000 || age < -300000) throw Error('Stale station file');
    const current = root.querySelector('currentConditions');
    const pressure = current?.querySelector('pressure');
    const group = root.querySelector('forecastGroup');
    const forecasts = Array.from(group?.querySelectorAll('forecast') || [], f=>({
      period:{value:en(text(f,'period')),textForecastName:en(f.querySelector('period')?.getAttribute('textForecastName'))},
      textSummary:en(text(f,'textSummary')),cloudPrecip:en(text(f,'cloudPrecip > textSummary')),
      abbreviatedForecast:{textSummary:en(text(f,'abbreviatedForecast > textSummary'))},
      temperatures:temperatures(f.querySelector('temperatures'))
    }));
    const hourlyForecasts = Array.from(root.querySelectorAll('hourlyForecastGroup > hourlyForecast'), f=>({
      timestamp:timestamp(f.getAttribute('dateTimeUTC')),condition:en(text(f,'condition')),
      iconCode:{value:number(f,'iconCode')},temperature:metric(f,'temperature'),wind:wind(f),
      lop:metric(f,'lop'),windChill:metric(f,'windChill'),humidex:metric(f,'humidex')
    }));
    const warnings = root.querySelector('warnings');
    // A missing or unknown warning structure must never count as a successful all-clear.
    const events = warnings && Array.from(warnings.children).every(e=>e.nodeName==='event')
      ? Array.from(warnings.children,e=>({
        type:en(e.getAttribute('type')),description:en(e.getAttribute('description')),
        url:en(e.getAttribute('url') || warnings.getAttribute('url')),
        alertColourLevel:en(e.getAttribute('alertColourLevel')),eventIssue:en(date(e,'eventIssue')),
        expiryTime:en(timestamp(e.getAttribute('expiryTime')))
      })) : null;
    return {properties:{
      name:en(name.textContent),lastUpdated,warnings:events,
      currentConditions:{
        station:{value:en(text(current,'station'))},timestamp:en(date(current,'observation')),
        temperature:metric(current,'temperature'),relativeHumidity:metric(current,'relativeHumidity'),
        pressure:{...metric(current,'pressure'),units:en(pressure?.getAttribute('units')),tendency:en(pressure?.getAttribute('tendency'))},
        condition:en(text(current,'condition')),iconCode:{value:number(current,'iconCode')},wind:wind(current)
      },
      forecastGroup:{timestamp:en(date(group,'forecastIssue')),forecasts,
        regionalNormals:temperatures(group?.querySelector('regionalNormals'))},
      hourlyForecastGroup:{hourlyForecasts},
      riseSet:{sunrise:en(date(root,'sunrise')),sunset:en(date(root,'sunset'))}
    }};
  }

  // Forecasts and warnings can share a transfer without cancelling each other's reads.
  const pending = new Map();
  function shared(key, load, keep=false) {
    if (!pending.has(key)) {
      const result = load(AbortSignal.timeout(16000));
      pending.set(key,result);
      result.then(()=>{if(!keep) pending.delete(key);},()=>pending.delete(key));
    }
    return pending.get(key);
  }
  async function get(url,signal) {
    const response = await win.fetch(url,{signal});
    if (!response.ok) throw Error('Canadian data unavailable');
    return response;
  }
  const index = kind=>shared(kind,async signal=>(await get('/assets/weather-'+kind+'-ca.json?v=20261220',signal)).json(),true);
  async function directory() {
    const rows = await index('stations');
    return {features:Object.entries(rows).map(([identifier,[name,lon,lat,station]])=>({
      geometry:{coordinates:[lon,lat]},properties:{identifier,name:en(name),currentConditions:{station:{value:en(station)}}}
    }))};
  }

  // Start the second source immediately on failure or after a short head start for GeoMet.
  async function preferred(primary,backup,signal,delay=1100) {
    signal.throwIfAborted();
    const first=Promise.resolve().then(primary);
    let timer, cancel;
    const alternative=new Promise(resolve=>{
      const start=()=>{
        if (signal.aborted) return;
        clearTimeout(timer);
        resolve();
      };
      timer=setTimeout(start,delay);
      first.catch(start);
    }).then(backup);
    const cancelled=new Promise((_,reject)=>{
      cancel=()=>reject(signal.reason);
      signal.addEventListener('abort',cancel,{once:true});
    });
    try {
      return await Promise.race([Promise.any([first,alternative]),cancelled]);
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
    }
  }
  function station(id,signal,primary,validate) {
    return preferred(
      ()=>shared('api:'+id,primary).then(validate),
      async ()=>{
        const code=(await index('stations'))[id]?.[4];
        if (!code) throw Error('No matching Datamart station');
        const url=base+'/city/'+id.slice(0,2).toUpperCase()+'/'+code;
        const data=await shared(url,async s=>parseCity(await (await get(url,s)).text(),code));
        return validate(data);
      },signal);
  }
  async function air(place,signal) {
    const nearby=Object.entries(await index('aqhi')).map(([id,[region,longitude,latitude]])=>({
      id,region,km:win.GregleWeather.distance(place,{latitude,longitude})
    })).filter(s=>s.km<=50).sort((a,b)=>a.km-b.km).slice(0,3);
    const values=await Promise.allSettled(nearby.map(async s=>(await get(base+'/aqhi/'+s.region+'/'+s.id,signal)).json()));
    return {features:values.filter(v=>v.status==='fulfilled').map(v=>v.value)};
  }
  win.GregleCanada={parseCity,preferred,station,directory,air};
})(globalThis);
