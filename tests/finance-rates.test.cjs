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
  const direct=rates.parse({observations:[entry('2026-10-30','1.25','2')]},now);
  const inverse=rates.parse(['USD','GBP'].map((quote,i)=>({quote,base:'CAD',rate:[0.8,0.5][i],date:'2026-10-30'})),now);
  for(const rows of [direct,inverse]) {
    assert.equal(rates.history(rows,'CAD','USD')[0].value,0.8);
    assert.equal(rates.history(rows,'USD','CAD')[0].value,1.25);
    assert.equal(rates.history(rows,'GBP','USD')[0].value,1.6);
    assert.equal(rates.history(rows,'USD','GBP')[0].value,0.625);
  }
});

test('bad and missing observations cannot fabricate crosses or future prices',()=>{
  const rows=rates.parse({observations:[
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
  const result=await rates.refresh(original,async url=>{
    calls++;
    if(url.includes('frankfurter')) throw Error('offline');
    assert.match(url,/bankofcanada.ca\/valet/);
    return {ok:true,json:async()=>({observations})};
  });
  assert.equal(calls,2); assert.equal(result.rows.length,2);
  await assert.rejects(rates.refresh(result,async()=>({ok:true,json:async()=>[]})));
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
