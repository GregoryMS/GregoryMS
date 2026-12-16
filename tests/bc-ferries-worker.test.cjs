const test = require('node:test');
const assert = require('node:assert/strict');
test('Ferry supplements enforce date, freshness and route coverage', async () => {
  const { daily } = await import('../workers/bc-ferries/worker.mjs');
  const serviceDate = '2026-12-16', observedAt = serviceDate + 'T12:00Z';
  const sailing = {serviceDate, time:'11:30 pm', arrivalDate:'2026-12-17', arrivalTime:'1:00 AM'};
  const route = {routeCode:'TSANAN', dataStatus:'available', serviceDate, observedAt, sailings:[sailing]};
  const read = (patch, at = observedAt) => daily({meta:{stale:false}, routes:[{...route,...patch}]}, Date.parse(at)).routes;
  assert.equal(read({})['TSA-NAN'].rows[0].arrival, 90000);
  for (const patch of [{serviceDate:'2026-12-15'}, {routeCode:'ZZZABC'}, {dataStatus:'unavailable'},
    {sailings:[sailing, {...sailing,time:'24:60'}]}, {observedAt:'invalid'}]) assert.deepEqual(read(patch), {});
  assert.deepEqual(read({}, serviceDate+'T20:00Z'), {});
  assert.throws(()=>daily({meta:{stale:true},routes:[route]}));
});
test('Ferry Worker accepts only specific source paths and caches valid responses', async () => {
  const worker = (await import('../workers/bc-ferries/worker.mjs')).default;
  const saved = {fetch:global.fetch, caches:global.caches};
  const cache = new Map();
  try {
    global.caches = {default:{match: async k=>cache.get(k.url)?.clone(), put:async(k,v)=>cache.set(k.url,v)}};
    global.fetch = async url => new Response(url.endsWith('TSA-NAN') ? 'data-schedule-day' : 'blocked');
    const get = path=>worker.fetch(new Request('https://example.org'+path),{}, {waitUntil(){}});
    assert.equal((await get('/seasonal/ABC-DEF')).status,404);
    assert.equal((await get('/seasonal/BEC-PBB')).status,503);
    assert.equal(cache.size,0);
    assert.equal((await get('/seasonal/TSA-NAN')).status,200);
    global.fetch = async()=>{throw Error('offline')};
    assert.equal((await get('/seasonal/TSA-NAN')).status,200);
    assert.equal((await get('/timetable')).status,503);
  } finally {Object.assign(global,saved)}
});