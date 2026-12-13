const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const root=path.join(__dirname,'../assets');
let result;
const sandbox={postMessage:value=>result=value};
sandbox.self=sandbox;
sandbox.importScripts=file=>sandbox[file.includes('math-')?'math':'nerdamer']=require(path.join(root,file));
vm.compileFunction(fs.readFileSync(path.join(root,'calc-lab-worker.js'),'utf8'),['self','importScripts','math','nerdamer'])(sandbox,sandbox.importScripts,require('../assets/calc-libs/math-15.3.0.js'),require('../assets/calc-libs/algebra-2.1.0.js'));
const run=(mode,expr,a,b)=>{sandbox.onmessage({data:{mode,expr,a,b}});return result;};
const near=(value,target)=>assert(Math.abs(value-target)<1e-7,String(value));
test('symbolic maths and real and complex roots',()=>{
  assert.match(run('exact','sqrt(3)/2').tex,/sqrt/);
  assert.equal(run('diff','x^3').text,'3*x^2');
  assert.equal(run('limit','sin(x)/x','0').text,'1');
  assert.match(run('integrate','sin(x)').text,/cos.*C/);
  assert.match(run('solve','x^2+1=0').text,/-i/);
  assert.match(run('solve','x^4-1=0').text,/-1/);
  assert.match(run('solve','x+y=5;x-y=1').text,/x = 3, y = 2/);
});
test('numerical calculus rejects discontinuities and handles reversed bounds',()=>{
  near(run('area','sin(x)','pi','0').value,-2);
  near(run('slope','x^3','2').value,12);
  near(run('ode','y','0,1','1').value,Math.E);
  assert.ok(run('slope','abs(x)','0').error);
  assert.ok(run('area','1/x','-1','1').error);
});
test('advanced expressions and unit dimensions',()=>{
  assert.equal(run('matrix','det([1,2;3,4])').value,-2);
  assert.equal(run('matrix','dot([1,2],[3,4])').value,11);
  assert.match(run('complex','exp(i*pi)').text,/^-1/);
  assert.match(run('polar','2','pi/2').text,/2i/);
  assert.match(run('stats','2,3,4').text,/Mean = 3/);
  near(run('binomial','10','0.5','3').value,0.1171875);
  assert.match(run('units','5 km / (20 min) to m/s').text,/4.166/);
  assert.ok(run('units','1 kg + 1 m').error);
});
test('rejects assignments, unsupported functions and unbounded ranges',()=>{
  for(const expr of ['x=2','zeros(1000000)','1:1000000','evaluate("x")','import(1)'])assert.ok(run('matrix',expr).error);
});
