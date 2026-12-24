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

 const rain=result.rain, small=config.widgetFamily==='small', large=config.widgetFamily==='large';
 w.setPadding(10,12,10,12);w.spacing=0;
 const deg=n=>Number.isFinite(n)?Math.round(n)+'°':'—';
 function txt(parent,t,size,bold=false,color=ink){const x=parent.addText(String(t));x.font=bold?Font.semiboldSystemFont(size):Font.systemFont(size);x.textColor=color;x.lineLimit=1;x.minimumScaleFactor=0.65;return x;}

 function graph(parent,width,height){const ctx=new DrawContext();ctx.size=new Size(width,height);ctx.opaque=false;ctx.respectScreenScale=true;const step=width/60;const peak=Math.max(0.5,...rain.hour.bins.map(b=>b.rate));ctx.setFillColor(new Color('#3999e5'));for(let i=0;i<60;i++){const rate=Math.max(0,...rain.hour.bins.filter(b=>b.to>i&&b.from<i+1).map(b=>b.rate));if(rate>0){const h=Math.max(2,rate/peak*(height-2));ctx.fillRect(new Rect(i*step,height-h,Math.max(1,step-0.5),h));}}const im=parent.addImage(ctx.getImage());im.imageSize=new Size(width,height);}

 if(small){
 w.setPadding(12,12,12,12);w.spacing=0;
 const top=w.addStack();top.centerAlignContent();txt(top,place.name,14,true);top.addSpacer();
 if(alerts?.length)txt(top,'⚠',13,true,new Color('#e9b94b'));
 w.addSpacer(4);
 const condition=current.condition||day?.condition|| (rain?.hour?.type==='Snow'?'Snow':rain?.hour?'Rain':'');
 const symbol=/thunder/i.test(condition)?'cloud.bolt.rain.fill':/snow|flurr/i.test(condition)?'cloud.snow.fill':/rain|drizzle|shower/i.test(condition)?'cloud.rain.fill':/fog|mist/i.test(condition)?'cloud.fog.fill':/partly|mix of sun/i.test(condition)?'cloud.sun.fill':/clear|sunny/i.test(condition)?'sun.max.fill':'cloud.fill';
 const temp=w.addStack();temp.centerAlignContent();txt(temp,deg(current.temp),38,true);temp.addSpacer(4);const sym=SFSymbol.named(symbol);const im=temp.addImage(sym.image);im.imageSize=new Size(30,30);im.tintColor=ink;temp.addSpacer();
 if(condition)txt(w,condition,11);
 txt(w,'H '+deg(day?.high)+'  L '+deg(day?.low),11);
 w.addSpacer();
 if(alerts?.length){const a=alerts[0];const t=txt(w,a.title.toLowerCase().replace(/^./,c=>c.toUpperCase()),10,true,Color.dynamic(new Color('#805000'),new Color('#e9b94b')));t.lineLimit=2;}
 else if(place.country==='CA'&&alerts===null)txt(w,'Warnings unavailable',9);
 else txt(w,'Wind '+(current.wind??'—')+' km/h',10);
 w.addSpacer(3);txt(w,(source==='Environment Canada'?'ECCC':source)+' · '+new Date(result.updated).toLocaleTimeString('en-CA',{hour:'2-digit',minute:'2-digit'}),8);
 }else{
 const header=w.addStack();txt(header,place.name,13,true);header.addSpacer();txt(header,'GREGLE WEATHER',8,true);
 w.addSpacer(4);
 const body=w.addStack();body.layoutHorizontally();body.centerAlignContent();
 const left=body.addStack();left.layoutVertically();left.spacing=1;
 txt(left,deg(current.temp),small?30:36,true);
 if(current.condition)txt(left,current.condition,11);
 txt(left,'H '+deg(day?.high)+'  L '+deg(day?.low),10);
 txt(left,source==='Environment Canada'?'Environment Canada':source,8);

 if(!small){body.addSpacer(10);const right=body.addStack();right.layoutVertically();right.spacing=2;right.size=new Size(142,0);
 if(rain?.hour){txt(right,rain.hour.message,10,true);graph(right,142,30);const axis=right.addStack();txt(axis,'Now',8);axis.addSpacer();txt(axis,'+60 min',8);txt(right,'15-min forecast estimates',8);}
 else {txt(right,'Wind',10,true);txt(right,(current.wind??'—')+' km/h',17,true);if(current.gust)txt(right,'Gusts '+current.gust+' km/h',10);if(!rain)txt(right,'Rain forecast unavailable',8);}
 }
 if(small&&rain?.hour){w.addSpacer(3);txt(w,rain.hour.message,9,true);graph(w,110,13);}
 if(alerts?.length){w.addSpacer(4);const a=alerts[0];const bar=w.addStack();bar.setPadding(3,5,3,5);bar.cornerRadius=5;const c=({red:'#e85a5a',orange:'#e68a35',yellow:'#d6a52c',neutral:'#d6a52c'})[a.colour]||'#d6a52c';bar.backgroundColor=new Color(c,0.15);txt(bar,'⚠ '+a.title+(alerts.length>1?' +'+(alerts.length-1):''),small?8:10,true,Color.dynamic(new Color('#805000'),new Color(c)));}
 else if(place.country==='CA'&&alerts===null){txt(w,'Warnings unavailable',9);}
 w.addSpacer();if(!small)txt(w,'Updated '+new Date(result.updated).toLocaleTimeString('en-CA',{hour:'2-digit',minute:'2-digit'}),8);
 }
 }catch(e){line('Gregle Weather',16,true);line('Weather unavailable',12);line(String(e),10);console.log(String(e));}
 Script.setWidget(w);if(!config.runsInWidget)await w.presentMedium();Script.complete();
};
