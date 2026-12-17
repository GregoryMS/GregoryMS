const {test}=require('node:test');
const assert=require('node:assert/strict');
const core=require('../assets/weather-precip-type.js');
const end=Date.parse('2026-10-11T01:00:00Z');
const dimension='2026-10-10T22:00:00Z/2026-10-11T01:00:00Z/PT6M';
test('only valid, recent six-minute observations are used; WMS uses exact source timestamps',()=>{
  const frames=core.framesFrom(dimension,end+60000);
  assert.equal(frames.length,31);assert.equal(frames.at(-1),end);
  assert.equal(core.layerOptions(end).time,'2026-10-11T01:00:00Z');
  assert.equal(core.layerOptions(end).layers,'Radar_1km_SfcPrecipType');
  for(const d of ['',dimension.replace('PT6M','PT10M'),dimension.replace('22:00','02:00'),dimension.replace('2026-10-10','2026-10-12')])assert.throws(()=>core.framesFrom(d,end));
  assert.throws(()=>core.framesFrom(dimension,end+31*60000));assert.throws(()=>core.framesFrom(dimension,end-120000));
});
async function setup(future=false){
  const elements=new Map(),events={},maps=[],layers=[],timers=new Map();let nextTimer=0,fail=false,held=null;
  const element=id=>{if(!elements.has(id))elements.set(id,{value:'0',textContent:'',events:{},attributes:{},addEventListener(k,f){this.events[k]=f;},setAttribute(k,v){this.attributes[k]=v;}});return elements.get(id);};
  function layer(options){const l={options,events:{},opacity:0,removed:false,on(k,f){this.events[k]=f;return this;},off(){this.events={};},addTo(){return this;},setOpacity(v){this.opacity=v;},redraw(){}};layers.push(l);return l;}
  const tileLayer=()=>layer({});tileLayer.wms=(url,options)=>layer(options);
  const win={Date:{now:()=>end+60000},AbortController,document:{hidden:false,getElementById:element,addEventListener(k,f){events[k]=f;}},
    setTimeout(f){timers.set(++nextTimer,f);return nextTimer;},clearTimeout(id){timers.delete(id);},setInterval(){},addEventListener(k,f){events[k]=f;},
    fetch:async url=>{if(held)await held;if(fail)throw Error('offline');return {ok:true,text:async()=>url.includes('HRDPS.CONTINENTAL_RT')?'2026-10-10T19:00:00Z/2026-10-12T18:00:00Z/PT1H':
      url.includes('nordic.nc')?'2026-10-11T00:55:00.000Z/2026-10-11T02:50:00.000Z/PT5M':
      url.includes('GDPS_')?'2026-10-11T02:00:00Z,2026-10-11T03:00:00Z':
      future?'2026-10-11T00:48:00Z/2026-10-11T02:00:00Z/PT6M':dimension};},
    DOMParser:class{parseFromString(text){return {getElementsByTagName:()=>[{getAttribute:()=> 'time',textContent:text}]};}},
    L:{tileLayer,circleMarker:()=>({addTo(){return this;},setLatLng(){}}),map(){const map={events:{},on(k,f){this.events[k]=f;},setView(){},invalidateSize(){},removeLayer(l){l.removed=true;},remove(){this.removed=true;}};maps.push(map);return map;}}
  };
  const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
  win.GregleWeatherBasemap=require('../assets/weather-basemap.js').create(win);
  const api=core.createController(win,future);events.DOMContentLoaded();api.setLocation({latitude:48.43,longitude:-123.36,timezone:'America/Vancouver'});
  const latest=()=>layers.filter(l=>l.options.layers).at(-1);
  async function load(){latest().events.load?.();await flush();}
  return {api,win,element,events,maps,layers,timers,latest,load,flush,fail:()=>{fail=true;},hold:()=>{let release;held=new Promise(r=>release=r);return release;}};
}
test('map loads only when selected and changes the timestamp only after tiles complete',async()=>{
  const h=await setup();assert.equal(h.maps.length,0);h.api.setActive(true);await h.flush();
  assert.equal(h.latest().opacity,0);await h.load();assert.equal(h.latest().opacity,.6);
  assert.match(h.element('ptypeTimestamp').textContent,/18:00/);
  h.element('ptypeTime').value='0';h.element('ptypeTime').events.input();await h.flush();
  assert.equal(h.element('ptypeTime').value,'30');await h.load();assert.equal(h.element('ptypeTime').value,'0');
});
test('rapid scrubbing discards superseded imagery and failed tiles keep the last timestamp',async()=>{
  const h=await setup();h.api.setActive(true);await h.flush();await h.load();const stamp=h.element('ptypeTimestamp').textContent;
  h.element('ptypeTime').value='1';h.element('ptypeTime').events.input();const first=h.latest(),late=first.events.load;
  h.element('ptypeTime').value='2';h.element('ptypeTime').events.input();late();await h.flush();
  assert(first.removed);assert.equal(h.element('ptypeTimestamp').textContent,stamp);
  h.latest().events.tileerror();await h.flush();assert.equal(h.element('ptypeTimestamp').textContent,stamp);
  assert.match(h.element('ptypeStatus').textContent,/previous image/);
});
test('switching tabs cancels pending data and image loads without rebuilding a hidden map',async()=>{
  const h=await setup(),release=h.hold();h.api.setActive(true);await h.flush();h.api.setActive(false);release();await h.flush();
  assert.equal(h.latest(),undefined);assert(h.maps[0].removed);
  h.api.setActive(true);await h.flush();const late=h.latest().events.load;h.api.setActive(false);late();await h.flush();
  assert(h.maps.at(-1).removed);assert(h.latest().removed);
});
test('play/pause, map movement, and failed refresh leave explicit consistent states',async()=>{
  const h=await setup();h.api.setActive(true);await h.flush();await h.load();
  h.element('ptypePlay').events.click();const late=h.latest().events.load;h.element('ptypePlay').events.click();late();await h.flush();
  assert.equal(h.element('ptypePlay').attributes['aria-pressed'],'false');
  h.maps[0].events.movestart();h.maps[0].events.moveend();await h.flush();await h.load();assert.equal(h.latest().opacity,.6);
  h.fail();h.api.refresh();await h.flush();assert.equal(h.element('ptypeTime').disabled,true);assert(h.latest().removed);assert.match(h.element('ptypeStatus').textContent,/unavailable or delayed/);
});
test('Futurecast skips elapsed steps, plays forward and switches to global forecasts abroad',async()=>{
  const h=await setup(true);
  h.api.setActive(true);await h.flush();
  assert.equal(h.latest().options.layers,'Radar_1km_RainPrecipRate-Extrapolation');
  assert.equal(h.latest().options.time,'2026-10-11T01:06:00Z');
  await h.load();
  assert.equal(h.element('futureTime').max,'9');
  h.element('futurePlay').events.click();
  assert.equal(h.latest().options.time,'2026-10-11T01:12:00Z');
  await h.load();
  h.api.setLocation({latitude:51.5,longitude:0,timezone:'Europe/London'});
  await h.flush();
  assert.equal(h.latest().options.layers,'GDPS_15km_PrecipRate');
  assert.equal(h.latest().options.time,'2026-10-11T02:00:00Z');
  await h.load();
  assert.equal(h.element('futureTime').max,'1');
  h.api.setActive(false);assert(h.latest().removed);
});
test('Futurecast rejects expired radar and limits global times to six hours',()=>{
  assert.throws(()=>core.forecastTimes(dimension,'radar',end));
  const times=Array.from({length:10},(_,i)=>new Date(end+i*3600000).toISOString());
  assert.deepEqual(core.forecastTimes(times.join(','),'global',end),times.slice(1,7).map(Date.parse));
});
test('Victoria can switch directly from an in-flight projection to six hourly HRDPS frames',async()=>{
  const h=await setup(true);
  h.api.setActive(true);await h.flush();
  const old=h.latest(),late=old.events.load,source=h.element('futureSource');
  source.value='regional';source.events.change();late();await h.flush();
  assert(old.removed);
  const {options}=h.latest();
  assert.equal(options.layers,'HRDPS.CONTINENTAL_RT');
  assert.equal(options.styles,'PRECIPPRTMMH');
  assert.equal(options.time,'2026-10-11T02:00:00Z');
  assert.equal(h.element('futureTime').max,'5');
  await h.load();
  assert.match(h.element('futureStatus').textContent,/2\.5 km/);
  assert.match(h.element('futureLegend').src,/layer=HRDPS.CONTINENTAL_RT/);
  h.element('futureTime').value='5';h.element('futureTime').events.input();
  assert.equal(h.latest().options.time,'2026-10-11T07:00:00Z');
  h.fail();await h.api.refresh();
  assert(h.element('futureLegend').hidden);
  assert.equal(h.element('futureEnd').textContent,'');
});
test('Nordic projections use the latest radar file, skipping the analysed and elapsed times',async()=>{
  const h=await setup(true),hd={endpoint:'https://thredds.met.no/nordic.nc',time:'2026-10-11T00:55:00.000Z'};
  h.win.GregleNorwayRadar={
    load:async()=>({frames:[{hd}]}),
    createLayer:frame=>h.win.L.tileLayer.wms(frame.hd.endpoint,{layers:'lwe_precipitation_rate',time:frame.hd.time}),
    legend:frame=>frame.hd.endpoint+'?legend'
  };
  h.api.setLocation({latitude:59.91,longitude:10.75,country:'NO',timezone:'Europe/Oslo'});
  h.api.setActive(true);await h.flush();
  assert.equal(h.element('futureSource').value,'nordic');
  assert.equal(h.latest().options.time,'2026-10-11T01:05:00.000Z');
  assert.equal(h.element('futureLegend').src,hd.endpoint+'?legend');
  await h.load();
  assert.match(h.element('futureStatus').textContent,/MET Norway/);
  assert.equal(hd.time,'2026-10-11T00:55:00.000Z');
  h.element('futurePlay').events.click();
  assert.equal(h.latest().options.time,'2026-10-11T01:10:00.000Z');
});
test('regional sources are location-specific and invalid forecast intervals are rejected',()=>{
  assert.deepEqual(core.availableSources({latitude:48.43,longitude:-123.36}),['radar','regional','global']);
  assert.deepEqual(core.availableSources({latitude:51.5,longitude:-.13}),['global']);
  assert.deepEqual(core.availableSources({latitude:59.33,longitude:18.07,country:'SE'}),['nordic','global']);
  for(const name of ['regional','nordic','radar']){
    assert.throws(()=>core.forecastTimes('2026-10-11T00:00:00Z/2026-10-12T02:00:00Z/PT5M',name,end));
    assert.throws(()=>core.forecastTimes('2026-10-11T00:00:00Z/2026-10-11T00:30:00Z/PT5M',name,end));
  }
});
