// Run with Node 20+ to exercise the actual WebAssembly build.
const fs = require('node:fs'), assert = require('node:assert/strict');
global.document = {currentScript:{src:'http://localhost/cadet.js'}};
global.window = global;
global.location = {href:'http://localhost/'};
const Cadet = require('../../pinball/cadet.js');
(async () => {
  let sampleCount=0, effects=0;
  const g = await Cadet({
    wasmBinary:fs.readFileSync(require.resolve('../../pinball/cadet.wasm')),
    addSample:()=>++sampleCount,
    playSample:()=>effects++
  });
  assert.equal(g._boot(),365);
  assert(sampleCount>=40);
  function wait(n){for(let i=0;i<n;i++)g._step()}
  for(let i=0;i<35;i++){
    g._start_game();
    assert.equal(g._status(0),0);
    assert.equal(g._status(1),1);
    assert.equal(g._status(2),0);
    wait(i);
    g._input(2,1);wait(7);g._launch();g._input(2,0);wait(80);
    assert(g._status(5)<0,'Ball should leave the plunger at tick '+i);
  }
  g._start_game();
  g._input(0,1);g._input(1,1);wait(20);
  g._input(0,0);g._input(1,0);
  g._input(2,1);wait(160);assert(g._status(3)>30);
  g._input(2,0);wait(80);assert(g._status(5)<0);
  assert(effects>30);
  console.log('Passed launches, variable power, score reset and sound events');
})().catch(e=>{console.error(e);process.exitCode=1});
