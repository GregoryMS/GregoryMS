import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('the extension refreshes its icon on worker start, installation and browser startup with a packaged fallback',async()=>{
 const base=new URL('../../../clipper/chromium/',import.meta.url),calls=[],listeners={};
 const context=vm.createContext({console,OffscreenCanvas:class{constructor(){throw new Error('Canvas unavailable');}},chrome:{
  action:{setIcon:async value=>{calls.push(value);}},
  runtime:{onInstalled:{addListener:fn=>{listeners.install=fn;}},onStartup:{addListener:fn=>{listeners.startup=fn;}},onMessage:{addListener:()=>{}}},
  tabs:{onRemoved:{addListener:()=>{}}}
 }});
 context.importScripts=name=>{assert.equal(name,'toolbar-icon.js');vm.runInContext(readFileSync(new URL(name,base),'utf8'),context);};
 vm.runInContext(readFileSync(new URL('background.js',base),'utf8'),context);
 await new Promise(resolve=>setImmediate(resolve));assert.equal(calls.length,1);
 listeners.install();listeners.startup();await new Promise(resolve=>setImmediate(resolve));assert.equal(calls.length,3);
 for(const [size,path] of Object.entries(calls[0].path)){
  const png=readFileSync(new URL(path,base));assert.equal(png.readUInt32BE(16),Number(size));assert.equal(png.readUInt32BE(20),Number(size));
 }
});
