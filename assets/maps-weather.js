/* A point-specific weather card; no GPS permission and no geocoding service. */
'use strict';
window.GregleMapWeather=({map,drawer})=>{
 const $=id=>document.getElementById(id),data=window.GregleMapWeatherData,weather=window.GregleWeather,alertCore=window.GregleWeatherAlertsCore;
 const card=$('map-weather-card'),status=$('map-weather-status'),body=$('map-weather-body'),link=$('map-weather-link'),retry=$('map-weather-retry');
 const warningButton=$('map-weather-warning-shortcut'),currentButton=$('map-weather-current-shortcut'),warningSection=$('map-weather-warnings'),warningList=$('map-weather-warning-list');
 let controller,version=0,worker,job=0,pending,lastPoint,directory,trigger,cardZone='UTC';
 const cityQueue=[];
 let target,watchRequest,watchTimer,expiryTimer,currentTimer,previewCity,preview,warningPoint,warningChecked=0,warnings=[];
 const samePoint=(a,b)=>!!a&&!!b&&a.lat===b.lat&&a.lng===b.lng;
 const cache=new Map(),focusMap=()=>map.native3D?.active?map.native3D.focus():$('gregle-map').focus({preventScroll:true});
 function cancel(){version++;controller?.abort();controller=null;}
 function close(restoreFocus=true){
  cancel();card.hidden=true;
  const opener=trigger;
  trigger=null;
  opener?.setAttribute('aria-expanded','false');
  if(restoreFocus){
   if(opener?.getClientRects().length)opener.focus({preventScroll:true});
   else focusMap();
  }
 }
 $('close-map-weather').addEventListener('click',()=>close());
 $('map-query').addEventListener('focus',()=>{if(trigger)close(false);});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!card.hidden&&$('map-context-menu').hidden){event.preventDefault();event.stopImmediatePropagation();close();}},true);
 async function json(url,signal,timeout=9000,cacheMode='default'){
  signal.throwIfAborted();const request=new AbortController(),abort=()=>request.abort(),timer=setTimeout(abort,timeout);signal.addEventListener('abort',abort,{once:true});
  try{const response=await fetch(url,{signal:request.signal,credentials:'omit',cache:cacheMode});if(!response.ok)throw Error('Weather service temporarily unavailable.');return await response.json();}
  finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
 }
 function nextCity(){
  if(pending||!cityQueue.length)return;
  const item=cityQueue.shift();
  try{
   if(!worker){
    worker=new Worker('/assets/maps-weather-worker.js');
    worker.onmessage=event=>{
     if(event.data.id!==pending?.id)return;
     const complete=pending;
     pending=null;
     if(event.data.error)complete.reject(Error(event.data.error));else complete.resolve(event.data.city);
     nextCity();
    };
    worker.onerror=()=>{
     worker.terminate();worker=null;
     const error=Error('The city directory could not load. Reopen Maps and try again.');
     pending?.reject(error);pending=null;
     for(const waiting of cityQueue.splice(0))waiting.reject(error);
    };
   }
   pending=item;
   worker.postMessage({id:item.id,point:{latitude:item.point.lat,longitude:item.point.lng}});
  }catch(error){pending=null;item.reject(error);nextCity();}
 }
 function cityAt(point,signal){
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
   const cleanup=()=>signal.removeEventListener('abort',abort);
   const item={id:++job,point,resolve:value=>{cleanup();resolve(value);},reject:error=>{cleanup();reject(error);}};
   const abort=()=>{
    if(pending===item){pending=null;worker.postMessage({cancel:true});}
    else cityQueue.splice(cityQueue.indexOf(item),1);
    item.reject(signal.reason);nextCity();
   };
   signal.addEventListener('abort',abort,{once:true});
   cityQueue.push(item);nextCity();
  });
 }
 async function forecast(city,signal){
  const key=String(city.id),saved=cache.get(key),today=data.dayKey(Date.now(),city.timezone);
  if(saved&&Date.now()-saved.time<300000&&saved.day===today)return saved.value;
  let value;
  if(city.country==='CA'){
   try{
    if(!directory)directory=await json('https://api.weather.gc.ca/collections/citypageweather-realtime/items?f=json&limit=1000&properties=identifier,name.en,name.fr',signal);
    let station=weather.nearestStation(directory,city);
    // Match Gregle Weather's default Victoria Harbour observation.
    if(station.id==='bc-85'||city.name.toLowerCase()==='victoria'&&['bc-32','bc-59','bc-66'].includes(station.id))station={...station,id:'bc-75'};
    value=data.canadian(await json('https://api.weather.gc.ca/collections/citypageweather-realtime/items/'+station.id+'?f=json',signal),city);
   }catch(error){signal.throwIfAborted();}
  }
  if(!value){const url=new URL(weather.forecastURL(city));url.searchParams.set('forecast_days','2');url.searchParams.set('timezone',city.timezone);url.searchParams.set('temperature_unit','celsius');url.searchParams.set('wind_speed_unit','kmh');value=data.model(await json(url.href,signal),city);}
  signal.throwIfAborted();cache.delete(key);cache.set(key,{time:Date.now(),day:today,value});while(cache.size>12)cache.delete(cache.keys().next().value);return value;
 }
 const degrees=value=>Number.isFinite(value)?Math.round(value)+'°C':'—';

 function renderWarningCards(){
  warningSection.hidden=!trigger||!samePoint(lastPoint,warningPoint)||!warnings.length;
  if(warningSection.hidden){warningList.replaceChildren();return;}
  $('map-weather-warnings-heading').textContent=samePoint(warningPoint,target)?'Weather warnings at map centre':'Weather warnings for this location';
  const localTime=time=>weather.formatTimestamp(time,cardZone);
  const cards=warnings.map(warning=>{
   const item=document.createElement('article'),title=document.createElement('h4'),timing=document.createElement('p'),source=document.createElement('a');
   item.className='map-weather-warning';item.dataset.colour=warning.colour;
   title.textContent=warning.title;
   const dates=[warning.area,warning.starts>Date.now()?`Starts ${localTime(warning.starts)}`:'',`Until ${localTime(warning.expires)}`];
   timing.textContent=dates.filter(Boolean).join(' · ');timing.className='map-weather-note';
   source.href=warning.url;source.target='_blank';source.rel='noopener noreferrer';
   source.textContent=warningPoint.region==='GB'?'Met Office warning ↗':'Environment Canada warning ↗';
   item.append(title,timing);
   if(warning.text){
    const details=document.createElement('details'),summary=document.createElement('summary'),text=document.createElement('p');
    summary.textContent='Warning details';text.textContent=warning.text;
    details.append(summary,text);item.append(details);
   }
   item.append(source);return item;
  });
  if(warningPoint.region==='GB'){
   const credit=document.createElement('p');
   credit.className='map-weather-note';credit.textContent='© Crown copyright, Met Office.';
   cards.push(credit);
  }
  warningList.replaceChildren(...cards);
 }

 function renderWarningButton(){
  clearTimeout(expiryTimer);
  const now=Date.now(),freshUntil=warningChecked+300000;
  warnings=now<freshUntil?warnings.filter(warning=>warning.expires>now):[];
  warningButton.hidden=!warnings.length;
  if(warnings.length){
   warningButton.dataset.colour=warnings[0].colour;
   const location=samePoint(warningPoint,target)?'map centre':warnings.find(warning=>warning.area)?.area||'last checked location';
   warningButton.title=`${warnings.map(warning=>warning.title).join(' · ')} · ${location}`;
   warningButton.setAttribute('aria-label',`Weather warning · ${warningButton.title}`);
   expiryTimer=setTimeout(renderWarningButton,Math.max(1,Math.min(freshUntil,...warnings.map(warning=>warning.expires))-now));
  }
  if(trigger)renderWarningCards();
 }

 async function readWarnings(point,signal){
  if(point.region==='CA'){
   const response=await json(data.canadianWarningURL(point),signal,9000,'no-store');
   return data.canadianWarnings(response,point);
  }
  if(point.region==='GB'&&alertCore){
   const url=alertCore.ukAlertsURL({latitude:point.lat,longitude:point.lng});
   return alertCore.ukAlerts(await json(url,signal,9000,'no-store')).map(warning=>({
    ...warning,text:warning.details.map(([label,text])=>`${label}\n${text}`).join('\n\n')
   }));
  }
  return [];
 }

 function renderCurrentButton(){
  clearTimeout(currentTimer);
  if(preview&&Date.now()-preview.checked>=900000)preview=null;
  currentButton.hidden=!preview;
  if(!preview)return;
  const {city,value:{current}}=preview;
  $('map-weather-shortcut-icon').innerHTML=weather.weatherIcon(current.condition,current.night);
  $('map-weather-shortcut-temperature').textContent=`${Math.round(current.temperature)}°`;
  currentButton.title=`${city.name} · ${degrees(current.temperature)} · ${current.condition}`;
  currentButton.setAttribute('aria-label',`Weather in ${city.name} · ${degrees(current.temperature)} · ${current.condition}`);
  currentTimer=setTimeout(renderCurrentButton,Math.max(1,preview.checked+900000-Date.now()));
 }

 function cancelWatch(){
  clearTimeout(watchTimer);watchRequest?.abort();watchRequest=null;
  previewCity=null;
 }

 function stopWatching(){
  cancelWatch();
  warnings=[];warningPoint=null;preview=null;
  renderCurrentButton();renderWarningButton();
 }

 async function refreshTarget(){
  if(!target||document.hidden||navigator.onLine===false)return;
  const point=target,request=new AbortController(),signal=request.signal;
  watchRequest=request;
  const timeout=setTimeout(()=>request.abort(),35000);
  const warningTask=readWarnings(point,signal).then(result=>{
   if(watchRequest!==request)return;
   if(trigger===warningButton&&!samePoint(lastPoint,point))close(false);
   warnings=result;warningPoint=point;warningChecked=Date.now();renderWarningButton();
  });
  const weatherTask=(async()=>{
   const city=previewCity||await cityAt(point,signal);
   signal.throwIfAborted();
   previewCity=city;
   return {city,value:await forecast(city,signal),point,checked:Date.now()};
  })().then(result=>{
   if(watchRequest!==request)return;
   if(trigger===currentButton&&!samePoint(lastPoint,point))close(false);
   preview=result;renderCurrentButton();
  });
  await Promise.allSettled([warningTask,weatherTask]);clearTimeout(timeout);
  if(watchRequest!==request)return;
  watchRequest=null;
  watchTimer=setTimeout(refreshTarget,point.region==='GB'?120000:300000);
 }

 function track(point){
  const lng=point?window.GregleMaps.wrapLongitude(point.lng):null;
  const next=point&&window.GregleMaps.validPoint(point.lat,lng)?{lat:point.lat,lng}:null;
  if(samePoint(next,target))return;
  if(trigger)close(false);
  target=next;
  if(!target){stopWatching();return;}
  cancelWatch();
  target.region=data.warningRegion(target);
  renderWarningButton();
  watchTimer=setTimeout(refreshTarget,700);
 }

 function moveStart(){
  if(trigger)close(false);
  cancelWatch();target=null;
  renderWarningButton();
 }

 function resumeWatching(){clearTimeout(watchTimer);if(!watchRequest&&target)refreshTarget();}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopWatching();else resumeWatching();});
 window.addEventListener('offline',stopWatching);
 window.addEventListener('online',resumeWatching);
 window.addEventListener('pagehide',stopWatching);
 window.addEventListener('pageshow',event=>{if(event.persisted)resumeWatching();});

 function render(city,value){
  const c=value.current,t=value.tomorrow,today=value.today;
  $('map-weather-current-icon').innerHTML=weather.weatherIcon(c.condition,c.night);$('map-weather-temperature').textContent=degrees(c.temperature);$('map-weather-condition').textContent=c.condition;
  const facts=[];if(Number.isFinite(c.wind))facts.push(`Wind ${Math.round(c.wind)} km/h`);if(Number.isFinite(c.humidity))facts.push(`Humidity ${Math.round(c.humidity)}%`);$('map-weather-facts').textContent=facts.join(' · ');
  const time=c.localTime?String(c.time).slice(11,16):weather.createTimeFormatter(city.timezone,{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZoneName:'short'})(Date.parse(c.time));
  $('map-weather-observed').textContent=(c.localTime?'Updated ':'Observed ')+time+(c.localTime?' · '+city.timezone.replaceAll('_',' '):'');
  $('map-weather-today').hidden=!today;
  if(today){
   $('map-weather-today-heading').textContent=today.night?'Tonight':'Today';
   $('map-weather-today-icon').innerHTML=weather.weatherIcon(today.condition,today.night);
   $('map-weather-today-condition').textContent=today.condition;
   $('map-weather-today-high').textContent=degrees(today.high);
   $('map-weather-today-low').textContent=degrees(today.low);
   $('map-weather-today-high').parentElement.hidden=!Number.isFinite(today.high);
   $('map-weather-today-low').parentElement.hidden=!Number.isFinite(today.low);
   $('map-weather-today-rain').textContent=Number.isFinite(today.rain)?`Precipitation chance ${Math.round(today.rain)}%`:'';
  }
  $('map-weather-next-icon').innerHTML=weather.weatherIcon(t.condition);$('map-weather-next-condition').textContent=t.condition;
  $('map-weather-next-date').textContent=new Intl.DateTimeFormat('en',{timeZone:'UTC',weekday:'long',month:'short',day:'numeric'}).format(new Date(t.date+'T12:00:00Z'));
  $('map-weather-high').textContent=degrees(t.high);$('map-weather-low').textContent=degrees(t.low);
  $('map-weather-rain').textContent=Number.isFinite(t.rain)?`Precipitation chance ${Math.round(t.rain)}%`:'';
  $('map-weather-source').textContent=value.source;$('map-weather-source').href=value.sourceURL;
  $('map-weather-provider').hidden=false;body.hidden=false;status.textContent='';card.removeAttribute('aria-busy');
 }
 async function open(point,opener=null){
  if(!window.GregleMaps.validPoint(point.lat,window.GregleMaps.wrapLongitude(point.lng)))return;
  cancel();lastPoint={lat:point.lat,lng:window.GregleMaps.wrapLongitude(point.lng)};const token=version;
  trigger?.setAttribute('aria-expanded','false');
  trigger=opener;trigger?.setAttribute('aria-expanded','true');
  const preloaded=trigger&&samePoint(preview?.point,lastPoint)?preview:null;
  cardZone=preloaded?.city.timezone||(trigger&&samePoint(warningPoint,lastPoint)&&warningPoint.region==='GB'?'Europe/London':'UTC');
  renderWarningCards();
  controller=new AbortController();const request=controller,signal=request.signal,timer=setTimeout(()=>request.abort(),35000);
  card.hidden=false;body.hidden=true;$('map-weather-provider').hidden=true;link.hidden=true;retry.hidden=true;$('map-weather-location').textContent='Weather';$('map-weather-nearby').textContent='Nearest city or town';card.setAttribute('aria-busy','true');
  status.textContent=navigator.onLine===false?'Weather needs an internet connection. Your downloaded maps are still available.':'Finding the nearest city…';drawer?.show('map-weather-card',true);$('map-weather-location').focus({preventScroll:true});
  try{
   if(navigator.onLine===false){retry.hidden=false;return;}
   const city=preloaded?.city||(trigger&&samePoint(target,lastPoint)&&previewCity)||await cityAt(lastPoint,signal);signal.throwIfAborted();if(token!==version)return;
   cardZone=city.timezone;renderWarningCards();
   let country=city.country;try{country=new Intl.DisplayNames(['en'],{type:'region'}).of(city.country);}catch{}
   $('map-weather-location').textContent=city.name;$('map-weather-nearby').textContent=[city.region,country].filter(Boolean).join(', ')+` · ${city.distance<1?'<1':Math.round(city.distance)} km from this point`;
   link.href=data.link(city);link.hidden=false;status.textContent='Loading current conditions and forecast…';
   const value=preloaded?.value||await forecast(city,signal);if(token===version&&!card.hidden)render(city,value);
  }catch(error){if(token===version&&!card.hidden){status.textContent=navigator.onLine===false?'Weather needs an internet connection.':signal.aborted?'Weather took too long to load. Try again.':error.name==='TypeError'?'Weather is temporarily unavailable. Check your connection and try again.':error.message||'Weather is temporarily unavailable.';retry.hidden=false;}}
  finally{clearTimeout(timer);if(token===version)card.removeAttribute('aria-busy');}
 }
 for(const button of [warningButton,currentButton])button.addEventListener('click',()=>{
  const point=button===warningButton?warningPoint:preview?.point;
  if(!point||button.hidden)return;
  if(trigger===button&&!card.hidden&&samePoint(lastPoint,point))close();else open(point,button);
 });
 retry.addEventListener('click',()=>lastPoint&&open(lastPoint,trigger));
 return {open,close,track,moveStart};
};
