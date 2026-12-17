(function(root,factory) {
  const api=factory(typeof module==='object' && module.exports ? require('./weather-core.js') : root.GregleWeather);
  if(typeof module==='object' && module.exports)module.exports=api;
  else {
    root.GreglePrecipType=api.createController(root);
    root.GregleFuturecast=api.createController(root,true);
  }
})(globalThis,function(weatherCore) {
  'use strict';
  const {formatTimestamp} = weatherCore;
  const ENDPOINT='https://geo.weather.gc.ca/geomet',LAYER='Radar_1km_SfcPrecipType';
  function framesFrom(value,now=Date.now()) {
    const [start,end,step]=String(value).trim().split('/'),first=Date.parse(start),last=Date.parse(end);
    if(step!=='PT6M' || !Number.isFinite(first) || !Number.isFinite(last) || last<first || last-first>6*3600000 || last>now+60000 || now-last>30*60000)throw Error('Precipitation type unavailable or delayed');
    return Array.from({length:Math.floor((last-first)/360000)+1},(_,i)=>first+i*360000).slice(-31);
  }
  function layerOptions(time) {
    return {layers:LAYER,styles:'SfcPrecipType_Dis',format:'image/png',transparent:true,version:'1.1.1',
      time:new Date(time).toISOString().replace('.000Z','Z'),opacity:0,zIndex:300,maxZoom:10,
      attribution:'Precipitation type: <a href="https://eccc-msc.github.io/open-data/msc-data/obs_radar/readme_radar_geomet_en/">ECCC</a>'};
  }
  const sources={
    radar:{
      layer:'Radar_1km_RainPrecipRate-Extrapolation',style:'Radar-Rain_14colors',
      description:'Projected radar · Environment Canada · 1 km · Every 6 minutes',
      note:'Environment Canada projects existing radar echoes up to 72 minutes from the scan. New showers can be missed. Blank areas may be outside radar coverage. Choose an hourly model for the next six hours.'
    },
    regional:{
      layer:'HRDPS.CONTINENTAL_RT',style:'PRECIPPRTMMH',
      description:'HRDPS · Environment Canada · 2.5 km · Hourly',
      note:'The high-resolution model predicts precipitation rates on a 2.5 km grid across most of Canada and parts of the northern US. Choose Global outside this area.'
    },
    nordic:{
      description:'Projected radar · MET Norway · 1 km · Every 5 minutes',
      note:'MET Norway projects the movement of existing Nordic radar echoes for nearly two hours from the scan. New showers can be missed. Blank areas may be outside radar coverage.'
    },
    global:{
      layer:'GDPS_15km_PrecipRate',style:'PRECIPPRTMMH',
      description:'GDPS · Environment Canada · 15 km · Hourly',
      note:'The global model predicts precipitation rates at hourly intervals for the next six hours. Small showers may be missed on a 15 km grid.'
    }
  };
  function availableSources({latitude:lat,longitude:lon,country}) {
    const names=[];
    if(lat>=16.93 && lat<=67.19 && lon>=-170.32 && lon<=-50)names.push('radar');
    if(lat>=40 && lat<=70.6 && lon>=-141 && lon<=-52)names.push('regional');
    if(lat>=55 && lat<=72 && lon>=4 && lon<=32 && (!country || ['NO','SE','FI','DK'].includes(country)))names.push('nordic');
    return [...names,'global'];
  }
  function forecastTimes(value,source,now) {
    const text=String(value).trim(),hourly=source==='regional' || source==='global';
    let times;
    if(hourly && !text.includes('/'))times=text.split(',').map(t=>Date.parse(t.trim()));
    else {
      const [start,end,step]=text.split('/'),a=Date.parse(start),b=Date.parse(end);
      const nordic=source==='nordic',minutes=hourly?60:nordic?5:6,interval=minutes*60000;
      const maxSpan=(hourly?240*60:nordic?120:72)*60000;
      if(step!==(hourly?'PT1H':'PT'+minutes+'M') || !(b>a && b-a<=maxSpan) ||
         (b-a)%interval || (!hourly && a>now))throw Error('Invalid forecast interval');
      times=Array.from({length:(b-a)/interval+1},(_,i)=>a+i*interval);
    }
    const future=times.filter(t=>t>now && t<=now+6*3600000).sort((a,b)=>a-b);
    if(!future.length)throw Error('No future frames');
    return [...new Set(future)].slice(0,hourly?6:24);
  }
  function createController(win,future=false) {
    const $=id=>win.document.getElementById((future?'future':'ptype')+id);
    let source='radar',nordicFrame=null;
    const description=()=>sources[source].description;
    function chooseSource(name) {
      source=name;
      $('Source').value=name;
      $('Note').textContent=sources[name].note;
      $('Legend').hidden=true;
      $('Start').textContent=$('End').textContent='';
      $('Timestamp').textContent='Loading…';
      frames=[];removeLayer();
    }
    async function readTimeline(signal) {
      const nordic=future && source==='nordic';
      const frame=nordic?(await win.GregleNorwayRadar.load(signal)).frames.at(-1):null;
      const endpoint=nordic?frame.hd.endpoint:ENDPOINT;
      const layer=future?sources[source].layer:LAYER;
      const url=endpoint+'?service=WMS&version=1.3.0&request=GetCapabilities'+(nordic?'':'&layers='+layer);
      const response=await win.fetch(url,{signal,cache:'no-cache'});
      if(!response.ok)throw Error('Unavailable');
      const xml=new win.DOMParser().parseFromString(await response.text(),'application/xml');
      const dimension=[...xml.getElementsByTagName('Dimension')].find(node=>node.getAttribute('name')==='time');
      const now=win.Date.now(),value=dimension?.textContent;
      return {times:future?forecastTimes(value,source,now):framesFrom(value,now),frame};
    }
    function createLayer(time) {
      if(future && source==='nordic'){
        return win.GregleNorwayRadar.createLayer({hd:{...nordicFrame.hd,time:new Date(time).toISOString()}});
      }
      const options=layerOptions(time);
      if(future)Object.assign(options,{layers:sources[source].layer,styles:sources[source].style,
        detectRetina:true,updateWhenIdle:true,keepBuffer:0,
        attribution:'Forecast: <a href="https://weather.gc.ca/">ECCC</a>'});
      return win.L.tileLayer.wms(ENDPOINT,options);
    }
    let active=false,location=null,map=null,marker=null,base=null,frames=[],current=0,layer=null,pending=null;
    let controller=null,version=0,renderVersion=0,playing=false,playTimer=null,lastFetch=0,baseFailed=false;
    const status=message=>{$('Status').textContent=message;};
    function format(time) {
      let zone=location?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      try{new Intl.DateTimeFormat('en',{timeZone:zone});}catch(_){zone='UTC';}
      return formatTimestamp(time,zone);
    }
    function cancelPending(){renderVersion++;if(pending){pending.cancel();pending=null;}}
    function stop(){playing=false;win.clearTimeout(playTimer);cancelPending();$('Play').textContent='▶ Play';$('Play').setAttribute('aria-pressed','false');if(layer)status(future?description():'Paused · Drag the timeline or select Play to explore precipitation types.');}
    function controls(enabled){$('Time').disabled=!enabled;$('Play').disabled=!enabled || frames.length<2;}
    function removeLayer(){if(layer){map.removeLayer(layer);layer.off();layer=null;}}
    function recenter(){if(map && location)map.setView([location.latitude,location.longitude],7);}
    function ensureMap() {
      if(map)return;
      if(!win.L)throw Error('Map unavailable');
      map=win.L.map(future?'futureMap':'ptypeMap',{scrollWheelZoom:true,minZoom:2,maxZoom:10,fadeAnimation:false});
      win.GregleWeatherTransparency?.attach(map,opacity=>{if(layer)layer.setOpacity(opacity);});
      base=win.GregleWeatherBasemap.addTo(map);
      base.on('tileerror',()=>{baseFailed=true;status('The background map could not fully load. Try Refresh.');});
      marker=win.L.circleMarker([location.latitude,location.longitude],{radius:6,color:'#fff',weight:2,fillColor:'#233e58',fillOpacity:1}).addTo(map);
      recenter();
      map.on('movestart',()=>{stop();removeLayer();});
      map.on('moveend',()=>{if(active && frames.length)show(current);});
    }
    async function show(index) {
      if(!active || !frames.length || !map)return false;
      if(future && frames[index]<=win.Date.now()){refresh();return false;}
      if(!future && win.Date.now()-frames.at(-1)>30*60000){stop();removeLayer();controls(false);status('Precipitation-type data is delayed. Try Refresh or open Environment Canada.');return false;}
      cancelPending();const token=renderVersion,selected=Math.max(0,Math.min(frames.length-1,index)),time=frames[selected];
      $('Time').value=String(current);status(future?'Loading forecast…':'Loading precipitation types…');
      const next=createLayer(time);
      const loaded=await new Promise(resolve=>{
        let settled=false;
        const finish=ok=>{if(settled)return;settled=true;win.clearTimeout(timeout);next.off('load');next.off('tileerror');resolve(ok);};
        const timeout=win.setTimeout(()=>finish(false),15000);
        pending={cancel:()=>{finish(false);map?.removeLayer(next);}};
        next.on('load',()=>finish(true));next.on('tileerror',()=>finish(false));next.addTo(map);
      });
      if(token!==renderVersion || !active)return false;
      pending=null;
      if(!loaded){
        map.removeLayer(next);stop();
        if(future && !layer)$('Timestamp').textContent='Unavailable';
        status((future?'Forecast image unavailable. ':'Precipitation-type image could not load. ')+(layer?'Showing the previous image. ':'')+'Try Refresh.');
        return false;
      }
      removeLayer();layer=next;layer.setOpacity(win.GregleWeatherTransparency?.opacity() ?? .6);current=selected;
      $('Time').value=String(current);$('Time').setAttribute('aria-valuetext',format(time));$('Timestamp').textContent=format(time);
      status(baseFailed?'The background map could not fully load. Try Refresh.':future?description():'Environment Canada · Updated every 6 minutes · Coverage varies across North America.');return true;
    }
    async function refresh() {
      if(!active || !location || win.document.hidden)return;
      stop();controller?.abort();const requestController=new win.AbortController();controller=requestController;
      const id=++version;lastFetch=win.Date.now();controls(false);$('Refresh').disabled=true;status(future?'Checking forecast times…':'Checking Environment Canada precipitation types…');
      const timeout=win.setTimeout(()=>requestController.abort(),15000);
      try {
        ensureMap();map.invalidateSize();
        const {times,frame}=await readTimeline(requestController.signal);
        if(id!==version || !active)return;
        if(requestController.signal.aborted)throw Error('Forecast timed out');
        removeLayer();frames=times;nordicFrame=frame;current=future?0:frames.length-1;
        if(future){
          $('End').textContent=format(frames.at(-1));
          $('Legend').hidden=false;
          $('Legend').src=frame?win.GregleNorwayRadar.legend(frame):ENDPOINT+'?service=WMS&version=1.3.0&request=GetLegendGraphic&format=image/png&layer='+sources[source].layer+'&style='+sources[source].style;
          $('Timestamp').textContent='Loading…';
        }
        $('Time').max=String(frames.length-1);$('Start').textContent=format(frames[0]);controls(true);
        await show(current);
      }catch(_){
        if(id!==version || !active)return;
        removeLayer();frames=[];controls(false);$('Timestamp').textContent='Unavailable';
        if(future){
          $('Start').textContent=$('End').textContent='';
          $('Legend').hidden=true;
        }
        status(future?(source==='global'?'Global forecast unavailable. Try Refresh.':'Forecast unavailable. Try Global for hourly forecasts.'):'Precipitation types are unavailable or delayed. Try Refresh or open Environment Canada.');
      }finally{win.clearTimeout(timeout);if(id===version){controller=null;$('Refresh').disabled=false;}}
    }
    function setLocation(value){
      const changed=location?.latitude!==value.latitude || location?.longitude!==value.longitude;
      location=value;
      if(future && changed){
        const available=availableSources(value);
        for(const option of $('Source').options || []){
          option.hidden=option.disabled=!available.includes(option.value);
        }
        chooseSource(available[0]);
      }
      if(active){stop();marker?.setLatLng([value.latitude,value.longitude]);recenter();if(!map || (future && changed))refresh();}
    }
    function setActive(value){
      active=value;
      if(!active){stop();controller?.abort();controller=null;version++;if(map){removeLayer();map.remove();map=null;marker=null;base=null;}frames=[];return;}
      refresh();
    }
    win.document.addEventListener('DOMContentLoaded',()=>{
      if(future)$('Source').addEventListener('change',()=>{
        chooseSource($('Source').value);
        refresh();
      });
      $('Recenter').addEventListener('click',recenter);
      $('Refresh').addEventListener('click',()=>{baseFailed=false;base?.redraw();refresh();});
      $('Time').addEventListener('input',()=>{stop();show(Number($('Time').value));});
      $('Play').addEventListener('click',()=>{
        if(playing){stop();return;}if(!active || controller || frames.length<2)return;
        playing=true;$('Play').textContent='Ⅱ Pause';$('Play').setAttribute('aria-pressed','true');
        async function tick(){if(!playing)return;if(!await show((current+1)%frames.length) || !playing)return;playTimer=win.setTimeout(tick,current===frames.length-1?1600:600);}
        tick();
      });
      win.document.addEventListener('visibilitychange',()=>{if(win.document.hidden)stop();else if(active)refresh();});
      win.setInterval(()=>{if(active && !win.document.hidden && !controller && win.Date.now()-lastFetch>300000)refresh();},60000);
    });
    win.addEventListener('pagehide',()=>{stop();controller?.abort();version++;controller=null;});
    win.addEventListener('pageshow',event=>{if(event.persisted && active)refresh();});
    return {setLocation,setActive,refresh};
  }
  return {framesFrom,layerOptions,createController,forecastTimes,availableSources};
});
