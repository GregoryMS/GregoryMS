// Gregle Weather Scriptable module. Shared browser weather parsers run in WebView.
module.exports = async function () {
 const base='https://weather.gregle.uk';
 let place={name:'Victoria',latitude:48.421,longitude:-123.393,country:'CA'};
 try {Location.setAccuracyToKilometer();const p=await Location.current();const g=(await Location.reverseGeocode(p.latitude,p.longitude))[0];place={latitude:p.latitude,longitude:p.longitude,name:g?.locality||'My location',country:g?.isoCountryCode||''};}catch(e){}
 const w=new ListWidget();w.backgroundColor=Color.dynamic(new Color('#edf2fa'),new Color('#182438'));w.setPadding(12,12,12,12);w.url=base;w.refreshAfterDate=new Date(Date.now()+15*60000);
 const ink=Color.dynamic(new Color('#182438'),Color.white());
 function line(t,size=12,bold=false,color=ink){const x=w.addText(String(t));x.font=bold?Font.semiboldSystemFont(size):Font.systemFont(size);x.textColor=color;x.lineLimit=1;return x;}
 try {

 function precipitationBins(series, now) {
      const minutes=series?.minutes || 15;
      if (!Array.isArray(series?.time)) return null;
      const bins = series.time.map((end,i) => ({
        from:(end-now)/60-minutes, to:(end-now)/60,
        mm:series.precipitation?.[i], rate:series.precipitation?.[i]*60/minutes, snow:series.snowfall?.[i]
      })).filter(b=>b.to>0 && b.from<60);
      if (!bins.length || bins[0].from>0 || bins.at(-1).to<60 ||
          bins.some((b,i)=>!Number.isFinite(b.to) || !Number.isFinite(b.mm) || b.mm<0 ||
            (i && Math.abs(b.from-bins[i-1].to)>.001))) return null;
      return bins;
    }
    function precipitationHour(series, now) {
      const bins=precipitationBins(series,now);
      // Each total belongs to the preceding interval. Only plot wet intervals overlapping the next hour.
      const first=bins?.find(b=>b.rate>0);
      if (!first) return null;
      const type=first.snow>0 ? 'Snow' : first.snow===0 ? 'Rain' : 'Precipitation';
      const from=Math.floor(first.from), to=Math.min(60,Math.ceil(first.to));
      const message=first.from<=0 ? type+' expected now.' :
        from<1 ? type+' may start within '+to+' min.' :
        type+' may start in '+from+'–'+to+' min.';
      return {bins,type,message};
    }


 
 function forecastDays(items, issued, timezone) {
      const groups = [];
      const issuedDate = new Date(issued);
      const today = Number.isNaN(issuedDate.getTime()) ? 'Today' : issuedDate.toLocaleDateString('en-CA', { weekday:'long', timeZone:timezone });
      for (const item of items.slice(0,14)) {
        const label = item.period?.textForecastName?.en || item.period?.value?.en || 'Forecast';
        const raw = item.period?.value?.en || label;
        const key = /^(today|tonight)$/i.test(raw) ? today : raw.replace(/\s+night$/i, '');
        let day = groups.find(group => group.key === key);
        if (!day) { day = { key, label, high:null, low:null, periods:[], condition:'', night:false }; groups.push(day); }
        const night = /night/i.test(raw) || /night/i.test(label);
        day.periods.push({ label, text:item.textSummary?.en || 'Forecast details unavailable.' });
        const temps = item.temperatures?.temperature;
        for (const temp of Array.isArray(temps) ? temps : []) {
          const type = temp.class?.en, value = temp.value?.en;
          if ((type === 'high' || type === 'low') && Number.isFinite(value)) day[type] = value;
        }
        if (day.periods.length === 1 || !night) {
          day.condition = item.abbreviatedForecast?.textSummary?.en || item.cloudPrecip?.en || '';
          day.night = night;
        }
      }
      return groups;
    }


 const json=async url=>{const req=new Request(url);req.timeoutInterval=10;return await req.loadJSON()};
 const coords='latitude='+place.latitude+'&longitude='+place.longitude;
 const api='https://api.weather.gc.ca/collections/citypageweather-realtime/items/';
 const rainTask=(async()=>{try{const data=await json('https://api.open-meteo.com/v1/forecast?'+coords+'&timeformat=unixtime&minutely_15=precipitation,snowfall&past_minutely_15=1&forecast_minutely_15=8');return {hour:precipitationHour(data.minutely_15,Date.now()/1000),source:'Open-Meteo',minutes:15}}catch(e){return null}})();
 let current,day,source,alerts=null;
 if(place.country==='CA')try{
 const stations=await json(base+'/assets/weather-stations-ca.json');
 let id=Object.keys(stations).sort((a,b)=>{const dist=k=>{const row=stations[k];return (row[2]-place.latitude)**2+((row[1]-place.longitude)*Math.cos(place.latitude*Math.PI/180))**2};return dist(a)-dist(b)})[0];
 if(id==='bc-85'||(place.name.toLowerCase()==='victoria'&&['bc-32','bc-59','bc-66'].includes(id)))id='bc-75';
 const data=await json(api+id+'?f=json');const p=data.properties;const age=Date.now()-Date.parse(p.lastUpdated);
 if(!Number.isFinite(age)||age>7200000||age< -300000)throw Error('Stale ECCC forecast');
 const c=p.currentConditions;current={temp:c?.temperature?.value?.en,condition:c?.condition?.en,wind:c?.wind?.speed?.value?.en,gust:c?.wind?.gust?.value?.en};
 day=forecastDays(p.forecastGroup.forecasts,p.forecastGroup.timestamp?.en,Intl.DateTimeFormat().resolvedOptions().timeZone)[0];source='Environment Canada';
 if(Array.isArray(p.warnings)){alerts=p.warnings.filter(a=>['warning','watch','advisory','statement'].includes(String(a.type?.en||a.type).toLowerCase())&&Date.parse(a.expiryTime?.en||a.expiryTime)>Date.now()).map(a=>({title:a.description?.en||a.description,colour:String(a.alertColourLevel?.en||a.alertColourLevel||'neutral').toLowerCase()})).sort((a,b)=>['neutral','yellow','orange','red'].indexOf(b.colour)-['neutral','yellow','orange','red'].indexOf(a.colour));}
 }catch(e){console.log('ECCC: '+e)}
 if(!Number.isFinite(current?.temp)){const d=await json('https://api.open-meteo.com/v1/forecast?'+coords+'&current=temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1');const c=d.current,k=c.weather_code;current={temp:c.temperature_2m,condition:k===0?'Clear':k<=2?'Partly cloudy':k===3?'Cloudy':k<=48?'Fog':k<=67?'Rain':k<=77?'Snow':k<=82?'Showers':k<=86?'Snow showers':'Thunderstorms',wind:c.wind_speed_10m,gust:c.wind_gusts_10m};day={high:d.daily.temperature_2m_max[0],low:d.daily.temperature_2m_min[0]};source='Open-Meteo';}
 const result={current,day,source,alerts,rain:await rainTask,updated:Date.now()};
 const {current,day,source,alerts,rain}=result;const small=config.widgetFamily==='small';const large=config.widgetFamily==='large';
 const deg=n=>Number.isFinite(n)?Math.round(n)+'°':'—';
 line('GREGLE WEATHER',9,true);line(place.name,14,true);line(deg(current.temp)+'  '+(current.condition||''),small?20:24,true);line('H '+deg(day?.high)+'  L '+deg(day?.low)+'  ·  '+(source==='Environment Canada'?'ECCC':source),10);
 if(place.country==='CA'&&alerts===null)line('Warnings unavailable',10,false,new Color('#e6a23c'));
 if(alerts?.length){const a=alerts[0];line('⚠ '+a.title+(alerts.length>1?' +'+(alerts.length-1):''),11,true,new Color(({red:'#e85a5a',orange:'#e68a35',yellow:'#d6a52c',neutral:'#d6a52c'})[a.colour]||'#d6a52c'));}
 if(rain?.hour){line(rain.hour.message,11,true);const ctx=new DrawContext();ctx.size=new Size(small?120:280,30);ctx.opaque=false;const width=ctx.size.width/60;const peak=Math.max(3,...rain.hour.bins.map(b=>b.rate));ctx.setFillColor(new Color('#3999e5'));for(let i=0;i<60;i++){const rate=Math.max(0,...rain.hour.bins.filter(b=>b.to>i&&b.from<i+1).map(b=>b.rate));if(rate>0){const h=Math.max(2,rate/peak*28);ctx.fillRect(new Rect(i*width,30-h,Math.max(1,width-0.6),h));}}const image=w.addImage(ctx.getImage());image.imageSize=new Size(small?120:280,30);line('Now                 +60 min',9);if(!small)line(rain.source+' · '+rain.minutes+'-min estimates',9);}
 else if(!rain&&!small)line('Rain forecast unavailable',10);
 if(large||(!small&&!rain?.hour)){line('Wind '+(current.wind??'—')+' km/h'+(current.gust?' · gust '+current.gust:''),11);}
 w.addSpacer();line('Updated '+new Date(result.updated).toLocaleTimeString('en-CA',{hour:'2-digit',minute:'2-digit'}),9);
 }catch(e){line('Gregle Weather',16,true);line('Weather unavailable',12);line(String(e),10);console.log(String(e));}
 Script.setWidget(w);if(!config.runsInWidget)await w.presentMedium();Script.complete();
};
