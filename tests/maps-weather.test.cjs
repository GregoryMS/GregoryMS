const {test}=require('node:test'),assert=require('node:assert/strict');
const data=require('../assets/maps-weather-core.js'),tides=require('../assets/tide-core.js');
const city={id:1,name:'Victoria',country:'CA',region:'British Columbia',latitude:48.4359,longitude:-123.3516,timezone:'America/Vancouver'};
const model=(dates=['2026-11-16','2026-11-17'])=>({timezone:'America/Vancouver',current:{time:'2026-11-16T16:30',temperature_2m:0,weather_code:3,is_day:1,relative_humidity_2m:80,wind_speed_10m:0},daily:{time:dates,weather_code:[0,61],temperature_2m_max:[12,9],temperature_2m_min:[7,4],precipitation_probability_max:[10,85]}});
function period(name,high,low){return {period:{value:{en:name}},abbreviatedForecast:{textSummary:{en:name+' showers'}},temperatures:{temperature:[...(high===undefined?[]:[{class:{en:'high'},value:{en:high}}]),...(low===undefined?[]:[{class:{en:'low'},value:{en:low}}])]}};}
function canada(now){return {properties:{currentConditions:{timestamp:{en:new Date(now-600000).toISOString()},temperature:{value:{en:8}},condition:{en:'Rain'},wind:{speed:{value:{en:6}}},relativeHumidity:{value:{en:80}}},forecastGroup:{timestamp:{en:'2026-11-16T21:00:00Z'},forecasts:[period('Monday',11),period('Monday night',undefined,7),period('Tuesday',9),period('Tuesday night',undefined,4),period('Wednesday',10),period('Wednesday night',undefined,3)]}}};}
test('nearest indexed city uses great-circle distance across the dateline and validates records',()=>{
 const point={latitude:0,longitude:179.9},a=data.cityCandidate([1,'East',0,-179.9,'FJ','Eastern','Pacific/Fiji'],point),b=data.cityCandidate([2,'West',0,179,'FJ','Western','Pacific/Fiji'],point);
 assert(a.distance<b.distance);assert.equal(data.cityCandidate([2,'West',0,179,'FJ','Western','Pacific/Fiji'],point,a.distance),null);
 for(const row of [[1,'bad',95,0,'CA','','UTC'],[1,'',48,0,'CA','','UTC'],[1,'bad',48,0,'javascript:evil','','UTC']])assert.equal(data.cityCandidate(row,point),null);
});
test('the Weather link round-trips the forecast city rather than the clicked map point',()=>{
 const url=data.link(city);assert.equal(new URL(url).origin,'https://weather.gregle.uk');const result=tides.locationFromURL(url);assert.equal(result.name,city.name);assert.equal(result.latitude,city.latitude);assert.equal(result.longitude,city.longitude);assert.equal(result.timezone,city.timezone);assert.equal(result.country,'CA');
 const hostile=data.link({...city,name:'<script>&"'});assert.equal(new URL(hostile).searchParams.get('name'),'<script>&"');assert.throws(()=>data.link({...city,latitude:Infinity}));
});
test('model weather selects tomorrow in the city timezone and preserves zero readings',()=>{
 const result=data.model(model(),city,Date.parse('2026-11-17T01:30:00Z'));
 assert.equal(result.today.date,'2026-11-16');assert.equal(result.today.high,12);assert.equal(result.today.rain,10);
 assert.equal(result.tomorrow.date,'2026-11-17');assert.equal(result.tomorrow.high,9);assert.equal(result.tomorrow.low,4);assert.equal(result.tomorrow.rain,85);assert.equal(result.current.temperature,0);assert.equal(result.current.wind,0);assert.equal(result.source,'Open-Meteo');
 assert.equal(data.dayKey(Date.parse('2026-11-16T13:00:00Z'),'Pacific/Auckland'),'2026-11-17');assert.equal(data.shift('2026-12-31',1),'2027-01-01');
});
test('missing tomorrow and incomplete temperatures are not substituted with today',()=>{
 assert.throws(()=>data.model(model(['2026-11-15','2026-11-16']),city,Date.parse('2026-11-17T01:30:00Z')),/unavailable/);
 const bad=model();bad.current.temperature_2m=null;assert.throws(()=>data.model(bad,city,Date.parse('2026-11-17T01:30:00Z')),/unavailable/);
});
test('Canadian weather combines tomorrow daytime high and the following night low',()=>{
 const now=Date.parse('2026-11-17T01:30:00Z'),result=data.canadian(canada(now),city,now);
 assert.equal(result.today.high,11);assert.equal(result.today.low,7);
 assert.equal(result.source,'Environment Canada');assert.equal(result.tomorrow.date,'2026-11-17');assert.equal(result.tomorrow.high,9);assert.equal(result.tomorrow.low,4);assert.equal(result.current.temperature,8);
});

test('a Canadian evening forecast shows tonight without inventing a daytime high',()=>{
 const now=Date.parse('2026-11-17T01:30:00Z'),source=canada(now);
 source.properties.forecastGroup.forecasts.splice(0,2,period('Tonight',undefined,7));
 const {today}=data.canadian(source,city,now);
 assert.equal(today.night,true);assert.equal(today.high,null);assert.equal(today.low,7);
});

test('Canadian warnings apply to the exact map point and retain the official timing and severity',()=>{
 const point={lat:48.4284,lng:-123.3656},now=Date.parse('2026-12-08T18:00:00Z');
 const iso=ms=>new Date(ms).toISOString();
 const box=(w,s,e,n)=>[[w,s],[e,s],[e,n],[w,n],[w,s]];
 const outer=box(-124,48,-123,49),hole=box(-123.4,48.4,-123.3,48.5),away=box(-126,44,-125,45);
 const base={alert_type:'warning',display_status:'visible',status_en:'issued',alert_name_en:'wind warning',risk_colour_en:'yellow',alert_text_en:'<b>Official text</b>',feature_name_en:'Greater Victoria',
  publication_datetime:iso(now-1800000),validity_datetime:iso(now+3600000),event_end_datetime:iso(now+7200000),expiration_datetime:iso(now+10800000)};
 const polygon=(id,properties={},coordinates=[outer])=>({id,properties:{...base,...properties},geometry:{type:'Polygon',coordinates}});
 const features=[polygon('1_fea1',{},[outer,hole]),polygon('2_fea1',{status_en:'ended'}),polygon('3_fea1',{status_en:'changed_from'}),polygon('4_fea1',{alert_type:'watch'}),
  polygon('5_fea1',{display_status:'hidden'}),polygon('6_fea1',{validity_datetime:iso(now-1800000),event_end_datetime:iso(now-1000)}),polygon('7_fea1',{},[away]),
  {...polygon('8_fea1',{risk_colour_en:'red'}),geometry:{type:'MultiPolygon',coordinates:[[away],[outer]]}},polygon('8_fea2',{risk_colour_en:'red'}),polygon('9_fea1')];
 const feed={type:'FeatureCollection',timeStamp:iso(now),numberMatched:features.length,features};
 const warnings=data.canadianWarnings(feed,point,now);
 assert.deepEqual(warnings.map(warning=>warning.colour),['red','yellow']);
 assert.equal(warnings[0].title,'Wind warning');assert.equal(warnings[0].text,'<b>Official text</b>');
 assert.equal(warnings[0].starts,now+3600000);assert.equal(warnings[0].expires,now+7200000);
 assert.equal(new URL(warnings[0].url).searchParams.get('coords'),'48.4284,-123.3656');
 assert.equal(new URL(data.canadianWarningURL(point)).searchParams.get('bbox'),'-123.3656,48.4284,-123.3656,48.4284');
 assert.equal(data.warningRegion(point),'CA');assert.equal(data.warningRegion({lat:51.5,lng:-0.12}),'GB');assert.equal(data.warningRegion({lat:35.6,lng:139.7}),null);
 assert.throws(()=>data.canadianWarnings({...feed,numberMatched:100},point,now),/unavailable/);
 assert.throws(()=>data.canadianWarnings(feed,point,now+11*60000),/unavailable/);
});
test('Canadian period names remain anchored to issuance across local midnight',()=>{
 const now=Date.parse('2026-11-17T09:00:00Z'),source=canada(now);source.properties.forecastGroup.forecasts.unshift(period('Tomorrow',20));
 const result=data.canadian(source,city,now);assert.equal(result.tomorrow.date,'2026-11-18');assert.equal(result.tomorrow.high,10);assert.equal(result.tomorrow.low,3);
});
test('old Canadian observations and missing next-day forecasts trigger fallback',()=>{
 const now=Date.parse('2026-11-17T01:30:00Z'),source=canada(now);source.properties.currentConditions.timestamp.en='2026-11-16T01:00:00Z';assert.throws(()=>data.canadian(source,city,now),/out of date/);
 const missing=canada(now);missing.properties.forecastGroup.forecasts=[];assert.throws(()=>data.canadian(missing,city,now),/unavailable/);
});
