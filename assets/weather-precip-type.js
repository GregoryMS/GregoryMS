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
  const radar='Radar_1km_RainPrecipRate-Extrapolation',globalModel='GDPS_15km_PrecipRate';
  function forecastTimes(value,global,now) {
    let times;
    if(global)times=String(value).split(',').map(t=>Date.parse(t.trim()));
    else {
      const [start,end,step]=String(value).trim().split('/');
      const a=Date.parse(start),b=Date.parse(end);
      if(step!=='PT6M' || !(a<=now && b>a && b-a<=72*60000))throw Error('Invalid radar forecast');
      times=Array.from({length:Math.floor((b-a)/360000)},(_,i)=>a+(i+1)*360000);
    }
    const future=times.filter(t=>t>now && t<=now+6*3600000).sort((a,b)=>a-b);
    if(!future.length)throw Error('No future frames');
    return [...new Set(future)].slice(0,global?6:12);
  }
  function createController(win,future=false) {
    const $=id=>win.document.getElementById((future?'future':'ptype')+id);
    let global=false;
    const source=()=>!future?LAYER:global?globalModel:radar;
    const style=()=>global?'PRECIPPRTMMH':'Radar-Rain_14colors';
    const description=()=>global?'GDPS · Hourly precipitation forecast · 15 km':'Projected radar · 6-minute steps · North American coverage varies';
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
      const options=layerOptions(time);
      if(future)Object.assign(options,{layers:source(),styles:style(),attribution:'Forecast: <a href="https://weather.gc.ca/">ECCC</a>'});
      const next=win.L.tileLayer.wms(ENDPOINT,options);
      const loaded=await new Promise(resolve=>{
        let settled=false;
        const finish=ok=>{if(settled)return;settled=true;win.clearTimeout(timeout);next.off('load');next.off('tileerror');resolve(ok);};
        const timeout=win.setTimeout(()=>finish(false),15000);
        pending={cancel:()=>{finish(false);map?.removeLayer(next);}};
        next.on('load',()=>finish(true));next.on('tileerror',()=>finish(false));next.addTo(map);
      });
      if(token!==renderVersion || !active)return false;
      pending=null;
      if(!loaded){map.removeLayer(next);stop();status((future?'Forecast image unavailable. ':'Precipitation-type image could not load. ')+(layer?'Showing the previous image. ':'')+'Try Refresh.');return false;}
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
        const response=await win.fetch(`${ENDPOINT}?service=WMS&version=1.3.0&request=GetCapabilities&layers=${source()}`,{signal:requestController.signal,cache:'no-cache'});
        if(!response.ok)throw Error('Unavailable');
        const xml=new win.DOMParser().parseFromString(await response.text(),'application/xml');
        const dimension=[...xml.getElementsByTagName('Dimension')].find(node=>node.getAttribute('name')==='time');
        const result=future?forecastTimes(dimension?.textContent,global,win.Date.now()):framesFrom(dimension?.textContent,win.Date.now());
        if(id!==version || !active || requestController.signal.aborted)return;
        removeLayer();frames=result;current=future?0:frames.length-1;
        if(future){
          $('End').textContent=format(frames.at(-1));
          $('Legend').src=ENDPOINT+'?service=WMS&version=1.3.0&request=GetLegendGraphic&format=image/png&layer='+source()+'&style='+style();
          $('Timestamp').textContent='Loading…';
        }
        $('Time').max=String(frames.length-1);$('Start').textContent=format(frames[0]);controls(true);
        await show(current);
      }catch(_){
        if(id!==version || !active)return;
        removeLayer();frames=[];controls(false);$('Timestamp').textContent='Unavailable';status(future?(global?'Global forecast unavailable. Try Refresh.':'Radar forecast unavailable. Try Global for hourly forecasts.'):'Precipitation types are unavailable or delayed. Try Refresh or open Environment Canada.');
      }finally{win.clearTimeout(timeout);if(id===version){controller=null;$('Refresh').disabled=false;}}
    }
    function setLocation(value){
      const changed=location?.latitude!==value.latitude || location?.longitude!==value.longitude;
      location=value;
      if(future && changed){
        global=!(value.latitude>=16.93 && value.latitude<=67.19 && value.longitude>=-170.32 && value.longitude<=-50);
        $('Source').value=global?'global':'radar';
        frames=[];removeLayer();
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
        global=$('Source').value==='global';
        frames=[];removeLayer();refresh();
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
  return {framesFrom,layerOptions,createController,forecastTimes};
});
