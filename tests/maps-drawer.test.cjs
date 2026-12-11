const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function setup(viewport, safeBottom = 0) {
  const nodes = new Map(), mapEvents = {}, observers = [];
  class Node {
    constructor(id = '') { this.id=id; this.children=[]; this.parentNode=null; this.hidden=true; this.inert=false; this.textContent=''; this.attrs={}; this.events={}; this.scrollTop=0; this.clientHeight=760; this.clientWidth=390; this.clientTop=0; this.clientLeft=0; const classes=new Set(); this.classList={contains:v=>classes.has(v),add:v=>classes.add(v),remove:v=>classes.delete(v),toggle(v,on){if(on)classes.add(v);else classes.delete(v);}}; this.style={setProperty(k,v){this[k]=v;},removeProperty(k){delete this[k];}}; }
    addEventListener(name,fn) { this.events[name]=fn; }
    setAttribute(k,v) { this.attrs[k]=String(v); }
    remove() { if(this.parentNode)this.parentNode.children.splice(this.parentNode.children.indexOf(this),1); this.parentNode=null; }
    append(...nodes) { for(const node of nodes){node.remove();this.children.push(node);node.parentNode=this;} }
    before(node) { const parent=this.parentNode;node.remove();parent.children.splice(parent.children.indexOf(this),0,node);node.parentNode=parent; }
    after(node) { const parent=this.parentNode;node.remove();parent.children.splice(parent.children.indexOf(this)+1,0,node);node.parentNode=parent; }
    replaceWith(node) { this.before(node);this.remove(); }
    setPointerCapture() {}
    contains(node) { return this === node || this.children.some(child => child.contains(node)); }
    scrollIntoView() { this.scrolledIntoView = true; }
    focus() { document.activeElement=this; }
    click() { this.events.click?.({}); }
  }
  const get=id=>{if(!nodes.has(id))nodes.set(id,new Node(id));return nodes.get(id);};
  const stage=get('stage'); stage.getBoundingClientRect=()=>({top:70,left:4,bottom:830});
  const document={activeElement:null,documentElement:{clientHeight:844,clientWidth:398},body:get('document-body'),getElementById:get,querySelector:()=>stage,createElement:()=>new Node(),createComment:()=>new Node()};
  const ids=['map-place','map-search-content','map-directions','map-base-panel','map-layers-panel','map-offline-panel','map-weather-card','map-fuel-card','vessels-legend','victoria-parking-legend','transit-browser','transit-route-card','map-feature-details','map-link-copy'];
  for(const id of ids)stage.append(get(id));
  get('map-place').append(get('place-name'), get('place-detail'), get('route-pin-actions'));
  get('map-directions').append(get('directions-toolbar'), get('directions-search-form'), get('directions-actions'));
  get('directions-toolbar').append(get('directions-modes'));
  const media={matches:true,addEventListener(name,fn){this.changed=fn;}};
  const map={on(name,fn){mapEvents[name]=fn;},closePopup(){mapEvents.popupclose?.({popup:popup});},panInside(point,options){this.pan={point,options};}};
  let popup;
  const context={window:{matchMedia:query=>query.includes('reduced-motion')?{matches:true}:media,visualViewport:viewport,getComputedStyle:()=>({getPropertyValue:()=>`${safeBottom}px`})},document,requestAnimationFrame:fn=>fn(),cancelAnimationFrame(){},MutationObserver:class{constructor(fn){observers.push(fn);}observe(){}},ResizeObserver:class{observe(){}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../assets/maps-drawer.js'),'utf8'),context);
  const api=context.window.GregleMapDrawer({map});
  const refresh=()=>observers.at(-1)();
  const open=id=>{get(id).hidden=false;refresh();};
  const fire=(name,extra={})=>{const e={isPrimary:true,button:0,pointerId:1,clientY:400,preventDefault(){},...extra};get('map-drawer-resize').events[name](e);};
  return {get,stage,api,open,refresh,fire,media,map,mapEvents,desktop(){media.matches=false;media.changed();},mobile(){media.matches=true;media.changed();},popup(p){popup=p;mapEvents.popupopen({popup:p});}};
}

test('directions controls move above details in the mobile drawer and return to their desktop positions', () => {
  const h = setup();
  const place = h.get('map-place');
  const pinActions = h.get('route-pin-actions');
  const routeActions = h.get('directions-actions');
  assert.equal(place.children[1], pinActions);
  assert.equal(routeActions.parentNode, h.get('directions-toolbar'));
  h.desktop();
  assert(place.children.indexOf(h.get('place-detail')) < place.children.indexOf(pinActions));
  assert.equal(routeActions.parentNode, h.get('map-directions'));
  h.mobile();
  assert.equal(place.children[1], pinActions);
  assert.equal(routeActions.parentNode, h.get('directions-toolbar'));
});

test('touch drags follow the finger, reverse direction and retain an intermediate height on release', () => {
  const h = setup();
  h.open('map-layers-panel');
  h.fire('keydown', { key: 'ArrowUp' });
  const body = h.get('map-drawer-body');
  const drawer = h.get('map-drawer');
  const before = drawer.style.height;
  const touch = (name, x, y) => body.events[name]({
    target: body, touches: [{ identifier: 1, clientX: x, clientY: y }],
    cancelable: true, preventDefault() {},
  });
  touch('touchstart', 180, 620);
  touch('touchmove', 200, 618);
  assert.equal(drawer.style.height, before, 'horizontal swipes do not resize the drawer');
  touch('touchstart', 180, 620);
  touch('touchmove', 180, 560);
  assert(drawer.classList.contains('is-raised'));
  const raisedTop = parseFloat(drawer.style['--map-drawer-top']);
  touch('touchmove', 180, 580);
  const heldTop = parseFloat(drawer.style['--map-drawer-top']);
  assert(Math.abs(heldTop - raisedTop - 20) < 0.01);
  touch('touchend');
  h.refresh();
  assert.equal(parseFloat(drawer.style['--map-drawer-top']), heldTop);

  touch('touchstart', 180, 620);
  touch('touchmove', 180, 190);
  assert(drawer.classList.contains('is-fullscreen'));
  assert.equal(drawer.style.height, '844px');
  assert(body.scrollTop > 0, 'extra upward movement scrolls the full-screen content');
  touch('touchend');
  body.scrollTop = 100;
  body.events.scroll();
  touch('touchstart', 180, 310);
  touch('touchmove', 180, 330);
  assert(drawer.classList.contains('is-fullscreen'), 'the content can scroll while expanded');
  body.scrollTop = 0;
  body.events.scroll();
  assert(drawer.classList.contains('is-fullscreen'), 'reaching the top does not move a drawer under a held finger');
  touch('touchmove', 180, 360);
  assert(drawer.classList.contains('is-raised'), 'continue the pull to drag the drawer down');
  touch('touchmove', 180, 760);
  touch('touchend');
  assert(!drawer.classList.contains('is-fullscreen'));
  assert.equal(drawer.style.height, before);
});

test('short drawers can return from full screen and compact handles clear the home indicator', () => {
  const h = setup(undefined, 34);
  h.open('map-place');
  const body = h.get('map-drawer-body');
  const drawer = h.get('map-drawer');
  const wheel = deltaY => body.events.wheel({ target: body, deltaX: 0, deltaY });
  const before = drawer.style.height;
  wheel(20);
  assert(drawer.classList.contains('is-fullscreen'));
  wheel(-20);
  assert.equal(drawer.style.height, before);
  h.fire('keydown', { key: 'Home' });
  assert.equal(drawer.style.height, '98px');
  assert.equal(h.stage.style['--map-drawer-height'], '98px');
});

test('a held drawer stays in the visible viewport when the phone keyboard opens', () => {
  const events = {};
  const viewport = { height: 844, offsetTop: 0, addEventListener: (name, handler) => { events[name] = handler; } };
  const h = setup(viewport);
  h.open('map-directions');
  h.fire('pointerdown');
  h.fire('pointermove', { clientY: 240 });
  h.fire('pointerup', { type: 'pointerup' });
  const drawer = h.get('map-drawer');
  const top = parseFloat(drawer.style['--map-drawer-top']);
  viewport.height = 280;
  viewport.offsetTop = 20;
  events.resize();
  assert(parseFloat(drawer.style['--map-drawer-top']) >= viewport.offsetTop);
  assert(drawer.classList.contains('is-raised'));
  viewport.height = 844;
  viewport.offsetTop = 0;
  events.resize();
  assert.equal(parseFloat(drawer.style['--map-drawer-top']), top);
});

test('dragging the handle resizes continuously through full screen, while keyboard adjustments stay available',()=>{
  const h=setup();h.open('map-place');const handle=h.get('map-drawer-resize');
  const before=Number(handle.attrs['aria-valuenow']);
  h.fire('pointerdown');h.fire('pointermove',{clientY:317});h.fire('pointerup',{clientY:317,type:'pointerup'});
  assert.equal(Number(handle.attrs['aria-valuenow']),before+83);
  h.refresh();assert.equal(Number(handle.attrs['aria-valuenow']),before+83);
  h.fire('keydown',{key:'End'});assert.equal(handle.attrs['aria-valuenow'],'612');
  h.fire('pointerdown');h.fire('pointermove',{clientY:-1000});h.fire('pointercancel');assert.equal(handle.attrs['aria-valuenow'],'844');
  h.fire('keydown',{key:'Home'});assert.equal(handle.attrs['aria-valuenow'],'64');assert(h.get('map-drawer-body').inert);
  h.get('map-drawer-collapse').click();assert(!h.get('map-drawer-body').inert);
});

test('panel tabs expose only the selected panel without losing DOM nodes or resetting a chosen height',()=>{
  const h=setup(), place=h.get('map-place');h.open('map-place');h.fire('keydown',{key:'ArrowUp'});
  const height=h.get('map-drawer-resize').attrs['aria-valuenow'];
  h.open('map-layers-panel');assert(place.inert);assert(!h.get('map-layers-panel').inert);
  h.open('map-fuel-card');assert(!h.get('map-layers-panel').inert,'a background fuel update must not steal the selected panel');
  h.api.show('map-place');assert(!place.inert);assert(h.get('map-layers-panel').inert);
  assert.equal(h.get('map-drawer-resize').attrs['aria-valuenow'],height);
  assert.equal(place.parentNode,h.get('map-drawer-body'));
  h.desktop();assert.equal(place.parentNode,h.stage);assert(!place.inert);assert(h.get('map-drawer').hidden);
  h.mobile();assert.equal(place.parentNode,h.get('map-drawer-body'));assert.equal(h.get('map-drawer-resize').attrs['aria-valuenow'],height);
});

test('mobile marker details retain their live DOM and return to the popup on desktop',()=>{
  const h=setup(), content=h.get('popup-content'), wrapper=h.get('popup-wrapper');wrapper.append(content);
  const popup={options:{autoPan:true},getElement:()=>({querySelector:()=>content})};
  const layer={getPopup:()=>popup};h.mapEvents.layeradd({layer});assert.equal(popup.options.autoPan,false);
  h.popup(popup);assert.equal(content.parentNode,h.get('map-feature-details'));assert(!h.get('map-feature-details').hidden);
  h.desktop();assert.equal(content.parentNode,wrapper);assert(h.get('map-feature-details').hidden);assert.equal(popup.options.autoPan,true);
  h.mobile();assert.equal(content.parentNode,h.get('map-feature-details'),'an open desktop popup must migrate when the screen narrows');
  h.mapEvents.layerremove({layer});assert.equal(popup.options.autoPan,true,'removing a mobile layer restores its original option');
});

test('floating vessel and aircraft details stay outside the mobile drawer',()=>{
  const h=setup();
  for(const className of ['vessels-map-popup','aircraft-map-popup']){
    h.popup({options:{className},getElement(){throw Error('Floating card must not be moved into the drawer');}});
    assert(h.get('map-feature-details').hidden);
  }
});

test('the drawer stays above an on-screen keyboard and clamps to the remaining height',()=>{
  const events={},viewport={height:844,offsetTop:0,addEventListener:(name,fn)=>events[name]=fn};
  const h=setup(viewport);h.open('map-directions');h.fire('keydown',{key:'End'});
  viewport.height=520;events.resize();
  assert.equal(h.get('map-drawer-resize').attrs['aria-valuenow'],'366');
  assert.equal(h.get('map-drawer').style['--map-drawer-lift'],'310px');
  assert.equal(h.get('map-drawer').style.height,'676px','the sheet background continues below the visible content behind floating browser controls');
  assert.equal(parseInt(h.get('map-drawer').style.height)-310,366,'the visible content keeps its keyboard-safe height');
  assert.equal(h.stage.style['--map-drawer-height'],'676px','credits clear both the drawer and keyboard');
  viewport.height=844;events.resize();
  assert.equal(h.get('map-drawer').style['--map-drawer-lift'],'0px');
  assert.equal(h.get('map-drawer').style.height,'366px','the extra background disappears when the keyboard closes');
  assert.equal(h.get('map-drawer-resize').attrs['aria-valuenow'],'366','keyboard dismissal must not unexpectedly expand the panel');
});

test('keyboard scrolling and compact mode keep the sheet continuous without moving content under the keyboard',()=>{
  const events={},viewport={height:520,offsetTop:40,addEventListener:(name,fn)=>events[name]=fn};
  const h=setup(viewport);h.open('map-search-content');h.fire('keydown',{key:'End'});
  const drawer=h.get('map-drawer');
  const contentBottom=()=>830-parseInt(drawer.style['--map-drawer-lift']);
  assert.equal(contentBottom(),viewport.height+viewport.offsetTop);
  assert.equal(drawer.style.height,'676px');
  viewport.offsetTop=65;events.scroll();
  assert.equal(contentBottom(),585);
  assert.equal(drawer.style.height,'651px');
  h.fire('keydown',{key:'Home'});
  assert.equal(drawer.style.height,'309px');
  assert.equal(h.get('map-drawer-resize').attrs['aria-valuenow'],'64');
  assert(h.get('map-drawer-body').inert);
});

test('switching panels preserves each panel scroll position',()=>{
  const h=setup(), body=h.get('map-drawer-body');
  h.open('map-layers-panel');body.scrollTop=210;body.events.scroll();
  h.get('map-layers-panel').hidden=true;h.refresh();
  h.open('map-place');assert.equal(body.scrollTop,0);body.scrollTop=90;body.events.scroll();
  h.open('map-layers-panel');
  h.api.show('map-layers-panel');assert.equal(body.scrollTop,210);
  h.api.show('map-place');assert.equal(body.scrollTop,90);
});

test('the focused field is scrolled into view after the keyboard changes the viewport',()=>{
  const events={},viewport={height:844,offsetTop:0,addEventListener:(name,fn)=>events[name]=fn};
  const h=setup(viewport);h.open('map-directions');
  const field=h.get('directions-to');h.get('map-directions').append(field);field.focus();
  viewport.height=520;events.resize();assert(field.scrolledIntoView);
});

test('selected pins use the exposed map area and do not pan desktop or Street View',()=>{
  const h=setup();h.open('map-place');h.get('map-drawer').getBoundingClientRect=()=>({top:410});
  h.api.revealPoint({lat:48.4,lng:-123.3});
  assert.equal(JSON.stringify(h.map.pan),JSON.stringify({point:[48.4,-123.3],options:{paddingTopLeft:[24,148],paddingBottomRight:[24,444],animate:false}}));
  h.map.pan=null;h.stage.classList.add('streetview-active');h.api.revealPoint({lat:48.4,lng:-123.3});assert.equal(h.map.pan,null);
  h.stage.classList.remove('streetview-active');h.desktop();h.api.revealPoint({lat:48.4,lng:-123.3});assert.equal(h.map.pan,null);
});

test('embedded maps hide native details while keeping the layers drawer available for switching back',()=>{
  const h=setup();h.open('map-place');h.open('map-fuel-card');
  h.stage.classList.add('embedded-active');h.refresh();assert(h.get('map-drawer').hidden);
  h.open('map-layers-panel');assert(!h.get('map-drawer').hidden);assert(!h.get('map-layers-panel').inert);assert(h.get('map-place').inert);
  h.stage.classList.remove('embedded-active');h.refresh();h.api.show('map-place');assert(!h.get('map-place').inert);
});
