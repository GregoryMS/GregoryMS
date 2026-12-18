const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname,'../assets/calc-haptics.js'),'utf8');

function setup({ios=true,switchSupport=true,vibrate=false,standalone=false} = {}) {
  function make(tag) {
    return {
      tag,style:{},children:[],attributes:{},
      setAttribute(k,v) {this.attributes[k]=v;},
      append(child) {this.children.push(child);},
      querySelector(selector) {return this.children.find(c => '.'+c.className===selector);}
    };
  }
  const buttons = [make('button'),make('button')];
  const controls = {querySelectorAll(selector) {assert.equal(selector,'button');return buttons;}};
  const document = {
    createElement(tag) {const e=make(tag);if(tag==='input'&&switchSupport)e.switch=false;return e;},
    getElementById(id) {assert.equal(id,'scientificControls');return controls;}
  };
  const navigator = {standalone,userAgent:ios?'iPhone':'Android',platform:ios?'iPhone':'Linux',maxTouchPoints:5};
  if(vibrate)navigator.vibrate=()=>true;
  let sync;
  class MutationObserver {
    constructor(callback) {sync=callback;}
    observe(element,options) {
      assert.equal(element,controls);
      assert(options.childList && options.subtree);
    }
  }
  vm.runInNewContext(source,{navigator,document,MutationObserver});
  return {buttons,sync,make};
}
test('each iOS key receives a direct tap on one transparent native switch',() => {
  for(const {buttons} of [setup(),setup({ios:false,standalone:true})]) {
    for(const b of buttons) {
      assert.equal(b.children.length,1);
      const pulse=b.children[0];
      assert.equal(pulse.tag,'input');
      assert.equal(pulse.type,'checkbox');assert('switch' in pulse.attributes);
      assert.equal(pulse.attributes['aria-hidden'],'true');assert.equal(pulse.tabIndex,-1);
      assert.equal(pulse.style.opacity,'0');
      assert.equal(pulse.style.width,'100%');assert.equal(pulse.style.height,'100%');
      assert.notEqual(pulse.style.visibility,'hidden');assert.notEqual(pulse.style.pointerEvents,'none');
    }
  }
});
test('adding Tools keys and replacing button text restores feedback without duplicating switches',() => {
  const {buttons,sync,make}=setup(), original=buttons[0].children[0];
  buttons.push(make('button'));
  buttons[1].children=[];
  sync();sync();
  assert.equal(buttons[0].children[0],original);
  for(const button of buttons) assert.equal(button.children.length,1);
});
test('native vibration and browsers without iOS switch support keep their original buttons',() => {
  for(const config of [{vibrate:true},{ios:false},{switchSupport:false}]) {
    const {buttons,sync}=setup(config);
    assert.equal(sync,undefined);
    for(const b of buttons)assert.equal(b.children.length,0);
  }
});
