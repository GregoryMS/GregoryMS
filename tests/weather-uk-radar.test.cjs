const {test}=require('node:test');
const assert=require('node:assert/strict');
const {framesFrom,project,lookup}=require('../assets/weather-uk-radar.js');
test('UK composite frames cross midnight and reject missing, stale or unrelated files',()=>{
  const now=Date.parse('2026-12-16T00:14Z');
  const key=stamp=>'radar/2026/12/'+stamp.slice(6,8)+'/'+stamp+'_ODIM_ng_radar_rainrate_composite_1km_UK.h5';
  const files=['202612152345','202612152330','202612160000','202612160015','202612152345'].map(key);
  const {frames}=framesFrom([...files,'index.html','https://example.org/'+files[0]],now);
  assert.equal(frames.length,3);
  assert.equal(frames.at(-1).time,Date.parse('2026-12-16T00:00Z')/1000);
  assert.throws(()=>framesFrom(files,now+3600000));
  assert.throws(()=>framesFrom([],now));
});
test('Airy grid aligns the Met Office northwest corner, London and Web Mercator tiles',()=>{
  const [x,y]=project(62.92071696,-17.97393222);
  assert.ok(Math.abs(x)<.02 && Math.abs(y)<.02);
  const [col,row]=project(51.5085,-.1257);
  assert.ok(Math.abs(col-935.058)<.001 && Math.abs(row-1369.44)<.001);
  const grid=lookup({x:127,y:85,z:8});
  const index=grid[128*256+128];
  const lat=Math.atan(Math.sinh(Math.PI*(1-2*(85+128.5/256)/256)))*180/Math.PI;
  const [u,v]=project(lat,(127+128.5/256)*360/256-180);
  assert.equal(index,Math.floor(v)*1725+Math.floor(u));
});
