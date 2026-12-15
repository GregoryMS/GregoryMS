const {test}=require('node:test');
const assert=require('node:assert/strict');
const radar=require('../assets/weather-norway-radar.js');
const prefix='radarnowcasting/yrwms-nordic.mos.pcappi-0-rr.noclass-clfilter-novpr-clcorr-block.nordiclcc-1000.';
const file=t=>prefix+t+'.nc';
const now=Date.parse('2026-12-16T00:03:00Z');

test('Norwegian radar uses only published reference times, including across midnight',()=>{
  const paths=['20261216T000500Z','20261216T000000Z','20261215T235500Z','20261215T235500Z','20261215T213000Z'].map(file);
  const {frames}=radar.framesFrom([...paths,null,'https://example.org/'+paths[1]],now);
  assert.equal(frames.length,2);
  assert.equal(frames[0].hd.time,'2026-12-15T23:55:00.000Z');
  assert.equal(frames[1].hd.time,'2026-12-16T00:00:00.000Z');
  assert.match(frames[1].hd.endpoint,/^https:\/\/thredds\.met\.no\/thredds\/wms\/radarnowcasting\//);
  assert.match(radar.legend(frames[1]),/layer=lwe_precipitation_rate/);
  assert.throws(()=>radar.framesFrom(paths,now+3600000),/delayed/);
  assert.throws(()=>radar.framesFrom([],now),/delayed/);
});
test('WMS explicitly selects the analysed frame instead of the default forecast',t=>{
  t.after(()=>{delete globalThis.L;});
  globalThis.L={tileLayer:{wms:(url,settings)=>({url,settings})}};
  const {frames}=radar.framesFrom([file('20261216T000000Z')],now);
  const {settings}=radar.createLayer(frames[0]);
  assert.equal(settings.time,frames[0].hd.time);
  assert.equal(settings.layers,'lwe_precipitation_rate');
  assert.equal(settings.belowmincolor,'transparent');
  assert.equal(settings.transparent,true);
});
