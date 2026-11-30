const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = require('../assets/earthquake-core.js');
const now = Date.parse('2026-09-28T20:00:00Z');
const quake = (id, magnitude, time, extra = {}) => ({ id, geometry:{type:'Point',coordinates:[-129,50,10]}, properties:{type:'earthquake',mag:magnitude,time,place:'Off the coast',url:'https://earthquake.usgs.gov/earthquakes/eventpage/'+id,...extra} });
const feed = features => ({type:'FeatureCollection',metadata:{generated:now},features});
function bulletin(category = 'Information', product = 'PAAQWEAK51') {
  return { TWCID:product.slice(0,4), WMOID:product.slice(4), bulletinIssueTime:'2026-09-28T19:00:00Z', eventDir:'/events/PAAQ/2026/09/28/example/1/WEAK51/', eventLat:50, eventLon:-129, quakeLocation:'Off British Columbia', alerts:{areaList:[[]]}, segments:[{category,headline:'Bulletin headline',recommendedActions:'Follow local authorities.'}] };
}
test('earthquakes are sorted by origin time, not magnitude or tsunami flag', () => {
  const data = core.earthquakes(feed([quake('large',7,now-5000,{tsunami:1}),quake('recent',3,now-1000)]));
  assert.equal(data[0].id,'recent'); assert.equal(data.length,2); assert.equal(data[1].kind,undefined);
});
test('missing magnitudes, invalid coordinates and non-earthquakes are excluded', () => {
  const invalid = quake('bad',3,now); invalid.geometry.coordinates[1] = 999;
  assert.equal(core.earthquakes(feed([invalid,quake('null',null,now),quake('blast',3,now,{type:'explosion'}),quake('ok',2.5,now)])).length,1);
  assert.throws(() => core.earthquakes({features:[]}));
});
test('period and magnitude filters exclude out-of-window and future events', () => {
  const data=core.earthquakes(feed([quake('day',4.5,now-1000),quake('week',6,now-2*86400000),quake('old',7,now-8*86400000),quake('future',6,now+3600000)]));
  assert.deepEqual(core.filterEarthquakes(data,2.5,'day',now).map(x=>x.id),['day']);
  assert.deepEqual(core.filterEarthquakes(data,6,'week',now).map(x=>x.id),['week']);
});
test('official links reject scripts, lookalike hosts, credentials and unrelated domains', () => {
  for (const url of ['javascript:alert(1)','https://www.tsunami.gov.evil.test/','https://user:pass@www.tsunami.gov/','https://evil.test/']) assert.equal(core.officialURL(url,'www.tsunami.gov'),null);
  assert.equal(core.officialURL('http://www.tsunami.gov/events/a.txt','www.tsunami.gov'),'https://www.tsunami.gov/events/a.txt');
  assert.equal(core.officialURL(undefined,'www.tsunami.gov'),null);
});
test('warnings, advisories, watches and international threats are distinguished', () => {
  for (const category of ['Warning','Advisory','Watch','Threat','Potential Threat','>3.0 meters','1-3 meters','0.3-1 meters']) {
    const result=core.tsunamiBulletin(bulletin(category),'PAAQWEAK51');
    assert.ok(result.kind); assert.deepEqual(result.areas,['Bulletin headline']); assert.equal(result.latitude,50);
  }
});
test('information and cancellation messages never become warnings', () => {
  for (const category of ['Information','Cancellation','No Threat']) assert.equal(core.tsunamiBulletin(bulletin(category),'PAAQWEAK51').kind,null);
});
test('persistent alert areas remain visible when another area is cancelled', () => {
  const input=bulletin('Cancellation'); input.alerts.areaList=[[{category:'Warning',bkp_start_location:'Northern coast',bkp_end_location:'Southern coast'}]];
  const result=core.tsunamiBulletin(input,'PAAQWEAK51');
  assert.equal(result.kind,'Warning'); assert.deepEqual(result.areas,['Northern coast to Southern coast']);
});
test('NOAA encoded CDATA headlines render as text without hiding affected countries', () => {
  const input=bulletin('Potential Threat','PHEBWEPA40');
  input.quakeLocation='PANAMA';
  input.alerts.areaList=[[{category:'Potential Threat',zone:'Ecuador',headLine:' &lt;![CDATA[ ...PTWC TSUNAMI THREAT MESSAGE... ]]&gt; ',recommendedActions:' '},
    {category:'Potential Threat',zone:'Colombia',recommendedActions:' '}]];
  input.segments[0].headline=' &lt;![CDATA[ ...PTWC TSUNAMI THREAT MESSAGE... ]]&gt; ';
  input.segments[0].recommendedActions=' ';
  const result=core.tsunamiBulletin(input,'PHEBWEPA40');
  assert.equal(result.kind,'Threat');
  assert.deepEqual(result.areas,['Ecuador','Colombia','...PTWC TSUNAMI THREAT MESSAGE...']);
  assert.deepEqual(result.instructions,[]);
  assert.match(result.links[0].url,/WEPA40\.txt$/);
});
test('bulletin text decodes raw, numeric and nested wrappers, preserving instructions and comparisons', () => {
  for(const headline of ['<![CDATA[Coast &amp; islands]]>','&lt;![CDATA[Coast &amp; islands]]&gt;','&amp;lt;![CDATA[Coast &amp;amp; islands]]&amp;gt;','&#60;![CDATA[Coast &#x26; islands]]&#62;']) {
    const input=bulletin('Warning');input.segments[0].headline=headline;
    input.segments[0].recommendedActions=' &lt;![CDATA[ Follow local authorities. Waves &lt; 0.3 m. ]]&gt; ';
    input.segments.push({category:'Warning',headline:'Coast & islands',recommendedActions:'Follow local authorities. Waves < 0.3 m.'});
    const result=core.tsunamiBulletin(input,'PAAQWEAK51');
    assert.deepEqual(result.areas,['Coast & islands']);
    assert.deepEqual(result.instructions,['Follow local authorities. Waves < 0.3 m.']);
  }
});
test('unknown categories, incomplete products and invalid times fail closed', () => {
  assert.throws(()=>core.tsunamiBulletin(bulletin('Unexpected'),'PAAQWEAK51'));
  assert.throws(()=>core.tsunamiBulletin(bulletin(),'PHEBWEPA40'));
  assert.throws(()=>core.tsunamiBulletin({...bulletin(),alerts:null},'PAAQWEAK51'));
  assert.throws(()=>core.tsunamiBulletin({...bulletin(),bulletinIssueTime:'unknown'},'PAAQWEAK51'));
});
test('freshness becomes unknown after three minutes, including future timestamps', () => {
  assert.equal(core.fresh(null,now),false); assert.equal(core.fresh(now-180001,now),false);
  assert.equal(core.fresh(now-60000,now),true); assert.equal(core.fresh(now+120000,now),false);
});

// Exercise the page's asynchronous feeds and map interaction without a browser.
async function page({failProduct,category='Information',failEarthquakes=false,transformBulletin=value=>value,withMap=false,longitude=-129} = {}) {
  class Element {
    constructor(tag='div') { this.tag=tag; this.children=[]; this.dataset={}; this.listeners={}; this.attributes={}; this._text=''; this.value=''; }
    set textContent(value) { this._text=String(value); this.children=[]; }
    get textContent() { return this._text+this.children.map(x=>x.textContent).join(' '); }
    append(...nodes) { this.children.push(...nodes); if(this.tag==='head') for(const node of nodes) if(node.tag==='script') {
      const product = /\/([^/]+)\.js/.exec(node.src)[1];
      queueMicrotask(()=>{ if(product===options.failProduct) node.onerror(); else { context[product]=options.transformBulletin(bulletin(product==='PAAQWEAK51'?options.category:'Information',product)); node.onload(); } });
    } }
    replaceChildren(...nodes) { this._text=''; this.children=nodes; }
    setAttribute(key,value) { this.attributes[key]=value; }
    addEventListener(key,fn) { this.listeners[key]=fn; }
    querySelectorAll() { return []; }
    scrollIntoView() { this.scrolledIntoView=true; }
    focus() { this.focused=true; }
    remove() {}
  }
  const options={failProduct,category,failEarthquakes,transformBulletin};
  const nodes=new Map(), get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
  get('period').value='day'; get('magnitude').value='2.5';
  const dialog=get('map-fullscreen');
  dialog.showModal=function(){this.open=true;};
  dialog.close=function(){this.open=false;this.listeners.close();};
  dialog.before=function(node){this.children=this.children.filter(child=>child!==node);};
  const context={ GregleEarthquakes:core, document:{getElementById:get,createElement:tag=>new Element(tag),head:new Element('head'),hidden:false,addEventListener(){}},
    Date, URL, AbortController, setTimeout:()=>1, clearTimeout(){},setInterval(){},
    fetch:async()=>{
      if(options.failEarthquakes)throw Error('offline');
      const recent=quake('recent',4,Date.now()-10000);
      recent.geometry.coordinates[0]=longitude;
      return {ok:true,json:async()=>feed([recent])};
    } };
  const map = {
    handlers:{},
    fitWorld(options) { this.worldOptions=options; return this.setView([0,0],1); },
    setView(position,zoom) {
      const [lat,lng]=Array.isArray(position) ? position : [position.lat,position.lng];
      this.centre={lat,lng}; this.zoom=zoom; this.handlers.moveend?.(); return this;
    },
    getCenter() { return this.centre; },
    getZoom() { return this.zoom; },
    on(event,fn) { this.handlers[event]=fn; },
    invalidateSize() { this.resized=(this.resized || 0)+1; },
  };
  const layer = () => ({markers:[], addTo(){return this;}, clearLayers(){this.markers=[];}, eachLayer(fn){this.markers.forEach(fn);}});
  const makeMarker = ([lat,lng]) => ({
    position:{lat,lng},
    getLatLng(){return this.position;},
    setLatLng([lat,lng]){this.position={lat,lng};},
    bindPopup(){return this;},
    addTo(layer){layer.markers.push(this);return this;},
    on(){},
    openPopup(){this.popupOpen=true;},
  });
  const quakeMarkers = [], tsunamiMarkers = [];
  if (withMap) context.L = {
    map:() => map, layerGroup:layer, tileLayer:() => ({addTo(){return this;},on(){}}), divIcon:options=>options,
    circleMarker:position=>{const marker=makeMarker(position);quakeMarkers.push(marker);return marker;},
    marker:position=>{const marker=makeMarker(position);tsunamiMarkers.push(marker);return marker;},
  };
  context.window=context; vm.createContext(context);
  vm.runInContext(fs.readFileSync(require.resolve('../assets/earthquakes.js'),'utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));
  return {get,options,map,quakeMarkers,tsunamiMarkers,refresh:async()=>{await get('refresh').listeners.click();}};
}
test('live warning rendering includes affected coasts, instructions and source links',async()=>{
  const app=await page({category:'Warning'});
  assert.equal(app.get('tsunami-panel').dataset.state,'active');
  assert.match(app.get('tsunami-alerts').textContent,/Tsunami warning.*Bulletin headline.*Follow local authorities/s);
  assert.match(app.get('latest-content').textContent,/M4.0/);
});
test('rendered bulletin cards contain no CDATA debris or empty instruction paragraphs',async()=>{
  const app=await page({category:'Threat',transformBulletin:value=>{
    value.segments[0].headline=' &lt;![CDATA[ ...PTWC TSUNAMI THREAT MESSAGE... ]]&gt; ';
    value.segments[0].recommendedActions=' ';return value;
  }});
  const card=app.get('tsunami-alerts').children[0];
  assert.match(card.textContent,/PTWC TSUNAMI THREAT MESSAGE/);
  assert.doesNotMatch(card.textContent,/CDATA|&lt;|&gt;/);
  assert.equal(card.children.filter(node=>node.tag==='p' && !node.textContent.trim()).length,0);
});
test('decoded markup stays literal text instead of becoming executable HTML',async()=>{
  const app=await page({category:'Warning',transformBulletin:value=>{
    value.segments[0].headline='&lt;![CDATA[&lt;img src=x onerror=alert(1)&gt;]]&gt;';return value;
  }});
  const card=app.get('tsunami-alerts').children[0];
  const headline=card.children.find(node=>node.textContent==='<img src=x onerror=alert(1)>');
  assert.ok(headline);assert.equal(headline.tag,'p');assert.equal(headline.innerHTML,undefined);
});
test('a valid warning stays active when a different regional feed fails',async()=>{
  const app=await page({category:'Warning',failProduct:'PHEBWEPA40'});
  assert.equal(app.get('tsunami-panel').dataset.state,'active');
  assert.match(app.get('tsunami-status').textContent,/1 tsunami bulletin requires attention.*Some regional bulletins could not be checked/);
  assert.match(app.get('tsunami-alerts').textContent,/Tsunami warning/);
});
test('a missing regional feed prevents an all-clear when no warning is confirmed',async()=>{
  const app=await page({failProduct:'PHEBWEPA40'});
  assert.equal(app.get('tsunami-panel').dataset.state,'unknown');
  assert.match(app.get('tsunami-status').textContent,/cannot be confirmed/);
});
test('world view fits the map and both marker layers follow the date line',async()=>{
  const app=await page({withMap:true,longitude:176,category:'Warning',transformBulletin:value=>({...value,eventLon:175})});
  const [quake]=app.quakeMarkers, [tsunami]=app.tsunamiMarkers;
  assert.ok(app.map.worldOptions.padding[0] >= 14);
  assert.equal(quake.getLatLng().lng,176);
  assert.equal(tsunami.getLatLng().lng,175);
  app.get('coast-view').listeners.click();
  assert.equal(quake.getLatLng().lng,-184);
  assert.equal(tsunami.getLatLng().lng,-185);
  const card=app.get('tsunami-alerts').children[0];
  const show=card.children.at(-1).children.find(node=>node.tag==='button');
  show.listeners.click();
  assert.equal(app.map.getCenter().lng,-185);
  assert.equal(tsunami.popupOpen,true);
  assert.equal(app.get('quake-map').scrolledIntoView,true);
  app.get('world-view').listeners.click();
  assert.equal(quake.getLatLng().lng,176);
  assert.equal(tsunami.getLatLng().lng,175);
});
test('fullscreen keeps the same map and recent list with compact live warning headings',async()=>{
  const app=await page({withMap:true,category:'Warning'});
  const dialog=app.get('map-fullscreen'), section=app.get('quake-map-section'), toggle=app.get('map-fullscreen-toggle');
  toggle.listeners.click();
  assert.equal(dialog.open,true);
  assert.equal(dialog.children[0],section);
  assert.equal(toggle.attributes['aria-label'],'Exit fullscreen');
  assert.match(app.get('map-tsunami-headlines').textContent,/Tsunami warning.*Bulletin headline/);
  assert.equal(app.get('event-list').children.length,1);
  app.options.category='Cancellation'; await app.refresh();
  assert.equal(app.get('map-tsunami-headlines').hidden,true);
  toggle.listeners.click();
  assert.equal(dialog.open,false);
  assert.equal(dialog.children.length,0);
  assert.equal(app.map.resized,2);
  assert.equal(toggle.attributes['aria-label'],'Enter fullscreen');
});
test('failed refresh retains warnings and earthquake reports with explicit uncertainty',async()=>{
  const app=await page({category:'Warning'});
  app.options.failProduct='PAAQWEAK51'; app.options.failEarthquakes=true; await app.refresh();
  assert.match(app.get('tsunami-status').textContent,/Previously received/);
  assert.match(app.get('tsunami-alerts').textContent,/Tsunami warning/);
  assert.match(app.get('quake-status').textContent,/last received reports/);
  assert.equal(app.get('refresh').disabled,false);
});
test('a confirmed cancellation removes prior warning cards',async()=>{
  const app=await page({category:'Warning'}); app.options.category='Cancellation'; await app.refresh();
  assert.equal(app.get('tsunami-panel').dataset.state,'quiet'); assert.equal(app.get('tsunami-alerts').children.length,0);
});
test('earthquake failures do not prevent successful tsunami checks',async()=>{
  const app=await page({failEarthquakes:true});
  assert.match(app.get('latest-content').textContent,/unavailable/);
  assert.equal(app.get('tsunami-panel').dataset.state,'quiet');
});
