const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const assets=path.join(__dirname,'../assets');
function job(data){
  const c=vm.createContext({});
  c.self=c;c.postMessage=result=>c.result=result;
  c.importScripts=file=>vm.runInContext(fs.readFileSync(path.join(assets,file.split('?')[0]),'utf8'),c,{timeout:10000});
  c.importScripts('calc-studio-worker.js');
  c.onmessage({data});return c.result;
}
function run(op,expr,variable='x',options={}){
  const result=job({op,expr,variable,...options});
  assert.ifError(result.error);return result.text;
}
const method=(op,expr,a,b)=>run(op,expr,'x',{methods:true,a,b});
test('decimal precision, worksheet variables and functions',()=>{
  assert.match(run('precision','1/3','x',{digits:200}),/0\.3{200}$/);
  assert.match(run('sheet','r=3\nf(x)=x^2\nf(r)\nans+1'),/ans\+1 = 10/);
  assert.ok(job({op:'precision',expr:'evaluate("1")'}).error);
});
test('formula rearrangement, LaTeX and partial derivatives',()=>{
  assert.match(run('rearrange','E=m*c^2','m',{values:'E=18,c=3'}),/m = 2$/);
  assert.equal(run('latex','\\frac{1}{2}'),'1/2');
  assert.equal(run('curl','-y;x;0','x,y,z'),'[ 0 ,  0 ,  2 ]');
  assert.equal(run('partial','x^2*y','x,x,y'),'2');
  assert.match(method('derivation','sin(x^2)*x'),/Product rule/);
});
test('sphere, plane and Schwarzschild invariants',()=>{
  assert.match(run('ricci','1;sin(x)^2','x,y'),/R = 2$/);
  assert.match(run('ricci','1;r^2','r,t'),/R = 0$/);
  const field='-(1-2*M/r);1/(1-2*M/r);r^2;r^2*sin(u)^2';
  assert.match(run('ricci',field,'t,r,u,v'),/R = 0$/);
  assert.equal(run('kretschmann',field,'t,r,u,v'),'K = 48*M^2*r^-6');
  assert.ok(job({op:'ricci',expr:'0;1',variable:'x,y'}).error);
});
test('calculus, series and numerical initial values',()=>{
  assert.match(method('series','exp(x)/x^2','0,3,2'),/a\[-2\] = 1/);
  assert.match(method('box','x*y*z','0,1;0,1;0,1'),/0\.125/);
  assert.match(method('improper','exp(-x)','0,inf'),/0\.999999/);
  assert.match(method('second','-y','0,1,0','pi'),/≈ -1/);
  assert.match(method('coupled','z;-y','0,1,0','pi/2'),/≈ -1$/);
});
test('physics and spectral methods',()=>{
  assert.match(method('wave','sin(x)','0,pi'),/0\.797884/);
  assert.match(method('braket','[1,i]','[1,-i]'),/= 0/);
  assert.match(method('lorentz','0.8,1,0,1'),/1\.666666/);
  assert.match(method('orbit','5.9722e24,7000000,0.01'),/5828\.5/);
  assert.match(method('uncertainty','x*y','2,3','0.1,0.2'),/± 0\.5/);
  assert.match(method('fft','1,0,-1,0','4'),/1 Hz · 2   amplitude 1/);
  assert.match(method('eigen','2,1;1,2'),/Eigenvalues \[1, 3\]/);
});
