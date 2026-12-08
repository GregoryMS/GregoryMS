const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const core=require('../assets/maps-aircraft-core.js'),maps=require('../assets/maps-core.js');
const start=Date.parse('2026-10-18T04:00:00Z');
const aircraft=(values={})=>({hex:'a12345',flight:'TEST123 ',r:'N123',t:'B738',desc:'Test aircraft',lat:48.4284,lon:-123.3656,alt_baro:30000,gs:400,track:90,seen_pos:1,...values});
const packet=(now=start,items=[aircraft()])=>({now,ac:items});
test('aircraft queries cover the viewport, handle wrapped worlds and stop at the source limit',()=>{
 const box=[-123.5,48.3,-123.2,48.5],a=core.area(box,13);assert(a);assert(core.covers(a,box));assert(a.radius>=10&&a.radius<=250);assert.equal(a.radius%10,0);
 const wrapped=core.area(box.map((x,i)=>i%2===0?x+360:x),13);assert.deepEqual(wrapped,a);
 const dateline=core.area([179.9,-.1,180.1,.1],13);assert(dateline);assert(core.covers(dateline,[179.9,-.1,180.1,.1]));assert(core.visible([0,-179.99],[179.9,-.1,180.1,.1]));assert(!core.visible([0,0],[179.9,-.1,180.1,.1]));
 for(const b of [[-180,-80,180,80],[0,-60,180,60],[0,1,1,0],[NaN,0,1,1]])assert.equal(core.area(b,13),null);
 assert.equal(core.area(box,4),null);assert(core.area(box,6));assert(!core.covers(a,[0,0,1,1]));
});
test('feed validation rejects stale positions and vehicles, preserves zero values, deduplicates and bounds results',()=>{
 const result=core.read(packet(start,[aircraft(),aircraft({seen_pos:0,track:0,gs:0,alt_baro:0}),aircraft({hex:'a12346',category:'C1'}),aircraft({hex:'bad'}),aircraft({hex:'a12347',lat:null}),aircraft({hex:'a12348',seen_pos:121}),aircraft({hex:'~a12349',alt_baro:'ground'})]),start);
 assert.equal(result.aircraft.length,2);assert.equal(result.aircraft[0].callsign,'TEST123');assert.equal(result.aircraft[0].altitude,0);assert.equal(result.aircraft[0].heading,0);assert.equal(result.aircraft[0].speed,0);assert(result.aircraft[1].ground);
 assert.throws(()=>core.read(packet(start-130000),start));assert.throws(()=>core.read({now:start,ac:null},start));assert.throws(()=>core.read(packet(start+60000),start));
 assert.equal(core.read(packet(start,[aircraft({seen_pos:70})]),start+51000).aircraft.length,0);
 const many=core.read(packet(start,Array.from({length:1600},(_,i)=>aircraft({hex:i.toString(16).padStart(6,'0')}))),start);assert(many.limited);assert.equal(many.aircraft.length,1500);
});
test('live aircraft preferences stay independent of aviation charts and round-trip in shared links',()=>{
 const state=maps.normalizeLayers({aircraft:true,aviation:false,google:true});assert(state.aircraft);assert(!state.aviation);assert(!maps.normalizeLayers({aircraft:'true'}).aircraft);
 assert.deepEqual(maps.readLayers(maps.makeHash(maps.defaultView,null,state)),state);
 assert(maps.readLayers('#base=plugshare&overlays=aircraft,aviation').aircraft);
});
test('aircraft symbols use model codes rather than flight names, speed or altitude',()=>{
 const cases=[
  [{t:'R44',desc:'ROBINSON R-44 Raven'},'helicopter'],[{t:'B407',desc:'BELL 407'},'helicopter'],[{t:'EC35'},'helicopter'],
  [{t:'',desc:'AIRBUS HELICOPTERS H145'},'helicopter'],[{t:'',desc:'H2T'},'helicopter'],[{t:'',category:'A7'},'helicopter'],
  [{t:'C172',desc:''},'small-plane'],[{t:'P28A'},'small-plane'],[{t:'DHC2'},'small-plane'],[{t:'S108'},'small-plane'],
  [{t:'',desc:'CESSNA 182 Skylane'},'small-plane'],[{t:'',desc:'L1P'},'small-plane'],[{t:' c152 '},'small-plane'],
  [{t:'C208'},'single-turboprop'],[{t:'PC12'},'single-turboprop'],[{t:'DH8D'},'twin-turboprop'],[{t:'DHC6'},'twin-turboprop'],[{t:'DA42'},'twin-piston'],
  [{t:'DHC2',desc:'de Havilland Beaver floatplane'},'seaplane'],[{t:'CL2T'},'seaplane'],[{t:'',desc:'S1P'},'seaplane'],
  [{t:'C700',desc:'CESSNA 700 Citation Longitude'},'business-jet'],[{t:'PC24'},'business-jet'],[{t:'E75L'},'regional-jet'],
  [{t:'B77W'},'widebody-jet'],[{t:'A339'},'widebody-jet'],[{t:'A388'},'four-engine-jet'],[{t:'MD11'},'three-engine-jet'],
  [{t:'',category:'B1'},'glider'],[{t:'',category:'B2'},'balloon'],
  [{t:'B738',desc:'BOEING 737-800',gs:65,alt_baro:500},'airliner'],[{t:'',category:'A5'},'airliner'],
  [{t:'',desc:'',flight:'HELICOPTER C172',gs:50,alt_baro:1000},'airliner'],[{t:'<script>bad</script>',desc:''},'airliner']
 ];
 for(const [values,kind] of cases)assert.equal(core.read(packet(start,[aircraft(values)]),start).aircraft[0].kind,kind,JSON.stringify(values));
});
const flush=async()=>{for(let i=0;i<100;i++)await Promise.resolve();};
function setup(storage=new Map()){
 let now=start,box=[-123.5,48.3,-123.2,48.5],zoom=13,nextTimer=0,impl=async()=>({ok:true,json:async()=>packet(now)});
 const calls=[],timers=new Map(),events={},groups=[],credits=new Set(),nodes={};
 const element=()=>({style:{},children:[],events:{},dataset:{},textContent:'',append(...items){this.children.push(...items);},addEventListener(k,f){this.events[k]=f;}});
 const output=nodes['aircraft-layer-status']=element(),refresh=nodes['aircraft-refresh']=element();
 nodes['aircraft-altitude-gradient']=element();nodes['aircraft-altitude-neutral']=element();
 const historyToggle=nodes['aircraft-history']=element();
 const map={getBounds:()=>({getWest:()=>box[0],getSouth:()=>box[1],getEast:()=>box[2],getNorth:()=>box[3]}),getCenter:()=>({lng:(box[0]+box[2])/2}),getZoom:()=>zoom,getSize:()=>({x:390,y:700}),on:(k,f)=>events[k]=f,removeLayer(){},attributionControl:{addAttribution:c=>credits.add(c),removeAttribution:c=>credits.delete(c)}};
 const L={polyline:(points,options)=>({points,options,addTo(g){g.children.add(this);return this;}}),layerGroup(){const g={children:new Set(),removeLayer(m){this.children.delete(m);},clearLayers(){this.children.clear();},addTo(){return this;}};groups.push(g);return g;},divIcon:o=>o,marker:(point,options)=>({point,options,events:{},on(k,f){this.events[k]=f;return this;},pop:{options:{}},bindPopup(fn){this.popup=fn;return this;},getPopup(){return this.pop;},setLatLng(p){this.point=p;return this;},setIcon(icon){this.options.icon=icon;return this;},setPopupContent(fn){this.popup=fn;return this;},addTo(g){g.children.add(this);return this;}})};
 class Clock extends Date{static now(){return now;}}
 const c={L,Date:Clock,URL,URLSearchParams,AbortController,Map,Set,Math,Number,JSON,GregleMaps:maps,GregleAircraftCore:core,document:{hidden:false,getElementById:id=>nodes[id],createElement:element,addEventListener:(k,f)=>events[k]=f},addEventListener:(k,f)=>events[k]=f,setTimeout(fn,ms){const id=++nextTimer;timers.set(id,{fn,due:now+ms});return id;},clearTimeout:id=>timers.delete(id),fetch(url,opts){calls.push({url,...opts,time:now});return impl(url,opts);}};
 c.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};
 c.window=c;vm.runInNewContext(fs.readFileSync(require.resolve('../assets/maps-aircraft.js'),'utf8'),c);const api=c.GregleAircraft({map,notify(){}});
 async function advance(ms){const end=now+ms;for(let i=0;i<1000;i++){const due=[...timers].filter(([,t])=>t.due<=end).sort((a,b)=>a[1].due-b[1].due)[0];if(!due){now=end;await flush();return;}now=due[1].due;timers.delete(due[0]);due[1].fn();await flush();}throw Error('Timer loop');}
 return {api,calls,output,refresh,historyToggle,events,credits,document:c.document,setFetch:fn=>impl=fn,advance,markers:()=>[...groups[0].children],paths:()=>[...groups[1].children],async move(b,z=zoom){box=b;zoom=z;events.moveend();await advance(650);}};
}
test('aircraft stay opt-in, load new areas promptly and rate-limit repeated refreshes',async()=>{
 const h=setup();await h.advance(60000);assert.equal(h.calls.length,0);h.api.setEnabled(true);await flush();assert.equal(h.calls.length,1);assert.equal(h.markers().length,1);const marker=h.markers()[0];assert.equal(h.credits.size,1);
 await h.move([-123.45,48.3,-123.15,48.5]);h.refresh.events.click();await flush();assert.equal(h.calls.length,1);await h.advance(550);assert.equal(h.calls.length,2);assert.equal(h.markers()[0],marker);assert.equal(h.calls[1].time-h.calls[0].time,1200);
 h.refresh.events.click();await flush();assert.equal(h.calls.length,2);await h.advance(14999);assert.equal(h.calls.length,2);await h.advance(1);assert.equal(h.calls.length,3);assert.equal(h.calls[2].time-h.calls[1].time,15000);
 for(const call of h.calls){assert.equal(new URL(call.url).hostname,'gregle-aircraft.square-rain-5ded.workers.dev');assert.equal(call.credentials,'omit');assert(+new URL(call.url).searchParams.get('radius')<=250);}
 h.api.setEnabled(false);assert.equal(h.markers().length,0);assert.equal(h.credits.size,0);const count=h.calls.length;await h.advance(60000);assert.equal(h.calls.length,count);
});
test('moving during a request keeps a single flight query and schedules the latest view',async()=>{
 const h=setup();let release;h.setFetch(()=>new Promise(resolve=>release=resolve));h.api.setEnabled(true);await h.move([-.1,51,.1,51.2]);assert.equal(h.calls.length,1);assert(!h.calls[0].signal.aborted);
 release({ok:true,json:async()=>packet(start)});await flush();assert.equal(h.markers().length,0);await h.advance(650);assert.equal(h.calls.length,2);assert(h.calls[1].time-h.calls[0].time<2000);assert.equal(new URL(h.calls[1].url).searchParams.get('lat'),'51.1');h.api.setEnabled(false);assert(h.calls[1].signal.aborted);
});
test('rate limits survive toggles, stale markers expire during outages and recovery resumes polling',async()=>{
 const h=setup();h.api.setEnabled(true);await flush();h.setFetch(async()=>({ok:false,status:429,headers:{get:()=> '120'}}));await h.advance(15000);assert.equal(h.calls.length,2);assert.equal(h.markers().length,1);assert.match(h.output.textContent,/unavailable/);
 h.api.setEnabled(false);h.api.setEnabled(true);h.refresh.events.click();await flush();assert.equal(h.calls.length,2);await h.advance(119000);assert.equal(h.calls.length,2);
 h.setFetch(async()=>({ok:true,json:async()=>packet(start+135000)}));await h.advance(1000);assert.equal(h.calls.length,3);assert.equal(h.markers().length,1);
 const stale=setup();stale.api.setEnabled(true);await flush();stale.setFetch(async()=>({ok:false,status:429,headers:{get:()=> '600'}}));await stale.advance(125000);assert.equal(stale.markers().length,0);assert.equal(stale.calls.length,2);
});
test('hidden, disabled and bfcache pages cancel in-flight requests and ignore late results',async()=>{
 const h=setup();let release;h.setFetch(()=>new Promise(resolve=>release=resolve));h.api.setEnabled(true);h.document.hidden=true;h.events.visibilitychange();assert(h.calls[0].signal.aborted);release({ok:true,json:async()=>packet(start)});await flush();assert.equal(h.markers().length,0);await h.advance(60000);assert.equal(h.calls.length,1);
 h.setFetch(async()=>({ok:true,json:async()=>packet(start+60000)}));h.document.hidden=false;h.events.visibilitychange();await flush();assert.equal(h.calls.length,2);h.events.pagehide();await h.advance(60000);assert.equal(h.calls.length,2);h.events.pageshow({persisted:true});await flush();assert.equal(h.calls.length,3);
});
test('manual retry skips network backoff while keeping the request cadence',async()=>{
 const h=setup();h.setFetch(async()=>{throw Error('network unavailable');});h.api.setEnabled(true);await flush();
 h.refresh.events.click();await flush();assert.equal(h.calls.length,1);
 h.setFetch(async()=>({ok:true,json:async()=>packet(start+15000)}));
 await h.advance(14999);assert.equal(h.calls.length,1);await h.advance(1);assert.equal(h.calls.length,2);assert.equal(h.markers().length,1);
});
test('a prolonged outage retries within a minute when the source recovers',async()=>{
 const h=setup();h.setFetch(async()=>{throw Error('network unavailable');});h.api.setEnabled(true);await flush();
 await h.advance(210000);assert.deepEqual(h.calls.map(c=>c.time-start),[0,30000,90000,150000,210000]);
 h.setFetch(async()=>({ok:true,json:async()=>packet(start+270000)}));await h.advance(60000);assert.equal(h.markers().length,1);
});
test('zoomed-out maps pause queries and position details use safe text and reported units',async()=>{
 const h=setup();await h.move([-180,-80,180,80],3);h.api.setEnabled(true);await flush();assert.equal(h.calls.length,0);assert.match(h.output.textContent,/Zoom in/);
 h.setFetch(async()=>({ok:true,json:async()=>packet(start,[aircraft({flight:'<img src=x onerror=alert(1)>',baro_rate:500,squawk:'1200'})])}));await h.move([-123.5,48.3,-123.2,48.5],13);assert.equal(h.calls.length,1);
 const marker=h.markers()[0],box=marker.popup();const text=e=>e.textContent+' '+e.children.map(text).join(' ');const content=text(box);assert(content.includes('<img src=x onerror=alert(1)>'));assert(content.includes('30,000 ft'));assert(content.includes('400 kn'));assert(content.includes('90°'));assert.equal(box.children.filter(x=>x.tagName==='IMG').length,0);assert.equal(marker.options.bubblingMouseEvents,false);
});
test('live markers show distinct helicopter and small-plane shapes and update type and heading in place',async()=>{
 const h=setup();h.setFetch(async()=>({ok:true,json:async()=>packet(start,[aircraft({t:'R44',track:0}),aircraft({hex:'a12346',t:'C172',track:180}),aircraft({hex:'a12347',t:'B738',track:null})])}));
 h.api.setEnabled(true);await flush();const [helicopter,small,jet]=h.markers();
 assert.match(helicopter.options.icon.className,/aircraft-helicopter/);assert.match(helicopter.options.title,/^Helicopter:/);assert.match(helicopter.options.icon.html,/rotate\(0deg\)/);
 assert.match(small.options.icon.className,/aircraft-small-plane/);assert.match(small.options.title,/^Small plane:/);assert.match(small.options.icon.html,/rotate\(180deg\)/);
 assert.match(jet.options.icon.className,/aircraft-airliner/);assert.match(jet.options.icon.html,/rotate\(0deg\)/);assert.notEqual(helicopter.options.icon.html,small.options.icon.html);
 h.setFetch(async()=>({ok:true,json:async()=>packet(start+15000,[aircraft({t:'C172',track:270})])}));await h.advance(15000);
 assert.equal(h.markers()[0],helicopter);assert.match(helicopter.options.icon.className,/aircraft-small-plane/);assert.match(helicopter.options.title,/^Small plane:/);assert.match(helicopter.options.icon.html,/rotate\(270deg\)/);
});
test('altitude colours blend continuously, clamp extremes and keep missing or ground readings neutral',()=>{
 assert.equal(core.altitudeColour(0),'rgb(255, 207, 0)');
 assert.equal(core.altitudeColour(5000),'rgb(128, 219, 59)');
 assert.equal(core.altitudeColour(10000),'rgb(0, 230, 118)');
 assert.equal(core.altitudeColour(40000),'rgb(201, 0, 255)');
 assert.equal(core.altitudeColour(-2000),core.altitudeColour(0));
 assert.equal(core.altitudeColour(100000),core.altitudeColour(40000));
 for(const value of [null,undefined,NaN,Infinity,'10000'])assert.equal(core.altitudeColour(value),core.neutralColour);
 assert.equal(core.altitudeColour(30000,true),core.neutralColour);
 assert.notEqual(core.altitudeColour(0),core.neutralColour);
 for(const feet of [0,10000,20000,30000,40000])assert(core.altitudeGradient.includes(core.altitudeColour(feet)));
});
test('live aircraft recolour in place when altitude changes, with altitude available without colour',async()=>{
 const h=setup();h.api.setEnabled(true);await flush();const marker=h.markers()[0];
 assert(marker.options.icon.html.includes(`fill:${core.altitudeColour(30000)}`));assert.match(marker.options.title,/30,000 ft/);
 h.setFetch(async()=>({ok:true,json:async()=>packet(start+15000,[aircraft({alt_baro:5000})])}));await h.advance(15000);
 assert.equal(h.markers()[0],marker);assert(marker.options.icon.html.includes(`fill:${core.altitudeColour(5000)}`));assert.match(marker.options.title,/5,000 ft/);
 h.setFetch(async()=>({ok:true,json:async()=>packet(start+30000,[aircraft({alt_baro:'ground'})])}));await h.advance(15000);
 assert(marker.options.icon.html.includes(`fill:${core.neutralColour}`));assert.match(marker.options.title,/On the ground/);
});

const trackData=(id='a12345',extra={})=>({icao24:id,source:'pocketworld_live_history',synthetic:false,reliable_track:true,track_unavailable:false,waypoints:[
 {time:(start-60000)/1000,lat:48.4,lng:-123.4,alt:3048,synthetic:false,telemetry:true,reliable_track:true,phase:'history'},
 {time:(start-30000)/1000,lat:48.42,lng:-123.38,alt:6096,synthetic:false,telemetry:true,reliable_track:true,phase:'history'}
],...extra});
test('past paths accept only real telemetry for the correct plane and validate positions, time and altitude units',()=>{
 const points=core.readTrack(trackData(),'a12345',start);assert.equal(points.length,2);assert.equal(points[0].altitude,10000);
 for(const data of [null,{icao24:42},trackData('b12345'),trackData('a12345',{synthetic:true}),trackData('a12345',{reliable_track:false}),trackData('a12345',{track_unavailable:true}),trackData('a12345',{source:'synthetic'})])assert.deepEqual(core.readTrack(data,'a12345',start),[]);
 const bad={...trackData().waypoints[0],synthetic:true};
 const data=trackData('a12345',{waypoints:[...trackData().waypoints,bad,{...bad,synthetic:false,telemetry:false},{...bad,synthetic:false,lat:95},{...bad,synthetic:false,time:(start+1)/1000},{...bad,synthetic:false,time:(start-core.trackAge-1)/1000}]});
 assert.equal(core.readTrack(data,'a12345',start).length,2);
 assert.equal(core.mergeTrack(points,[points[0]],start).length,2);
 assert.equal(core.mergeTrack([],Array.from({length:core.trackLimit+100},(_,i)=>({...points[0],updated:start-(core.trackLimit+100-i)*1000})),start).length,core.trackLimit);
});
test('paths leave coverage gaps and implausible jumps open and cross the dateline without spanning the world',()=>{
 const p=(updated,point)=>({updated,point,altitude:10000,ground:false});
 const valid=core.trackSegments([p(0,[0,179.99]),p(15000,[0,-179.99])],180);assert.equal(valid.length,1);assert(Math.abs(valid[0].points[1][1]-valid[0].points[0][1])<.1);
 assert.equal(valid[0].colour,core.altitudeColour(10000));
 for(const pair of [[p(0,[0,0]),p(181000,[0,.01])],[p(0,[0,0]),p(15000,[40,40])],[p(0,[0,0]),p(15000,[0,0])]])assert.equal(core.trackSegments(pair,0).length,0);
});
test('paths retain real telemetry beyond two hours and expire it after 24 hours',()=>{
 const point=trackData().waypoints[0];
 const data=trackData('a12345',{waypoints:[
  {...point,time:(start-24*60*60000-1)/1000},
  {...point,time:(start-24*60*60000)/1000},
  {...point,time:(start-12*60*60000)/1000},
  {...point,time:(start-60*60000)/1000},
  {...point,time:(start-60000)/1000}
 ]});
 const points=core.readTrack(data,'a12345',start);
 assert.equal(points.length,4);assert.equal(points[0].updated,start-24*60*60000);
 assert.equal(core.mergeTrack(points,[],start+1).length,3);
});
test('hover previews wait for a dwell, hide on leave, and reuse history when clicked',async()=>{
 const h=setup();h.setFetch(async url=>({ok:true,json:async()=>url.includes('/track/')?trackData():packet(start)}));
 h.api.setEnabled(true);await flush();const marker=h.markers()[0];
 marker.events.mouseover();await h.advance(100);marker.events.mouseout();await h.advance(100);assert.equal(h.calls.length,1);assert.equal(h.paths().length,0);
 marker.events.mouseover();await h.advance(149);assert.equal(h.calls.length,1);await h.advance(1);assert.equal(h.calls.length,2);assert(h.paths().length>1);
 marker.events.mouseout();assert.equal(h.paths().length,0);
 marker.events.mouseover();await h.advance(150);assert.equal(h.calls.length,2);assert(h.paths().length>1);
 marker.events.popupopen();marker.events.mouseout();await flush();assert.equal(h.calls.length,2);assert(h.paths().length>1);
 marker.events.popupclose();assert.equal(h.paths().length,0);
});
test('hovering another plane temporarily replaces a clicked path and leaving restores it',async()=>{
 const h=setup();h.setFetch(async url=>({ok:true,json:async()=>url.includes('/track/')?trackData(url.split('/').at(-1)):packet(start,[aircraft(),aircraft({hex:'b12345',lat:48.45,lon:-123.34})])}));
 h.api.setEnabled(true);await flush();const [first,second]=h.markers();
 first.events.popupopen();await flush();const before=h.paths().map(p=>JSON.stringify(p.points));
 second.events.mouseover();await h.advance(150);assert.equal(h.calls.length,3);assert.notDeepEqual(h.paths().map(p=>JSON.stringify(p.points)),before);
 second.events.mouseout();assert.deepEqual(h.paths().map(p=>JSON.stringify(p.points)),before);assert.equal(h.calls.length,3);
 first.events.popupclose();assert.equal(h.paths().length,0);
});
test('leaving a hover cancels history and late responses cannot restore the preview',async()=>{
 const h=setup();let release;
 h.setFetch(async url=>url.includes('/track/')?new Promise(resolve=>release=resolve):{ok:true,json:async()=>packet(start)});
 h.api.setEnabled(true);await flush();const marker=h.markers()[0];marker.events.mouseover();await h.advance(150);
 marker.events.mouseout();assert(h.calls[1].signal.aborted);release({ok:true,json:async()=>trackData()});await flush();assert.equal(h.paths().length,0);
 marker.events.mouseover();h.api.setEnabled(false);await h.advance(150);assert.equal(h.calls.length,2);assert.equal(h.paths().length,0);
});
test('refreshing source history preserves earlier recorded positions inside the longer window',async()=>{
 const h=setup();let history=trackData();
 h.setFetch(async url=>({ok:true,json:async()=>url.includes('/track/')?history:packet(start+Math.max(0,h.calls.at(-1).time-start))}));
 h.api.setEnabled(true);await flush();const marker=h.markers()[0];
 marker.events.popupopen();await flush();marker.events.popupclose();await h.advance(31000);
 history=trackData('a12345',{waypoints:[{...trackData().waypoints[1],time:(start+15000)/1000,lat:48.425,lng:-123.375}]});
 marker.events.popupopen();await flush();
 assert(h.paths().some(p=>JSON.stringify(p.points).includes('[48.4,-123.4]')));
 assert.equal(h.calls.filter(c=>c.url.includes('/track/')).length,2);
});
test('clicking a plane fetches its history once, colours its path and hides it when the popup closes',async()=>{
 const h=setup();h.setFetch(async url=>({ok:true,json:async()=>url.includes('/track/')?trackData():packet(start)}));
 h.api.setEnabled(true);await flush();assert.equal(h.paths().length,0);assert.equal(h.calls.length,1);
 const marker=h.markers()[0];marker.events.popupopen();await flush();assert.equal(h.calls.length,2);assert(h.paths().length>1);
 assert.equal(h.calls[1].url,'https://gregle-aircraft.square-rain-5ded.workers.dev/aircraft/track/a12345');assert(h.paths().some(p=>p.options.color===core.altitudeColour(20000)));assert(h.paths().every(p=>p.options.interactive===false));
 const text=e=>e.textContent+' '+e.children.map(text).join(' ');assert.match(text(marker.popup()),/Past flight path/);
 marker.events.popupclose();assert.equal(h.paths().length,0);marker.events.popupopen();await flush();assert.equal(h.calls.length,2);assert(h.paths().length>1);
 h.api.setEnabled(false);assert.equal(h.paths().length,0);
});
test('switching aircraft cancels old history and ignores late results for the previous selection',async()=>{
 const h=setup();let release;
 h.setFetch(async url=>url.includes('/track/a12345')?new Promise(resolve=>release=resolve):{ok:true,json:async()=>url.includes('/track/')?trackData('b12345'):packet(start,[aircraft(),aircraft({hex:'b12345',lat:48.45,lon:-123.34})])});
 h.api.setEnabled(true);await flush();const [first,second]=h.markers();first.events.popupopen();await flush();second.events.popupopen();await flush();assert(h.calls[1].signal.aborted);const before=h.paths().map(p=>JSON.stringify(p.points));
 release({ok:true,json:async()=>trackData()});await flush();assert.deepEqual(h.paths().map(p=>JSON.stringify(p.points)),before);
 first.events.popupclose();assert(h.paths().length>0);
 h.document.hidden=true;h.events.visibilitychange();assert.equal(h.paths().length,0);
});
test('unavailable or synthetic history falls back to a trail of observed live positions without joining a planned route',async()=>{
 const h=setup();let tick=start;
 h.setFetch(async url=>({ok:true,json:async()=>url.includes('/track/')?trackData('a12345',{synthetic:true}):packet(tick,[aircraft({lat:tick===start?48.4:48.42,lon:tick===start?-123.4:-123.38})])}));
 h.api.setEnabled(true);await flush();const marker=h.markers()[0];marker.events.popupopen();await flush();assert.equal(h.paths().length,0);
 tick+=15000;await h.advance(15000);assert(h.paths().length>0);const text=e=>e.textContent+' '+e.children.map(text).join(' ');assert.match(text(marker.popup()),/Live trail/);assert.match(text(marker.popup()),/Earlier history unavailable/);
 h.setFetch(async()=>({ok:false,headers:{get:()=> '600'}}));await h.advance(125000);assert.equal(h.paths().length,0);
});

test('selected history refreshes each minute and merges earlier observations',async()=>{
 const h=setup();let history=trackData();
 h.setFetch(async url=>({ok:true,json:async()=>url.includes('/track/')?history:packet(h.calls.at(-1).time)}));
 h.api.setEnabled(true);await flush();const marker=h.markers()[0];marker.events.popupopen();await flush();
 history=trackData('a12345',{waypoints:[{...trackData().waypoints[1],time:(start+15000)/1000,lat:48.425,lng:-123.375}]});
 await h.advance(59999);assert.equal(h.calls.filter(c=>c.url.includes('/track/')).length,1);
 await h.advance(1);assert.equal(h.calls.filter(c=>c.url.includes('/track/')).length,2);
 assert(h.paths().some(p=>JSON.stringify(p.points).includes('[48.4,-123.4]')));
 assert(h.paths().some(p=>JSON.stringify(p.points).includes('[48.425,-123.375]')));
 marker.events.popupclose();await h.advance(120000);assert.equal(h.calls.filter(c=>c.url.includes('/track/')).length,2);
});
test('history toggle cancels pending history, hides trails, preserves live markers and restores the selection',async()=>{
 const storage=new Map(),h=setup(storage);let release;
 h.setFetch(async url=>url.includes('/track/')?new Promise(resolve=>release=resolve):{ok:true,json:async()=>packet(h.calls.at(-1).time)});
 h.api.setEnabled(true);await flush();const marker=h.markers()[0];marker.events.popupopen();await flush();
 h.historyToggle.checked=false;h.historyToggle.events.change();assert(h.calls[1].signal.aborted);
 release({ok:true,json:async()=>trackData()});await flush();assert.equal(h.paths().length,0);
 await h.advance(120000);assert.equal(h.calls.filter(c=>c.url.includes('/track/')).length,1);assert.equal(h.markers().length,1);
 const text=e=>e.textContent+' '+e.children.map(text).join(' ');assert.match(text(marker.popup()),/Aircraft history is off/);
 assert.equal(setup(storage).historyToggle.checked,false);
 h.setFetch(async url=>({ok:true,json:async()=>url.includes('/track/')?trackData():packet(h.calls.at(-1).time)}));
 h.historyToggle.checked=true;h.historyToggle.events.change();await flush();assert(h.paths().length>0);
 h.historyToggle.checked=false;h.historyToggle.events.change();assert.equal(h.paths().length,0);
 marker.events.popupclose();marker.events.mouseover();await h.advance(150);marker.events.popupopen();await flush();
 await h.advance(60000);assert.equal(h.calls.filter(c=>c.url.includes('/track/')).length,2);assert.equal(h.paths().length,0);
 assert.equal(setup(storage).historyToggle.checked,false);
});
test('periodic history retry honours Retry-After and pauses when the page is hidden',async()=>{
 const h=setup();let attempts=0;
 h.setFetch(async url=>url.includes('/track/')? (++attempts===1?{ok:false,headers:{get:()=> '180'}}:{ok:true,json:async()=>trackData()}):{ok:true,json:async()=>packet(h.calls.at(-1).time)});
 h.api.setEnabled(true);await flush();h.markers()[0].events.popupopen();await flush();
 await h.advance(179999);assert.equal(attempts,1);await h.advance(1);assert.equal(attempts,2);
 h.document.hidden=true;h.events.visibilitychange();await h.advance(120000);assert.equal(attempts,2);assert.equal(h.paths().length,0);
});
test('history preference still works when local storage is unavailable',async()=>{
 const h=setup({get(){throw Error('blocked');},set(){throw Error('blocked');}});
 assert.equal(h.historyToggle.checked,true);h.historyToggle.checked=false;assert.doesNotThrow(()=>h.historyToggle.events.change());
 h.api.setEnabled(true);await flush();h.markers()[0].events.popupopen();await flush();assert.equal(h.calls.length,1);
});
test('wide views cover the viewport with at most 64 valid source circles, including the dateline',()=>{
 for(const box of [[-130,45,-116,53],[-138,40,-110,56],[170,40,195,55],[-12,49,20,60],[-152.4,34.9,-94.3,59.0]]){
  const plan=core.area(box,5);assert(plan?.tiles);assert(plan.tiles.length<=64);assert(core.covers(plan,box));
  assert(!core.covers(plan,[box[0]-1,box[1],box[2],box[3]]));
  assert(core.covers(plan,box.map((v,i)=>i%2===0?v+360:v)));
  for(const tile of plan.tiles){assert(tile.radius>=10&&tile.radius<=250);assert(tile.lng>=-180&&tile.lng<=180);}
  for(let x=0;x<=20;x++)for(let y=0;y<=20;y++){
   const p=[box[1]+(box[3]-box[1])*y/20,box[0]+(box[2]-box[0])*x/20];
   assert(plan.tiles.some(tile=>core.distance([tile.lat,tile.lng],p)<=tile.radius),`Uncovered ${p}`);
  }
 }
});
test('zoom level five loads aircraft throughout a wider view and deduplicates overlapping requests',async()=>{
 const h=setup(),box=[-130,45,-116,53],tiles=core.area(box,5).tiles;
 await h.move(box,5);let count=0;
 h.setFetch(async url=>{
  const query=new URL(url),i=++count;
  return {ok:true,json:async()=>packet(h.calls.at(-1).time,[
   aircraft({hex:i.toString(16).padStart(6,'0'),lat:+query.searchParams.get('lat'),lon:+query.searchParams.get('lon')}),
   aircraft({seen_pos:i===1?10:0,lat:i===1?48.4:48.41})
  ])};
 });
 h.api.setEnabled(true);await flush();assert.equal(h.calls.length,tiles.length);assert.equal(h.markers().length,tiles.length+1);
 assert.equal(h.markers().find(m=>m.options.title.includes('TEST123')&&m.point[0]===48.41).point[0],48.41);
 for(const call of h.calls)assert(+new URL(call.url).searchParams.get('radius')<=250);
 assert.doesNotMatch(h.output.textContent,/Loading|Zoom in/);
 await h.move(box,4);assert.equal(h.markers().length,0);assert.match(h.output.textContent,/Zoom in/);
});
test('wide-view batches cap concurrency and stop queued requests on disable or Retry-After',async()=>{
 const box=[-138,40,-110,56],h=setup();await h.move(box,5);const releases=[];
 h.setFetch(()=>new Promise(resolve=>releases.push(resolve)));h.api.setEnabled(true);await flush();assert.equal(h.calls.length,4);
 h.api.setEnabled(false);assert(h.calls.every(c=>c.signal.aborted));
 for(const release of releases)release({ok:true,json:async()=>packet(start)});await flush();assert.equal(h.calls.length,4);assert.equal(h.markers().length,0);
 const failed=setup();await failed.move(box,5);failed.setFetch(async()=>({ok:false,headers:{get:()=> '120'}}));
 failed.api.setEnabled(true);await flush();assert.equal(failed.calls.length,4);assert.match(failed.output.textContent,/unavailable/);
 await failed.advance(119999);assert.equal(failed.calls.length,4);await failed.advance(1);assert.equal(failed.calls.length,8);
});
test('desktop-sized zoom-five views load fully and use a slower refresh cadence',async()=>{
 const box=[-152.4,34.9,-94.3,59.0],h=setup(),count=core.area(box,5).tiles.length;
 await h.move(box,5);h.setFetch(async()=>({ok:true,json:async()=>packet(h.calls.at(-1).time)}));
 h.api.setEnabled(true);await flush();assert.equal(h.calls.length,count);assert.equal(h.markers().length,1);assert.match(h.output.textContent,/refreshes every 60 seconds/);
 h.refresh.events.click();await h.advance(59999);assert.equal(h.calls.length,count);await h.advance(1);assert.equal(h.calls.length,2*count);
 await h.move([-123.5,48.3,-123.2,48.5],13);await h.advance(550);assert.equal(h.calls.length,2*count+1);assert.match(h.output.textContent,/refreshes every 15 seconds/);
});
