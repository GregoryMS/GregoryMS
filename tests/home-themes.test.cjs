const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../assets/home-themes.js'), 'utf8');
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');

function home(day, saved, blocked = false) {
  let now = new Date(2026, 11, day, 23, 59, 59), timer;
  const events = {}, dataset = {};
  const radios = [...html.matchAll(/name="homeTheme" value="([^"]+)"/g)]
    .map(([,value]) => ({name:'homeTheme', value}));
  const listen = (event, handler) => { events[event] = handler; };
  const elements = {
    gregleAppMenu: {open:true},
    homeSettingsButton: {addEventListener: listen},
    homeSettings: {addEventListener: listen, querySelectorAll: () => radios, showModal() {this.open = true;}}
  };
  const storage = new Map([['gregle-theme', 'dark']]);
  if (saved) storage.set('gregle-home-theme', saved);
  vm.runInNewContext(source, {
    Date: class extends Date { constructor(...args) { super(...(args.length ? args : [now])); } },
    document: {
      documentElement: {
        dataset,
        setAttribute(key, value) { assert.equal(key, 'data-scene'); dataset.scene = value; },
        removeAttribute(key) { assert.equal(key, 'data-scene'); delete dataset.scene; }
      },
      getElementById: id => elements[id],
      addEventListener: listen
    },
    window: {addEventListener: listen},
    localStorage: {
      getItem(key) { if (blocked) throw Error(); return storage.get(key); },
      setItem(key, value) { if (blocked) throw Error(); storage.set(key, value); },
      removeItem(key) { if (blocked) throw Error(); storage.delete(key); }
    },
    setTimeout(fn, delay) { timer = {fn,delay}; return 1; },
    clearTimeout() { timer = undefined; }
  });
  const initial = dataset.scene;
  events.DOMContentLoaded();
  return {
    initial, dataset, events, storage,
    checked: () => radios.filter(r => r.checked).map(r => r.value),
    choose(value) { events.change({target: radios.find(r => r.value === value)}); },
    get timer() { return timer; },
    date(...parts) { now = new Date(...parts); }
  };
}

test('automatic applies Christmas lights on 24–26 December only, including before first paint', () => {
  const h = home(23);
  assert.equal(h.initial, undefined);
  assert.equal(h.timer.delay, 1000);
  for (const day of [24,25,26,27]) {
    h.date(2026, 11, day);
    h.timer.fn();
    const expected = day === 27 ? undefined : 'lights';
    assert.equal(h.dataset.scene, expected);
    assert.equal(home(day).initial, expected);
    assert.deepEqual(h.checked(), ['automatic']);
  }
  h.date(2027, 10, 25);
  h.events.visibilitychange();
  assert.equal(h.dataset.scene, undefined);
  h.date(2027, 11, 26, 22);
  h.events.pageshow();
  assert.equal(h.dataset.scene, 'lights');
  assert.equal(h.storage.has('gregle-home-theme'), false);
});

test('saved homepage choices override Christmas until Automatic is selected and never change dark mode', () => {
  const h = home(25);
  for (const value of ['original', 'lights', 'village', 'northern', 'space', 'pacific', 'alpine', 'blossom', 'city', 'synth', 'london', 'victoria', 'vancouver', 'tofino']) {
    h.choose(value);
    assert.deepEqual(h.checked(), [value]);
    assert.equal(h.timer, undefined);
    const saved = h.storage.get('gregle-home-theme');
    assert.equal(saved, value);
    assert.equal(home(24, saved).initial, value === 'original' ? undefined : value);
  }
  h.choose('automatic');
  assert.equal(h.dataset.scene, 'lights');
  assert.equal(h.storage.has('gregle-home-theme'), false);
  h.events.storage({key:'gregle-home-theme', newValue:'northern'});
  assert.equal(h.dataset.scene, 'northern');
  h.events.storage({key:'gregle-home-theme', newValue:null});
  assert.equal(h.dataset.scene, 'lights');
  assert.equal(h.storage.get('gregle-theme'), 'dark');
});

test('invalid or unavailable storage still permits automatic and manual themes', () => {
  assert.equal(home(26, 'invalid').initial, 'lights');
  const h = home(26, null, true);
  h.choose('village');
  assert.equal(h.dataset.scene, 'village');
  h.choose('automatic');
  assert.equal(h.dataset.scene, 'lights');
});
