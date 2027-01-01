const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../assets/gregle-weather-widget.js'), 'utf8');
const now = Date.parse('2026-12-24T13:16Z');
const metric = en => ({value:{en}});
const warning = (description, colour, minutes = 45) => ({
  description:{en:description}, alertColourLevel:{en:colour}, type:{en:colour ? 'warning' : 'statement'},
  expiryTime:{en:new Date(now + 60000 * minutes).toISOString()}
});
const coastal = warning('COASTAL FLOODING STATEMENT', '');
const ca = {
  lastUpdated:new Date(now).toISOString(), warnings:[coastal],
  currentConditions:{temperature:metric(7), wind:{speed:metric(16)}, condition:{en:''}},
  forecastGroup:{forecasts:['Today','Tonight','Friday','Saturday','Sunday','Monday'].map((en,i) => ({
    period:{value:{en}}, abbreviatedForecast:{textSummary:{en:'Snow'}},
    temperatures:{temperature:[{class:{en:i === 1 ? 'low' : 'high'}, ...metric(i === 1 ? 6 : 8)}]}
  }))}
};
const om = {current:{weather_code:61, temperature_2m:9, is_day:0},
  minutely_15:{time:[now/1000+600], precipitation:[0.1], snowfall:[0]}};

// Minimal native stack model. Budget the maximum line count and fixed spacers.
// Flexible spacers can shrink to zero. This is not a screenshot test.
class Stack {
  constructor() { this.children = []; }
  layoutHorizontally() { this.horizontal = true; }
  layoutVertically() { this.horizontal = false; }
  centerAlignContent() {}
  setPadding(top,left,bottom,right) { this.padding = top + bottom; this.insets = [top,left,bottom,right]; }
  append(child) { this.children.push(child); return child; }
  addStack() { return this.append(new Stack()); }
  addSpacer(height = 0) { this.append({height}); }
  addImage(image) { return this.append({image, applyFittingContentMode() {}}); }
  addText(text) { return this.append({text}); }
  get height() {
    if (this.size?.height) return this.size.height;
    const sizes = this.children.map(c => c.font ? c.font * 1.25 * c.lineLimit : c.imageSize?.height ?? c.height);
    return (this.padding || 0) + (this.horizontal ? Math.max(0,...sizes) :
      sizes.reduce((a,b)=>a+b,0) + (this.spacing || 0) * (sizes.length - 1));
  }
  get items() { return this.children.flatMap(c => c.items || c.text || c.image || []); }
  presentSmall() { this.preview = 'small'; }
  presentMedium() { this.preview = 'medium'; }
  presentLarge() { this.preview = 'large'; }
}

async function run({family, preview, canada = ca, meteo = om, store = {}, noSymbols = false, parameter = '', at = now, gps = true, city = 'Victoria'} = {}) {
  let widget, currentArt;
  const context = {
    module:{}, args:{widgetParameter:parameter}, config:{widgetFamily:family, runsInWidget:!!family},
    Date:class extends Date { static now() { return at; } },
    console:{log(){}}, ListWidget:Stack,
    URLScheme:{forRunningScript:()=> 'scriptable:///run?scriptName=Gregle%20Weather'},
    Script:{setWidget(w) { widget = w; }, complete(){}},
    LinearGradient:class {}, Point:class {},
    Color:class {
      constructor(hex) { this.hex = hex; }
      static dynamic(light,dark) { return [light.hex,dark.hex]; }
    },
    Size:class { constructor(width,height) { this.height = height; } },
    Font:{systemFont:s=>s, semiboldSystemFont:s=>s, lightSystemFont:s=>s},
    SFSymbol:{named:name=>noSymbols ? null : {image:name}},
    Data:{fromBase64String(value) {
      currentArt ??= value;
      return Buffer.from(value,'base64');
    }},
    Image:{fromData:bytes=>noSymbols ? null : bytes.subarray(1,4).toString()},
    Location:{setAccuracyToKilometer(){}, current:()=>gps && ({latitude:48.4284, longitude:-123.3656}),
      reverseGeocode:()=>[{locality:city,isoCountryCode:'CA'}]},
    FileManager:{local:()=>({documentsDirectory:()=>'/docs', cacheDirectory:()=>'/cache', joinPath:(a,b)=>a+'/'+b,
      writeString:(p,v)=>{store[p]=v;}, readString:p=>store[p]})},
    Request:class {
      constructor(url) { this.url = url; }
      async loadJSON() {
        if (this.url.includes('/items/bc-75?') && canada) return {properties:canada};
        if (this.url.includes('api.open-meteo.com') && meteo) return meteo;
        throw Error('offline');
      }
    }
  };
  vm.runInNewContext(source, context);
  await context.module.exports(preview);
  widget.currentArt = currentArt;
  return widget;
}

for (const family of ['small','medium','large']) {
  test(family + ' shows the current icon and warning within the height budget', async () => {
    const widget = await run({family});
    for (const value of ['Victoria','7°','PNG','Rain','Coastal flooding statement'])
      assert.ok(widget.items.includes(value), value);
    assert.equal(widget.items.includes('H 8°   L 6°'), family !== 'small');
    assert.equal(widget.backgroundGradient.colors.length, 2);
    for (const [light, dark] of widget.backgroundGradient.colors) assert.notEqual(light, dark);
    assert.equal(widget.url, 'scriptable:///run?scriptName=Gregle%20Weather&gregleView=weather');
    assert.ok(widget.height <= (family === 'large' ? 300 : 148), widget.height);
    assert.equal(widget.items.includes('Mon'), family === 'large');
    assert.ok(!widget.items.includes('Rain expected now'));
  });
}

test('small preview, station night icon and no stale or cancelled warnings', async () => {
  const widget = await run({canada:{...ca,currentConditions:{temperature:metric(0),iconCode:{value:30}},
    warnings:[warning('Expired','red',-1),warning('Cancelled warning','orange')]}});
  assert.equal(widget.preview,'small');
  assert.ok(widget.items.includes('PNG'));
  assert.ok(widget.items.includes('0°'));
  assert.ok(widget.items.includes('Rain expected now'));
});

test('alert severity, deduplication and symbol fallback', async () => {
  const red = warning('Wind warning','red');
  const widget = await run({canada:{...ca,warnings:[coastal,red,red]},noSymbols:true});
  assert.ok(widget.items.includes('Wind warning'));
  assert.ok(widget.items.includes('+1'));
  assert.ok(widget.items.includes('🌧️'));
});

test('warnings survive a missing ECCC temperature and a complete forecast failure', async () => {
  for (const meteo of [om,null]) {
    const widget = await run({canada:{...ca,currentConditions:null},meteo});
    assert.ok(widget.items.includes('Coastal flooding statement'));
    assert.ok(widget.items.includes(meteo ? '9°' : 'Weather unavailable'));
  }
});

test('stale station data uses Open-Meteo and shows warning unavailability', async () => {
  const w = await run({canada:{...ca,lastUpdated:'2026-12-23T10:00Z'}});
  assert.ok(w.items.includes('Warnings unavailable'));
  assert.ok(w.items.includes('9°'));
});

test('offline results are labelled, location-specific and never repeat cached warnings', async () => {
  const store = {};
  await run({store});
  const offline = {canada:null,meteo:null,store};
  const widget = await run(offline);
  assert.ok(widget.items.some(t => t.startsWith('Offline · ')));
  assert.ok(widget.items.includes('Warnings unavailable'));
  assert.ok(!widget.items.includes('Coastal flooding statement'));
  const elsewhere = await run({...offline,parameter:'49.28,-123.12,Vancouver'});
  assert.ok(elsewhere.items.includes('Weather unavailable'));
});

test('after sunset the remaining low is paired with today’s high, never tomorrow’s', async () => {
  const meteo = {...om, daily:{time:[now/1000],temperature_2m_max:[13],temperature_2m_min:[4]}};
  const widget = await run({family:'medium',canada:{...ca, forecastGroup:{forecasts:ca.forecastGroup.forecasts.slice(1)}},meteo});
  assert.ok(widget.items.includes('H 13°   L 6°'));
});

test('a missing forecast and unavailable symbols do not break current observations', async () => {
  const widget = await run({canada:{...ca,forecastGroup:null,currentConditions:{
    temperature:metric(-16),condition:{en:'Light snow'}}},meteo:null,noSymbols:true,family:'medium'});
  assert.ok(widget.items.includes('❄️'));
  assert.ok(widget.items.includes('-16°'));
  assert.ok(widget.items.includes('Coastal flooding statement'));
});

test('retains the named observation for months without GPS and retries after five minutes', async () => {
  const store = {};
  await run({store, city:'Saanich', canada:null});
  const at = now + 100 * 86400000;
  const w = await run({store,at,gps:false,canada:null,meteo:null});
  assert.ok(w.items.includes('Saanich'));
  assert.ok(w.items.includes('9°'));
  assert.ok(w.items.some(x=>x.includes('2026')));
  assert.ok(w.items.includes('Warnings unavailable'));
  assert.ok(!w.items.includes('Rain expected now'));
  assert.equal(+w.refreshAfterDate, at + 300000);
});

test('an interrupted update falls back to the prior local observation', async () => {
  const store = {};
  await run({store});
  await run({store,at:now+60000,canada:null});
  const newest = Object.keys(store).find(p=>JSON.parse(store[p]).time === now + 60000);
  store[newest] = '{';
  const w = await run({store,canada:null,meteo:null,at:now+86400000});
  assert.ok(w.items.includes('7°'));
  assert.ok(!w.items.includes('Coastal flooding statement'));
});

test('migrates the previous matching cache and replaces it on reconnect', async () => {
  const store = {'/cache/gregle-v3-48.43--123.37.json':JSON.stringify({time:now-86400000,temp:3,condition:'Rain'})};
  const w = await run({store,canada:null,meteo:null});
  assert.ok(w.items.includes('3°'));
  await run({store});
  const updated = await run({store,canada:null,meteo:null});
  assert.ok(updated.items.includes('7°'));
});

test('current artwork and panel tint follow the observation, independently of the forecast', async () => {
  const art = new Set(), tints = new Set();
  for (const [en, value] of [['Clear',0],['Clear',30],['Partly cloudy',2],['Partly cloudy',32],
    ['Cloudy',4],['Fog',10],['Rain',12],['Snow',16],['Freezing rain',14],['Thunderstorm',19]]) {
    const canada = {...ca,currentConditions:{temperature:metric(8),condition:{en},iconCode:{value}}};
    const widget = await run({family:'small',canada});
    assert.ok(widget.items.includes(en));
    assert.ok(widget.items.includes('PNG'));
    tints.add(JSON.stringify(widget.backgroundGradient.colors[0]));
    art.add(widget.currentArt);
  }
  assert.equal(art.size,10);
  assert.equal(tints.size,10);
});

test('rain keeps its artwork while the sky darkens at night', async () => {
  const rain = is_day => run({meteo:{...om,current:{...om.current,is_day}},canada:{...ca,currentConditions:{
    temperature:metric(6),condition:{en:'Light rain'},iconCode:{value:12}}}});
  const day = await rain(1), night = await rain(0);
  assert.equal(day.currentArt, night.currentArt);
  assert.notDeepEqual(day.backgroundGradient.colors, night.backgroundGradient.colors);
});

for (const offline of [false,true]) {
  test('widget tap opens a full-screen WebView ' + (offline ? 'with retry' : 'online'), async () => {
    const events = [];
    const context = {
      module:{}, config:{runsInWidget:false}, args:{queryParameters:{gregleView:'weather'}},
      Script:{complete() { events.push('done'); }},
      WebView:class {
        async loadURL(url) { events.push(url); if (offline) throw Error('offline'); }
        async loadHTML(html) { assert.match(html, /Try again/); events.push('retry'); }
        async present(fullscreen) { events.push(fullscreen); }
      }
    };
    vm.runInNewContext(source,context);
    await context.module.exports();
    assert.deepEqual(events,['https://weather.gregle.uk/', ...(offline ? ['retry'] : []), true, 'done']);
  });
}

test('small header and inset footer switch between wind, rain and snow', async () => {
  const canada = {...ca, warnings:[]};
  const clock = new Date(now).toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'});
  for (const [minutes, snow, glyph, notice] of [
    [65, 0, 'wind', '16 km/h'], [23, 0, 'drop.fill', 'Rain in 8–23 min'],
    [10, 0, 'drop.fill', 'Rain expected now'], [30, 1, 'snowflake', 'Snow in 15–30 min'],
    [5, 1, 'snowflake', 'Snow expected now']
  ]) {
    const meteo = {...om,minutely_15:{time:[now/1000+minutes*60],precipitation:[.3],snowfall:[snow]}};
    const w = await run({family:'small',canada,meteo});
    assert.deepEqual(w.insets,[14,17,15,17]);
    assert.deepEqual(w.children[0].items,['Victoria','PNG']);
    assert.equal(w.children[1].text,'7°');
    assert.equal(w.children[2].text,'Rain');
    assert.ok(w.children.some(c=>c.size?.height === .6));
    assert.deepEqual(w.children.at(-1).items,[glyph,notice,clock]);
    assert.ok(w.height <= 148,w.height);
  }
});

test('small banners replace the forecast and reserve room for two lines and a count', async () => {
  for (const [colour,hex] of [['yellow','#FFD45A'],['orange','#FFAA50'],['red','#C51E37']]) {
    const alert = warning('Freezing Rain Warning',colour);
    const canada = {...ca,warnings:[coastal,alert,alert,warning('Fog advisory','')]};
    const w = await run({family:'small',canada});
    const banner = w.children.at(-1);
    assert.deepEqual(banner.items,['exclamationmark.triangle.fill','Freezing Rain Warning','+2']);
    assert.equal(banner.backgroundColor.hex,hex);
    assert.equal(banner.children.find(c=>c.text).lineLimit,2);
    assert.ok(!w.items.includes('Rain expected now'));
    assert.ok(w.height <= 148,w.height);
  }
});

test('small cached reading still fits alongside a fresh alert when the temperature is unavailable', async () => {
  const store = {};
  await run({store});
  const w = await run({store,canada:{...ca,currentConditions:null},meteo:null});
  assert.ok(w.items.some(t=>t.startsWith('Offline · ')));
  assert.ok(w.items.includes('Coastal flooding statement'));
  assert.ok(w.height <= 148,w.height);
});

test('current feels like shares the temperature row without moving the condition or footer', async () => {
  for (const [temp,feels] of [[9,6.8],[0,0],[22,22],[-12,-20.4]]) {
    for (const warnings of [[],[warning('Freezing Rain Warning','orange'),coastal]]) {
      const canada = {...ca,warnings,currentConditions:{temperature:metric(temp),condition:{en:'Mostly Cloudy'}}};
      const meteo = {...om,current:{...om.current,time:now/1000,apparent_temperature:feels}};
      const w = await run({family:'small',canada,meteo});
      const temperatures = w.children[1];
      assert.ok(temperatures.horizontal);
      assert.deepEqual(temperatures.items,[temp+'°','Feels like',Math.round(feels)+'°']);
      assert.equal(w.children[2].text,'Mostly Cloudy');
      assert.ok(w.children.at(-1).items.includes(warnings.length ? '+1' : 'Rain expected now'));
      assert.ok(w.height <= 148,w.height);
    }
  }
});

test('missing, old, future and offline estimates leave the small reading uncluttered', async () => {
  const store = {};
  for (const [age,value] of [[0,null],[181,4],[-6,4],[0,'6']]) {
    const current = {...om.current,time:now/1000-age*60,apparent_temperature:value};
    const w = await run({meteo:{...om,current}});
    assert.equal(w.children[1].text,'7°');
    assert.ok(!w.items.includes('Feels like'));
  }
  const meteo = {...om,current:{...om.current,time:now/1000,apparent_temperature:4}};
  const fresh = await run({store,meteo,canada:null});
  assert.deepEqual(fresh.children[1].items,['9°','Feels like','4°']);
  const offline = await run({store,meteo:null,canada:null});
  assert.ok(!offline.items.includes('Feels like'));
  for (const family of ['medium','large']) {
    assert.ok((await run({family,meteo})).items.includes('Feels like'));
  }
});

for (const family of ['medium','large']) {
  const maxHeight = family === 'large' ? 300 : 148;
  const meteo = {...om,current:{...om.current,time:now/1000,apparent_temperature:-19.6}};
  const canada = {...ca,warnings:[],currentConditions:{...ca.currentConditions,
    temperature:metric(-12),wind:{speed:metric(28),gust:metric(60)},condition:{en:'Mostly Cloudy'}}};
  test(family + ' groups temperatures, keeps wind and uses the same sky as small', async () => {
    const small = await run({family:'small',canada,meteo});
    for (const [amount,snow,notice] of [[0,0,'wind'],[.2,0,'Rain in 8–23 min'],[.3,.1,'Snow in 8–23 min']]) {
      const w = await run({family,canada,meteo:{...meteo,minutely_15:{
        time:[now/1000+23*60],precipitation:[amount],snowfall:[snow]}}});
      assert.deepEqual(w.insets,family === 'large' ? [19,19,19,19] : [14,19,14,19]);
      assert.deepEqual(w.children[0].children[0].items,['Victoria','-12°','Feels like','-20°','Mostly Cloudy']);
      const right = w.children[0].children.at(-1);
      assert.ok(right.items.includes('PNG') && right.items.includes('H 8°   L 6°'));
      assert.equal(right.items.includes('wind'),amount > 0);
      assert.equal(w.items.filter(x=>x === '28 · Gust 60 km/h').length,1);
      assert.ok(w.items.includes(notice));
      assert.ok(w.items.some(x=>x.startsWith('ECCC · ')));
      assert.equal(w.items.includes('Forecast'),family === 'large');
      assert.equal(w.items.filter(x=>x === 'PNG').length, family === 'large' ? 5 : 1);
      assert.equal(JSON.stringify(w.backgroundGradient.colors),JSON.stringify(small.backgroundGradient.colors));
      assert.ok(w.height <= maxHeight,String(w.height));
    }
  });

  test(family + ' fits two-line alerts, multiple warnings and cached conditions', async () => {
    const store = {};
    const warnings = [coastal,warning('Wind Warning','yellow'),warning('Freezing Rain Warning','red')];
    const fresh = await run({family,store,canada:{...canada,warnings},meteo});
    const cached = await run({family,store,canada:{...ca,warnings,currentConditions:null},meteo:null});
    for (const w of [fresh,cached]) {
      const bar = w.children.find(child=>child.cornerRadius);
      assert.deepEqual(bar.items,['exclamationmark.triangle.fill','Freezing Rain Warning','+2']);
      assert.equal(bar.backgroundColor.hex,'#C51E37');
      assert.ok(w.items.includes('wind'));
      assert.ok(!w.items.includes('Rain expected now'));
      assert.ok(w.height <= maxHeight,String(w.height));
    }
    assert.ok(cached.items.some(t=>t.startsWith('Offline · ')));
    assert.ok(!cached.items.includes('Feels like') && !cached.items.includes('Forecast'));
    const missing = await run({family,canada:{...ca,warnings,currentConditions:null},meteo:null});
    assert.ok(missing.items.includes('Weather unavailable') && missing.items.includes('+2'));
  });

  test(family + ' preview works and Home Screen size overrides the preview', async () => {
    assert.equal((await run({preview:family})).preview,family);
    const w = await run({family,preview:'small',meteo});
    assert.ok(w.items.includes('H 8°   L 6°'));
    assert.equal(w.items.includes('Forecast'),family === 'large');
  });
}

test('ECCC named weeknight with a Tonight label stays out of the four-day outlook', async () => {
  const forecasts = ca.forecastGroup.forecasts.slice(1);
  forecasts[0] = {...forecasts[0],period:{value:{en:'Thursday night'},textForecastName:{en:'Tonight'}}};
  const canada = {...ca,forecastGroup:{forecasts}};
  const meteo = {...om,daily:{time:[now/1000],temperature_2m_max:[10],temperature_2m_min:[4]}};
  for (const family of ['medium','large']) {
    const w = await run({family,canada,meteo});
    assert.ok(w.items.includes('H 10°   L 6°'));
    assert.ok(!w.items.includes('Thu'));
    if (family === 'large') assert.deepEqual(w.items.filter(x=>/^(Fri|Sat|Sun|Mon)$/.test(x)),['Fri','Sat','Sun','Mon']);
  }
});
