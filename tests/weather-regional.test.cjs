const {test}=require('node:test');
const assert=require('node:assert/strict');
const regional=require('../assets/weather-regional.js');

test('Norwegian forecasts group by Oslo date and convert wind to km/h',()=>{
  const now=Date.parse('2026-12-15T23:00Z');
  const properties={meta:{updated_at:new Date(now).toISOString()},timeseries:Array.from({length:168},(_,i)=>({
    time:new Date(now+i*3600000).toISOString(),
    data:{instant:{details:{air_temperature:i%24,wind_speed:5,relative_humidity:80}},
      next_1_hours:{summary:{symbol_code:'lightsnow_night'},details:{probability_of_precipitation:75}}}
  }))};
  const model=regional.daily(properties,now);
  assert.equal(model.days.length,7);
  assert.equal(model.days[0].date,'2026-12-16');
  assert.equal(model.days[0].high,23);
  assert.equal(model.current.is_day,0);
  assert.equal(model.current.wind_speed_10m,18);
  const hours=regional.hourly(properties,now,timestamp=>({timestamp})).hours;
  assert.equal(hours.length,24);
  assert.equal(hours[0].description,'Light snow');
  assert.equal(hours[0].chance,75);
});
test('five-minute rates are converted to interval amounts only with radar coverage',()=>{
  const data={meta:{radar_coverage:'ok'},timeseries:[{time:'2026-12-15T12:00Z',data:{instant:{details:{precipitation_rate:6}}}}]};
  const series=regional.nowcast(data);
  assert.equal(series.time[0],Date.parse('2026-12-15T12:05Z')/1000);
  assert.equal(series.precipitation[0],.5);
  data.meta.radar_coverage='no coverage';
  assert.throws(()=>regional.nowcast(data));
});
test('UK requests prefer the Met Office and fall back on service failure',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url);
    return {ok:calls.length>1,json:async()=>({ok:true})};
  });
  const result=await regional.preferred({country:'GB'},'forecast?lat=51',new AbortController().signal,x=>x);
  assert.deepEqual(calls,['forecast?lat=51&models=ukmo_seamless','forecast?lat=51']);
  assert.equal(result.source,'Open-Meteo');
});
