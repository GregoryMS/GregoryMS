const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.join(__dirname,'..');
const context=vm.createContext({AbortController,setTimeout,clearTimeout});
for(const name of ['finance-core','finance-rates']) vm.runInContext(fs.readFileSync(path.join(root,'assets',name+'.js'),'utf8'),context);
const rates=context.GregleRates;
const now=Date.UTC(2026,10,3);
const entry=(date,USD,GBP)=>({d:date,FXUSDCAD:{v:USD},FXGBPCAD:{v:GBP}});

test('CAD per foreign unit and foreign units per CAD have opposite orientations',()=>{
  const direct=rates.feeds.BOC.parse({observations:[entry('2026-10-30','1.25','2')]},now);
  const inverse=rates.feeds.BOC.parse(['USD','GBP'].map((quote,i)=>({quote,base:'CAD',rate:[0.8,0.5][i],date:'2026-10-30'})),now);
  for(const rows of [direct,inverse]) {
    assert.equal(rates.history(rows,'CAD','USD')[0].value,0.8);
    assert.equal(rates.history(rows,'USD','CAD')[0].value,1.25);
    assert.equal(rates.history(rows,'GBP','USD')[0].value,1.6);
    assert.equal(rates.history(rows,'USD','GBP')[0].value,0.625);
  }
});

test('bad and missing observations cannot fabricate crosses or future prices',()=>{
  const rows=rates.feeds.BOC.parse({observations:[
    entry('2026-10-26',1.2,0),entry('2026-10-28',null,1.7),entry('2026-10-30','oops',-1),
    entry('2026-11-10',1,2),entry('2026-02-31',1,2),entry('2026-10-23',1.3,2.1)
  ]},now);
  assert.equal(rows.length,3);
  assert.equal(rates.history(rows,'USD','GBP').length,1);
  assert.equal(rates.history(rows,'USD','GBP')[0].date,'2026-10-23');
  for(const code of ['NASDAQ:AAPL','FX_IDC:USDUSD','FX_IDC:XXXCAD','FX_IDC:CADGBP!']) assert.equal(rates.pair(code),null);
});

test('month end includes the last day of shorter months',()=>{
  const points=['2024-02-28','2024-02-29','2024-03-31'].map(date=>({date}));
  assert.equal(rates.lastMonths(points,1).length,2);
});

test('failed primary source retries Valet and a failed refresh preserves the saved table',async()=>{
  const original={rows:[],time:0};
  const dates=[3,2].map(days=>new Date(Date.now()-days*86400000).toISOString().slice(0,10));
  const observations=dates.map(d=>({d,...Object.fromEntries(context.GregleFinance.currencies.map(([c])=>['FX'+c+'CAD',{v:'1.5'}]))}));
  let calls=0;
  const result=await rates.feeds.BOC.refresh(original,async url=>{
    calls++;
    if(url.includes('frankfurter')) throw Error('offline');
    assert.match(url,/bankofcanada.ca\/valet/);
    return {ok:true,json:async()=>({observations})};
  });
  assert.equal(calls,2); assert.equal(result.rows.length,2);
  await assert.rejects(rates.feeds.BOC.refresh(result,async()=>({ok:true,json:async()=>[]})));
  assert.equal(result.rows.at(-1).date,dates[1]);
});

test('offline shell matches the deployed Finance resources and excludes market data',async()=>{
  const handlers={};
  const sw={location:{origin:'https://finance.gregle.uk'},addEventListener:(name,fn)=>handlers[name]=fn};
  const saved=new Response('cached');
  const cache={match:async key=>key==='/'?saved:undefined};
  const ctx=vm.createContext({self:sw,URL,caches:{open:async()=>cache},fetch:async()=>{throw Error('offline');}});
  vm.runInContext(fs.readFileSync(path.join(root,'finance-sw.js'),'utf8'),ctx);
  const files=vm.runInContext('FILES',ctx);
  const html=fs.readFileSync(path.join(root,'finance.html'),'utf8');
  for(const [,file] of html.matchAll(/(?:href|src)="(assets\/[^"]+\.(?:css|js|woff)[^"]*)"/g)) assert.ok(files.includes('/'+file),file);
  let response;
  const simulate=(url,mode)=>handlers.fetch({request:{method:'GET',url,mode},respondWith:r=>response=r});
  simulate('https://api.frankfurter.dev/v2/rates','cors'); assert.equal(response,undefined);
  simulate('https://finance.gregle.uk/?symbol=USD%2FCAD','navigate'); assert.equal(await response,saved);
});

test('European crosses use a single ECB publication and preserve CAD pairs',()=>{
  const rows=rates.feeds.ECB.parse([
    {date:'2026-11-02',base:'EUR',quote:'NOK',rate:12},
    {date:'2026-11-02',base:'EUR',quote:'SEK',rate:10},
    {date:'2026-11-03',base:'EUR',quote:'NOK',rate:11},
    {date:'2026-11-03',base:'CAD',quote:'SEK',rate:8}
  ],now);
  assert.equal(rates.history(rows,'EUR','NOK').at(-1).value,11);
  assert.equal(rates.history(rows,'SEK','NOK').length,1);
  assert.ok(Math.abs(rates.history(rows,'SEK','NOK')[0].value-1.2)<1e-10);
  for(const code of ['DKK','ISK','PLN','CZK','HUF','RON']) {
    assert.equal(rates.source('CAD',code),'ECB');
    assert.equal(rates.source(code,'USD'),'ECB');
  }
  for(const code of ['EUR','GBP','NOK','SEK']) {
    assert.equal(rates.source('CAD',code),'BOC');
    assert.equal(rates.source('CHF',code),'ECB');
  }
});

test('every European card can be found by its symbol or company name',()=>{
  const {search,europeanMarkets,normalizeSymbol}=context.GregleFinance;
  for(const symbol of Object.values(europeanMarkets).flat()) {
    const item=search(symbol)[0];
    assert.equal(normalizeSymbol(symbol),symbol);
    assert.notEqual(item.name,symbol);
    assert.ok(search(item.name).some(match=>match.symbol===symbol),symbol);
  }
  assert.match(search('zloty')[0].description,/Polish/);
  assert.equal(search('Rolls Royce')[0].name,'Rolls-Royce');
});

test('ECB refresh recovers from a temporary failure with the compact euro series',async()=>{
  const dates=[3,2].map(days=>new Date(Date.now()-days*86400000).toISOString().slice(0,10));
  const row=Object.fromEntries(context.GregleFinance.currencies.filter(([c])=>c!=='EUR').map(([c])=>[c,c==='DKK'?7.5:1.5]));
  const result=await rates.feeds.ECB.refresh({rows:[],time:0},async url=>{
    if(url.includes('/v2/')) return {ok:false};
    assert.match(url,/\/v1\/.*symbols=/);
    return {ok:true,json:async()=>({base:'EUR',rates:Object.fromEntries(dates.map(date=>[date,row]))})};
  });
  assert.equal(result.rows.length,2);
  assert.equal(rates.history(result.rows,'EUR','DKK')[0].value,7.5);
  assert.equal(rates.history(result.rows,'CAD','DKK')[1].value,5);
});
