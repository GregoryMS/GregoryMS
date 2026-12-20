const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const stations=require('../assets/weather-stations-ca.json');
const core=require('../assets/weather-core.js');
const worker=import('../workers/canadian-weather/worker.mjs');
const request=path=>new Request('https://example.org'+path);
const midnight=Date.parse('2026-12-21T00:01:00Z');
const script=readFileSync(require.resolve('../assets/weather-canada.js'),'utf8');
function client(fetch){
  const win={fetch,AbortSignal,setTimeout,clearTimeout,GregleWeather:core};
  runInNewContext(script,win);
  return win.GregleCanada;
}

test('Datamart uses the newest matching English file across UTC midnight',async()=>{
  const {handle}=await worker;
  const file='20261220T235511.001Z_MSC_CitypageWeather_s0000735_en.xml';
  const entries=[file,file.replace('235511','230011'),file.replace('en.xml','fr.xml'),file.replace('0735','0775')];
  const calls=[];
  const xml='<siteData><name code="s0000735">Victoria Harbour</name></siteData>';
  const fetcher=async url=>{
    calls.push(url);
    if(url.endsWith('/00/'))return new Response('',{status:404});
    if(url.endsWith('/23/'))return new Response(entries.map(name=>'<a href="'+name+'">').join(''));
    return new Response(xml);
  };
  const result=await handle(request('/city/BC/s0000735'),{now:midnight,fetcher});
  assert.equal(await result.text(),xml);
  assert.equal(calls.at(-1),'https://dd.weather.gc.ca/20261220/WXO-DD/citypage_weather/BC/23/'+file);
  assert.equal(result.headers.get('Access-Control-Allow-Origin'),'*');
});

test('unknown routes, station mismatches and missing observations cannot return data',async()=>{
  const {handle}=await worker;
  let calls=0;
  const fetcher=async url=>{
    calls++;
    if(url.endsWith('.xml')) return new Response('<siteData><name code="s0000775"/></siteData>');
    return new Response('href="20261221T000001.001Z_MSC_CitypageWeather_s0000735_en.xml"');
  };
  const get=async path=>(await handle(request(path),{now:midnight,fetcher})).status;
  assert.equal(await get('/city/XX/s0000735'),404);
  assert.equal(await get('/city/BC/s0000735?url=example'),404);
  assert.equal(calls,0);
  assert.equal(await get('/city/BC/s0000735'),503);
  assert.equal(await get('/aqhi/pyr/JBOBQ'),503);
});

test('the backup directory supports nearest-station searches and preserves Victoria Harbour',async()=>{
  const ca=client(async()=>Response.json(stations));
  const directory=await ca.directory();
  assert.ok(directory.features.length>800);
  assert.equal(core.nearestStation(directory,{latitude:49.153,longitude:-125.907}).id,'bc-17');
  assert.equal(stations['bc-75'][4],'s0000735');
  assert.equal(stations['bc-85'][4],'s0000775');
  assert.equal(stations['bc-74'][4],'s0000141');
  assert.equal(stations['bc-59'][4],null);
});

test('fast primary avoids a backup, failure and delay trigger it and cancellation stops it',async()=>{
  const ca=client();
  let calls=0;
  const backup=async()=>{calls++;return 'backup';};
  const signal=new AbortController().signal;
  assert.equal(await ca.preferred(async()=>1,backup,signal),1);
  assert.equal(calls,0);
  assert.equal(await ca.preferred(async()=>{throw Error('503');},backup,signal),'backup');
  const slow=()=>new Promise(()=>{});
  assert.equal(await ca.preferred(slow,backup,signal,1),'backup');
  const controller=new AbortController();
  const attempt=ca.preferred(slow,backup,controller.signal,1);
  controller.abort();
  await assert.rejects(attempt,{name:'AbortError'});
  assert.equal(calls,2);
});

test('alert and daily consumers share a request but can cancel independently',async()=>{
  const ca=client();
  let calls=0;
  const load=async()=>{calls++;return {warnings:[],forecast:7};};
  const controller=new AbortController();
  const forecast=ca.station('bc-75',controller.signal,load,x=>x.forecast);
  const alerts=ca.station('bc-75',new AbortController().signal,load,x=>x.warnings);
  controller.abort();
  await assert.rejects(forecast,{name:'AbortError'});
  assert.deepEqual(await alerts,[]);
  assert.equal(calls,1);
});
